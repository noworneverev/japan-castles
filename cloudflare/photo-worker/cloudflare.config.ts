import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

// Replace D1_DATABASE_ID with the UUID returned by `cf d1 create japan-castles-photos`
// (or set env var D1_DATABASE_ID before running `cf deploy`).
const d1DatabaseId =
  process.env.D1_DATABASE_ID || "00000000-0000-0000-0000-000000000000";

export default defineConfig({
  worker: {
    name: "japan-castles-photos",
    entrypoint,
    compatibilityDate: "2026-12-20",
    compatibilityFlags: ["nodejs_compat"],
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true, headSamplingRate: 0.05 },
      issues: { enabled: true },
    },
    env: {
      DB: bindings.d1({
        id: d1DatabaseId,
        name: "japan-castles-photos",
      }),
      FIREBASE_PROJECT_ID: bindings.text("japan-castles"),
      ALLOWED_ORIGINS: bindings.text(
        "https://noworneverev.github.io,http://localhost:3000,http://127.0.0.1:3000,http://localhost:3005,http://127.0.0.1:3005"
      ),
      // 460 MB hard safety ceiling inside D1 Free's 500 MB per-database limit
      MAX_DB_BYTES: bindings.text("460000000"),
      // Shard prefix for future seamless multi-DB scaling up to 10 DBs (5 GB Free)
      SHARD_PREFIX: bindings.text("d1a"),
    },
  },
});

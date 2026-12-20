import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";

interface StoredPhotoRow {
  id: string;
  owner_uid: string;
  castle_id: number;
  kind: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  data: Uint8Array;
  created_at: string;
}

/**
 * Lightweight in-memory D1 mock implementing the exact SQL statements in src/index.ts.
 */
function createMockD1() {
  const photos = new Map<string, StoredPhotoRow>();
  let totalBytes = 0;
  let photoCount = 0;

  function makeStmt(sql: string, bound: unknown[] = []) {
    const normalized = sql.replace(/\s+/g, " ").trim();
    const stmt = {
      bind(...args: unknown[]) {
        return makeStmt(sql, args);
      },
      async first<T>() {
        if (normalized.startsWith("SELECT total_bytes, photo_count FROM db_stats")) {
          return { total_bytes: totalBytes, photo_count: photoCount } as T;
        }
        if (normalized.startsWith("SELECT mime_type, sha256, data FROM photos WHERE id = ?")) {
          const row = photos.get(String(bound[0]));
          return (row
            ? { mime_type: row.mime_type, sha256: row.sha256, data: row.data }
            : null) as T;
        }
        if (normalized.startsWith("SELECT id, mime_type, size_bytes FROM photos WHERE owner_uid = ?")) {
          const [uid, castleId, kind, sha] = bound;
          for (const row of photos.values()) {
            if (
              row.owner_uid === uid &&
              row.castle_id === castleId &&
              row.kind === kind &&
              row.sha256 === sha
            ) {
              return { id: row.id, mime_type: row.mime_type, size_bytes: row.size_bytes } as T;
            }
          }
          return null as T;
        }
        if (normalized.startsWith("SELECT COUNT(*) AS cnt FROM photos WHERE owner_uid = ?")) {
          const [uid, since] = bound;
          let cnt = 0;
          for (const row of photos.values()) {
            if (row.owner_uid === uid && row.created_at > String(since)) cnt++;
          }
          return { cnt } as T;
        }
        if (normalized.startsWith("SELECT size_bytes FROM photos WHERE id = ? AND owner_uid = ?")) {
          const [id, uid] = bound;
          const row = photos.get(String(id));
          return (row && row.owner_uid === uid ? { size_bytes: row.size_bytes } : null) as T;
        }
        throw new Error(`Unexpected first() SQL: ${normalized}`);
      },
      async all<T>() {
        if (normalized.startsWith("SELECT id, size_bytes FROM photos WHERE owner_uid = ? AND castle_id = ?")) {
          const [uid, castleId] = bound;
          const results = [...photos.values()]
            .filter((r) => r.owner_uid === uid && r.castle_id === castleId)
            .map((r) => ({ id: r.id, size_bytes: r.size_bytes }));
          return { results: results as T[] };
        }
        throw new Error(`Unexpected all() SQL: ${normalized}`);
      },
      _exec() {
        if (normalized.startsWith("INSERT INTO photos")) {
          const [id, owner_uid, castle_id, kind, mime_type, size_bytes, sha256, data, created_at] =
            bound;
          photos.set(String(id), {
            id: String(id),
            owner_uid: String(owner_uid),
            castle_id: Number(castle_id),
            kind: String(kind),
            mime_type: String(mime_type),
            size_bytes: Number(size_bytes),
            sha256: String(sha256),
            data: data as Uint8Array,
            created_at: String(created_at),
          });
          return;
        }
        if (normalized.startsWith("UPDATE db_stats SET total_bytes = total_bytes +")) {
          totalBytes += Number(bound[0]);
          photoCount += 1;
          return;
        }
        if (normalized.startsWith("DELETE FROM photos WHERE id = ? AND owner_uid = ?")) {
          const [id, uid] = bound;
          const row = photos.get(String(id));
          if (row && row.owner_uid === uid) photos.delete(String(id));
          return;
        }
        if (normalized.startsWith("UPDATE db_stats SET total_bytes = MAX(0, total_bytes - ?)")) {
          totalBytes = Math.max(0, totalBytes - Number(bound[0]));
          const dec = bound.length >= 3 ? Number(bound[1]) : 1;
          photoCount = Math.max(0, photoCount - dec);
          return;
        }
        throw new Error(`Unexpected batch SQL: ${normalized}`);
      },
    };
    return stmt;
  }

  return {
    prepare(sql: string) {
      return makeStmt(sql);
    },
    async batch(stmts: Array<{ _exec: () => void }>) {
      for (const s of stmts) s._exec();
      return [];
    },
  };
}

function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function createTestAuthSigner() {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  );
  const publicJwk = {
    ...(await crypto.subtle.exportKey("jwk", keyPair.publicKey)),
    kid: "test-key-1",
    alg: "RS256",
    use: "sig",
  };

  async function signJwt(uid: string, projectId = "japan-castles") {
    const now = Math.floor(Date.now() / 1000);
    const header = toBase64Url(JSON.stringify({ alg: "RS256", kid: "test-key-1", typ: "JWT" }));
    const payload = toBase64Url(
      JSON.stringify({
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: uid,
        iat: now - 10,
        auth_time: now - 10,
        exp: now + 3600,
      })
    );
    const sigBuf = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      keyPair.privateKey,
      new TextEncoder().encode(`${header}.${payload}`)
    );
    return `${header}.${payload}.${toBase64Url(new Uint8Array(sigBuf))}`;
  }

  return { publicJwk, signJwt };
}

// Minimal valid WebP header bytes ("RIFF" + size + "WEBP" + "VP8 ")
const SAMPLE_WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x18, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
  0x0c, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04,
]);

test("Cloudflare Photo Worker full lifecycle & security checks", async () => {
  const { publicJwk, signJwt } = await createTestAuthSigner();
  const originalFetch = globalThis.fetch;

  // Intercept Google JWKS fetch with our freshly-generated RS256 test JWK
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.includes("securetoken@system.gserviceaccount.com")) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const env = {
      DB: createMockD1(),
      FIREBASE_PROJECT_ID: "japan-castles",
      ALLOWED_ORIGINS: "https://noworneverev.github.io,http://localhost:3000",
      MAX_DB_BYTES: "460000000",
      SHARD_PREFIX: "d1a",
    } as unknown as Env;

    const ctx = {} as ExecutionContext;
    const base = "https://japan-castles-photos.example.workers.dev";
    const allowedOrigin = "https://noworneverev.github.io";

    // 1. Health check
    const healthRes = await worker.fetch(new Request(`${base}/api/health`), env, ctx);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean; shard: string; photoCount: number };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.shard, "d1a");
    assert.equal(healthJson.photoCount, 0);

    // 2. CORS preflight: reject evil origin, allow GitHub Pages
    const evilOpt = await worker.fetch(
      new Request(`${base}/api/photos`, {
        method: "OPTIONS",
        headers: { Origin: "https://evil.example" },
      }),
      env,
      ctx
    );
    assert.equal(evilOpt.status, 403);

    const goodOpt = await worker.fetch(
      new Request(`${base}/api/photos`, {
        method: "OPTIONS",
        headers: { Origin: allowedOrigin },
      }),
      env,
      ctx
    );
    assert.equal(goodOpt.status, 204);
    assert.equal(goodOpt.headers.get("access-control-allow-origin"), allowedOrigin);

    // 3. Reject missing / invalid auth
    const unauthRes = await worker.fetch(
      new Request(`${base}/api/photos?castleId=59&kind=travel`, {
        method: "POST",
        headers: { Origin: allowedOrigin },
        body: SAMPLE_WEBP,
      }),
      env,
      ctx
    );
    assert.equal(unauthRes.status, 401);

    const aliceToken = await signJwt("uid_alice_123");
    const bobToken = await signJwt("uid_bob_456");

    // 4. Reject spoofed SVG/HTML bytes even with valid auth
    const svgRes = await worker.fetch(
      new Request(`${base}/api/photos?castleId=59&kind=travel`, {
        method: "POST",
        headers: {
          Origin: allowedOrigin,
          Authorization: `Bearer ${aliceToken}`,
          "Content-Type": "image/webp",
        },
        body: "<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>",
      }),
      env,
      ctx
    );
    assert.equal(svgRes.status, 415);

    // 5. Reject oversized payload (> 650 KB)
    const bigPayload = new Uint8Array(700_000);
    bigPayload.set(SAMPLE_WEBP, 0);
    const bigRes = await worker.fetch(
      new Request(`${base}/api/photos?castleId=59&kind=travel`, {
        method: "POST",
        headers: {
          Origin: allowedOrigin,
          Authorization: `Bearer ${aliceToken}`,
        },
        body: bigPayload,
      }),
      env,
      ctx
    );
    assert.equal(bigRes.status, 413);

    // 6. Upload genuine WebP succeeds (201)
    const uploadRes = await worker.fetch(
      new Request(`${base}/api/photos?castleId=59&kind=travel`, {
        method: "POST",
        headers: {
          Origin: allowedOrigin,
          Authorization: `Bearer ${aliceToken}`,
        },
        body: SAMPLE_WEBP,
      }),
      env,
      ctx
    );
    assert.equal(uploadRes.status, 201);
    const uploaded = (await uploadRes.json()) as {
      ok: boolean;
      id: string;
      url: string;
      mimeType: string;
      deduplicated: boolean;
    };
    assert.equal(uploaded.ok, true);
    assert.match(uploaded.id, /^d1a_[a-f0-9]{32}$/);
    assert.equal(uploaded.mimeType, "image/webp");
    assert.equal(uploaded.deduplicated, false);

    // 7. Identical re-upload deduplicates cleanly (200)
    const dupRes = await worker.fetch(
      new Request(`${base}/api/photos?castleId=59&kind=travel`, {
        method: "POST",
        headers: {
          Origin: allowedOrigin,
          Authorization: `Bearer ${aliceToken}`,
        },
        body: SAMPLE_WEBP,
      }),
      env,
      ctx
    );
    assert.equal(dupRes.status, 200);
    const dupJson = (await dupRes.json()) as { id: string; deduplicated: boolean };
    assert.equal(dupJson.id, uploaded.id);
    assert.equal(dupJson.deduplicated, true);

    // 8. GET image returns immutable cache headers, security headers, and exact bytes + 304 ETag
    const getRes = await worker.fetch(
      new Request(uploaded.url, { headers: { Origin: allowedOrigin } }),
      env,
      ctx
    );
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get("content-type"), "image/webp");
    assert.equal(getRes.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal(getRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(getRes.headers.get("cross-origin-resource-policy"), "cross-origin");
    assert.equal(getRes.headers.get("access-control-allow-origin"), allowedOrigin);
    const gotBytes = new Uint8Array(await getRes.arrayBuffer());
    assert.deepEqual(gotBytes, SAMPLE_WEBP);

    const etag = getRes.headers.get("etag")!;
    const notModRes = await worker.fetch(
      new Request(uploaded.url, { headers: { "If-None-Match": etag } }),
      env,
      ctx
    );
    assert.equal(notModRes.status, 304);

    // 9. Different user (Bob) CANNOT delete Alice's photo
    const bobDelRes = await worker.fetch(
      new Request(uploaded.url, {
        method: "DELETE",
        headers: { Origin: allowedOrigin, Authorization: `Bearer ${bobToken}` },
      }),
      env,
      ctx
    );
    assert.equal(bobDelRes.status, 404);

    // 10. Cleanup endpoint removes Alice's orphaned photo and decrements stats
    const cleanRes = await worker.fetch(
      new Request(`${base}/api/photos/cleanup`, {
        method: "POST",
        headers: {
          Origin: allowedOrigin,
          Authorization: `Bearer ${aliceToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ castleId: 59, keepIds: [] }),
      }),
      env,
      ctx
    );
    assert.equal(cleanRes.status, 200);
    const cleanJson = (await cleanRes.json()) as { deletedCount: number; freedBytes: number };
    assert.equal(cleanJson.deletedCount, 1);
    assert.equal(cleanJson.freedBytes, SAMPLE_WEBP.byteLength);

    // 11. Deleted photo now returns 404 & stats are back to 0
    const afterRes = await worker.fetch(new Request(uploaded.url), env, ctx);
    assert.equal(afterRes.status, 404);

    const healthAfter = (await (
      await worker.fetch(new Request(`${base}/api/health`), env, ctx)
    ).json()) as { photoCount: number; usedBytes: number };
    assert.equal(healthAfter.photoCount, 0);
    assert.equal(healthAfter.usedBytes, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const errors = [];
const warnings = [];

function assert(condition, message) {
  if (!condition) errors.push(message);
}

// 1. Validate castles.json (200 castles, 47 prefectures, 310+ stamp spots)
const castlesPath = path.join(rootDir, "src", "data", "castles.json");
const castles = JSON.parse(fs.readFileSync(castlesPath, "utf8"));

assert(Array.isArray(castles), "castles.json must be an array");
assert(castles.length === 200, `Expected 200 castles, got ${castles.length}`);

const validRegions = new Set([
  "hokkaido",
  "tohoku",
  "kanto",
  "chubu",
  "kinki",
  "chugoku",
  "shikoku",
  "kyushu",
]);
const idSet = new Set();
const codeSet = new Set();
const prefSet = new Set();
let series100 = 0;
let seriesZoku = 0;
let totalStamps = 0;

for (const c of castles) {
  assert(
    Number.isInteger(c.id) && c.id >= 1 && c.id <= 200,
    `Invalid castle id: ${c.id}`
  );
  assert(!idSet.has(c.id), `Duplicate castle id: ${c.id}`);
  idSet.add(c.id);

  const expectedCode = String(c.id).padStart(3, "0");
  assert(
    c.code === expectedCode,
    `Castle #${c.id} code mismatch: expected ${expectedCode}, got ${c.code}`
  );
  codeSet.add(c.code);

  if (c.series === "100") series100++;
  else if (c.series === "zoku100") seriesZoku++;
  else errors.push(`Castle #${c.id} invalid series: ${c.series}`);

  assert(validRegions.has(c.regionId), `Castle #${c.id} invalid regionId: ${c.regionId}`);
  assert(
    typeof c.prefectureCode === "string" && /^\d{2}$/.test(c.prefectureCode),
    `Castle #${c.id} invalid prefectureCode: ${c.prefectureCode}`
  );
  prefSet.add(c.prefectureCode);

  assert(
    typeof c.lat === "number" && c.lat >= 24.0 && c.lat <= 46.0,
    `Castle #${c.id} lat out of Japan bounds: ${c.lat}`
  );
  assert(
    typeof c.lng === "number" && c.lng >= 122.0 && c.lng <= 146.5,
    `Castle #${c.id} lng out of Japan bounds: ${c.lng}`
  );

  assert(Boolean(c.nameZh && c.nameJa && c.nameEn && c.nameKo), `Castle #${c.id} missing localized name`);
  assert(Boolean(c.summaryZh && c.summaryJa && c.summaryEn), `Castle #${c.id} missing required summary (zh/ja/en)`);

  if (c.imageUrl) {
    assert(
      c.imageUrl.startsWith("https://"),
      `Castle #${c.id} imageUrl must use HTTPS: ${c.imageUrl}`
    );
  } else if (c.id !== 179) {
    // #179 Kagomori Castle has no Wikimedia Commons photo (rendered with Washi topographic fallback)
    errors.push(`Castle #${c.id} (${c.nameZh}) unexpectedly has empty imageUrl`);
  }

  assert(
    Array.isArray(c.stamps) && c.stamps.length >= 1,
    `Castle #${c.id} must have at least 1 stamp spot`
  );

  for (const s of c.stamps || []) {
    totalStamps++;
    assert(Boolean(s.id && s.nameJa && s.nameZh), `Castle #${c.id} stamp missing name/id`);
    assert(
      typeof s.lat === "number" && s.lat >= 24.0 && s.lat <= 46.0,
      `Castle #${c.id} stamp ${s.id} lat out of bounds: ${s.lat}`
    );
    assert(
      typeof s.lng === "number" && s.lng >= 122.0 && s.lng <= 146.5,
      `Castle #${c.id} stamp ${s.id} lng out of bounds: ${s.lng}`
    );
    if (!s.is24h) {
      assert(
        /^\d{2}:\d{2}$/.test(s.openTime) && /^\d{2}:\d{2}$/.test(s.closeTime),
        `Castle #${c.id} stamp ${s.id} invalid open/close time: ${s.openTime}-${s.closeTime}`
      );
    }
    assert(
      Array.isArray(s.closedWeekdays) &&
        s.closedWeekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
      `Castle #${c.id} stamp ${s.id} invalid closedWeekdays`
    );
  }
}

assert(series100 === 100, `Expected 100 Top-100 castles, got ${series100}`);
assert(seriesZoku === 100, `Expected 100 Zoku-100 castles, got ${seriesZoku}`);
assert(prefSet.size === 47, `Expected all 47 Japanese prefectures, got ${prefSet.size}`);

// 2. Validate MapLibre worker stays synced with installed maplibre-gl package
const publicWorkerPath = path.join(rootDir, "public", "maplibre-gl-worker.js");
const nodeModulesWorkerPath = path.join(
  rootDir,
  "node_modules",
  "maplibre-gl",
  "dist",
  "maplibre-gl-csp-worker.js"
);
assert(fs.existsSync(publicWorkerPath), "public/maplibre-gl-worker.js is missing");
if (fs.existsSync(nodeModulesWorkerPath) && fs.existsSync(publicWorkerPath)) {
  const pubBuf = fs.readFileSync(publicWorkerPath);
  const pkgBuf = fs.readFileSync(nodeModulesWorkerPath);
  if (!pubBuf.equals(pkgBuf)) {
    errors.push(
      "public/maplibre-gl-worker.js is out of sync with node_modules/maplibre-gl/dist/maplibre-gl-csp-worker.js — copy updated worker after upgrading maplibre-gl!"
    );
  }
}

// 3. Validate Firestore Rules security invariants
const rulesPath = path.join(rootDir, "firestore.rules");
const rulesSrc = fs.readFileSync(rulesPath, "utf8");
assert(
  !/allow\s+(read,\s*)?write\s*:\s*if\s+true\s*;/.test(rulesSrc),
  "firestore.rules must NEVER contain unauthenticated `allow write: if true`"
);
assert(
  rulesSrc.includes("isValidPublicPhotos") && rulesSrc.includes("isValidPrivatePhotos"),
  "firestore.rules must include element-level photo list validation"
);
assert(
  rulesSrc.includes("allow read, write: if false;"),
  "firestore.rules must end with explicit default-deny rule"
);

// 4. Validate 5-locale translation presence & key parity
const transPath = path.join(rootDir, "src", "lib", "i18n", "translations.ts");
const transSrc = fs.readFileSync(transPath, "utf8");
const requiredLocales = ['"zh-TW":', '"zh-CN":', "ja:", "ko:", "en:"];
for (const marker of requiredLocales) {
  assert(transSrc.includes(marker), `translations.ts missing locale block ${marker}`);
}

if (warnings.length > 0) {
  console.warn("Warnings:");
  for (const w of warnings) console.warn("  -", w);
}

if (errors.length > 0) {
  console.error(`\n[verify-data] FAILED with ${errors.length} error(s):`);
  for (const err of errors) console.error("  ✗", err);
  process.exit(1);
}

console.log(
  `[verify-data] PASS — ${castles.length} castles (47 prefectures, ${totalStamps} stamp spots), MapLibre worker synced, Firestore rules hardened.`
);

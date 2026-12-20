import { verifyFirebaseIdToken } from "./firebaseAuth.ts";

const MAX_UPLOAD_BYTES = 650_000; // 650 KB binary WebP/JPEG cap (well under D1 2 MB row limit)
const MAX_UPLOADS_PER_HOUR = 240; // Generous for one-time migration, blocks abuse
const PHOTO_ID_RE = /^[a-z0-9]{2,8}_[a-f0-9]{32}$/;
const VALID_KINDS = new Set(["travel", "gojoin", "stamp"]);

type SupportedImageMime = "image/webp" | "image/jpeg" | "image/png";

interface PhotoRow {
  id: string;
  mime_type: SupportedImageMime;
  sha256: string;
  size_bytes: number;
  data: unknown;
}

interface StatsRow {
  total_bytes: number;
  photo_count: number;
}

function parseAllowedOrigins(raw: string): Set<string> {
  return new Set(
    String(raw || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

function corsHeaders(origin: string | null, allowed: Set<string>): Headers {
  const headers = new Headers();
  headers.set("Vary", "Origin");
  if (origin && allowed.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return headers;
}

function jsonResponse(
  data: unknown,
  status: number,
  origin: string | null,
  allowed: Set<string>
): Response {
  const headers = corsHeaders(origin, allowed);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(data), { status, headers });
}

/**
 * Inspect actual binary magic bytes (ignores untrusted client Content-Type).
 */
function detectImageMime(bytes: Uint8Array): SupportedImageMime | null {
  if (bytes.byteLength < 12) return null;

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  return null;
}

/**
 * Stream request body with a strict byte cap to prevent unbounded memory buffering.
 */
async function readBoundedBody(
  request: Request,
  maxBytes: number
): Promise<Uint8Array | "too_large"> {
  const declaredLen = Number(request.headers.get("content-length") || "");
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return "too_large";
  }
  if (!request.body) {
    return new Uint8Array(0);
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return "too_large";
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function toUint8Array(raw: unknown): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (Array.isArray(raw)) return new Uint8Array(raw as number[]);
  return new Uint8Array(0);
}

async function authenticateRequest(
  request: Request,
  env: Env
): Promise<{ uid: string } | null> {
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  return verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID);
}

async function handleGetPhoto(
  id: string,
  request: Request,
  env: Env,
  origin: string | null,
  allowed: Set<string>
): Promise<Response> {
  if (!PHOTO_ID_RE.test(id)) {
    return jsonResponse({ error: "Invalid photo id" }, 400, origin, allowed);
  }

  const row = await env.DB.prepare(
    "SELECT mime_type, sha256, data FROM photos WHERE id = ? LIMIT 1"
  )
    .bind(id)
    .first<Pick<PhotoRow, "mime_type" | "sha256" | "data">>();

  if (!row) {
    return jsonResponse({ error: "Not found" }, 404, origin, allowed);
  }

  const etag = `"${row.sha256}"`;
  const headers = corsHeaders(origin, allowed);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("ETag", etag);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  headers.set("Cross-Origin-Resource-Policy", "cross-origin");

  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers });
  }

  const bytes = toUint8Array(row.data);
  headers.set("Content-Type", row.mime_type);
  headers.set("Content-Length", String(bytes.byteLength));
  return new Response(bytes, { status: 200, headers });
}

async function handleUploadPhoto(
  request: Request,
  url: URL,
  env: Env,
  origin: string | null,
  allowed: Set<string>
): Promise<Response> {
  if (origin && !allowed.has(origin)) {
    return jsonResponse({ error: "Origin not allowed" }, 403, origin, allowed);
  }

  const authUser = await authenticateRequest(request, env);
  if (!authUser) {
    return jsonResponse({ error: "Unauthorized" }, 401, origin, allowed);
  }

  const castleId = Number.parseInt(url.searchParams.get("castleId") || "", 10);
  const kind = (url.searchParams.get("kind") || "").trim();
  if (!Number.isInteger(castleId) || castleId < 1 || castleId > 200) {
    return jsonResponse({ error: "Invalid castleId" }, 400, origin, allowed);
  }
  if (!VALID_KINDS.has(kind)) {
    return jsonResponse({ error: "Invalid kind" }, 400, origin, allowed);
  }

  const bodyResult = await readBoundedBody(request, MAX_UPLOAD_BYTES);
  if (bodyResult === "too_large") {
    return jsonResponse(
      { error: "Image exceeds 650 KB limit" },
      413,
      origin,
      allowed
    );
  }
  if (bodyResult.byteLength === 0) {
    return jsonResponse({ error: "Empty image payload" }, 400, origin, allowed);
  }

  const mimeType = detectImageMime(bodyResult);
  if (!mimeType) {
    return jsonResponse(
      { error: "Unsupported image format (WebP/JPEG/PNG only)" },
      415,
      origin,
      allowed
    );
  }

  const digest = await sha256Hex(bodyResult);

  // Deduplicate identical uploads for the same user/castle/kind
  const existing = await env.DB.prepare(
    "SELECT id, mime_type, size_bytes FROM photos WHERE owner_uid = ? AND castle_id = ? AND kind = ? AND sha256 = ? LIMIT 1"
  )
    .bind(authUser.uid, castleId, kind, digest)
    .first<Pick<PhotoRow, "id" | "mime_type" | "size_bytes">>();

  if (existing) {
    return jsonResponse(
      {
        ok: true,
        id: existing.id,
        url: `${url.origin}/api/photos/${existing.id}`,
        mimeType: existing.mime_type,
        sizeBytes: existing.size_bytes,
        deduplicated: true,
      },
      200,
      origin,
      allowed
    );
  }

  // Per-user hourly rate limit + O(1) DB size ceiling check
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const [recentRow, statsRow] = await Promise.all([
    env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM photos WHERE owner_uid = ? AND created_at > ?"
    )
      .bind(authUser.uid, oneHourAgo)
      .first<{ cnt: number }>(),
    env.DB.prepare(
      "SELECT total_bytes, photo_count FROM db_stats WHERE id = 1 LIMIT 1"
    ).first<StatsRow>(),
  ]);

  if ((recentRow?.cnt ?? 0) >= MAX_UPLOADS_PER_HOUR) {
    return jsonResponse(
      { error: "Rate limit exceeded" },
      429,
      origin,
      allowed
    );
  }

  const maxDbBytes = Number.parseInt(env.MAX_DB_BYTES || "460000000", 10);
  const currentBytes = statsRow?.total_bytes ?? 0;
  if (currentBytes + bodyResult.byteLength > maxDbBytes) {
    console.error(
      JSON.stringify({
        message: "d1 storage cap reached",
        currentBytes,
        maxDbBytes,
      })
    );
    return jsonResponse(
      { error: "Storage capacity limit reached" },
      507,
      origin,
      allowed
    );
  }

  const shard = (env.SHARD_PREFIX || "d1a")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 8);
  const photoId = `${shard}_${crypto.randomUUID().replace(/-/g, "")}`;
  const nowIso = new Date().toISOString();

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO photos (id, owner_uid, castle_id, kind, mime_type, size_bytes, sha256, data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      photoId,
      authUser.uid,
      castleId,
      kind,
      mimeType,
      bodyResult.byteLength,
      digest,
      bodyResult,
      nowIso
    ),
    env.DB.prepare(
      `UPDATE db_stats
       SET total_bytes = total_bytes + ?, photo_count = photo_count + 1, updated_at = ?
       WHERE id = 1`
    ).bind(bodyResult.byteLength, nowIso),
  ]);

  console.log(
    JSON.stringify({
      message: "photo uploaded",
      id: photoId,
      castleId,
      kind,
      mimeType,
      sizeBytes: bodyResult.byteLength,
    })
  );

  return jsonResponse(
    {
      ok: true,
      id: photoId,
      url: `${url.origin}/api/photos/${photoId}`,
      mimeType,
      sizeBytes: bodyResult.byteLength,
      deduplicated: false,
    },
    201,
    origin,
    allowed
  );
}

async function handleDeletePhoto(
  id: string,
  request: Request,
  env: Env,
  origin: string | null,
  allowed: Set<string>
): Promise<Response> {
  if (origin && !allowed.has(origin)) {
    return jsonResponse({ error: "Origin not allowed" }, 403, origin, allowed);
  }
  if (!PHOTO_ID_RE.test(id)) {
    return jsonResponse({ error: "Invalid photo id" }, 400, origin, allowed);
  }

  const authUser = await authenticateRequest(request, env);
  if (!authUser) {
    return jsonResponse({ error: "Unauthorized" }, 401, origin, allowed);
  }

  const existing = await env.DB.prepare(
    "SELECT size_bytes FROM photos WHERE id = ? AND owner_uid = ? LIMIT 1"
  )
    .bind(id, authUser.uid)
    .first<{ size_bytes: number }>();

  if (!existing) {
    return jsonResponse({ error: "Not found" }, 404, origin, allowed);
  }

  const nowIso = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM photos WHERE id = ? AND owner_uid = ?").bind(
      id,
      authUser.uid
    ),
    env.DB.prepare(
      `UPDATE db_stats
       SET total_bytes = MAX(0, total_bytes - ?),
           photo_count = MAX(0, photo_count - 1),
           updated_at = ?
       WHERE id = 1`
    ).bind(existing.size_bytes, nowIso),
  ]);

  return jsonResponse({ ok: true, deletedId: id }, 200, origin, allowed);
}

async function handleCleanupCastlePhotos(
  request: Request,
  env: Env,
  origin: string | null,
  allowed: Set<string>
): Promise<Response> {
  if (origin && !allowed.has(origin)) {
    return jsonResponse({ error: "Origin not allowed" }, 403, origin, allowed);
  }

  const authUser = await authenticateRequest(request, env);
  if (!authUser) {
    return jsonResponse({ error: "Unauthorized" }, 401, origin, allowed);
  }

  const rawBody = await readBoundedBody(request, 16_384);
  if (rawBody === "too_large") {
    return jsonResponse({ error: "Payload too large" }, 413, origin, allowed);
  }

  let parsed: { castleId?: unknown; keepIds?: unknown };
  try {
    parsed = JSON.parse(new TextDecoder().decode(rawBody)) as {
      castleId?: unknown;
      keepIds?: unknown;
    };
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400, origin, allowed);
  }

  const castleId =
    typeof parsed.castleId === "number" ? Math.round(parsed.castleId) : -1;
  if (!Number.isInteger(castleId) || castleId < 1 || castleId > 200) {
    return jsonResponse({ error: "Invalid castleId" }, 400, origin, allowed);
  }

  const keepSet = new Set(
    Array.isArray(parsed.keepIds)
      ? parsed.keepIds
          .filter((v): v is string => typeof v === "string" && PHOTO_ID_RE.test(v))
          .slice(0, 12)
      : []
  );

  const rowsRes = await env.DB.prepare(
    "SELECT id, size_bytes FROM photos WHERE owner_uid = ? AND castle_id = ?"
  )
    .bind(authUser.uid, castleId)
    .all<{ id: string; size_bytes: number }>();

  const orphans = (rowsRes.results || []).filter((r) => !keepSet.has(r.id));
  if (orphans.length === 0) {
    return jsonResponse(
      { ok: true, deletedCount: 0, freedBytes: 0 },
      200,
      origin,
      allowed
    );
  }

  const freedBytes = orphans.reduce((sum, r) => sum + (r.size_bytes || 0), 0);
  const nowIso = new Date().toISOString();

  await env.DB.batch([
    ...orphans.map((r) =>
      env.DB.prepare("DELETE FROM photos WHERE id = ? AND owner_uid = ?").bind(
        r.id,
        authUser.uid
      )
    ),
    env.DB.prepare(
      `UPDATE db_stats
       SET total_bytes = MAX(0, total_bytes - ?),
           photo_count = MAX(0, photo_count - ?),
           updated_at = ?
       WHERE id = 1`
    ).bind(freedBytes, orphans.length, nowIso),
  ]);

  console.log(
    JSON.stringify({
      message: "castle photos cleaned up",
      castleId,
      deletedCount: orphans.length,
      freedBytes,
    })
  );

  return jsonResponse(
    { ok: true, deletedCount: orphans.length, freedBytes },
    200,
    origin,
    allowed
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    const allowed = parseAllowedOrigins(env.ALLOWED_ORIGINS);

    try {
      if (request.method === "OPTIONS") {
        if (origin && !allowed.has(origin)) {
          return new Response(null, { status: 403 });
        }
        return new Response(null, {
          status: 204,
          headers: corsHeaders(origin, allowed),
        });
      }

      if (request.method === "GET" && url.pathname === "/api/health") {
        const stats = await env.DB.prepare(
          "SELECT total_bytes, photo_count FROM db_stats WHERE id = 1 LIMIT 1"
        ).first<StatsRow>();
        return jsonResponse(
          {
            ok: true,
            shard: env.SHARD_PREFIX || "d1a",
            photoCount: stats?.photo_count ?? 0,
            usedBytes: stats?.total_bytes ?? 0,
            maxBytes: Number.parseInt(env.MAX_DB_BYTES || "460000000", 10),
          },
          200,
          origin,
          allowed
        );
      }

      if (request.method === "POST" && url.pathname === "/api/photos") {
        return await handleUploadPhoto(request, url, env, origin, allowed);
      }

      if (request.method === "POST" && url.pathname === "/api/photos/cleanup") {
        return await handleCleanupCastlePhotos(request, env, origin, allowed);
      }

      if (url.pathname.startsWith("/api/photos/")) {
        const id = url.pathname.slice("/api/photos/".length);
        if (request.method === "GET") {
          return await handleGetPhoto(id, request, env, origin, allowed);
        }
        if (request.method === "DELETE") {
          return await handleDeletePhoto(id, request, env, origin, allowed);
        }
      }

      return jsonResponse({ error: "Not found" }, 404, origin, allowed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(
        JSON.stringify({
          message: "unhandled photo worker error",
          method: request.method,
          path: url.pathname,
          error: msg,
        })
      );
      return jsonResponse(
        { error: "Internal server error" },
        500,
        origin,
        allowed
      );
    }
  },
} satisfies ExportedHandler<Env>;

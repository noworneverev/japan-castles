import type {
  CheckInPhoto,
  CheckInRecord,
  FieldTagId,
  GojoinEdition,
  GojoinEntry,
  PublicCheckIn,
  PublicProfile,
  WishlistItem,
} from "@/types/castle";

const VALID_WEATHERS = new Set([
  "sunny",
  "cloudy",
  "rainy",
  "sakura",
  "autumn",
  "snow",
]);

const VALID_FIELD_TAGS = new Set<FieldTagId>([
  "gojoin-available",
  "ink-faint",
  "easy-parking",
  "hiking-shoes",
  "free-stamp",
  "bus-sparse",
]);

const VALID_GOJOIN_EDITIONS = new Set<GojoinEdition>([
  "standard",
  "seasonal",
  "limited",
  "night",
  "special",
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_DATA_IMAGE_RE =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/;

export const MAX_BACKUP_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_IMAGE_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB
export const MAX_TRAVEL_PHOTOS = 3;
export const MAX_GOJOIN_ENTRIES = 2;

/**
 * Strictly escape text before inserting into any HTML string sink (e.g. MapLibre popup).
 */
export function escapeHtml(input: string): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Safely serialize JSON-LD for <script type="application/ld+json"> so </script> breakout is impossible.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

/**
 * Allow ONLY safe HTTPS image URLs or raster Base64 data URIs (JPEG/PNG/WebP).
 * Strictly rejects javascript:, vbscript:, data:text/html, and data:image/svg+xml.
 */
export function sanitizeImageUrl(
  raw: unknown,
  maxDataUrlChars = 600_000
): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith("data:")) {
    if (trimmed.length > maxDataUrlChars) return undefined;
    return SAFE_DATA_IMAGE_RE.test(trimmed) ? trimmed : undefined;
  }

  if (trimmed.length > 2048) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return undefined;
    return parsed.href;
  } catch {
    return undefined;
  }
}

export function sanitizeShortText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").slice(0, maxLen);
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = typeof raw === "number" ? Math.round(raw) : Number.NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function parseValidCastleId(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isInteger(raw)) return null;
  if (raw < 1 || raw > 200) return null;
  return raw;
}

function sanitizeIsoDate(raw: unknown): string {
  if (typeof raw === "string" && ISO_DATE_RE.test(raw)) return raw;
  return new Date().toISOString().slice(0, 10);
}

export function sanitizeCheckInRecord(raw: unknown): CheckInRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const castleId = parseValidCastleId(obj.castleId);
  if (castleId === null) return null;

  const stampedAt = sanitizeIsoDate(obj.stampedAt);
  const updatedAt =
    typeof obj.updatedAt === "string" && obj.updatedAt.length <= 40
      ? obj.updatedAt
      : new Date().toISOString();

  const rating = clampInt(obj.rating, 1, 5, 5) as 1 | 2 | 3 | 4 | 5;
  const weather =
    typeof obj.weather === "string" && VALID_WEATHERS.has(obj.weather)
      ? (obj.weather as CheckInRecord["weather"])
      : undefined;

  const photos: CheckInPhoto[] = [];
  if (Array.isArray(obj.photos)) {
    for (const item of obj.photos.slice(0, 6)) {
      if (!item || typeof item !== "object") continue;
      const p = item as Record<string, unknown>;
      const dataUrl = sanitizeImageUrl(p.dataUrl, 900_000);
      if (!dataUrl) continue;
      photos.push({
        id: sanitizeShortText(p.id, 64) || `ph_${photos.length}`,
        dataUrl,
        caption: sanitizeShortText(p.caption, 120) || undefined,
        takenAt: sanitizeIsoDate(p.takenAt),
      });
    }
  }

  const gojoin: GojoinEntry[] = [];
  if (Array.isArray(obj.gojoin)) {
    for (const item of obj.gojoin.slice(0, 4)) {
      if (!item || typeof item !== "object") continue;
      const g = item as Record<string, unknown>;
      const dataUrl = sanitizeImageUrl(g.dataUrl, 700_000);
      if (!dataUrl) continue;
      const edition =
        typeof g.edition === "string" &&
        VALID_GOJOIN_EDITIONS.has(g.edition as GojoinEdition)
          ? (g.edition as GojoinEdition)
          : "standard";
      gojoin.push({
        id: sanitizeShortText(g.id, 64) || `gj_${gojoin.length}`,
        dataUrl,
        edition,
        acquiredAt: sanitizeIsoDate(g.acquiredAt),
        title: sanitizeShortText(g.title, 32) || undefined,
      });
    }
  }

  const fieldTags: FieldTagId[] = [];
  if (Array.isArray(obj.fieldTags)) {
    for (const tag of obj.fieldTags.slice(0, 6)) {
      if (
        typeof tag === "string" &&
        VALID_FIELD_TAGS.has(tag as FieldTagId) &&
        !fieldTags.includes(tag as FieldTagId)
      ) {
        fieldTags.push(tag as FieldTagId);
      }
    }
  }

  const stampPhotoUrl = sanitizeImageUrl(obj.stampPhotoUrl, 700_000);
  const userDistanceM =
    typeof obj.userDistanceM === "number" &&
    Number.isFinite(obj.userDistanceM) &&
    obj.userDistanceM >= 0
      ? Math.min(20_000_000, Math.round(obj.userDistanceM))
      : undefined;

  return {
    castleId,
    stampedAt,
    updatedAt,
    stampSpotName: sanitizeShortText(obj.stampSpotName, 120) || undefined,
    stampPhotoUrl,
    gojoin: gojoin.length > 0 ? gojoin : undefined,
    fieldTags: fieldTags.length > 0 ? fieldTags : undefined,
    rating,
    weather,
    note: sanitizeShortText(obj.note, 2000),
    photos,
    verifiedByGps: Boolean(obj.verifiedByGps),
    userDistanceM,
  };
}

export function sanitizeWishlistItem(raw: unknown): WishlistItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const castleId = parseValidCastleId(obj.castleId);
  if (castleId === null) return null;
  return {
    castleId,
    addedAt: sanitizeIsoDate(obj.addedAt),
    plannedNote: sanitizeShortText(obj.plannedNote, 200) || undefined,
  };
}

export function sanitizePublicProfile(raw: unknown): PublicProfile | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const uid = sanitizeShortText(obj.uid, 128);
  if (!uid) return null;

  const recentCastleIds = Array.isArray(obj.recentCastleIds)
    ? obj.recentCastleIds
        .slice(0, 6)
        .map((n) => parseValidCastleId(n))
        .filter((n): n is number => n !== null)
    : [];

  return {
    uid,
    displayName: sanitizeShortText(obj.displayName, 40) || "Traveler",
    photoURL: sanitizeImageUrl(obj.photoURL, 0), // HTTPS avatars only
    totalCastles: clampInt(obj.totalCastles, 0, 200, 0),
    count100: clampInt(obj.count100, 0, 100, 0),
    countZoku: clampInt(obj.countZoku, 0, 100, 0),
    existing12: clampInt(obj.existing12, 0, 12, 0),
    national5: clampInt(obj.national5, 0, 5, 0),
    prefecturesCount: clampInt(obj.prefecturesCount, 0, 47, 0),
    recentCastleIds,
    updatedAt: sanitizeShortText(obj.updatedAt, 40),
  };
}

export function sanitizePublicCheckIn(
  raw: unknown,
  fallbackId: string
): PublicCheckIn | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const uid = sanitizeShortText(obj.uid, 128);
  const castleId = parseValidCastleId(obj.castleId);
  if (!uid || castleId === null) return null;

  const likes: Record<string, boolean> = Object.create(null);
  if (obj.likes && typeof obj.likes === "object" && !Array.isArray(obj.likes)) {
    for (const [k, v] of Object.entries(obj.likes as Record<string, unknown>)) {
      if (v === true && k !== "__proto__" && k !== "constructor" && k !== "prototype") {
        likes[k] = true;
      }
    }
  }

  const fieldTags: FieldTagId[] = [];
  if (Array.isArray(obj.fieldTags)) {
    for (const tag of obj.fieldTags.slice(0, 6)) {
      if (
        typeof tag === "string" &&
        VALID_FIELD_TAGS.has(tag as FieldTagId) &&
        !fieldTags.includes(tag as FieldTagId)
      ) {
        fieldTags.push(tag as FieldTagId);
      }
    }
  }

  const weather =
    typeof obj.weather === "string" && VALID_WEATHERS.has(obj.weather)
      ? (obj.weather as CheckInRecord["weather"])
      : undefined;

  const photos: string[] = [];
  if (Array.isArray(obj.photos)) {
    for (const rawImg of obj.photos.slice(0, MAX_TRAVEL_PHOTOS)) {
      const clean = sanitizeImageUrl(rawImg, 220_000);
      if (clean) photos.push(clean);
    }
  }
  const stampPhoto = sanitizeImageUrl(obj.stampPhoto, 160_000);

  return {
    id: sanitizeShortText(obj.id, 160) || fallbackId,
    uid,
    authorName: sanitizeShortText(obj.authorName, 40) || "Traveler",
    authorPhoto: sanitizeImageUrl(obj.authorPhoto, 0), // HTTPS avatars only
    castleId,
    stampedAt: sanitizeIsoDate(obj.stampedAt),
    updatedAt: sanitizeShortText(obj.updatedAt, 40),
    weather,
    rating: clampInt(obj.rating, 1, 5, 5) as 1 | 2 | 3 | 4 | 5,
    note: sanitizeShortText(obj.note, 2000),
    coverPhoto: sanitizeImageUrl(obj.coverPhoto, 260_000),
    photos: photos.length > 0 ? photos : undefined,
    stampPhoto,
    verifiedByGps: Boolean(obj.verifiedByGps),
    fieldTags: fieldTags.length > 0 ? fieldTags : undefined,
    likes,
  };
}

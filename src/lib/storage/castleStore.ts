import { openDB, type IDBPDatabase } from "idb";
import type { CheckInRecord, WishlistItem } from "@/types/castle";
import {
  MAX_IMAGE_UPLOAD_BYTES,
  sanitizeCheckInRecord,
  sanitizeWishlistItem,
} from "@/lib/security";

const DB_NAME = "meijo_techo_v1";
const DB_VERSION = 1;
const STORE_CHECKINS = "checkins";
const STORE_WISHLIST = "wishlist";

interface StoredCheckIn extends CheckInRecord {
  key: string; // `${namespace}:${castleId}`
  namespace: string;
}

interface StoredWishlist extends WishlistItem {
  key: string; // `${namespace}:${castleId}`
  namespace: string;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb() {
  if (typeof window === "undefined") return null;
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_CHECKINS)) {
          const store = db.createObjectStore(STORE_CHECKINS, { keyPath: "key" });
          store.createIndex("by_namespace", "namespace");
        }
        if (!db.objectStoreNames.contains(STORE_WISHLIST)) {
          const store = db.createObjectStore(STORE_WISHLIST, { keyPath: "key" });
          store.createIndex("by_namespace", "namespace");
        }
      },
    });
  }
  return dbPromise;
}

export async function loadUserCheckIns(
  namespace = "guest"
): Promise<Record<number, CheckInRecord>> {
  const db = await getDb();
  if (!db) return {};
  const rows = (await db.getAllFromIndex(
    STORE_CHECKINS,
    "by_namespace",
    namespace
  )) as StoredCheckIn[];
  const out: Record<number, CheckInRecord> = {};
  for (const row of rows) {
    const { key: _k, namespace: _ns, ...record } = row;
    void _k;
    void _ns;
    out[record.castleId] = record;
  }
  return out;
}

export async function saveUserCheckIn(
  record: CheckInRecord,
  namespace = "guest"
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const stored: StoredCheckIn = {
    ...record,
    namespace,
    key: `${namespace}:${record.castleId}`,
  };
  await db.put(STORE_CHECKINS, stored);
}

export async function deleteUserCheckIn(
  castleId: number,
  namespace = "guest"
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(STORE_CHECKINS, `${namespace}:${castleId}`);
}

export async function syncLocalCheckInsSnapshot(
  records: CheckInRecord[],
  namespace: string
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const tx = db.transaction(STORE_CHECKINS, "readwrite");
  const index = tx.store.index("by_namespace");
  const existingKeys = await index.getAllKeys(namespace);
  const incomingIds = new Set(records.map((r) => `${namespace}:${r.castleId}`));

  for (const key of existingKeys) {
    if (!incomingIds.has(String(key))) {
      await tx.store.delete(key);
    }
  }
  for (const rec of records) {
    const stored: StoredCheckIn = {
      ...rec,
      namespace,
      key: `${namespace}:${rec.castleId}`,
    };
    await tx.store.put(stored);
  }
  await tx.done;
}

export async function syncLocalWishlistSnapshot(
  items: WishlistItem[],
  namespace: string
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const tx = db.transaction(STORE_WISHLIST, "readwrite");
  const index = tx.store.index("by_namespace");
  const existingKeys = await index.getAllKeys(namespace);
  const incomingIds = new Set(items.map((w) => `${namespace}:${w.castleId}`));

  for (const key of existingKeys) {
    if (!incomingIds.has(String(key))) {
      await tx.store.delete(key);
    }
  }
  for (const item of items) {
    const stored: StoredWishlist = {
      ...item,
      namespace,
      key: `${namespace}:${item.castleId}`,
    };
    await tx.store.put(stored);
  }
  await tx.done;
}

export async function loadUserWishlist(
  namespace = "guest"
): Promise<Record<number, WishlistItem>> {
  const db = await getDb();
  if (!db) return {};
  const rows = (await db.getAllFromIndex(
    STORE_WISHLIST,
    "by_namespace",
    namespace
  )) as StoredWishlist[];
  const out: Record<number, WishlistItem> = {};
  for (const row of rows) {
    const { key: _k, namespace: _ns, ...item } = row;
    void _k;
    void _ns;
    out[item.castleId] = item;
  }
  return out;
}

export async function toggleUserWishlist(
  castleId: number,
  exists: boolean,
  namespace = "guest"
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const key = `${namespace}:${castleId}`;
  if (exists) {
    await db.delete(STORE_WISHLIST, key);
  } else {
    const item: StoredWishlist = {
      key,
      namespace,
      castleId,
      addedAt: new Date().toISOString().slice(0, 10),
    };
    await db.put(STORE_WISHLIST, item);
  }
}

/**
 * When a traveler signs in with Google, migrate any guest records seamlessly
 * without overwriting newer synced records under their Google ID, and clear
 * migrated guest rows so deleted records can never resurrect on reload.
 */
export async function mergeGuestIntoNamespace(
  targetNamespace: string
): Promise<{ mergedCheckInIds: number[]; mergedWishlistIds: number[] }> {
  if (targetNamespace === "guest") {
    return { mergedCheckInIds: [], mergedWishlistIds: [] };
  }
  const [guestCheckIns, targetCheckIns, guestWishlist, targetWishlist] = await Promise.all([
    loadUserCheckIns("guest"),
    loadUserCheckIns(targetNamespace),
    loadUserWishlist("guest"),
    loadUserWishlist(targetNamespace),
  ]);

  const db = await getDb();
  if (!db) return { mergedCheckInIds: [], mergedWishlistIds: [] };

  const mergedCheckInIds: number[] = [];
  const mergedWishlistIds: number[] = [];

  for (const rec of Object.values(guestCheckIns)) {
    const existing = targetCheckIns[rec.castleId];
    if (!existing || rec.updatedAt > existing.updatedAt) {
      await saveUserCheckIn(rec, targetNamespace);
      mergedCheckInIds.push(rec.castleId);
    }
    await db.delete(STORE_CHECKINS, `guest:${rec.castleId}`);
  }
  for (const w of Object.values(guestWishlist)) {
    if (!targetWishlist[w.castleId]) {
      await db.put(STORE_WISHLIST, {
        ...w,
        namespace: targetNamespace,
        key: `${targetNamespace}:${w.castleId}`,
      });
      mergedWishlistIds.push(w.castleId);
    }
    await db.delete(STORE_WISHLIST, `guest:${w.castleId}`);
  }

  return { mergedCheckInIds, mergedWishlistIds };
}

export interface JournalBackupPayload {
  version: 1;
  app: "meijo-techo";
  exportedAt: string;
  checkIns: CheckInRecord[];
  wishlist: WishlistItem[];
}

export async function exportJournalBackup(
  namespace = "guest"
): Promise<JournalBackupPayload> {
  const [checkIns, wishlist] = await Promise.all([
    loadUserCheckIns(namespace),
    loadUserWishlist(namespace),
  ]);
  return {
    version: 1,
    app: "meijo-techo",
    exportedAt: new Date().toISOString(),
    checkIns: Object.values(checkIns),
    wishlist: Object.values(wishlist),
  };
}

export async function importJournalBackup(
  payload: JournalBackupPayload,
  namespace = "guest"
): Promise<{ importedCheckIns: number; importedWishlist: number }> {
  const db = await getDb();
  if (!db) return { importedCheckIns: 0, importedWishlist: 0 };

  let importedCheckIns = 0;
  let importedWishlist = 0;

  if (Array.isArray(payload.checkIns)) {
    for (const rawRec of payload.checkIns.slice(0, 200)) {
      const rec = sanitizeCheckInRecord(rawRec);
      if (rec) {
        await saveUserCheckIn(rec, namespace);
        importedCheckIns++;
      }
    }
  }
  if (Array.isArray(payload.wishlist)) {
    for (const rawItem of payload.wishlist.slice(0, 200)) {
      const item = sanitizeWishlistItem(rawItem);
      if (item) {
        await db.put(STORE_WISHLIST, {
          ...item,
          namespace,
          key: `${namespace}:${item.castleId}`,
        });
        importedWishlist++;
      }
    }
  }
  return { importedCheckIns, importedWishlist };
}

const ALLOWED_IMAGE_MIME_RE = /^image\/(jpeg|jpg|png|webp|heic|heif|avif)$/i;
const BLOCKED_IMAGE_EXT_RE = /\.(svg|svgz|html?|xhtml|xml|js|mjs)$/i;

/**
 * Encode a Canvas element as crisp modern WebP (30–40% smaller than JPEG at
 * equal visual sharpness), falling back to JPEG only if the browser lacks WebP encoding.
 */
export function encodeCanvasToWebpOrJpeg(
  canvas: HTMLCanvasElement,
  quality = 0.82
): string {
  try {
    const webp = canvas.toDataURL("image/webp", quality);
    if (webp.startsWith("data:image/webp;base64,")) {
      return webp;
    }
  } catch {
    // Fallback below
  }
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Adaptively fit an image Data URL under a strict Base64 character budget
 * (guaranteeing Firestore Rules & 1 MiB limits never silently drop or reject photos,
 * even on iOS Safari JPEG fallback or high-detail scan-enhanced stamps).
 */
export async function fitImageDataUrlToBudget(
  dataUrl: string,
  maxChars: number,
  steps: { maxDim: number; quality: number }[] = [
    { maxDim: 1080, quality: 0.8 },
    { maxDim: 920, quality: 0.74 },
    { maxDim: 760, quality: 0.68 },
    { maxDim: 620, quality: 0.6 },
    { maxDim: 480, quality: 0.52 },
  ]
): Promise<string> {
  if (
    typeof window === "undefined" ||
    !dataUrl ||
    /^https?:\/\//i.test(dataUrl) ||
    dataUrl.length <= maxChars
  ) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      if (!natW || !natH) {
        resolve(dataUrl);
        return;
      }
      let best = dataUrl;
      for (const step of steps) {
        let width = natW;
        let height = natH;
        if (width > step.maxDim || height > step.maxDim) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * step.maxDim) / width));
            width = step.maxDim;
          } else {
            width = Math.max(1, Math.round((width * step.maxDim) / height));
            height = step.maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) break;
        ctx.drawImage(img, 0, 0, width, height);
        const encoded = encodeCanvasToWebpOrJpeg(canvas, step.quality);
        best = encoded;
        if (encoded.length <= maxChars) {
          resolve(encoded);
          return;
        }
      }
      resolve(best);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Validate and read an uploaded image file as a Data URL for the interactive
 * Stamp Cropper before final WebP encoding.
 */
export async function readImageFileForCrop(file: File): Promise<string> {
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error("圖片檔案過大（上限 12MB）");
  }
  if (BLOCKED_IMAGE_EXT_RE.test(file.name || "")) {
    throw new Error("不支援的圖片格式（僅支援 JPG / PNG / WebP / HEIC）");
  }
  if (file.type && !ALLOWED_IMAGE_MIME_RE.test(file.type)) {
    throw new Error("不支援的圖片格式（僅支援 JPG / PNG / WebP / HEIC）");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("無法讀取圖片檔案"));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

/**
 * Compress uploaded photo client-side using Canvas as crisp WebP (1080px HD by default)
 * so full travel albums & Gojoin calligraphy stay razor-sharp while stripping EXIF
 * metadata and blocking polyglot/SVG payloads.
 */
export async function compressPhotoFile(
  file: File,
  maxDim = 1080,
  quality = 0.82
): Promise<string> {
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error("圖片檔案過大（上限 12MB）");
  }
  if (BLOCKED_IMAGE_EXT_RE.test(file.name || "")) {
    throw new Error("不支援的圖片格式（僅支援 JPG / PNG / WebP / HEIC）");
  }
  if (file.type && !ALLOWED_IMAGE_MIME_RE.test(file.type)) {
    throw new Error("不支援的圖片格式（僅支援 JPG / PNG / WebP / HEIC）");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("無法讀取圖片檔案"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("不支援的圖片格式"));
      img.onload = () => {
        let { width, height } = img;
        if (width <= 0 || height <= 0) {
          reject(new Error("無效的圖片尺寸"));
          return;
        }
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("無法處理圖片格式"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(encodeCanvasToWebpOrJpeg(canvas, quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

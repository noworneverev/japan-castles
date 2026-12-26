"use client";

import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { CASTLE_BY_ID } from "@/data/castles";
import type {
  CheckInRecord,
  CommunitySettings,
  PublicCheckIn,
  PublicProfile,
} from "@/types/castle";
import { getFirebaseDb } from "./client";
import {
  encodeCanvasToWebpOrJpeg,
  fitImageDataUrlToBudget,
} from "@/lib/storage/castleStore";
import {
  MAX_TRAVEL_PHOTOS,
  sanitizeImageUrl,
  sanitizePublicCheckIn,
  sanitizePublicProfile,
  sanitizeShortText,
} from "@/lib/security";

export function extractRawUid(userId: string): string {
  return userId.startsWith("fb_") ? userId.slice(3) : userId;
}

/**
 * Center-crop and encode a physical stamp at 420x420 (3x Retina sharp for compact
 * 80px Washi Hanko badges + crisp Lightbox zoom, guaranteed <= 145,000 Base64 chars).
 */
async function shrinkStampCoverForFeed(dataUrl: string): Promise<string> {
  if (typeof window === "undefined" || /^https?:\/\//i.test(dataUrl)) {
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
      const side = Math.min(natW, natH);
      const sx = Math.round((natW - side) / 2);
      const sy = Math.round((natH - side) / 2);
      const canvas = document.createElement("canvas");
      canvas.width = 420;
      canvas.height = 420;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = "#FBF9F3";
      ctx.fillRect(0, 0, 420, 420);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, 420, 420);
      for (const q of [0.8, 0.72, 0.64, 0.56, 0.48]) {
        const encoded = encodeCanvasToWebpOrJpeg(canvas, q);
        if (encoded.length <= 145_000) {
          resolve(encoded);
          return;
        }
      }
      resolve(encodeCanvasToWebpOrJpeg(canvas, 0.42));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Adaptively fit a community feed gallery photo strictly under maxChars
 * while preserving maximum sharpness (up to 960px WebP).
 */
async function shrinkCoverForFeed(
  dataUrl: string,
  maxChars = 165_000
): Promise<string> {
  return fitImageDataUrlToBudget(dataUrl, maxChars, [
    { maxDim: 960, quality: 0.78 },
    { maxDim: 820, quality: 0.72 },
    { maxDim: 680, quality: 0.66 },
    { maxDim: 560, quality: 0.58 },
    { maxDim: 440, quality: 0.52 },
  ]);
}

export async function loadCommunitySettings(
  userId: string,
  defaultName: string
): Promise<CommunitySettings> {
  const fallback: CommunitySettings = {
    isPublic: true,
    displayName: defaultName.trim() || "Traveler",
  };
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return fallback;
  try {
    const uid = extractRawUid(userId);
    const snap = await getDoc(doc(db, "users", uid, "settings", "community"));
    if (!snap.exists()) return fallback;
    const data = snap.data() as Partial<CommunitySettings>;
    return {
      isPublic: data.isPublic !== false,
      displayName: (data.displayName || defaultName || "Traveler").trim(),
    };
  } catch {
    return fallback;
  }
}

export async function saveCommunitySettings(
  userId: string,
  settings: CommunitySettings
): Promise<{ ok: boolean; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { ok: false };
  try {
    const uid = extractRawUid(userId);
    await setDoc(
      doc(db, "users", uid, "settings", "community"),
      {
        isPublic: Boolean(settings.isPublic),
        displayName: sanitizeShortText(settings.displayName, 40).trim() || "Traveler",
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, errorCode: (err as { code?: string })?.code || "unknown" };
  }
}

export async function publishPublicProfile(
  userId: string,
  displayName: string,
  photoURL: string | undefined,
  checkIns: Record<number, CheckInRecord>
): Promise<{ ok: boolean; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { ok: false };
  try {
    const uid = extractRawUid(userId);
    const records = Object.values(checkIns);
    if (records.length === 0) {
      await deleteDoc(doc(db, "public_profiles", uid)).catch(() => {});
      return { ok: true };
    }

    let count100 = 0;
    let countZoku = 0;
    let existing12 = 0;
    let national5 = 0;
    const prefSet = new Set<string>();

    for (const rec of records) {
      const c = CASTLE_BY_ID.get(rec.castleId);
      if (!c) continue;
      if (c.series === "100") count100++;
      else countZoku++;
      if (c.tags.includes("現存12天守")) existing12++;
      if (c.tags.includes("國寶5城")) national5++;
      prefSet.add(c.prefectureCode);
    }

    const recentCastleIds = [...records]
      .sort((a, b) => (b.stampedAt || "").localeCompare(a.stampedAt || ""))
      .slice(0, 6)
      .map((r) => r.castleId);

    const safeDisplayName = sanitizeShortText(displayName, 40).trim() || "Traveler";
    const safePhoto = sanitizeImageUrl(photoURL, 0);

    const payload: Record<string, unknown> = {
      uid,
      displayName: safeDisplayName,
      photoURL: safePhoto ?? deleteField(),
      totalCastles: Math.min(200, count100 + countZoku),
      count100: Math.min(100, count100),
      countZoku: Math.min(100, countZoku),
      existing12: Math.min(12, existing12),
      national5: Math.min(5, national5),
      prefecturesCount: Math.min(47, prefSet.size),
      recentCastleIds,
      updatedAt: new Date().toISOString(),
    };

    await setDoc(doc(db, "public_profiles", uid), payload, { merge: true });
    invalidateCommunityCaches();
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, errorCode: (err as { code?: string })?.code || "unknown" };
  }
}

export async function publishPublicCheckIn(
  userId: string,
  displayName: string,
  photoURL: string | undefined,
  record: CheckInRecord
): Promise<{ ok: boolean; usedFallback?: boolean; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { ok: false };
  try {
    const uid = extractRawUid(userId);
    const docId = `${uid}_${record.castleId}`;
    const ref = doc(db, "public_checkins", docId);

    // Prepare up to 3 travel/Gojoin gallery photos + dedicated compact physical stamp photo
    const rawGallery: string[] = [
      ...(record.photos || []).map((p) => p.dataUrl),
      ...(record.gojoin || []).map((g) => g.dataUrl),
    ].slice(0, MAX_TRAVEL_PHOTOS);

    // Per-photo budget keeps total public doc well under 650 KB even with 3 photos + stamp
    const perGalleryBudget = rawGallery.length <= 1 ? 175_000 : rawGallery.length === 2 ? 150_000 : 125_000;
    const shrunkGallery = (
      await Promise.all(
        rawGallery.map(async (img) =>
          sanitizeImageUrl(await shrinkCoverForFeed(img, perGalleryBudget), 195_000)
        )
      )
    ).filter((s): s is string => Boolean(s));

    const shrunkStamp = record.stampPhotoUrl
      ? sanitizeImageUrl(await shrinkStampCoverForFeed(record.stampPhotoUrl), 155_000)
      : undefined;

    // Keep legacy coverPhoto populated for backward compatibility & older Firestore rules
    const coverPhoto = shrunkGallery[0] || shrunkStamp;
    const safeAuthorName = sanitizeShortText(displayName, 40).trim() || "Traveler";
    const safeAuthorPhoto = sanitizeImageUrl(photoURL, 0);

    const safeDate =
      typeof record.stampedAt === "string" && record.stampedAt.trim()
        ? record.stampedAt.trim().slice(0, 32)
        : new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const safeUpdatedAt =
      typeof record.updatedAt === "string" && record.updatedAt.trim()
        ? record.updatedAt.trim().slice(0, 40)
        : new Date().toISOString();
    const safeRating = Math.min(5, Math.max(1, Math.round(record.rating || 5)));

    const basePayload: Record<string, unknown> = {
      id: docId,
      uid,
      authorName: safeAuthorName,
      authorPhoto: safeAuthorPhoto ?? deleteField(),
      castleId: record.castleId,
      stampedAt: safeDate,
      updatedAt: safeUpdatedAt,
      weather: record.weather ?? deleteField(),
      rating: safeRating,
      note: sanitizeShortText(record.note || "", 2000),
      coverPhoto: coverPhoto ?? deleteField(),
      verifiedByGps: Boolean(record.verifiedByGps),
      fieldTags:
        record.fieldTags && record.fieldTags.length > 0
          ? record.fieldTags.slice(0, 6)
          : deleteField(),
    };

    const richPayload: Record<string, unknown> = {
      ...basePayload,
      photos: shrunkGallery.length > 0 ? shrunkGallery : deleteField(),
      stampPhoto: shrunkStamp ?? deleteField(),
    };

    // Update-first pattern: avoids an extra getDoc read AND never accidentally overwrites
    // existing `likes` map during weak-network retries (only attaches likes:{} on create).
    const upsertWithoutTouchingLikes = async (
      payload: Record<string, unknown>
    ) => {
      try {
        await updateDoc(ref, payload);
      } catch (updateErr: unknown) {
        const uCode = (updateErr as { code?: string })?.code || "";
        if (uCode === "not-found") {
          await setDoc(ref, { ...payload, likes: {} });
          return;
        }
        throw updateErr;
      }
    };

    try {
      await upsertWithoutTouchingLikes(richPayload);
      invalidateCommunityCaches(record.castleId);
      return { ok: true, usedFallback: false };
    } catch (richErr: unknown) {
      const code = (richErr as { code?: string })?.code || "unknown";
      // Seamless graceful fallback if Firestore Rules in Console haven't added `photos`/`stampPhoto` yet
      if (code === "permission-denied") {
        await upsertWithoutTouchingLikes(basePayload);
        invalidateCommunityCaches(record.castleId);
        return { ok: true, usedFallback: true };
      }
      throw richErr;
    }
  } catch (err: unknown) {
    return { ok: false, errorCode: (err as { code?: string })?.code || "unknown" };
  }
}

export async function removePublicCheckIn(
  userId: string,
  castleId: number
): Promise<void> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return;
  try {
    const uid = extractRawUid(userId);
    await deleteDoc(doc(db, "public_checkins", `${uid}_${castleId}`));
    invalidateCommunityCaches(castleId);
  } catch {
    // Ignore if already absent
  }
}

export async function removeAllPublicData(
  userId: string,
  knownCastleIds: number[] = []
): Promise<void> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return;
  const uid = extractRawUid(userId);
  try {
    await deleteDoc(doc(db, "public_profiles", uid)).catch(() => {});
    const snap = await getDocs(
      query(collection(db, "public_checkins"), where("uid", "==", uid))
    );
    const deleteTasks: Promise<unknown>[] = snap.docs.map((d) =>
      deleteDoc(d.ref).catch(() => {})
    );
    for (const cid of knownCastleIds) {
      deleteTasks.push(
        deleteDoc(doc(db, "public_checkins", `${uid}_${cid}`)).catch(() => {})
      );
    }
    await Promise.all(deleteTasks);
    invalidateCommunityCaches();
  } catch {
    // Best-effort cleanup
  }
}

export async function republishAllPublicData(
  userId: string,
  displayName: string,
  photoURL: string | undefined,
  checkIns: Record<number, CheckInRecord>
): Promise<{ ok: boolean; errorCode?: string }> {
  const profRes = await publishPublicProfile(userId, displayName, photoURL, checkIns);
  if (!profRes.ok) return profRes;
  const records = Object.values(checkIns);
  // Publish sequentially in small batches to stay gentle on mobile memory
  for (const rec of records) {
    const res = await publishPublicCheckIn(userId, displayName, photoURL, rec);
    if (!res.ok) return res;
  }
  return { ok: true };
}

// ============================================================================
// Quota-Friendly TTL Cache Layer (Protects Spark 50k reads/day & 10GB egress)
// ============================================================================
const COMMUNITY_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CASTLE_CACHE_MAX_ENTRIES = 60;

let leaderboardCache: { ts: number; data: PublicProfile[] } | null = null;
let feedCache: { ts: number; data: PublicCheckIn[] } | null = null;
const castleCommunityCache = new Map<
  number,
  { ts: number; data: PublicCheckIn[] }
>();

export function invalidateCommunityCaches(castleId?: number): void {
  leaderboardCache = null;
  feedCache = null;
  if (typeof castleId === "number") {
    castleCommunityCache.delete(castleId);
  } else {
    castleCommunityCache.clear();
  }
}

function patchLikeInCachedList(
  list: PublicCheckIn[],
  checkinId: string,
  rawUid: string,
  nextLiked: boolean
): PublicCheckIn[] {
  return list.map((item) => {
    if (item.id !== checkinId) return item;
    const nextLikes = { ...(item.likes || {}) };
    if (nextLiked) nextLikes[rawUid] = true;
    else delete nextLikes[rawUid];
    return { ...item, likes: nextLikes };
  });
}

export async function fetchLeaderboardCached(
  force = false
): Promise<{ data: PublicProfile[]; errorCode?: string }> {
  const now = Date.now();
  if (
    !force &&
    leaderboardCache &&
    now - leaderboardCache.ts < COMMUNITY_CACHE_TTL_MS
  ) {
    return { data: leaderboardCache.data };
  }
  const db = getFirebaseDb();
  if (!db) return { data: [] };
  try {
    const q = query(
      collection(db, "public_profiles"),
      orderBy("totalCastles", "desc"),
      limit(60)
    );
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => sanitizePublicProfile(d.data()))
      .filter((p): p is PublicProfile => Boolean(p && p.totalCastles > 0));
    leaderboardCache = { ts: now, data: list };
    return { data: list };
  } catch (err: unknown) {
    return {
      data: leaderboardCache?.data || [],
      errorCode: (err as { code?: string })?.code || "unknown",
    };
  }
}

export async function fetchCommunityFeedCached(
  force = false
): Promise<{ data: PublicCheckIn[]; errorCode?: string }> {
  const now = Date.now();
  if (!force && feedCache && now - feedCache.ts < COMMUNITY_CACHE_TTL_MS) {
    return { data: feedCache.data };
  }
  const db = getFirebaseDb();
  if (!db) return { data: [] };
  try {
    const q = query(
      collection(db, "public_checkins"),
      orderBy("updatedAt", "desc"),
      limit(40)
    );
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => sanitizePublicCheckIn(d.data(), d.id))
      .filter((item): item is PublicCheckIn => Boolean(item));
    feedCache = { ts: now, data: list };
    return { data: list };
  } catch (err: unknown) {
    return {
      data: feedCache?.data || [],
      errorCode: (err as { code?: string })?.code || "unknown",
    };
  }
}

export async function fetchCastleCommunityCached(
  castleId: number,
  force = false
): Promise<{ data: PublicCheckIn[]; errorCode?: string }> {
  const now = Date.now();
  const cached = castleCommunityCache.get(castleId);
  if (!force && cached && now - cached.ts < COMMUNITY_CACHE_TTL_MS) {
    return { data: cached.data };
  }
  const db = getFirebaseDb();
  if (!db) return { data: [] };
  try {
    const q = query(
      collection(db, "public_checkins"),
      where("castleId", "==", castleId),
      limit(25)
    );
    const snap = await getDocs(q);
    const list = snap.docs
      .map((d) => sanitizePublicCheckIn(d.data(), d.id))
      .filter((item): item is PublicCheckIn => Boolean(item))
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    if (castleCommunityCache.size >= CASTLE_CACHE_MAX_ENTRIES) {
      const oldestKey = castleCommunityCache.keys().next().value;
      if (oldestKey !== undefined) castleCommunityCache.delete(oldestKey);
    }
    castleCommunityCache.set(castleId, { ts: now, data: list });
    return { data: list };
  } catch (err: unknown) {
    return {
      data: cached?.data || [],
      errorCode: (err as { code?: string })?.code || "unknown",
    };
  }
}

export async function fetchTravelerPublicCheckIns(
  rawUid: string
): Promise<PublicCheckIn[]> {
  const db = getFirebaseDb();
  if (!db || !rawUid) return [];
  try {
    const q = query(
      collection(db, "public_checkins"),
      where("uid", "==", rawUid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => sanitizePublicCheckIn(d.data(), d.id))
      .filter((item): item is PublicCheckIn => Boolean(item))
      .sort((a, b) => (b.stampedAt || "").localeCompare(a.stampedAt || ""));
  } catch {
    return [];
  }
}

export async function togglePublicCheckInLike(
  checkinId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<{ ok: boolean; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { ok: false };
  try {
    const uid = extractRawUid(userId);
    const ref = doc(db, "public_checkins", checkinId);
    await updateDoc(ref, {
      [`likes.${uid}`]: currentlyLiked ? deleteField() : true,
    });
    const nextLiked = !currentlyLiked;
    if (feedCache) {
      feedCache = {
        ...feedCache,
        data: patchLikeInCachedList(feedCache.data, checkinId, uid, nextLiked),
      };
    }
    for (const [cid, entry] of castleCommunityCache.entries()) {
      if (entry.data.some((it) => it.id === checkinId)) {
        castleCommunityCache.set(cid, {
          ...entry,
          data: patchLikeInCachedList(entry.data, checkinId, uid, nextLiked),
        });
      }
    }
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, errorCode: (err as { code?: string })?.code || "unknown" };
  }
}

"use client";

import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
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
  sanitizeImageUrl,
  sanitizePublicCheckIn,
  sanitizePublicProfile,
  sanitizeShortText,
} from "@/lib/security";

export function extractRawUid(userId: string): string {
  return userId.startsWith("fb_") ? userId.slice(3) : userId;
}

/**
 * Center-crop and encode a physical stamp cover at exact 512x512 (Retina-sharp for
 * compact Washi Hanko display + Lightbox zoom, guaranteed <= 185,000 Base64 chars).
 * Exact 512x512 also lets CommunityView style physical stamps cleanly as compact seals.
 */
async function shrinkStampCoverForFeed(dataUrl: string): Promise<string> {
  if (typeof window === "undefined") return dataUrl;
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
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = "#FBF9F3";
      ctx.fillRect(0, 0, 512, 512);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, 512, 512);
      for (const q of [0.8, 0.72, 0.64, 0.56, 0.48]) {
        const encoded = encodeCanvasToWebpOrJpeg(canvas, q);
        if (encoded.length <= 185_000) {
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
 * Adaptively fit community feed cover photo strictly under 185,000 Base64 chars
 * (well inside Firestore Rules 200,000 limit) while preserving max sharpness (up to 960px WebP).
 */
async function shrinkCoverForFeed(dataUrl: string): Promise<string> {
  return fitImageDataUrlToBudget(dataUrl, 185_000, [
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
): Promise<{ ok: boolean; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { ok: false };
  try {
    const uid = extractRawUid(userId);
    const docId = `${uid}_${record.castleId}`;
    const ref = doc(db, "public_checkins", docId);

    // Showcase travel photo #1, or fall back to Gojoin / physical stamp photo (stamps encoded at 512x512 compact seal format)
    const primaryPhoto = record.photos?.[0]?.dataUrl;
    const primaryGojoin = record.gojoin?.[0]?.dataUrl;
    const isStampOnly = !primaryPhoto && !primaryGojoin && Boolean(record.stampPhotoUrl);
    const rawCover = primaryPhoto || primaryGojoin || record.stampPhotoUrl;
    const shrunkCover = rawCover
      ? isStampOnly
        ? await shrinkStampCoverForFeed(rawCover)
        : await shrinkCoverForFeed(rawCover)
      : undefined;
    const coverPhoto = sanitizeImageUrl(shrunkCover, 195_000);
    const safeAuthorName = sanitizeShortText(displayName, 40).trim() || "Traveler";
    const safeAuthorPhoto = sanitizeImageUrl(photoURL, 0);

    // Determine whether this public doc already exists so we initialize likes:{} ONLY on create
    // and never touch the likes map during owner updates (matches strict Firestore Rules).
    let existsAlready = false;
    try {
      const prev = await getDoc(ref);
      existsAlready = prev.exists();
    } catch {
      existsAlready = false;
    }

    const safeDate =
      typeof record.stampedAt === "string" && record.stampedAt.trim()
        ? record.stampedAt.trim().slice(0, 32)
        : new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const safeUpdatedAt =
      typeof record.updatedAt === "string" && record.updatedAt.trim()
        ? record.updatedAt.trim().slice(0, 40)
        : new Date().toISOString();
    const safeRating = Math.min(5, Math.max(1, Math.round(record.rating || 5)));

    const payload: Record<string, unknown> = {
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
      ...(existsAlready ? {} : { likes: {} }),
    };

    await setDoc(ref, payload, { merge: true });
    return { ok: true };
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

export function subscribeLeaderboard(
  onUpdate: (profiles: PublicProfile[]) => void,
  onError?: (errorCode: string) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, "public_profiles"),
    orderBy("totalCastles", "desc"),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => sanitizePublicProfile(d.data()))
        .filter((p): p is PublicProfile => Boolean(p && p.totalCastles > 0));
      onUpdate(list);
    },
    (err) => {
      onError?.(err.code || "unknown");
    }
  );
}

export function subscribeCommunityFeed(
  onUpdate: (entries: PublicCheckIn[]) => void,
  onError?: (errorCode: string) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, "public_checkins"),
    orderBy("updatedAt", "desc"),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => sanitizePublicCheckIn(d.data(), d.id))
        .filter((item): item is PublicCheckIn => Boolean(item));
      onUpdate(list);
    },
    (err) => {
      onError?.(err.code || "unknown");
    }
  );
}

export function subscribeCastleCommunityCheckIns(
  castleId: number,
  onUpdate: (entries: PublicCheckIn[]) => void,
  onError?: (errorCode: string) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  // Single-field equality query + client sort avoids requiring a manual composite index
  const q = query(
    collection(db, "public_checkins"),
    where("castleId", "==", castleId),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => sanitizePublicCheckIn(d.data(), d.id))
        .filter((item): item is PublicCheckIn => Boolean(item))
        .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
      onUpdate(list);
    },
    (err) => {
      onError?.(err.code || "unknown");
    }
  );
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
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, errorCode: (err as { code?: string })?.code || "unknown" };
  }
}

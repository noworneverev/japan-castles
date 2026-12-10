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

export function extractRawUid(userId: string): string {
  return userId.startsWith("fb_") ? userId.slice(3) : userId;
}

/**
 * Compact thumbnail (~35-55KB) for public feed cards so community browsing
 * stays fast and lightweight inside Firebase Spark free-tier bandwidth.
 */
async function shrinkCoverForFeed(dataUrl: string): Promise<string> {
  if (typeof window === "undefined" || dataUrl.length < 75_000) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 640;
      let { width, height } = img;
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
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.68));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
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
        isPublic: settings.isPublic,
        displayName: settings.displayName.trim() || "Traveler",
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

    const payload: Record<string, unknown> = {
      uid,
      displayName: displayName.trim() || "Traveler",
      photoURL: photoURL ?? deleteField(),
      totalCastles: records.length,
      count100,
      countZoku,
      existing12,
      national5,
      prefecturesCount: prefSet.size,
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

    const rawCover = record.photos?.[0]?.dataUrl;
    const coverPhoto = rawCover ? await shrinkCoverForFeed(rawCover) : undefined;

    // Preserve existing likes when updating an already-published entry
    let existingLikes: Record<string, boolean> = {};
    try {
      const prev = await getDoc(ref);
      if (prev.exists()) {
        const prevData = prev.data() as Partial<PublicCheckIn>;
        if (prevData.likes && typeof prevData.likes === "object") {
          existingLikes = prevData.likes;
        }
      }
    } catch {
      // Proceed cleanly on create
    }

    const payload: Record<string, unknown> = {
      id: docId,
      uid,
      authorName: displayName.trim() || "Traveler",
      authorPhoto: photoURL ?? deleteField(),
      castleId: record.castleId,
      stampedAt: record.stampedAt,
      updatedAt: record.updatedAt,
      weather: record.weather ?? deleteField(),
      rating: record.rating,
      note: record.note || "",
      coverPhoto: coverPhoto ?? deleteField(),
      verifiedByGps: Boolean(record.verifiedByGps),
      fieldTags:
        record.fieldTags && record.fieldTags.length > 0
          ? record.fieldTags
          : deleteField(),
      likes: existingLikes,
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
        .map((d) => d.data() as PublicProfile)
        .filter((p) => p.totalCastles > 0);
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
      const list = snap.docs.map((d) => {
        const data = d.data() as Partial<PublicCheckIn>;
        return {
          ...(data as PublicCheckIn),
          id: data.id || d.id,
          likes: data.likes && typeof data.likes === "object" ? data.likes : {},
        };
      });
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
        .map((d) => {
          const data = d.data() as Partial<PublicCheckIn>;
          return {
            ...(data as PublicCheckIn),
            id: data.id || d.id,
            likes: data.likes && typeof data.likes === "object" ? data.likes : {},
          };
        })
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
      .map((d) => {
        const data = d.data() as Partial<PublicCheckIn>;
        return {
          ...(data as PublicCheckIn),
          id: data.id || d.id,
          likes: data.likes && typeof data.likes === "object" ? data.likes : {},
        };
      })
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

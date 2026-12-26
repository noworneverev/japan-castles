"use client";

import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore";
import type {
  CheckInPhoto,
  CheckInRecord,
  GojoinEntry,
  WishlistItem,
} from "@/types/castle";
import { getFirebaseDb } from "./client";
import { fitImageDataUrlToBudget } from "@/lib/storage/castleStore";
import {
  MAX_GOJOIN_ENTRIES,
  MAX_TRAVEL_PHOTOS,
  sanitizeCheckInRecord,
  sanitizeShortText,
  sanitizeWishlistItem,
} from "@/lib/security";

function extractUid(userId: string): string {
  return userId.startsWith("fb_") ? userId.slice(3) : userId;
}

export async function pushCheckInToFirestore(
  userId: string,
  record: CheckInRecord
): Promise<{ ok: boolean; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { ok: false };
  try {
    const uid = extractUid(userId);
    let syncedPhotos: CheckInPhoto[] = await Promise.all(
      (record.photos || []).slice(0, MAX_TRAVEL_PHOTOS).map(async (p) => {
        const fittedUrl = await fitImageDataUrlToBudget(p.dataUrl, 210_000, [
          { maxDim: 1080, quality: 0.8 },
          { maxDim: 900, quality: 0.74 },
          { maxDim: 740, quality: 0.66 },
          { maxDim: 580, quality: 0.58 },
        ]);
        const cleanCaption = p.caption ? sanitizeShortText(p.caption, 120) : undefined;
        return {
          id: sanitizeShortText(p.id, 64) || `ph_${Date.now()}`,
          dataUrl: fittedUrl,
          takenAt:
            typeof p.takenAt === "string" && p.takenAt.trim()
              ? p.takenAt.trim().slice(0, 32)
              : new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10),
          ...(cleanCaption ? { caption: cleanCaption } : {}),
        };
      })
    );
    let syncedGojoin: GojoinEntry[] = await Promise.all(
      (record.gojoin || []).slice(0, MAX_GOJOIN_ENTRIES).map(async (g) => {
        const fittedUrl = await fitImageDataUrlToBudget(g.dataUrl, 210_000, [
          { maxDim: 1080, quality: 0.82 },
          { maxDim: 900, quality: 0.74 },
          { maxDim: 740, quality: 0.66 },
          { maxDim: 580, quality: 0.58 },
        ]);
        const cleanTitle = g.title ? sanitizeShortText(g.title, 32) : undefined;
        return {
          id: sanitizeShortText(g.id, 64) || `gj_${Date.now()}`,
          dataUrl: fittedUrl,
          edition: g.edition || "standard",
          acquiredAt:
            typeof g.acquiredAt === "string" && g.acquiredAt.trim()
              ? g.acquiredAt.trim().slice(0, 32)
              : new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10),
          ...(cleanTitle ? { title: cleanTitle } : {}),
        };
      })
    );
    // Strictly cap stampPhotoUrl <= 270,000 chars so Firestore Rules (300,000) NEVER reject it
    let syncedStampPhoto = record.stampPhotoUrl
      ? await fitImageDataUrlToBudget(record.stampPhotoUrl, 270_000, [
          { maxDim: 840, quality: 0.8 },
          { maxDim: 720, quality: 0.72 },
          { maxDim: 600, quality: 0.66 },
          { maxDim: 480, quality: 0.58 },
        ])
      : undefined;

    // Hard budget guard: ensure combined images never approach Firestore's 1 MiB doc cap
    const totalImageChars =
      syncedPhotos.reduce((sum, p) => sum + p.dataUrl.length, 0) +
      syncedGojoin.reduce((sum, g) => sum + g.dataUrl.length, 0) +
      (syncedStampPhoto?.length || 0);

    if (totalImageChars > 740_000) {
      const imgCount =
        syncedPhotos.length + syncedGojoin.length + (syncedStampPhoto ? 1 : 0);
      const perImageBudget = Math.max(95_000, Math.floor(700_000 / Math.max(1, imgCount)));
      const compactSteps = [
        { maxDim: 840, quality: 0.72 },
        { maxDim: 680, quality: 0.64 },
        { maxDim: 540, quality: 0.56 },
        { maxDim: 420, quality: 0.5 },
      ];
      syncedPhotos = await Promise.all(
        syncedPhotos.map(async (p) => ({
          ...p,
          dataUrl: await fitImageDataUrlToBudget(p.dataUrl, perImageBudget, compactSteps),
        }))
      );
      syncedGojoin = await Promise.all(
        syncedGojoin.map(async (g) => ({
          ...g,
          dataUrl: await fitImageDataUrlToBudget(g.dataUrl, perImageBudget, compactSteps),
        }))
      );
      if (syncedStampPhoto) {
        syncedStampPhoto = await fitImageDataUrlToBudget(
          syncedStampPhoto,
          Math.min(260_000, perImageBudget),
          compactSteps
        );
      }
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
      castleId: record.castleId,
      stampedAt: safeDate,
      updatedAt: safeUpdatedAt,
      stampSpotName: record.stampSpotName
        ? sanitizeShortText(record.stampSpotName, 120)
        : deleteField(),
      rating: safeRating,
      note: sanitizeShortText(record.note || "", 2000),
      photos: syncedPhotos,
      gojoin: syncedGojoin.length > 0 ? syncedGojoin : deleteField(),
      fieldTags:
        record.fieldTags && record.fieldTags.length > 0
          ? record.fieldTags.slice(0, 6)
          : deleteField(),
      verifiedByGps: Boolean(record.verifiedByGps),
      stampPhotoUrl: syncedStampPhoto ?? deleteField(),
      weather: record.weather ?? deleteField(),
      userDistanceM:
        typeof record.userDistanceM === "number"
          ? Math.min(20_000_000, Math.max(0, Math.round(record.userDistanceM)))
          : deleteField(),
    };

    const ref = doc(db, "users", uid, "checkins", String(record.castleId));
    await setDoc(ref, payload, { merge: true });
    return { ok: true };
  } catch (err: unknown) {
    const errorCode = (err as { code?: string })?.code || "unknown";
    return { ok: false, errorCode };
  }
}

export async function deleteCheckInFromFirestore(
  userId: string,
  castleId: number
): Promise<{ ok: boolean; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { ok: false };
  try {
    const uid = extractUid(userId);
    await deleteDoc(doc(db, "users", uid, "checkins", String(castleId)));
    return { ok: true };
  } catch (err: unknown) {
    const errorCode = (err as { code?: string })?.code || "unknown";
    return { ok: false, errorCode };
  }
}

export async function pullCheckInsFromFirestore(
  userId: string
): Promise<{ data: CheckInRecord[] | null; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { data: null };
  try {
    const uid = extractUid(userId);
    const snap = await getDocs(collection(db, "users", uid, "checkins"));
    const data = snap.docs
      .map((d) => sanitizeCheckInRecord(d.data()))
      .filter((r): r is CheckInRecord => Boolean(r));
    return { data };
  } catch (err: unknown) {
    const errorCode = (err as { code?: string })?.code || "unknown";
    return { data: null, errorCode };
  }
}

export function subscribeCheckInsFromFirestore(
  userId: string,
  onUpdate: (records: CheckInRecord[]) => void,
  onError?: (errorCode: string) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return () => {};
  const uid = extractUid(userId);
  return onSnapshot(
    collection(db, "users", uid, "checkins"),
    (snap) => {
      // Wait until server-confirmed or non-empty local snapshot to avoid wiping on offline init
      if (snap.metadata.fromCache && snap.empty) return;
      const sanitized = snap.docs
        .map((d) => sanitizeCheckInRecord(d.data()))
        .filter((r): r is CheckInRecord => Boolean(r));
      onUpdate(sanitized);
    },
    (err) => {
      onError?.(err.code || "unknown");
    }
  );
}

export async function syncWishlistItemToFirestore(
  userId: string,
  castleId: number,
  remove: boolean,
  item?: WishlistItem
): Promise<{ ok: boolean; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { ok: false };
  try {
    const uid = extractUid(userId);
    const ref = doc(db, "users", uid, "wishlist", String(castleId));
    if (remove) {
      await deleteDoc(ref);
    } else {
      const cleanNote = item?.plannedNote
        ? sanitizeShortText(item.plannedNote, 200)
        : undefined;
      const wishlistPayload: Record<string, unknown> = {
        castleId,
        addedAt: item?.addedAt || new Date().toISOString().slice(0, 10),
        ...(cleanNote ? { plannedNote: cleanNote } : {}),
      };
      await setDoc(ref, wishlistPayload);
    }
    return { ok: true };
  } catch (err: unknown) {
    const errorCode = (err as { code?: string })?.code || "unknown";
    return { ok: false, errorCode };
  }
}

export async function pullWishlistFromFirestore(
  userId: string
): Promise<{ data: WishlistItem[] | null; errorCode?: string }> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return { data: null };
  try {
    const uid = extractUid(userId);
    const snap = await getDocs(collection(db, "users", uid, "wishlist"));
    const data = snap.docs
      .map((d) => sanitizeWishlistItem(d.data()))
      .filter((w): w is WishlistItem => Boolean(w));
    return { data };
  } catch (err: unknown) {
    const errorCode = (err as { code?: string })?.code || "unknown";
    return { data: null, errorCode };
  }
}

export function subscribeWishlistFromFirestore(
  userId: string,
  onUpdate: (items: WishlistItem[]) => void,
  onError?: (errorCode: string) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return () => {};
  const uid = extractUid(userId);
  return onSnapshot(
    collection(db, "users", uid, "wishlist"),
    (snap) => {
      if (snap.metadata.fromCache && snap.empty) return;
      const sanitized = snap.docs
        .map((d) => sanitizeWishlistItem(d.data()))
        .filter((w): w is WishlistItem => Boolean(w));
      onUpdate(sanitized);
    },
    (err) => {
      onError?.(err.code || "unknown");
    }
  );
}

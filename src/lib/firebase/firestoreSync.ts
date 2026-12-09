"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import type { CheckInPhoto, CheckInRecord, WishlistItem } from "@/types/castle";
import { getFirebaseDb } from "./client";

function extractUid(userId: string): string {
  return userId.startsWith("fb_") ? userId.slice(3) : userId;
}

/**
 * Downscale a DataURL photo gently for Firestore Spark free-tier sync
 * so up to 6 travel photos comfortably fit inside a single <800KB document
 * without requiring paid Storage or credit-card upgrade.
 */
async function shrinkPhotoForFirestore(dataUrl: string): Promise<string> {
  if (typeof window === "undefined" || dataUrl.length < 110_000) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 760;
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
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function pushCheckInToFirestore(
  userId: string,
  record: CheckInRecord
): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return false;
  try {
    const uid = extractUid(userId);
    const syncedPhotos: CheckInPhoto[] = await Promise.all(
      (record.photos || []).slice(0, 6).map(async (p) => ({
        ...p,
        dataUrl: await shrinkPhotoForFirestore(p.dataUrl),
      }))
    );
    const syncedStampPhoto = record.stampPhotoUrl
      ? await shrinkPhotoForFirestore(record.stampPhotoUrl)
      : undefined;
    const ref = doc(db, "users", uid, "checkins", String(record.castleId));
    await setDoc(
      ref,
      {
        ...record,
        photos: syncedPhotos,
        ...(syncedStampPhoto ? { stampPhotoUrl: syncedStampPhoto } : {}),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function deleteCheckInFromFirestore(
  userId: string,
  castleId: number
): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return false;
  try {
    const uid = extractUid(userId);
    await deleteDoc(doc(db, "users", uid, "checkins", String(castleId)));
    return true;
  } catch {
    return false;
  }
}

export async function pullCheckInsFromFirestore(
  userId: string
): Promise<CheckInRecord[] | null> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return null;
  try {
    const uid = extractUid(userId);
    const snap = await getDocs(collection(db, "users", uid, "checkins"));
    return snap.docs.map((d) => d.data() as CheckInRecord);
  } catch {
    return null;
  }
}

export async function syncWishlistItemToFirestore(
  userId: string,
  castleId: number,
  remove: boolean,
  item?: WishlistItem
): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return false;
  try {
    const uid = extractUid(userId);
    const ref = doc(db, "users", uid, "wishlist", String(castleId));
    if (remove) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, item || { castleId, addedAt: new Date().toISOString().slice(0, 10) });
    }
    return true;
  } catch {
    return false;
  }
}

export async function pullWishlistFromFirestore(
  userId: string
): Promise<WishlistItem[] | null> {
  const db = getFirebaseDb();
  if (!db || !userId || userId === "guest") return null;
  try {
    const uid = extractUid(userId);
    const snap = await getDocs(collection(db, "users", uid, "wishlist"));
    return snap.docs.map((d) => d.data() as WishlistItem);
  } catch {
    return null;
  }
}

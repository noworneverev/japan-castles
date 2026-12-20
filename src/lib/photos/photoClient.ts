"use client";

import type { CheckInRecord } from "@/types/castle";
import { getFirebaseIdToken } from "@/lib/firebase/client";
import { fitImageDataUrlToBudget } from "@/lib/storage/castleStore";

export type PhotoKind = "travel" | "gojoin" | "stamp";

const PHOTO_ID_RE = /^[a-z0-9]{2,8}_[a-f0-9]{32}$/;
const MAX_BINARY_UPLOAD_BYTES = 640_000;

export function getPhotoApiBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_PHOTO_API_URL?.trim() || "";
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const isSafeProto =
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"));
    if (!isSafeProto) return "";
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function isPhotoCloudConfigured(): boolean {
  return Boolean(getPhotoApiBaseUrl());
}

export function extractPhotoIdFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  const base = getPhotoApiBaseUrl();
  if (!base) return null;
  const prefix = `${base}/api/photos/`;
  if (!url.startsWith(prefix)) return null;
  const id = url.slice(prefix.length).split(/[?#]/)[0];
  return PHOTO_ID_RE.test(id) ? id : null;
}

export function hasInlineDataUrlImages(record: CheckInRecord): boolean {
  if (record.stampPhotoUrl?.startsWith("data:")) return true;
  if (record.photos?.some((p) => p.dataUrl.startsWith("data:"))) return true;
  if (record.gojoin?.some((g) => g.dataUrl.startsWith("data:"))) return true;
  return false;
}

export function collectCloudPhotoIds(record: CheckInRecord): string[] {
  const ids = new Set<string>();
  const maybeAdd = (url?: string) => {
    const id = extractPhotoIdFromUrl(url);
    if (id) ids.add(id);
  };
  maybeAdd(record.stampPhotoUrl);
  for (const p of record.photos || []) maybeAdd(p.dataUrl);
  for (const g of record.gojoin || []) maybeAdd(g.dataUrl);
  return [...ids];
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 0) return null;
  const header = dataUrl.slice(0, commaIdx);
  const b64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:(image\/(?:webp|jpeg|jpg|png));base64$/i.exec(header);
  if (!mimeMatch) return null;
  const mime =
    mimeMatch[1].toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : mimeMatch[1].toLowerCase();
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

async function prepareBinaryBlob(
  dataUrl: string,
  kind: PhotoKind
): Promise<Blob | null> {
  // Higher HD budget than Firestore Base64 because D1 stores binary BLOBs without 33% bloat
  const fitted =
    kind === "stamp"
      ? await fitImageDataUrlToBudget(dataUrl, 420_000, [
          { maxDim: 840, quality: 0.84 },
          { maxDim: 760, quality: 0.78 },
          { maxDim: 640, quality: 0.72 },
          { maxDim: 520, quality: 0.64 },
        ])
      : await fitImageDataUrlToBudget(dataUrl, 680_000, [
          { maxDim: 1280, quality: 0.84 },
          { maxDim: 1080, quality: 0.78 },
          { maxDim: 920, quality: 0.72 },
          { maxDim: 760, quality: 0.64 },
        ]);

  const blob = dataUrlToBlob(fitted);
  if (!blob || blob.size === 0 || blob.size > MAX_BINARY_UPLOAD_BYTES) {
    return null;
  }
  return blob;
}

export async function uploadImageDataUrlToCloud(
  dataUrl: string,
  castleId: number,
  kind: PhotoKind
): Promise<string | null> {
  if (!dataUrl) return null;
  if (/^https?:\/\//i.test(dataUrl)) return dataUrl;

  const base = getPhotoApiBaseUrl();
  if (!base) return null;

  const idToken = await getFirebaseIdToken();
  if (!idToken) return null;

  const blob = await prepareBinaryBlob(dataUrl, kind);
  if (!blob) return null;

  try {
    const res = await fetch(
      `${base}/api/photos?castleId=${encodeURIComponent(String(castleId))}&kind=${encodeURIComponent(kind)}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": blob.type,
        },
        body: blob,
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; url?: string };
    if (
      json.ok &&
      typeof json.url === "string" &&
      json.url.startsWith(`${base}/api/photos/`)
    ) {
      return json.url;
    }
    return null;
  } catch {
    return null;
  }
}

export async function uploadCheckInImagesToCloud(
  record: CheckInRecord
): Promise<{
  record: CheckInRecord;
  uploadedCount: number;
  failedCount: number;
}> {
  if (!isPhotoCloudConfigured() || !hasInlineDataUrlImages(record)) {
    return { record, uploadedCount: 0, failedCount: 0 };
  }

  let uploadedCount = 0;
  let failedCount = 0;

  const [photos, gojoin, stampPhotoUrl] = await Promise.all([
    Promise.all(
      (record.photos || []).map(async (p) => {
        if (!p.dataUrl.startsWith("data:")) return p;
        const url = await uploadImageDataUrlToCloud(
          p.dataUrl,
          record.castleId,
          "travel"
        );
        if (url) {
          uploadedCount++;
          return { ...p, dataUrl: url };
        }
        failedCount++;
        return p;
      })
    ),
    record.gojoin && record.gojoin.length > 0
      ? Promise.all(
          record.gojoin.map(async (g) => {
            if (!g.dataUrl.startsWith("data:")) return g;
            const url = await uploadImageDataUrlToCloud(
              g.dataUrl,
              record.castleId,
              "gojoin"
            );
            if (url) {
              uploadedCount++;
              return { ...g, dataUrl: url };
            }
            failedCount++;
            return g;
          })
        )
      : Promise.resolve(record.gojoin),
    record.stampPhotoUrl && record.stampPhotoUrl.startsWith("data:")
      ? (async () => {
          const url = await uploadImageDataUrlToCloud(
            record.stampPhotoUrl!,
            record.castleId,
            "stamp"
          );
          if (url) {
            uploadedCount++;
            return url;
          }
          failedCount++;
          return record.stampPhotoUrl;
        })()
      : Promise.resolve(record.stampPhotoUrl),
  ]);

  return {
    record: {
      ...record,
      photos,
      gojoin,
      stampPhotoUrl,
    },
    uploadedCount,
    failedCount,
  };
}

export async function cleanupCastlePhotosInCloud(
  castleId: number,
  keepIds: string[]
): Promise<void> {
  const base = getPhotoApiBaseUrl();
  if (!base) return;
  const idToken = await getFirebaseIdToken();
  if (!idToken) return;
  try {
    await fetch(`${base}/api/photos/cleanup`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ castleId, keepIds }),
    });
  } catch {
    // Non-fatal background storage cleanup
  }
}

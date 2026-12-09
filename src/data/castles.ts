import rawCastles from "./castles.json";
import type { Castle, RegionId } from "@/types/castle";

export const CASTLES: Castle[] = rawCastles as Castle[];

export const CASTLE_BY_ID: Map<number, Castle> = new Map(
  CASTLES.map((c) => [c.id, c])
);

export const REGIONS: {
  id: RegionId;
  nameZh: string;
  nameJa: string;
  center: [number, number]; // [lng, lat]
  zoom: number;
}[] = [
  { id: "hokkaido", nameZh: "北海道", nameJa: "北海道", center: [142.8, 43.0], zoom: 6.1 },
  { id: "tohoku", nameZh: "東北", nameJa: "東北", center: [140.6, 39.2], zoom: 6.4 },
  { id: "kanto", nameZh: "關東", nameJa: "関東", center: [139.6, 36.0], zoom: 7.4 },
  { id: "chubu", nameZh: "中部", nameJa: "中部", center: [137.4, 36.0], zoom: 6.8 },
  { id: "kinki", nameZh: "近畿", nameJa: "近畿", center: [135.5, 34.8], zoom: 7.5 },
  { id: "chugoku", nameZh: "中國", nameJa: "中国", center: [132.8, 34.8], zoom: 7.1 },
  { id: "shikoku", nameZh: "四國", nameJa: "四国", center: [133.5, 33.7], zoom: 7.5 },
  { id: "kyushu", nameZh: "九州・沖繩", nameJa: "九州・沖縄", center: [130.6, 32.1], zoom: 6.1 },
];

export const JAPAN_DEFAULT_VIEW = {
  center: [137.45, 36.15] as [number, number],
  zoom: 5.1,
};

export const SPECIAL_TAGS = [
  "現存12天守",
  "國寶5城",
  "世界遺產",
  "日本三大山城",
  "日本三大水城",
  "特別史跡",
] as const;

export function getCastlesNearby(
  target: Castle,
  limit = 4
): { castle: Castle; distanceKm: number }[] {
  const results: { castle: Castle; distanceKm: number }[] = [];
  for (const c of CASTLES) {
    if (c.id === target.id) continue;
    const d = haversineKm(target.lat, target.lng, c.lat, c.lng);
    results.push({ castle: c, distanceKm: d });
  }
  results.sort((a, b) => a.distanceKm - b.distanceKm);
  return results.slice(0, limit);
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

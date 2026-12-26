import type { Castle, Locale, TripPlan } from "@/types/castle";
import { CASTLE_BY_ID, haversineKm } from "@/data/castles";
import { evaluateStampForDate } from "@/lib/jstHours";
import { getCastleName, getStampSpotName } from "@/lib/i18n/castleText";

/**
 * Nearest-neighbor + 2-opt geographic route optimizer so multi-castle
 * day trips minimize backtracking across Japan.
 */
export function optimizeCastleRouteOrder(
  castleIds: number[],
  startCoords?: { lat: number; lng: number } | null
): number[] {
  const castles = castleIds
    .map((id) => CASTLE_BY_ID.get(id))
    .filter((c): c is Castle => Boolean(c));
  if (castles.length <= 2) return castles.map((c) => c.id);

  let firstIdx = 0;
  if (startCoords) {
    let bestDist = Infinity;
    castles.forEach((c, idx) => {
      const d = haversineKm(startCoords.lat, startCoords.lng, c.lat, c.lng);
      if (d < bestDist) {
        bestDist = d;
        firstIdx = idx;
      }
    });
  }

  const remaining = [...castles];
  const route: Castle[] = [remaining.splice(firstIdx, 1)[0]];

  while (remaining.length > 0) {
    const last = route[route.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    remaining.forEach((cand, idx) => {
      const d = haversineKm(last.lat, last.lng, cand.lat, cand.lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    route.push(remaining.splice(bestIdx, 1)[0]);
  }

  const routeLength = (arr: Castle[]) => {
    let total = 0;
    for (let i = 0; i < arr.length - 1; i++) {
      total += haversineKm(arr[i].lat, arr[i].lng, arr[i + 1].lat, arr[i + 1].lng);
    }
    return total;
  };

  let improved = true;
  let guard = 0;
  while (improved && guard < 20) {
    improved = false;
    guard++;
    const curBest = routeLength(route);
    for (let i = 1; i < route.length - 1; i++) {
      for (let k = i + 1; k < route.length; k++) {
        const candidate = [
          ...route.slice(0, i),
          ...route.slice(i, k + 1).reverse(),
          ...route.slice(k + 1),
        ];
        if (routeLength(candidate) + 0.01 < curBest) {
          route.splice(0, route.length, ...candidate);
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }

  return route.map((c) => c.id);
}

function escapeXml(str: string): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeIcsText(str: string): string {
  return String(str ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Serialize a TripPlan into a compact shareable URL query parameter:
 * e.g. `2026-04-12:59,62,63`
 */
export function serializeTripParam(plan: TripPlan): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(plan.date)
    ? plan.date
    : new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const validIds = Array.from(
    new Set(
      plan.castleIds.filter((id) => Number.isInteger(id) && id >= 1 && id <= 200)
    )
  ).slice(0, 20);
  return `${safeDate}:${validIds.join(",")}`;
}

/**
 * Parse a `?trip=YYYY-MM-DD:59,62,63` URL parameter safely (strict bounds check).
 */
export function parseTripParam(raw: string | null): TripPlan | null {
  if (!raw || raw.length > 160) return null;
  const colonIdx = raw.indexOf(":");
  if (colonIdx < 0) return null;
  const datePart = raw.slice(0, colonIdx).trim();
  const idsPart = raw.slice(colonIdx + 1).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  const ids = Array.from(
    new Set(
      idsPart
        .split(",")
        .map((s) => Number.parseInt(s.trim(), 10))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 200)
    )
  ).slice(0, 20);
  if (ids.length === 0) return null;
  return { date: datePart, castleIds: ids };
}

function resolveStops(plan: TripPlan): Castle[] {
  return plan.castleIds
    .map((id) => CASTLE_BY_ID.get(id))
    .filter((c): c is Castle => Boolean(c));
}

/**
 * Build an RFC-compliant GPX 1.1 file for YAMAP / Garmin / mountain castle GPS apps.
 * Includes both Castle waypoints AND off-site Stamp Desk waypoints plus a route track.
 */
export function buildTripGpx(plan: TripPlan, locale: Locale): string {
  const stops = resolveStops(plan);
  const wpts: string[] = [];
  const rtepts: string[] = [];

  stops.forEach((c, idx) => {
    const num = idx + 1;
    const name = getCastleName(c, locale);
    const primary = c.stamps[0];
    const hoursDesc = primary
      ? primary.is24h
        ? "24h"
        : `${primary.openTime}-${primary.closeTime} JST`
      : "";
    const spotLabel = primary ? getStampSpotName(primary, locale) : "";

    wpts.push(
      `  <wpt lat="${c.lat.toFixed(6)}" lon="${c.lng.toFixed(6)}">\n` +
        `    <name>${escapeXml(`${num}. NO.${c.code} ${name}`)}</name>\n` +
        `    <desc>${escapeXml(`${spotLabel}${hoursDesc ? ` (${hoursDesc})` : ""}`)}</desc>\n` +
        `    <sym>Flag, Red</sym>\n` +
        `  </wpt>`
    );

    if (primary && primary.isOffsite) {
      wpts.push(
        `  <wpt lat="${primary.lat.toFixed(6)}" lon="${primary.lng.toFixed(6)}">\n` +
          `    <name>${escapeXml(`${num}S. [Stamp] ${spotLabel}`)}</name>\n` +
          `    <desc>${escapeXml(`NO.${c.code} ${name} (${hoursDesc})`)}</desc>\n` +
          `    <sym>Information</sym>\n` +
          `  </wpt>`
      );
    }

    const ptLat = primary ? primary.lat : c.lat;
    const ptLng = primary ? primary.lng : c.lng;
    rtepts.push(
      `    <rtept lat="${ptLat.toFixed(6)}" lon="${ptLng.toFixed(6)}"><name>${escapeXml(`${num}. ${name}`)}</name></rtept>`
    );
  });

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<gpx version="1.1" creator="Meijo Techo" xmlns="http://www.topografix.com/GPX/1/1">\n` +
    `  <metadata>\n` +
    `    <name>${escapeXml(`Meijo Techo Castle Trip ${plan.date}`)}</name>\n` +
    `    <time>${new Date().toISOString()}</time>\n` +
    `  </metadata>\n` +
    `${wpts.join("\n")}\n` +
    `  <rte>\n` +
    `    <name>${escapeXml(`Castle Route ${plan.date}`)}</name>\n` +
    `${rtepts.join("\n")}\n` +
    `  </rte>\n` +
    `</gpx>\n`
  );
}

/**
 * Build a KML 2.2 file ready to import directly into Google My Maps.
 */
export function buildTripKml(plan: TripPlan, locale: Locale): string {
  const stops = resolveStops(plan);
  const placemarks: string[] = [];
  const lineCoords: string[] = [];

  stops.forEach((c, idx) => {
    const num = idx + 1;
    const name = getCastleName(c, locale);
    const primary = c.stamps[0];
    const spotLabel = primary ? getStampSpotName(primary, locale) : "";
    const hoursDesc = primary
      ? primary.is24h
        ? "24h"
        : `${primary.openTime}–${primary.closeTime} JST`
      : "";
    const check = primary ? evaluateStampForDate(primary, plan.date, locale) : null;
    const desc = [
      `NO.${c.code} ${c.nameJa}`,
      spotLabel ? `Stamp: ${spotLabel} (${hoursDesc})` : "",
      check?.warning ? `Warning: ${check.warning}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    placemarks.push(
      `    <Placemark>\n` +
        `      <name>${escapeXml(`${num}. NO.${c.code} ${name}`)}</name>\n` +
        `      <description>${escapeXml(desc)}</description>\n` +
        `      <Point><coordinates>${c.lng.toFixed(6)},${c.lat.toFixed(6)},0</coordinates></Point>\n` +
        `    </Placemark>`
    );

    if (primary && primary.isOffsite) {
      placemarks.push(
        `    <Placemark>\n` +
          `      <name>${escapeXml(`${num}S. [Stamp] ${spotLabel}`)}</name>\n` +
          `      <description>${escapeXml(`Off-site stamp desk for NO.${c.code} ${name} (${hoursDesc})`)}</description>\n` +
          `      <Point><coordinates>${primary.lng.toFixed(6)},${primary.lat.toFixed(6)},0</coordinates></Point>\n` +
          `    </Placemark>`
      );
    }

    const ptLat = primary ? primary.lat : c.lat;
    const ptLng = primary ? primary.lng : c.lng;
    lineCoords.push(`${ptLng.toFixed(6)},${ptLat.toFixed(6)},0`);
  });

  if (lineCoords.length >= 2) {
    placemarks.push(
      `    <Placemark>\n` +
        `      <name>${escapeXml(`Route ${plan.date}`)}</name>\n` +
        `      <LineString><tessellate>1</tessellate><coordinates>${lineCoords.join(" ")}</coordinates></LineString>\n` +
        `    </Placemark>`
    );
  }

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<kml xmlns="http://www.opengis.net/kml/2.2">\n` +
    `  <Document>\n` +
    `    <name>${escapeXml(`Meijo Techo ${plan.date}`)}</name>\n` +
    `${placemarks.join("\n")}\n` +
    `  </Document>\n` +
    `</kml>\n`
  );
}

/**
 * Build an RFC 5545 iCalendar (.ics) file with JST-referenced stop schedule,
 * official stamp desk addresses, hours, and holiday/closure warnings.
 */
export function buildTripIcs(plan: TripPlan, locale: Locale): string {
  const stops = resolveStops(plan);
  const dateCompact = plan.date.replace(/-/g, "");
  const dtStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Meijo Techo//Japan Castles Trip//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  // Start at 09:00 JST, allocating 90 min per stop (pure reference itinerary)
  stops.forEach((c, idx) => {
    const startMin = 9 * 60 + idx * 90;
    const endMin = startMin + 75;
    const fmtTime = (mins: number) => {
      const clamped = Math.min(23 * 60 + 59, mins);
      const hh = String(Math.floor(clamped / 60)).padStart(2, "0");
      const mm = String(clamped % 60).padStart(2, "0");
      return `${dateCompact}T${hh}${mm}00`;
    };
    const name = getCastleName(c, locale);
    const primary = c.stamps[0];
    const spotLabel = primary ? getStampSpotName(primary, locale) : "";
    const hoursDesc = primary
      ? primary.is24h
        ? "24h"
        : `${primary.openTime}-${primary.closeTime} JST`
      : "";
    const check = primary ? evaluateStampForDate(primary, plan.date, locale) : null;
    const descParts = [
      `NO.${c.code} ${c.nameJa}`,
      spotLabel ? `Stamp Desk: ${spotLabel} (${hoursDesc})` : "",
      primary?.nameJa && primary.nameJa !== spotLabel
        ? `JP: ${primary.nameJa}`
        : "",
      check?.warning ? `Alert: ${check.warning}` : "",
      `Maps: https://www.google.com/maps/dir/?api=1&destination=${primary ? primary.lat : c.lat},${primary ? primary.lng : c.lng}`,
    ].filter(Boolean);

    lines.push(
      "BEGIN:VEVENT",
      `UID:meijo-${dateCompact}-${c.code}-${idx}@noworneverev.github.io`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=Asia/Tokyo:${fmtTime(startMin)}`,
      `DTEND;TZID=Asia/Tokyo:${fmtTime(endMin)}`,
      `SUMMARY:${escapeIcsText(`${idx + 1}. NO.${c.code} ${name}`)}`,
      `LOCATION:${escapeIcsText(primary ? `${primary.nameJa} (${c.prefectureJa})` : c.prefectureJa)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
      `GEO:${c.lat.toFixed(6)};${c.lng.toFixed(6)}`,
      "END:VEVENT"
    );
  });

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export function triggerTextDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

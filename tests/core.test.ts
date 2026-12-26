import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateStampForDate,
  evaluateStampStatus,
  getJstParts,
  isJapanNationalHoliday,
  isJapanYearEndNewYear,
  isStampOpenNow,
} from "@/lib/jstHours";
import {
  escapeHtml,
  sanitizeCheckInRecord,
  sanitizeImageUrl,
  sanitizePublicCheckIn,
  serializeJsonLd,
} from "@/lib/security";
import {
  buildTripGpx,
  buildTripIcs,
  buildTripKml,
  optimizeCastleRouteOrder,
  parseTripParam,
  serializeTripParam,
} from "@/lib/tripExport";
import { CASTLES, CASTLE_BY_ID, haversineKm } from "@/data/castles";
import type { StampSpot } from "@/types/castle";

const SAMPLE_MON_CLOSED_SPOT: StampSpot = {
  id: "test-1",
  nameJa: "テスト資料館",
  nameZh: "測試資料館",
  lat: 34.8394,
  lng: 134.6939,
  isPrimary: true,
  isOffsite: false,
  distanceFromCastleM: 50,
  openTime: "09:00",
  closeTime: "17:00",
  is24h: false,
  closedWeekdays: [1], // Closed Mondays
  closedNoteZh: "週一休館",
  winterClosed: false,
  admissionRequired: false,
};

const SAMPLE_24H_SPOT: StampSpot = {
  ...SAMPLE_MON_CLOSED_SPOT,
  id: "test-24h",
  is24h: true,
  closedWeekdays: [],
};

// ---------------------------------------------------------------------------
// 1. JST Hours, Holidays & Year-End/New Year Guard
// ---------------------------------------------------------------------------
test("getJstParts converts UTC across midnight to exact JST date & time", () => {
  // 2026-06-10 15:30 UTC === 2026-06-11 00:30 JST (Thu)
  const parts = getJstParts(new Date("2026-06-10T15:30:00Z"), "en");
  assert.equal(parts.isoDate, "2026-06-11");
  assert.equal(parts.jstTimeText, "00:30");
  assert.equal(parts.weekday, 4);
  assert.equal(parts.weekdayZh, "Thu");
});

test("evaluateStampStatus flags Dec 29–Jan 3 Year-End/New Year closures for staffed desks", () => {
  assert.equal(isJapanYearEndNewYear(12, 28), false);
  assert.equal(isJapanYearEndNewYear(12, 29), true);
  assert.equal(isJapanYearEndNewYear(1, 3), true);
  assert.equal(isJapanYearEndNewYear(1, 4), false);

  // Wed Dec 30 2026 at 11:00 JST (02:00 UTC) — normal weekday, but Year-End closure!
  const dec30 = new Date("2026-12-30T02:00:00Z");
  const staffed = evaluateStampStatus(SAMPLE_MON_CLOSED_SPOT, "zh-TW", dec30);
  assert.equal(staffed.kind, "closed-day");
  assert.equal(isStampOpenNow(SAMPLE_MON_CLOSED_SPOT, dec30), false);

  // Outdoor 24h stamp box stays always-open even on New Year
  const outdoor = evaluateStampStatus(SAMPLE_24H_SPOT, "zh-TW", dec30);
  assert.equal(outdoor.kind, "always-open");
  assert.equal(isStampOpenNow(SAMPLE_24H_SPOT, dec30), true);
});

test("evaluateStampStatus handles Monday National Holiday open exception & Tuesday substitute closure", () => {
  // 2026-10-12 is Sports Day (Monday holiday in Japan)
  assert.equal(isJapanNationalHoliday("2026-10-12"), true);
  const monHoliday11Jst = new Date("2026-10-12T02:00:00Z");
  const monRes = evaluateStampStatus(SAMPLE_MON_CLOSED_SPOT, "ja", monHoliday11Jst);
  assert.equal(monRes.kind, "open");
  assert.match(monRes.detailZh, /祝日/);

  // 2026-10-13 is Tuesday right after Monday Sports Day -> substitute closure!
  const tueSub11Jst = new Date("2026-10-13T02:00:00Z");
  const tueRes = evaluateStampStatus(SAMPLE_MON_CLOSED_SPOT, "zh-TW", tueSub11Jst);
  assert.equal(tueRes.kind, "closed-day");
  assert.match(tueRes.labelZh, /振替/);

  // Normal Monday (2026-10-05, not a holiday) is closed
  const normalMon = new Date("2026-10-05T02:00:00Z");
  assert.equal(evaluateStampStatus(SAMPLE_MON_CLOSED_SPOT, "en", normalMon).kind, "closed-day");
});

test("evaluateStampStatus detects closing-soon within 60 minutes of closeTime", () => {
  // Wed 2026-06-10 16:25 JST (07:25 UTC) -> 35m before 17:00
  const closingSoon = new Date("2026-06-10T07:25:00Z");
  const res = evaluateStampStatus(SAMPLE_MON_CLOSED_SPOT, "en", closingSoon);
  assert.equal(res.kind, "closing-soon");
});

test("evaluateStampForDate flags New Year, Tuesday substitute closure, and allows Monday holiday", () => {
  assert.equal(evaluateStampForDate(SAMPLE_MON_CLOSED_SPOT, "2026-12-30", "en").kind, "closed-day");
  assert.equal(evaluateStampForDate(SAMPLE_MON_CLOSED_SPOT, "2026-10-12", "en").kind, "ok");
  assert.equal(evaluateStampForDate(SAMPLE_MON_CLOSED_SPOT, "2026-10-13", "en").kind, "closed-day");
  assert.equal(evaluateStampForDate(SAMPLE_MON_CLOSED_SPOT, "2026-10-05", "en").kind, "closed-day");
});

// ---------------------------------------------------------------------------
// 2. Security, XSS & Input Sanitization
// ---------------------------------------------------------------------------
test("escapeHtml & serializeJsonLd neutralize XSS and script breakout vectors", () => {
  assert.equal(
    escapeHtml(`<img src=x onerror="alert('1')">&`),
    "&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;&amp;"
  );
  const ld = serializeJsonLd({ title: "</script><script>alert(1)</script>" });
  assert.equal(ld.includes("</script>"), false);
  assert.equal(ld.includes("\\u003c/script\\u003e"), true);
});

test("sanitizeImageUrl blocks SVG, javascript:, HTTP, and oversized data URLs", () => {
  assert.equal(sanitizeImageUrl("javascript:alert(1)"), undefined);
  assert.equal(sanitizeImageUrl("data:image/svg+xml;base64,PHN2Zz4="), undefined);
  assert.equal(sanitizeImageUrl("data:text/html;base64,PGh0bWw+"), undefined);
  assert.equal(sanitizeImageUrl("http://example.com/a.jpg"), undefined);
  assert.equal(
    sanitizeImageUrl("https://upload.wikimedia.org/wikipedia/commons/b/bc/Daiba_Park.jpg"),
    "https://upload.wikimedia.org/wikipedia/commons/b/bc/Daiba_Park.jpg"
  );
  assert.equal(
    sanitizeImageUrl("data:image/webp;base64,UklGRh4AAABXRUJQVlA4"),
    "data:image/webp;base64,UklGRh4AAABXRUJQVlA4"
  );
  assert.equal(
    sanitizeImageUrl("data:image/webp;base64," + "A".repeat(500), 100),
    undefined
  );
});

test("sanitizeCheckInRecord & sanitizePublicCheckIn defend against dirty JSON & prototype pollution", () => {
  assert.equal(sanitizeCheckInRecord({ castleId: 0 }), null);
  assert.equal(sanitizeCheckInRecord({ castleId: 201 }), null);

  const clean = sanitizeCheckInRecord({
    castleId: 59,
    stampedAt: "2026-04-01",
    rating: 99,
    note: "Great\u0000castle",
    photos: [{ id: "1", dataUrl: "javascript:evil()", takenAt: "2026-04-01" }],
    userDistanceM: -50,
  });
  assert.ok(clean);
  assert.equal(clean.rating, 5);
  assert.equal(clean.note, "Greatcastle");
  assert.equal(clean.photos.length, 0);
  assert.equal(clean.userDistanceM, undefined);

  const pubRaw = JSON.parse(
    '{"id":"u_59","uid":"u","castleId":59,"authorName":"Test","likes":{"__proto__":true,"alice":true}}'
  );
  const pubClean = sanitizePublicCheckIn(pubRaw, "u_59");
  assert.ok(pubClean);
  assert.equal(Object.getPrototypeOf(pubClean.likes), null);
  assert.equal(pubClean.likes.alice, true);
  assert.equal("__proto__" in pubClean.likes, false);
});

// ---------------------------------------------------------------------------
// 3. Trip Planner Sharing, Route Optimizer, GPX / KML / ICS Exports
// ---------------------------------------------------------------------------
test("serializeTripParam & parseTripParam round-trip safely and reject malformed inputs", () => {
  const param = serializeTripParam({ date: "2026-04-12", castleIds: [59, 62, 59, 999] });
  assert.equal(param, "2026-04-12:59,62");

  const parsed = parseTripParam(param);
  assert.deepEqual(parsed, { date: "2026-04-12", castleIds: [59, 62] });

  assert.equal(parseTripParam("bad-date:59"), null);
  assert.equal(parseTripParam("2026-04-12:0,201"), null);
});

test("optimizeCastleRouteOrder preserves all stops and reduces total distance on zig-zag route", () => {
  // Zig-zag: #002 Goryokaku (Hokkaido) -> #092 Kumamoto (Kyushu) -> #008 Sendai (Tohoku) -> #059 Himeji (Kinki)
  const zigzag = [2, 92, 8, 59];
  const distOf = (ids: number[]) => {
    let sum = 0;
    for (let i = 0; i < ids.length - 1; i++) {
      const a = CASTLE_BY_ID.get(ids[i])!;
      const b = CASTLE_BY_ID.get(ids[i + 1])!;
      sum += haversineKm(a.lat, a.lng, b.lat, b.lng);
    }
    return sum;
  };
  const optimized = optimizeCastleRouteOrder(zigzag);
  assert.deepEqual([...optimized].sort((a, b) => a - b), [...zigzag].sort((a, b) => a - b));
  assert.ok(distOf(optimized) < distOf(zigzag), "Optimized route should be strictly shorter");
});

test("buildTripGpx, buildTripKml & buildTripIcs generate valid well-formed export payloads", () => {
  // Include #059 Himeji + #124 Shinagawa Daiba (off-site stamp desk)
  const plan = { date: "2026-04-12", castleIds: [59, 124] };

  const gpx = buildTripGpx(plan, "en");
  assert.match(gpx, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(gpx, /<gpx version="1\.1"/);
  assert.match(gpx, /\[Stamp\]/); // Off-site stamp waypoint for #124
  assert.match(gpx, /<rte>/);

  const kml = buildTripKml(plan, "zh-TW");
  assert.match(kml, /<kml xmlns="http:\/\/www\.opengis\.net\/kml\/2\.2">/);
  assert.match(kml, /<LineString>/);
  assert.match(kml, /NO\.059/);

  const ics = buildTripIcs(plan, "ja");
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;TZID=Asia\/Tokyo:20260412T090000/);
  assert.match(ics, /END:VCALENDAR/);
});

// ---------------------------------------------------------------------------
// 4. Dual-Volume Castle Passport Pagination Invariants (6/page & 4/page)
// ---------------------------------------------------------------------------
test("Castle Passport spreads stay evenly balanced for Vol I (6/page) & Vol II (4/page)", () => {
  const vol1 = CASTLES.filter((c) => c.series === "100").sort((a, b) => a.id - b.id);
  const vol2 = CASTLES.filter((c) => c.series === "zoku100").sort((a, b) => a.id - b.id);
  assert.equal(vol1.length, 100);
  assert.equal(vol2.length, 100);

  // Vol I: 6/page -> 17 castle pages + cover + holder + cert = 20 pages = 10 balanced spreads
  const vol1CastlePages = Math.ceil(vol1.length / 6);
  assert.equal(vol1CastlePages, 17);
  assert.equal((vol1CastlePages + 3) % 2, 0);
  assert.equal(vol1.slice(16 * 6).length, 4); // Page 17 holds NO.097–100

  // Vol II: 4/page -> 25 castle pages + cover + holder + cert = 28 pages = 14 balanced spreads
  const vol2CastlePages = Math.ceil(vol2.length / 4);
  assert.equal(vol2CastlePages, 25);
  assert.equal((vol2CastlePages + 3) % 2, 0);
  assert.equal(vol2.slice(24 * 4).length, 4); // Page 25 holds NO.197–200
});

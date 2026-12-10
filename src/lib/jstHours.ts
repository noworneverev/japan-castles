import type { Locale, StampSpot } from "@/types/castle";

export type StampLiveStatusKind =
  | "open"
  | "closing-soon"
  | "closed-hours"
  | "closed-day"
  | "winter-warn"
  | "always-open";

export interface StampLiveStatus {
  kind: StampLiveStatusKind;
  labelZh: string;
  detailZh: string;
  jstTimeText: string;
  jstWeekdayZh: string;
}

const WEEKDAYS_BY_LOCALE: Record<Locale, string[]> = {
  "zh-TW": ["日", "一", "二", "三", "四", "五", "六"],
  "zh-CN": ["日", "一", "二", "三", "四", "五", "六"],
  ja: ["日", "月", "火", "水", "木", "金", "土"],
  ko: ["일", "월", "화", "수", "목", "금", "토"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};

export function getJstParts(now: Date = new Date(), locale: Locale = "zh-TW") {
  const jstMs = now.getTime() + 9 * 60 * 60 * 1000;
  const jst = new Date(jstMs);
  const year = jst.getUTCFullYear();
  const month = jst.getUTCMonth() + 1;
  const day = jst.getUTCDate();
  const weekday = jst.getUTCDay();
  const hour = jst.getUTCHours();
  const minute = jst.getUTCMinutes();
  const totalMinutes = hour * 60 + minute;
  const jstTimeText = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return {
    year,
    month,
    day,
    weekday,
    weekdayZh: WEEKDAYS_BY_LOCALE[locale][weekday],
    hour,
    minute,
    totalMinutes,
    jstTimeText,
  };
}

function parseHm(hm: string): number {
  const [h, m] = hm.split(":").map((n) => parseInt(n, 10));
  return (Number.isNaN(h) ? 9 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

export function evaluateStampStatus(
  spot: StampSpot,
  locale: Locale = "zh-TW",
  now: Date = new Date()
): StampLiveStatus {
  const jst = getJstParts(now, locale);
  const wd = jst.weekdayZh;
  const t = jst.jstTimeText;

  if (spot.is24h) {
    const labels: Record<Locale, [string, string]> = {
      "zh-TW": ["24 小時開放蓋章", `日本時間 ${t}（週${wd}）・戶外／開放空間常設`],
      "zh-CN": ["24 小时开放盖章", `日本时间 ${t}（周${wd}）・户外／开放空间常设`],
      ja: ["24時間押印可能", `日本時間 ${t}（${wd}）・屋外／常設スペース`],
      ko: ["24시간 스탬프 가능", `일본 시간 ${t} (${wd}) · 야외/개방 상시 비치`],
      en: ["Open 24 Hours", `JST ${t} (${wd}) · Outdoor / self-service stamp box`],
    };
    return {
      kind: "always-open",
      labelZh: labels[locale][0],
      detailZh: labels[locale][1],
      jstTimeText: t,
      jstWeekdayZh: wd,
    };
  }

  if (spot.winterClosed && (jst.month === 12 || jst.month <= 3)) {
    const labels: Record<Locale, [string, string]> = {
      "zh-TW": ["冬季休館警戒", `目前為日本冬季（${jst.month}月），此處可能休館或積雪，請確認替代印章點`],
      "zh-CN": ["冬季休馆警戒", `当前为日本冬季（${jst.month}月），此处可能休馆或积雪，请确认替代印章点`],
      ja: ["冬期休館注意", `現在は冬季（${jst.month}月）のため休館・積雪の可能性があります。代替場所をご確認ください`],
      ko: ["동절기 휴관 주의", `현재 일본 겨울철(${jst.month}월)로 휴관·적설 가능성이 있으니 대체 장소를 확인하세요`],
      en: ["Winter Closure Advisory", `Winter season (month ${jst.month} in Japan) — check backup stamp location before visiting`],
    };
    return {
      kind: "winter-warn",
      labelZh: labels[locale][0],
      detailZh: labels[locale][1],
      jstTimeText: t,
      jstWeekdayZh: wd,
    };
  }

  if (spot.closedWeekdays.includes(jst.weekday)) {
    const labels: Record<Locale, [string, string]> = {
      "zh-TW": [`今日（週${wd}）可能公休`, `日本時間 ${t}・請留意公休日或改至替代印章點`],
      "zh-CN": [`今日（周${wd}）可能公休`, `日本时间 ${t}・请留意公休日或改至替代印章点`],
      ja: [`本日（${wd}曜）は休館日の可能性`, `日本時間 ${t}・休館日または代替設置場所をご確認ください`],
      ko: [`오늘(${wd}요일) 휴관 가능성`, `일본 시간 ${t} · 휴관일 여부 및 대체 장소를 확인하세요`],
      en: [`Possibly Closed Today (${wd})`, `JST ${t} · Typical weekly closing day — check backup spot`],
    };
    return {
      kind: "closed-day",
      labelZh: labels[locale][0],
      detailZh: labels[locale][1],
      jstTimeText: t,
      jstWeekdayZh: wd,
    };
  }

  const openMin = parseHm(spot.openTime);
  const closeMin = parseHm(spot.closeTime);

  if (jst.totalMinutes >= openMin && jst.totalMinutes < closeMin) {
    const remaining = closeMin - jst.totalMinutes;
    if (remaining <= 60) {
      const labels: Record<Locale, [string, string]> = {
        "zh-TW": [`即將打烊（尚餘 ${remaining} 分鐘）`, `日本時間 ${t}・今日開放至 ${spot.closeTime}`],
        "zh-CN": [`即将闭馆（剩余 ${remaining} 分钟）`, `日本时间 ${t}・今日开放至 ${spot.closeTime}`],
        ja: [`まもなく終了（残り ${remaining} 分）`, `日本時間 ${t}・本日は ${spot.closeTime} まで`],
        ko: [`곧 마감 (약 ${remaining}분 남음)`, `일본 시간 ${t} · 오늘 ${spot.closeTime}까지`],
        en: [`Closing Soon (${remaining}m left)`, `JST ${t} · Closes at ${spot.closeTime}`],
      };
      return {
        kind: "closing-soon",
        labelZh: labels[locale][0],
        detailZh: labels[locale][1],
        jstTimeText: t,
        jstWeekdayZh: wd,
      };
    }
    const hrs = Math.floor(remaining / 60);
    const mins = remaining % 60;
    const labels: Record<Locale, [string, string]> = {
      "zh-TW": ["現在可蓋章（營業中）", `日本時間 ${t}・距離閉館尚餘 ${hrs} 小時 ${mins} 分（至 ${spot.closeTime}）`],
      "zh-CN": ["现在可盖章（营业中）", `日本时间 ${t}・距离闭馆剩余 ${hrs} 小时 ${mins} 分（至 ${spot.closeTime}）`],
      ja: ["現在押印可能（営業中）", `日本時間 ${t}・閉館まであと ${hrs}時間${mins}分（${spot.closeTime}迄）`],
      ko: ["현재 스탬프 가능 (영업 중)", `일본 시간 ${t} · 마감까지 ${hrs}시간 ${mins}분 남음 (${spot.closeTime}까지)`],
      en: ["Open Now for Stamping", `JST ${t} · ${hrs}h ${mins}m left (closes ${spot.closeTime})`],
    };
    return {
      kind: "open",
      labelZh: labels[locale][0],
      detailZh: labels[locale][1],
      jstTimeText: t,
      jstWeekdayZh: wd,
    };
  }

  if (jst.totalMinutes < openMin) {
    const wait = openMin - jst.totalMinutes;
    const hrs = Math.floor(wait / 60);
    const mins = wait % 60;
    const labels: Record<Locale, [string, string]> = {
      "zh-TW": [`尚未開館（${spot.openTime} 開放）`, `日本時間 ${t}・距離開館尚餘 ${hrs > 0 ? `${hrs} 小時 ` : ""}${mins} 分`],
      "zh-CN": [`尚未开馆（${spot.openTime} 开放）`, `日本时间 ${t}・距离开馆剩余 ${hrs > 0 ? `${hrs} 小时 ` : ""}${mins} 分`],
      ja: [`開館前（${spot.openTime} 開始）`, `日本時間 ${t}・開館まであと ${hrs > 0 ? `${hrs}時間` : ""}${mins}分`],
      ko: [`개관 전 (${spot.openTime} 오픈)`, `일본 시간 ${t} · 개관까지 ${hrs > 0 ? `${hrs}시간 ` : ""}${mins}분 남음`],
      en: [`Opens at ${spot.openTime} JST`, `JST ${t} · Opens in ${hrs > 0 ? `${hrs}h ` : ""}${mins}m`],
    };
    return {
      kind: "closed-hours",
      labelZh: labels[locale][0],
      detailZh: labels[locale][1],
      jstTimeText: t,
      jstWeekdayZh: wd,
    };
  }

  const labels: Record<Locale, [string, string]> = {
    "zh-TW": [`本日已停止蓋章（${spot.closeTime} 閉館）`, `日本時間 ${t}・營業時間 ${spot.openTime}–${spot.closeTime}`],
    "zh-CN": [`本日已停止盖章（${spot.closeTime} 闭馆）`, `日本时间 ${t}・营业时间 ${spot.openTime}–${spot.closeTime}`],
    ja: [`本日の受付終了（${spot.closeTime} 閉館）`, `日本時間 ${t}・営業時間 ${spot.openTime}〜${spot.closeTime}`],
    ko: [`오늘 마감 (${spot.closeTime} 종료)`, `일본 시간 ${t} · 운영 시간 ${spot.openTime}–${spot.closeTime}`],
    en: [`Closed for Today (${spot.closeTime} JST)`, `JST ${t} · Hours ${spot.openTime}–${spot.closeTime}`],
  };
  return {
    kind: "closed-hours",
    labelZh: labels[locale][0],
    detailZh: labels[locale][1],
    jstTimeText: t,
    jstWeekdayZh: wd,
  };
}

/**
 * Fast check for the "Open Now (JST)" live map filter.
 */
export function isStampOpenNow(spot: StampSpot, now: Date = new Date()): boolean {
  const res = evaluateStampStatus(spot, "en", now);
  return (
    res.kind === "open" ||
    res.kind === "always-open" ||
    res.kind === "closing-soon"
  );
}

export interface PlannedDateCheck {
  kind: "ok" | "closed-day" | "winter-warn";
  weekdayLabel: string;
  warning?: string;
}

/**
 * Evaluate whether a stamp spot has a weekday closure or winter closure warning
 * on a planned trip date (YYYY-MM-DD).
 */
export function evaluateStampForDate(
  spot: StampSpot,
  isoDate: string,
  locale: Locale = "zh-TW"
): PlannedDateCheck {
  const parts = isoDate.split("-").map((n) => parseInt(n, 10));
  const y = parts[0] || 2026;
  const m = parts[1] || 1;
  const d = parts[2] || 1;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt.getUTCDay();
  const wd = WEEKDAYS_BY_LOCALE[locale][weekday];

  if (spot.is24h) {
    return { kind: "ok", weekdayLabel: wd };
  }

  if (spot.winterClosed && (m === 12 || m <= 3)) {
    const msgs: Record<Locale, string> = {
      "zh-TW": `冬季（${m}月）可能休館或積雪封山`,
      "zh-CN": `冬季（${m}月）可能休馆或积雪封山`,
      ja: `冬期（${m}月）は休館・積雪の可能性`,
      ko: `동절기(${m}월) 휴관·적설 가능성`,
      en: `Possible winter closure (month ${m})`,
    };
    return { kind: "winter-warn", weekdayLabel: wd, warning: msgs[locale] };
  }

  if (spot.closedWeekdays.includes(weekday)) {
    const msgs: Record<Locale, string> = {
      "zh-TW": `週${wd}可能公休，建議調換日期或確認替代點`,
      "zh-CN": `周${wd}可能公休，建议调换日期或确认替代点`,
      ja: `${wd}曜日は休館日の可能性あり`,
      ko: `${wd}요일 휴관 가능성 — 일정 조정 권장`,
      en: `Typically closed on ${wd} — verify backup spot`,
    };
    return { kind: "closed-day", weekdayLabel: wd, warning: msgs[locale] };
  }

  return { kind: "ok", weekdayLabel: wd };
}

/**
 * Official Google Maps multi-stop route URL (up to 9 waypoints + origin + destination).
 */
export function buildGoogleMapsMultiStopUrl(
  points: { lat: number; lng: number }[]
): string {
  if (points.length === 0) return "https://www.google.com/maps";
  if (points.length === 1) {
    return buildGoogleMapsDirectionUrl(points[0].lat, points[0].lng);
  }
  const first = points[0];
  const last = points[points.length - 1];
  const middle = points.slice(1, -1).slice(0, 8);
  const base = `https://www.google.com/maps/dir/?api=1&origin=${first.lat},${first.lng}&destination=${last.lat},${last.lng}`;
  if (middle.length === 0) return base;
  const wp = middle.map((p) => `${p.lat},${p.lng}`).join("|");
  return `${base}&waypoints=${encodeURIComponent(wp)}`;
}

/**
 * Official Google Maps Directions URL using exact decimal coordinates.
 * Avoids invalid `Name@lat,lng` syntax and avoids forcing walking mode across oceans.
 */
export function buildGoogleMapsDirectionUrl(
  lat: number,
  lng: number
): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/**
 * Official Google Maps Place Pin URL for inspecting exact spot location from anywhere.
 */
export function buildGoogleMapsPlaceUrl(
  lat: number,
  lng: number,
  labelJa?: string
): string {
  if (labelJa) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function toKanjiNumber(num: number): string {
  const digits = ["〇", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  return String(num)
    .padStart(3, "〇")
    .split("")
    .map((ch) => (ch >= "0" && ch <= "9" ? digits[Number(ch)] : ch))
    .join("");
}

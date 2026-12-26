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

/**
 * Official Cabinet Office of Japan National Holidays (2025–2028) including
 * substitute holidays (振替休日) and citizen's holidays (国民の休日).
 * Used to avoid false "closed on Monday" warnings on Monday public holidays
 * and to warn travelers about Tuesday substitute closures (火曜振替休館).
 */
const JAPAN_NATIONAL_HOLIDAYS = new Set<string>([
  // 2025
  "2025-01-01", "2025-01-13", "2025-02-11", "2025-02-23", "2025-02-24",
  "2025-03-20", "2025-04-29", "2025-05-03", "2025-05-04", "2025-05-05",
  "2025-05-06", "2025-07-21", "2025-08-11", "2025-09-15", "2025-09-23",
  "2025-10-13", "2025-11-03", "2025-11-23", "2025-11-24",
  // 2026
  "2026-01-01", "2026-01-12", "2026-02-11", "2026-02-23", "2026-03-20",
  "2026-04-29", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06",
  "2026-07-20", "2026-08-11", "2026-09-21", "2026-09-22", "2026-09-23",
  "2026-10-12", "2026-11-03", "2026-11-23",
  // 2027
  "2027-01-01", "2027-01-11", "2027-02-11", "2027-02-23", "2027-03-21",
  "2027-03-22", "2027-04-29", "2027-05-03", "2027-05-04", "2027-05-05",
  "2027-07-19", "2027-08-11", "2027-09-20", "2027-09-23", "2027-10-11",
  "2027-11-03", "2027-11-23",
  // 2028
  "2028-01-01", "2028-01-10", "2028-02-11", "2028-02-23", "2028-03-20",
  "2028-04-29", "2028-05-03", "2028-05-04", "2028-05-05", "2028-07-17",
  "2028-08-11", "2028-09-18", "2028-09-22", "2028-10-09", "2028-11-03",
  "2028-11-23",
]);

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isJapanYearEndNewYear(month: number, day: number): boolean {
  return (month === 12 && day >= 29) || (month === 1 && day <= 3);
}

export function isJapanNationalHoliday(isoDate: string): boolean {
  return JAPAN_NATIONAL_HOLIDAYS.has(isoDate);
}

function getPreviousIsoDate(year: number, month: number, day: number): string {
  const prev = new Date(Date.UTC(year, month - 1, day - 1));
  return formatIsoDate(
    prev.getUTCFullYear(),
    prev.getUTCMonth() + 1,
    prev.getUTCDate()
  );
}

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
  const isoDate = formatIsoDate(year, month, day);
  return {
    year,
    month,
    day,
    isoDate,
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

  // Japanese Year-End / New Year closure (Dec 29 – Jan 3): almost all staffed castle desks close
  if (isJapanYearEndNewYear(jst.month, jst.day)) {
    const labels: Record<Locale, [string, string]> = {
      "zh-TW": ["年末年始可能休館（12/29–1/3）", `日本時間 ${t}・日本公營設施多於年末年初休館，出發前請確認官網或替代點`],
      "zh-CN": ["年末年初可能休馆（12/29–1/3）", `日本时间 ${t}・日本公营设施多于年末年初休馆，出发前请确认官网或替代点`],
      ja: ["年末年始休館の可能性（12/29–1/3）", `日本時間 ${t}・年末・年始は多くの施設が休館します。代替設置場所をご確認ください`],
      ko: ["연말연시 휴관 가능성 (12/29–1/3)", `일본 시간 ${t} · 일본 공공시설 다수가 휴관하므로 공식 안내 또는 대체 장소를 확인하세요`],
      en: ["Year-End / New Year Closure (Dec 29–Jan 3)", `JST ${t} · Most staffed Japanese castle desks close over New Year — verify backup spot`],
    };
    return {
      kind: "closed-day",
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

  const isTodayHoliday = isJapanNationalHoliday(jst.isoDate);
  const prevIso = getPreviousIsoDate(jst.year, jst.month, jst.day);
  const isTueAfterMonHoliday =
    jst.weekday === 2 &&
    !isTodayHoliday &&
    spot.closedWeekdays.includes(1) &&
    isJapanNationalHoliday(prevIso);

  // Tuesday substitute closure when Monday was a national holiday (月曜祝日 -> 火曜振替休館)
  if (isTueAfterMonHoliday) {
    const labels: Record<Locale, [string, string]> = {
      "zh-TW": ["今日可能振替休館（昨日週一假日）", `日本時間 ${t}・週一休館設施遇國定假日多順延至週二休館，請確認官網或替代點`],
      "zh-CN": ["今日可能调休闭馆（昨日周一假日）", `日本时间 ${t}・周一休馆设施遇法定假日多顺延至周二闭馆，请确认官网或替代点`],
      ja: ["本日（火）は振替休館日の可能性", `日本時間 ${t}・月曜が祝日だったため翌平日に休館となる施設があります`],
      ko: ["오늘(화) 대체 휴관 가능성", `일본 시간 ${t} · 어제(월) 일본 공휴일로 인해 화요일 대체 휴관일 수 있습니다`],
      en: ["Possible Tue Substitute Closure", `JST ${t} · Monday was a Japanese national holiday — Monday-closed desks often close Tuesday instead`],
    };
    return {
      kind: "closed-day",
      labelZh: labels[locale][0],
      detailZh: labels[locale][1],
      jstTimeText: t,
      jstWeekdayZh: wd,
    };
  }

  // Monday holiday exception: Monday-closed castle museums normally open on Monday national holidays
  const isMonHolidayOpenException =
    jst.weekday === 1 && isTodayHoliday && spot.closedWeekdays.includes(1) && !spot.closedWeekdays.includes(0);

  if (spot.closedWeekdays.includes(jst.weekday) && !isMonHolidayOpenException) {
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

  const holidayNoteSuffix: Record<Locale, string> = {
    "zh-TW": "・今日日本國定假日（週一通常照常開館）",
    "zh-CN": "・今日日本法定假日（周一通常照常开馆）",
    ja: "・祝日のため開館の可能性あり（翌平日休）",
    ko: " · 일본 공휴일 (월요일 정상 개관 가능)",
    en: " · JP National Holiday (typically open today)",
  };
  const monHolidayExtra = isMonHolidayOpenException ? holidayNoteSuffix[locale] : "";

  const openMin = parseHm(spot.openTime);
  const closeMin = parseHm(spot.closeTime);

  if (jst.totalMinutes >= openMin && jst.totalMinutes < closeMin) {
    const remaining = closeMin - jst.totalMinutes;
    if (remaining <= 60) {
      const labels: Record<Locale, [string, string]> = {
        "zh-TW": [`即將打烊（尚餘 ${remaining} 分鐘）`, `日本時間 ${t}・今日開放至 ${spot.closeTime}${monHolidayExtra}`],
        "zh-CN": [`即将闭馆（剩余 ${remaining} 分钟）`, `日本时间 ${t}・今日开放至 ${spot.closeTime}${monHolidayExtra}`],
        ja: [`まもなく終了（残り ${remaining} 分）`, `日本時間 ${t}・本日は ${spot.closeTime} まで${monHolidayExtra}`],
        ko: [`곧 마감 (약 ${remaining}분 남음)`, `일본 시간 ${t} · 오늘 ${spot.closeTime}까지${monHolidayExtra}`],
        en: [`Closing Soon (${remaining}m left)`, `JST ${t} · Closes at ${spot.closeTime}${monHolidayExtra}`],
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
      "zh-TW": ["現在可蓋章（營業中）", `日本時間 ${t}・距離閉館尚餘 ${hrs} 小時 ${mins} 分（至 ${spot.closeTime}）${monHolidayExtra}`],
      "zh-CN": ["现在可盖章（营业中）", `日本时间 ${t}・距离闭馆剩余 ${hrs} 小时 ${mins} 分（至 ${spot.closeTime}）${monHolidayExtra}`],
      ja: ["現在押印可能（営業中）", `日本時間 ${t}・閉館まであと ${hrs}時間${mins}分（${spot.closeTime}迄）${monHolidayExtra}`],
      ko: ["현재 스탬프 가능 (영업 중)", `일본 시간 ${t} · 마감까지 ${hrs}시간 ${mins}분 남음 (${spot.closeTime}까지)${monHolidayExtra}`],
      en: ["Open Now for Stamping", `JST ${t} · ${hrs}h ${mins}m left (closes ${spot.closeTime})${monHolidayExtra}`],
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
      "zh-TW": [`尚未開館（${spot.openTime} 開放）`, `日本時間 ${t}・距離開館尚餘 ${hrs > 0 ? `${hrs} 小時 ` : ""}${mins} 分${monHolidayExtra}`],
      "zh-CN": [`尚未开馆（${spot.openTime} 开放）`, `日本时间 ${t}・距离开馆剩余 ${hrs > 0 ? `${hrs} 小时 ` : ""}${mins} 分${monHolidayExtra}`],
      ja: [`開館前（${spot.openTime} 開始）`, `日本時間 ${t}・開館まであと ${hrs > 0 ? `${hrs}時間` : ""}${mins}分${monHolidayExtra}`],
      ko: [`개관 전 (${spot.openTime} 오픈)`, `일본 시간 ${t} · 개관까지 ${hrs > 0 ? `${hrs}시간 ` : ""}${mins}분 남음${monHolidayExtra}`],
      en: [`Opens at ${spot.openTime} JST`, `JST ${t} · Opens in ${hrs > 0 ? `${hrs}h ` : ""}${mins}m${monHolidayExtra}`],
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
 * Evaluate whether a stamp spot has a Year-End/New Year, substitute holiday,
 * regular weekday closure, or winter closure warning on a planned trip date (YYYY-MM-DD).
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
  const normalizedIso = formatIsoDate(y, m, d);

  if (spot.is24h) {
    return { kind: "ok", weekdayLabel: wd };
  }

  if (isJapanYearEndNewYear(m, d)) {
    const msgs: Record<Locale, string> = {
      "zh-TW": "年末年始（12/29–1/3）多數公營設施休館，請務必確認替代印章點",
      "zh-CN": "年末年初（12/29–1/3）多数公营设施休馆，请务必确认替代印章点",
      ja: "年末年始（12/29〜1/3）は休館の可能性が高いため代替場所をご確認ください",
      ko: "연말연시(12/29–1/3) 휴관 가능성이 높으니 대체 장소를 확인하세요",
      en: "Year-End / New Year period (Dec 29–Jan 3): most desks close — check backup",
    };
    return { kind: "closed-day", weekdayLabel: wd, warning: msgs[locale] };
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

  const isHoliday = isJapanNationalHoliday(normalizedIso);
  const prevIso = getPreviousIsoDate(y, m, d);
  const isTueAfterMonHoliday =
    weekday === 2 &&
    !isHoliday &&
    spot.closedWeekdays.includes(1) &&
    isJapanNationalHoliday(prevIso);

  if (isTueAfterMonHoliday) {
    const msgs: Record<Locale, string> = {
      "zh-TW": "前日為日本週一國定假日，此日（週二）可能振替休館",
      "zh-CN": "前日为日本周一法定假日，此日（周二）可能调休闭馆",
      ja: "前日の月曜祝日に伴い火曜振替休館の可能性あり",
      ko: "전날 일본 월요일 공휴일로 화요일 대체 휴관 가능성",
      en: "Tue after JP Monday holiday — likely substitute closing day",
    };
    return { kind: "closed-day", weekdayLabel: wd, warning: msgs[locale] };
  }

  const isMonHolidayOpenException =
    weekday === 1 && isHoliday && spot.closedWeekdays.includes(1) && !spot.closedWeekdays.includes(0);

  if (spot.closedWeekdays.includes(weekday) && !isMonHolidayOpenException) {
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
export function buildGoogleMapsPlaceUrl(lat: number, lng: number): string {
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

import type { Castle, Locale, StampSpot } from "@/types/castle";
import { REGION_NAMES } from "./translations";
import { formatDistance } from "@/lib/jstHours";

// All 47 Japanese prefectures localized across 5 languages
export const PREFECTURE_NAMES: Record<
  string,
  { "zh-TW": string; "zh-CN": string; ja: string; ko: string; en: string }
> = {
  "01": { "zh-TW": "北海道", "zh-CN": "北海道", ja: "北海道", ko: "홋카이도", en: "Hokkaido" },
  "02": { "zh-TW": "青森縣", "zh-CN": "青森县", ja: "青森県", ko: "아오모리현", en: "Aomori" },
  "03": { "zh-TW": "岩手縣", "zh-CN": "岩手县", ja: "岩手県", ko: "이와테현", en: "Iwate" },
  "04": { "zh-TW": "宮城縣", "zh-CN": "宫城县", ja: "宮城県", ko: "미야기현", en: "Miyagi" },
  "05": { "zh-TW": "秋田縣", "zh-CN": "秋田县", ja: "秋田県", ko: "아키타현", en: "Akita" },
  "06": { "zh-TW": "山形縣", "zh-CN": "山形县", ja: "山形県", ko: "야마가타현", en: "Yamagata" },
  "07": { "zh-TW": "福島縣", "zh-CN": "福岛县", ja: "福島県", ko: "후쿠시마현", en: "Fukushima" },
  "08": { "zh-TW": "茨城縣", "zh-CN": "茨城县", ja: "茨城県", ko: "이바라키현", en: "Ibaraki" },
  "09": { "zh-TW": "栃木縣", "zh-CN": "栃木县", ja: "栃木県", ko: "도치기현", en: "Tochigi" },
  "10": { "zh-TW": "群馬縣", "zh-CN": "群马县", ja: "群馬県", ko: "군마현", en: "Gunma" },
  "11": { "zh-TW": "埼玉縣", "zh-CN": "埼玉县", ja: "埼玉県", ko: "사이타마현", en: "Saitama" },
  "12": { "zh-TW": "千葉縣", "zh-CN": "千叶县", ja: "千葉県", ko: "지바현", en: "Chiba" },
  "13": { "zh-TW": "東京都", "zh-CN": "东京都", ja: "東京都", ko: "도쿄도", en: "Tokyo" },
  "14": { "zh-TW": "神奈川縣", "zh-CN": "神奈川县", ja: "神奈川県", ko: "가나가와현", en: "Kanagawa" },
  "15": { "zh-TW": "新潟縣", "zh-CN": "新潟县", ja: "新潟県", ko: "니가타현", en: "Niigata" },
  "16": { "zh-TW": "富山縣", "zh-CN": "富山县", ja: "富山県", ko: "도야마현", en: "Toyama" },
  "17": { "zh-TW": "石川縣", "zh-CN": "石川县", ja: "石川県", ko: "이시카와현", en: "Ishikawa" },
  "18": { "zh-TW": "福井縣", "zh-CN": "福井县", ja: "福井県", ko: "후쿠이현", en: "Fukui" },
  "19": { "zh-TW": "山梨縣", "zh-CN": "山梨县", ja: "山梨県", ko: "야마나시현", en: "Yamanashi" },
  "20": { "zh-TW": "長野縣", "zh-CN": "长野县", ja: "長野県", ko: "나가노현", en: "Nagano" },
  "21": { "zh-TW": "岐阜縣", "zh-CN": "岐阜县", ja: "岐阜県", ko: "기후현", en: "Gifu" },
  "22": { "zh-TW": "靜岡縣", "zh-CN": "静冈县", ja: "静岡県", ko: "시즈오카현", en: "Shizuoka" },
  "23": { "zh-TW": "愛知縣", "zh-CN": "爱知县", ja: "愛知県", ko: "아이치현", en: "Aichi" },
  "24": { "zh-TW": "三重縣", "zh-CN": "三重县", ja: "三重県", ko: "미에현", en: "Mie" },
  "25": { "zh-TW": "滋賀縣", "zh-CN": "滋贺县", ja: "滋賀県", ko: "시가현", en: "Shiga" },
  "26": { "zh-TW": "京都府", "zh-CN": "京都府", ja: "京都府", ko: "교토부", en: "Kyoto" },
  "27": { "zh-TW": "大阪府", "zh-CN": "大阪府", ja: "大阪府", ko: "오사카부", en: "Osaka" },
  "28": { "zh-TW": "兵庫縣", "zh-CN": "兵库县", ja: "兵庫県", ko: "효고현", en: "Hyogo" },
  "29": { "zh-TW": "奈良縣", "zh-CN": "奈良县", ja: "奈良県", ko: "나라현", en: "Nara" },
  "30": { "zh-TW": "和歌山縣", "zh-CN": "和歌山县", ja: "和歌山県", ko: "와카야마현", en: "Wakayama" },
  "31": { "zh-TW": "鳥取縣", "zh-CN": "鸟取县", ja: "鳥取県", ko: "돗토리현", en: "Tottori" },
  "32": { "zh-TW": "島根縣", "zh-CN": "岛根县", ja: "島根県", ko: "시마네현", en: "Shimane" },
  "33": { "zh-TW": "岡山縣", "zh-CN": "冈山县", ja: "岡山県", ko: "오카야마현", en: "Okayama" },
  "34": { "zh-TW": "廣島縣", "zh-CN": "广岛县", ja: "広島県", ko: "히로시마현", en: "Hiroshima" },
  "35": { "zh-TW": "山口縣", "zh-CN": "山口县", ja: "山口県", ko: "야마구치현", en: "Yamaguchi" },
  "36": { "zh-TW": "德島縣", "zh-CN": "德岛县", ja: "徳島県", ko: "도쿠시마현", en: "Tokushima" },
  "37": { "zh-TW": "香川縣", "zh-CN": "香川县", ja: "香川県", ko: "가가와현", en: "Kagawa" },
  "38": { "zh-TW": "愛媛縣", "zh-CN": "爱媛县", ja: "愛媛県", ko: "에히메현", en: "Ehime" },
  "39": { "zh-TW": "高知縣", "zh-CN": "高知县", ja: "高知県", ko: "고치현", en: "Kochi" },
  "40": { "zh-TW": "福岡縣", "zh-CN": "福冈县", ja: "福岡県", ko: "후쿠오카현", en: "Fukuoka" },
  "41": { "zh-TW": "佐賀縣", "zh-CN": "佐贺县", ja: "佐賀県", ko: "사가현", en: "Saga" },
  "42": { "zh-TW": "長崎縣", "zh-CN": "长崎县", ja: "長崎県", ko: "나가사키현", en: "Nagasaki" },
  "43": { "zh-TW": "熊本縣", "zh-CN": "熊本县", ja: "熊本県", ko: "구마모토현", en: "Kumamoto" },
  "44": { "zh-TW": "大分縣", "zh-CN": "大分县", ja: "大分県", ko: "오이타현", en: "Oita" },
  "45": { "zh-TW": "宮崎縣", "zh-CN": "宫崎县", ja: "宮崎県", ko: "미야자키현", en: "Miyazaki" },
  "46": { "zh-TW": "鹿兒島縣", "zh-CN": "鹿儿岛县", ja: "鹿児島県", ko: "가고시마현", en: "Kagoshima" },
  "47": { "zh-TW": "沖繩縣", "zh-CN": "冲绳县", ja: "沖縄県", ko: "오키나와현", en: "Okinawa" },
};

const TAG_MAP: Record<string, Record<Locale, string>> = {
  現存12天守: {
    "zh-TW": "現存12天守",
    "zh-CN": "现存12天守",
    ja: "現存12天守",
    ko: "현존 12천수",
    en: "12 Original Keeps",
  },
  國寶5城: {
    "zh-TW": "國寶5城",
    "zh-CN": "国宝5城",
    ja: "国宝5城",
    ko: "국보 5성",
    en: "5 National Treasures",
  },
  世界遺產: {
    "zh-TW": "世界遺產",
    "zh-CN": "世界遗产",
    ja: "世界遺産",
    ko: "세계유산",
    en: "UNESCO",
  },
  日本三大名城: {
    "zh-TW": "日本三大名城",
    "zh-CN": "日本三大名城",
    ja: "日本三大名城",
    ko: "일본 3대 명성",
    en: "Three Great Castles",
  },
  日本三大山城: {
    "zh-TW": "日本三大山城",
    "zh-CN": "日本三大山城",
    ja: "日本三大山城",
    ko: "일본 3대 산성",
    en: "Three Mountain Castles",
  },
  日本三大水城: {
    "zh-TW": "日本三大水城",
    "zh-CN": "日本三大水城",
    ja: "日本三大水城",
    ko: "일본 3대 수성",
    en: "Three Water Castles",
  },
  日本三大平山城: {
    "zh-TW": "日本三大平山城",
    "zh-CN": "日本三大平山城",
    ja: "日本三大平山城",
    ko: "일본 3대 평산성",
    en: "Three Hilltop Castles",
  },
  特別史跡: {
    "zh-TW": "特別史跡",
    "zh-CN": "特别史迹",
    ja: "特別史跡",
    ko: "특별사적",
    en: "Special Historic Site",
  },
  櫻花名所: {
    "zh-TW": "櫻花名所",
    "zh-CN": "樱花名所",
    ja: "さくら名所",
    ko: "벚꽃 명소",
    en: "Sakura Spot",
  },
};

const CASTLE_TYPE_MAP: Record<string, Record<Locale, string>> = {
  平山城: {
    "zh-TW": "平山城",
    "zh-CN": "平山城",
    ja: "平山城",
    ko: "평산성",
    en: "Hilltop Castle",
  },
  山城: {
    "zh-TW": "山城",
    "zh-CN": "山城",
    ja: "山城",
    ko: "산성",
    en: "Mountain Castle",
  },
  平城: {
    "zh-TW": "平城",
    "zh-CN": "平城",
    ja: "平城",
    ko: "평성",
    en: "Flatland Castle",
  },
  丘城: {
    "zh-TW": "丘城",
    "zh-CN": "丘城",
    ja: "丘城",
    ko: "구릉성",
    en: "Hill Castle",
  },
  "水城・海城": {
    "zh-TW": "水城・海城",
    "zh-CN": "水城・海城",
    ja: "水城・海城",
    ko: "수성·해성",
    en: "Water / Coastal Castle",
  },
  "チャシ（蝦夷堡壘）": {
    "zh-TW": "チャシ（蝦夷堡壘）",
    "zh-CN": "查希（虾夷堡垒）",
    ja: "チャシ",
    ko: "차시 (아이누 요새)",
    en: "Ainu Chashi Fort",
  },
  "グスク（琉球城）": {
    "zh-TW": "グスク（琉球城）",
    "zh-CN": "御城（琉球城）",
    ja: "グスク",
    ko: "구스쿠 (류큐 성)",
    en: "Ryukyu Gusuku",
  },
  "館・居館": {
    "zh-TW": "館・居館",
    "zh-CN": "馆・居馆",
    ja: "館・居館",
    ko: "관·거관",
    en: "Fortified Manor",
  },
  "砲台・台場": {
    "zh-TW": "砲台・台場",
    "zh-CN": "炮台・台场",
    ja: "砲台・台場",
    ko: "포대·다이바",
    en: "Coastal Battery",
  },
  古代山城: {
    "zh-TW": "古代山城",
    "zh-CN": "古代山城",
    ja: "古代山城",
    ko: "고대 산성",
    en: "Ancient Mountain Fort",
  },
  陣屋: {
    "zh-TW": "陣屋",
    "zh-CN": "阵屋",
    ja: "陣屋",
    ko: "진야",
    en: "Jinya Outpost",
  },
};

// Lightweight Traditional -> Simplified character converter for fallback CJK display
const TRAD_TO_SIMP: Record<string, string> = {
  國:"国", 縣:"县", 廣:"广", 澤:"泽", 濱:"滨", 櫻:"樱", 關:"关", 瀧:"泷", 邊:"边",
  龍:"龙", 龜:"龟", 豐:"丰", 發:"发", 觀:"观", 條:"条", 鹽:"盐", 藥:"药", 總:"总",
  經:"经", 繪:"绘", 鐵:"铁", 錢:"钱", 藏:"藏", 藝:"艺", 榮:"荣", 稻:"稻", 讚:"赞",
  隱:"隐", 對:"对", 礪:"砺", 驒:"騨", 攝:"摄", 氣:"气", 營:"营", 廳:"厅",
  處:"处", 賣:"卖", 圖:"图", 鄉:"乡", 歷:"历", 實:"实", 寶:"宝", 廢:"废",
  舊:"旧", 傳:"传", 戰:"战", 變:"变", 淺:"浅", 澀:"涩", 德:"德", 齋:"斋", 齊:"齐",
  瀨:"濑", 狹:"狭", 滿:"满", 溪:"溪", 灣:"湾", 譽:"誉", 讀:"读", 萬:"万", 與:"与",
  兩:"两", 續:"续", 現:"现", 築:"筑", 遺:"遗", 構:"构", 產:"产", 跡:"迹",
  東:"东", 島:"岛", 靜:"静", 愛:"爱", 沖:"冲", 繩:"绳", 兒:"儿", 長:"长",
  岡:"冈", 鳥:"鸟", 賀:"贺", 備:"备", 設:"设", 開:"开", 館:"馆", 門:"门", 間:"间",
  時:"时", 週:"周", 離:"离", 遠:"远", 導:"导", 覽:"览", 區:"区", 免:"免",
  購:"购", 務:"务", 資:"资", 訊:"讯", 護:"护", 園:"园", 橋:"桥", 鎮:"镇",
  華:"华", 陽:"阳", 陰:"阴", 陸:"陆", 奧:"奥", 飛:"飞", 濃:"浓", 駿:"骏",
  薩:"萨", 內:"内", 戶:"户", 紀:"纪", 號:"号", 稱:"称",
  別:"别", 餘:"余", 約:"约", 議:"议", 網:"网", 頁:"页",
};

export function toSimplifiedQuick(text: string): string {
  if (!text) return "";
  let out = "";
  for (const ch of text) {
    out += TRAD_TO_SIMP[ch] || ch;
  }
  return out;
}

export function getCastleName(castle: Castle, locale: Locale): string {
  switch (locale) {
    case "ja":
      return castle.nameJa;
    case "zh-CN":
      return castle.nameZhCn || toSimplifiedQuick(castle.nameZh);
    case "ko":
      return castle.nameKo || castle.nameJa;
    case "en":
      return castle.nameEn || castle.nameJa;
    default:
      return castle.nameZh;
  }
}

export function getPrefectureName(prefCode: string, locale: Locale, fallback = ""): string {
  const rec = PREFECTURE_NAMES[prefCode];
  if (!rec) return fallback;
  return rec[locale];
}

export function getPrefectureShort(prefCode: string, locale: Locale): string {
  const full = getPrefectureName(prefCode, locale);
  if (locale === "en") return full.length > 7 ? full.slice(0, 7) : full;
  if (locale === "ko") return full.replace(/(현|부|도)$/, "");
  return full.replace(/[都道縣県府县]$/g, "");
}

export function getCastleTypeLabel(castleType: string, locale: Locale): string {
  const entry = CASTLE_TYPE_MAP[castleType];
  if (entry) return entry[locale];
  return locale === "zh-CN" ? toSimplifiedQuick(castleType) : castleType;
}

export function getTagLabel(tag: string, locale: Locale): string {
  const entry = TAG_MAP[tag];
  if (entry) return entry[locale];
  return locale === "zh-CN" ? toSimplifiedQuick(tag) : tag;
}

export function getCastleSummary(castle: Castle, locale: Locale): string {
  if (locale === "zh-TW") return castle.summaryZh;
  if (locale === "zh-CN") {
    return castle.summaryZhCn || toSimplifiedQuick(castle.summaryZh);
  }
  if (locale === "ja") {
    return (
      castle.summaryJa ||
      `${castle.prefectureJa}${castle.cityJa}に位置する${
        castle.series === "100" ? "日本100名城" : "続日本100名城"
      }。`
    );
  }
  if (locale === "ko") {
    if (castle.summaryKo) return castle.summaryKo;
    const pref = getPrefectureName(castle.prefectureCode, "ko");
    const type = getCastleTypeLabel(castle.castleType, "ko");
    const series = castle.series === "100" ? "일본 100명성" : "속 일본 100명성";
    return `${pref}에 위치한 ${type}으로, 일본성곽협회가 선정한 ${series}(No.${castle.code})입니다.`;
  }
  // English
  if (castle.summaryEn) return castle.summaryEn;
  const prefEn = getPrefectureName(castle.prefectureCode, "en");
  const typeEn = getCastleTypeLabel(castle.castleType, "en");
  const seriesEn =
    castle.series === "100"
      ? "Japan's 100 Famous Castles"
      : "Continued 100 Famous Castles";
  return `${getCastleName(castle, "en")} is a historic ${typeEn.toLowerCase()} located in ${prefEn} Prefecture (${REGION_NAMES.en[castle.regionId]}), listed as No.${castle.code} in ${seriesEn}.`;
}

export function getStampSpotName(spot: StampSpot, locale: Locale): string {
  if (locale === "zh-TW") return spot.nameZh;
  if (locale === "zh-CN") return toSimplifiedQuick(spot.nameZh);
  // For ja / ko / en, authentic Japanese facility name is essential so travelers recognize signage in Japan!
  return spot.nameJa;
}

export function getStampClosedNote(spot: StampSpot, locale: Locale): string {
  if (locale === "zh-TW") return spot.closedNoteZh;
  if (locale === "zh-CN") return toSimplifiedQuick(spot.closedNoteZh);
  if (locale === "ja") {
    if (spot.is24h) return "屋外・開放スペース（24時間押印可能）";
    if (spot.closedWeekdays.includes(0) && spot.closedWeekdays.includes(6)) {
      return "土日祝休館（守衛室または代替場所を確認）";
    }
    if (spot.closedWeekdays.includes(1)) {
      return "月曜休館の場合あり（祝日の場合は翌平日・年末年始休）";
    }
    return "原則無休（年末年始を除く）";
  }
  if (locale === "ko") {
    if (spot.is24h) return "야외 / 개방 공간 24시간 스탬프 날인 가능";
    if (spot.closedWeekdays.includes(0) && spot.closedWeekdays.includes(6)) {
      return "주말·공휴일 휴무 (경비실 또는 대체 장소 확인)";
    }
    if (spot.closedWeekdays.includes(1)) {
      return "월요일 휴관 가능 (공휴일 시 익일 휴관, 연말연시 제외)";
    }
    return "연중무휴 (연말연시 제외)";
  }
  // English
  if (spot.is24h) return "Outdoor / open-access stamp box (24h)";
  if (spot.closedWeekdays.includes(0) && spot.closedWeekdays.includes(6)) {
    return "Closed Sat, Sun & national holidays (check security desk / backup)";
  }
  if (spot.closedWeekdays.includes(1)) {
    return "Typically closed Mondays (or next weekday if holiday) & New Year";
  }
  return "Open year-round (except year-end holidays)";
}

export function getStampWinterNote(spot: StampSpot, locale: Locale): string | undefined {
  if (!spot.winterClosed) return undefined;
  if (locale === "zh-TW") return spot.winterNoteZh;
  if (locale === "zh-CN") return toSimplifiedQuick(spot.winterNoteZh || "");
  if (locale === "ja") {
    return "冬季（12月〜3月頃）は積雪・冬期休館の可能性があります。代替設置場所をご確認ください。";
  }
  if (locale === "ko") {
    return "동절기(12~3월)에는 폭설·동계 휴관 가능성이 있으니 대체 스탬프 장소를 확인하세요.";
  }
  return "Winter advisory (Dec–Mar): facility or trail may close due to snow; check backup stamp desk.";
}

export function getStampTip(castle: Castle, locale: Locale): string {
  if (locale === "zh-TW") return castle.stampTipZh;
  if (locale === "zh-CN") return toSimplifiedQuick(castle.stampTipZh);

  const primary = castle.stamps[0];
  const backup = castle.stamps[1];
  if (!primary) return "";

  if (locale === "ja") {
    if (primary.isOffsite) {
      return `主なスタンプ設置場所「${primary.nameJa}」は城跡から約 ${formatDistance(
        primary.distanceFromCastleM
      )} 離れています。訪問前にルートを確認すると安心です。`;
    }
    if (primary.is24h) {
      return `「${primary.nameJa}」に常設されています。24時間押印可能ですが、念のため携帯スタンプ台の持参もおすすめです。`;
    }
    if (backup) {
      return `「${primary.nameJa}」に設置されています。休館日や閉館時は「${backup.nameJa}」をご確認ください。`;
    }
    return `「${primary.nameJa}」（目安 ${primary.openTime}〜${primary.closeTime}）にて押印できます。`;
  }

  if (locale === "ko") {
    if (primary.isOffsite) {
      return `공식 스탬프 장소「${primary.nameJa}」는 성터에서 약 ${formatDistance(
        primary.distanceFromCastleM
      )} 떨어져 있습니다. 이동 동선을 미리 확인하세요.`;
    }
    if (primary.is24h) {
      return `「${primary.nameJa}」에 상시 비치되어 24시간 날인 가능합니다.`;
    }
    if (backup) {
      return `「${primary.nameJa}」에 비치되어 있으며, 휴관 시「${backup.nameJa}」를 이용할 수 있습니다.`;
    }
    return `「${primary.nameJa}」에서 스탬프를 찍을 수 있습니다 (참고 ${primary.openTime}–${primary.closeTime}).`;
  }

  // English
  if (primary.isOffsite) {
    return `Note: The official stamp desk "${primary.nameJa}" is located approx. ${formatDistance(
      primary.distanceFromCastleM
    )} from the castle ruins — plan your stop before or after hiking.`;
  }
  if (primary.is24h) {
    return `Available 24/7 at "${primary.nameJa}".`;
  }
  if (backup) {
    return `Located at "${primary.nameJa}". If closed, check the backup desk at "${backup.nameJa}".`;
  }
  return `Official stamp available at "${primary.nameJa}" (${primary.openTime}–${primary.closeTime} JST).`;
}

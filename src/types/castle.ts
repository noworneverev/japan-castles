export type Locale = "zh-TW" | "zh-CN" | "ja" | "ko" | "en";

export type ThemeMode = "light" | "dark";

export type CastleSeries = "100" | "zoku100";

export type RegionId =
  | "hokkaido"
  | "tohoku"
  | "kanto"
  | "chubu"
  | "kinki"
  | "chugoku"
  | "shikoku"
  | "kyushu";

export type SealMotif =
  | "tenshu"
  | "yamajiro"
  | "stonewall"
  | "star"
  | "gusuku"
  | "chashi"
  | "water";

export type SealShape = "square" | "round" | "octagon" | "vertical";

export interface StampSpot {
  id: string;
  nameJa: string;
  nameZh: string;
  lat: number;
  lng: number;
  isPrimary: boolean;
  isOffsite: boolean;
  distanceFromCastleM: number;
  openTime: string;
  closeTime: string;
  is24h: boolean;
  closedWeekdays: number[];
  closedNoteZh: string;
  winterClosed: boolean;
  winterNoteZh?: string;
  admissionRequired: boolean;
}

export interface Castle {
  id: number;
  code: string;
  series: CastleSeries;
  nameZh: string;
  nameZhCn?: string;
  nameJa: string;
  nameKo?: string;
  nameEn?: string;
  kana: string;
  alias?: string;
  regionId: RegionId;
  regionZh: string;
  prefectureCode: string;
  prefectureZh: string;
  prefectureJa: string;
  cityZh: string;
  cityJa: string;
  oldProvince: string;
  lat: number;
  lng: number;
  castleType: string;
  structureDetail?: string;
  builtYear?: string;
  lords?: string;
  remains?: string;
  difficulty: 1 | 2 | 3;
  tags: string[];
  summaryZh: string;
  summaryZhCn?: string;
  summaryJa?: string;
  summaryKo?: string;
  summaryEn?: string;
  stampTipZh: string;
  imageUrl: string;
  wikiUrlJa: string;
  sealMotif: SealMotif;
  sealShape: SealShape;
  stamps: StampSpot[];
}

export interface CheckInPhoto {
  id: string;
  dataUrl: string;
  caption?: string;
  takenAt: string;
}

export type FieldTagId =
  | "gojoin-available"
  | "ink-faint"
  | "easy-parking"
  | "hiking-shoes"
  | "free-stamp"
  | "bus-sparse";

export type GojoinEdition =
  | "standard"
  | "seasonal"
  | "limited"
  | "night"
  | "special";

export interface GojoinEntry {
  id: string;
  dataUrl: string;
  edition: GojoinEdition;
  acquiredAt: string;
  title?: string;
}

export interface TripPlan {
  date: string; // YYYY-MM-DD
  castleIds: number[];
}

export interface CheckInRecord {
  castleId: number;
  stampedAt: string;
  updatedAt: string;
  stampSpotName?: string;
  /** Optional photo/scan of the traveler's real physical 100 Famous Castles ink stamp or Gojoin */
  stampPhotoUrl?: string;
  /** Digital Gojoin (御城印) collection for this castle (supports multiple editions) */
  gojoin?: GojoinEntry[];
  /** Quick one-tap on-site field notes shared with fellow travelers */
  fieldTags?: FieldTagId[];
  rating: 1 | 2 | 3 | 4 | 5;
  weather?: "sunny" | "cloudy" | "rainy" | "sakura" | "autumn" | "snow";
  note: string;
  photos: CheckInPhoto[];
  verifiedByGps?: boolean;
  userDistanceM?: number;
}

export interface WishlistItem {
  castleId: number;
  addedAt: string;
  plannedNote?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  picture?: string;
  provider: "google";
}

export interface CommunitySettings {
  isPublic: boolean;
  displayName: string;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  totalCastles: number;
  count100: number;
  countZoku: number;
  existing12: number;
  national5: number;
  prefecturesCount: number;
  recentCastleIds: number[];
  updatedAt: string;
}

export interface PublicCheckIn {
  id: string; // `${uid}_${castleId}`
  uid: string;
  authorName: string;
  authorPhoto?: string;
  castleId: number;
  stampedAt: string;
  updatedAt: string;
  weather?: CheckInRecord["weather"];
  rating: 1 | 2 | 3 | 4 | 5;
  note: string;
  coverPhoto?: string;
  /** Up to 3 travel/Gojoin photos shared in Community Feed */
  photos?: string[];
  /** Dedicated compact physical ink stamp scan displayed separately as a neat seal */
  stampPhoto?: string;
  verifiedByGps?: boolean;
  fieldTags?: FieldTagId[];
  likes: Record<string, boolean>;
}

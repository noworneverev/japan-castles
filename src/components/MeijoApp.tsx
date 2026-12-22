"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Map as MapIcon,
  BookOpen,
  BarChart3,
  Users,
  Search,
  X,
  LocateFixed,
  Layers,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Stamp,
  AlertTriangle,
  SlidersHorizontal,
  User as UserIcon,
  ChevronUp,
  ChevronDown,
  Clock,
  Sun,
  Moon,
  Globe,
  Route,
} from "lucide-react";
import type {
  AuthUser,
  Castle,
  CheckInRecord,
  CommunitySettings,
  Locale,
  RegionId,
  ThemeMode,
  TripPlan,
  WishlistItem,
} from "@/types/castle";
import { CASTLES, CASTLE_BY_ID, REGIONS, haversineKm } from "@/data/castles";
import {
  deleteUserCheckIn,
  exportJournalBackup,
  importJournalBackup,
  loadUserCheckIns,
  loadUserWishlist,
  mergeGuestIntoNamespace,
  saveUserCheckIn,
  syncLocalCheckInsSnapshot,
  syncLocalWishlistSnapshot,
  toggleUserWishlist,
  type JournalBackupPayload,
} from "@/lib/storage/castleStore";
import {
  isFirebaseConfigured,
  signInWithGoogleFirebase,
  signOutFirebase,
  subscribeFirebaseAuth,
} from "@/lib/firebase/client";
import {
  deleteCheckInFromFirestore,
  pullCheckInsFromFirestore,
  pullWishlistFromFirestore,
  pushCheckInToFirestore,
  subscribeCheckInsFromFirestore,
  subscribeWishlistFromFirestore,
  syncWishlistItemToFirestore,
} from "@/lib/firebase/firestoreSync";
import {
  loadCommunitySettings,
  publishPublicCheckIn,
  publishPublicProfile,
  removeAllPublicData,
  removePublicCheckIn,
  republishAllPublicData,
  saveCommunitySettings,
} from "@/lib/firebase/communitySync";
import {
  cleanupCastlePhotosInCloud,
  collectCloudPhotoIds,
  hasInlineDataUrlImages,
  isPhotoCloudConfigured,
  uploadCheckInImagesToCloud,
} from "@/lib/photos/photoClient";
import {
  evaluateStampStatus,
  getJstParts,
  isStampOpenNow,
} from "@/lib/jstHours";
import { UI_COPY, LOCALES, REGION_NAMES } from "@/lib/i18n/translations";
import { GITHUB_REPO_URL } from "@/lib/seo";
import { MAX_BACKUP_FILE_BYTES } from "@/lib/security";
import {
  getCastleName,
  getCastleTypeLabel,
  getPrefectureName,
  getStampSpotName,
  getTagLabel,
} from "@/lib/i18n/castleText";
import type { MapThemeMode } from "./CastleMap";
import { CastleDetailCard } from "./CastleDetailCard";
import { CastleImage } from "./CastleImage";
import { CheckInModal } from "./CheckInModal";
import { StampBookView } from "./StampBookView";
import { ConquestDashboard } from "./ConquestDashboard";
import { CommunityView } from "./CommunityView";
import { AuthModal } from "./AuthModal";
import { GitHubIcon } from "./GitHubIcon";
import {
  TripPlannerModal,
  optimizeCastleRouteOrder,
} from "./TripPlannerModal";

const CastleMap = dynamic(
  () => import("./CastleMap").then((mod) => mod.CastleMap),
  {
    ssr: false,
    loading: () => (
      <div className="washi-paper flex h-full w-full items-center justify-center">
        <p className="text-ink-muted font-editorial text-base tracking-[0.25em]">
          名城手帖
        </p>
      </div>
    ),
  }
);

type ActiveTab = "map" | "stampbook" | "conquest" | "community";
type SeriesFilter = "all" | "100" | "zoku100";
type StatusFilter = "all" | "unstamped" | "stamped" | "wishlist";
type CuratedTag = "all" | "現存12天守" | "國寶5城" | "世界遺產" | "offsite";
type MobileSheetState = "collapsed" | "expanded";

function GoogleMiniG() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

export function MeijoApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("map");
  const [selectedCastle, setSelectedCastle] = useState<Castle | null>(null);
  const [activeStampIdx, setActiveStampIdx] = useState(0);
  const [checkInModalCastle, setCheckInModalCastle] = useState<Castle | null>(null);

  // Locale (5 languages) & Theme (Washi Day / Sumi Night)
  const [locale, setLocale] = useState<Locale>("zh-TW");
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  // Filters
  const [query, setQuery] = useState("");
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [curatedTag, setCuratedTag] = useState<CuratedTag>("all");
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [regionFilter, setRegionFilter] = useState<RegionId | "all">("all");
  const [prefectureFilter, setPrefectureFilter] = useState<string | "all">("all");
  const [sortByDistance, setSortByDistance] = useState(false);

  // Trip Route Planner
  const [tripPlan, setTripPlan] = useState<TripPlan>({
    date: "2026-04-01",
    castleIds: [],
  });
  const [tripModalOpen, setTripModalOpen] = useState(false);

  // Map & Responsive chrome
  const [mapTheme, setMapTheme] = useState<MapThemeMode>("washi");
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [mobileSheet, setMobileSheet] = useState<MobileSheetState>("collapsed");
  const sheetTouchStartYRef = useRef<number | null>(null);
  const [showMobileFilterBar, setShowMobileFilterBar] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{
    type:
      | "castle"
      | "dual-pin"
      | "region"
      | "japan"
      | "user"
      | "fit-filtered"
      | "fit-trip";
    castleId?: number;
    regionId?: RegionId;
    nonce: number;
  } | null>(null);

  // Firebase Auth & Persistent Records
  const [user, setUser] = useState<AuthUser | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [communitySettings, setCommunitySettings] = useState<CommunitySettings>({
    isPublic: true,
    displayName: "",
  });
  const communitySettingsRef = useRef<CommunitySettings>(communitySettings);
  useEffect(() => {
    communitySettingsRef.current = communitySettings;
  }, [communitySettings]);

  const [checkIns, setCheckIns] = useState<Record<number, CheckInRecord>>({});
  const checkInsRef = useRef<Record<number, CheckInRecord>>(checkIns);
  useEffect(() => {
    checkInsRef.current = checkIns;
  }, [checkIns]);
  const [wishlist, setWishlist] = useState<Record<number, WishlistItem>>({});
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const t = UI_COPY[locale];

  // Hydrate persisted Theme & Locale cleanly post-mount (zero SSR mismatch)
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const savedTheme = window.localStorage.getItem("meijo_theme") as ThemeMode | null;
      if (savedTheme === "dark" || savedTheme === "light") {
        setThemeMode(savedTheme);
        document.documentElement.classList.toggle("dark", savedTheme === "dark");
      }
      const savedLocale = window.localStorage.getItem("meijo_locale") as Locale | null;
      if (savedLocale && savedLocale in UI_COPY) {
        setLocale(savedLocale);
      }
      setFirebaseReady(isFirebaseConfigured());

      // Hydrate Trip Planner from localStorage (default date = tomorrow JST)
      const tomorrowJst = new Date(Date.now() + 33 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      try {
        const savedTripRaw = window.localStorage.getItem("meijo_trip_plan");
        if (savedTripRaw) {
          const parsed = JSON.parse(savedTripRaw) as Partial<TripPlan>;
          const validDate =
            typeof parsed.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
              ? parsed.date
              : tomorrowJst;
          const validIds = Array.isArray(parsed.castleIds)
            ? Array.from(
                new Set(
                  parsed.castleIds.filter(
                    (id): id is number => typeof id === "number" && CASTLE_BY_ID.has(id)
                  )
                )
              )
            : [];
          setTripPlan({
            date: validDate,
            castleIds: validIds,
          });
        } else {
          setTripPlan({ date: tomorrowJst, castleIds: [] });
        }
      } catch {
        setTripPlan({ date: tomorrowJst, castleIds: [] });
      }

      // Deep-link support from static SEO castle pages (e.g. /?castle=59)
      const castleParam = new URLSearchParams(window.location.search).get("castle");
      if (castleParam) {
        const parsedId = Number.parseInt(castleParam, 10);
        const target = CASTLE_BY_ID.get(parsedId);
        if (target) {
          setSelectedCastle(target);
          setActiveStampIdx(0);
          setActiveTab("map");
          setIsDesktopSidebarOpen(true);
          setMobileSheet("expanded");
          setFocusRequest({
            type: "castle",
            castleId: target.id,
            nonce: Date.now(),
          });
        }
      }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  // Sync HTML lang attribute & document title with selected language
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = UI_COPY[locale].docTitle;
  }, [locale]);

  // Close language popover when clicking outside
  useEffect(() => {
    if (!langMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [langMenuOpen]);

  const handleToggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next: ThemeMode = prev === "light" ? "dark" : "light";
      document.documentElement.classList.toggle("dark", next === "dark");
      window.localStorage.setItem("meijo_theme", next);
      return next;
    });
  }, []);

  const handleChangeLocale = useCallback((nextLoc: Locale) => {
    setLocale(nextLoc);
    window.localStorage.setItem("meijo_locale", nextLoc);
    setLangMenuOpen(false);
  }, []);

  // Live JST Clock ticker (post-mount to prevent SSR hydration mismatch)
  const [jstTick, setJstTick] = useState(0);
  const [jstNow, setJstNow] = useState<ReturnType<typeof getJstParts> | null>(null);
  useEffect(() => {
    const updateClock = () => {
      setJstNow(getJstParts(new Date(), locale));
      setJstTick((tick) => tick + 1);
    };
    const raf = requestAnimationFrame(updateClock);
    const id = setInterval(updateClock, 30000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, [locale]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Subscribe to Firebase Google Auth state
  useEffect(() => {
    const unsub = subscribeFirebaseAuth((fbUser) => {
      setUser(fbUser);
    });
    return () => unsub();
  }, []);

  const storageNamespace = user?.id || "guest";

  // Load local records & enable real-time bidirectional Cloud Firestore sync when signed in
  useEffect(() => {
    let active = true;
    let unsubCheckIns: (() => void) | null = null;
    let unsubWishlist: (() => void) | null = null;

    (async () => {
      setSyncError(null);
      let mergedGuestCheckInSet = new Set<number>();
      let mergedGuestWishlistSet = new Set<number>();
      if (storageNamespace !== "guest") {
        const mergedGuest = await mergeGuestIntoNamespace(storageNamespace);
        mergedGuestCheckInSet = new Set(mergedGuest.mergedCheckInIds);
        mergedGuestWishlistSet = new Set(mergedGuest.mergedWishlistIds);
      }
      const [localCheckIns, localWishlist] = await Promise.all([
        loadUserCheckIns(storageNamespace),
        loadUserWishlist(storageNamespace),
      ]);
      if (!active) return;
      setCheckIns(localCheckIns);
      setWishlist(localWishlist);

      if (storageNamespace !== "guest" && isFirebaseConfigured()) {
        setSyncingCloud(true);
        const syncKey = `meijo_last_sync_${storageNamespace}`;
        let lastSyncAt: string | null = null;
        try {
          lastSyncAt = window.localStorage.getItem(syncKey);
        } catch {}

        try {
          const [remoteCheckInsRes, remoteWishlistRes, loadedCommunitySettings] =
            await Promise.all([
              pullCheckInsFromFirestore(storageNamespace),
              pullWishlistFromFirestore(storageNamespace),
              loadCommunitySettings(storageNamespace, user?.name || "Traveler"),
            ]);
          if (!active) return;

          setCommunitySettings(loadedCommunitySettings);
          communitySettingsRef.current = loadedCommunitySettings;

          if (remoteCheckInsRes.errorCode || remoteWishlistRes.errorCode) {
            setSyncError(
              remoteCheckInsRes.errorCode || remoteWishlistRes.errorCode || "sync-error"
            );
            return;
          }

          let reconciledCheckIns = localCheckIns;
          const newlyPushedCheckIns: CheckInRecord[] = [];
          const protectedLocalRecords = new Map<number, CheckInRecord>();
          if (remoteCheckInsRes.data) {
            const merged: Record<number, CheckInRecord> = {};
            const remoteById = new Map(
              remoteCheckInsRes.data.map((r) => [r.castleId, r])
            );
            for (const rec of remoteCheckInsRes.data) {
              merged[rec.castleId] = rec;
            }
            for (const rec of Object.values(localCheckIns)) {
              const r = remoteById.get(rec.castleId);
              if (r) {
                if (rec.updatedAt > r.updatedAt) {
                  merged[rec.castleId] = rec;
                  const res = await pushCheckInToFirestore(storageNamespace, rec);
                  if (res.ok) newlyPushedCheckIns.push(rec);
                  else {
                    protectedLocalRecords.set(rec.castleId, rec);
                    if (res.errorCode) setSyncError(res.errorCode);
                  }
                }
              } else if (
                !lastSyncAt ||
                mergedGuestCheckInSet.has(rec.castleId) ||
                rec.updatedAt > lastSyncAt
              ) {
                // Only push truly new guest/offline records; honor cloud deletions otherwise
                merged[rec.castleId] = rec;
                const res = await pushCheckInToFirestore(storageNamespace, rec);
                if (res.ok) newlyPushedCheckIns.push(rec);
                else {
                  protectedLocalRecords.set(rec.castleId, rec);
                  if (res.errorCode) setSyncError(res.errorCode);
                }
              }
            }
            reconciledCheckIns = merged;
            await syncLocalCheckInsSnapshot(Object.values(merged), storageNamespace);
            if (active) setCheckIns(merged);
          }

          // Publish delta check-ins + run a one-time background backfill so previously uploaded
          // photos, Gojoin, and physical stamps appear in Community Feed without manual re-saving.
          if (loadedCommunitySettings.isPublic) {
            const coverBackfillKey = `meijo_pub_rich_sync_v3_${storageNamespace}`;
            let needsCoverBackfill = false;
            try {
              needsCoverBackfill = window.localStorage.getItem(coverBackfillKey) !== "1";
            } catch {}

            const toPublishMap = new Map<number, CheckInRecord>();
            for (const rec of newlyPushedCheckIns) {
              toPublishMap.set(rec.castleId, rec);
            }
            if (needsCoverBackfill) {
              for (const rec of Object.values(reconciledCheckIns)) {
                if (
                  (rec.photos && rec.photos.length > 0) ||
                  (rec.gojoin && rec.gojoin.length > 0) ||
                  Boolean(rec.stampPhotoUrl)
                ) {
                  toPublishMap.set(rec.castleId, rec);
                }
              }
            }

            if (toPublishMap.size > 0) {
              (async () => {
                let allRichOk = true;
                for (const rec of toPublishMap.values()) {
                  if (!active) return;
                  const res = await publishPublicCheckIn(
                    storageNamespace,
                    loadedCommunitySettings.displayName,
                    user?.picture,
                    rec
                  );
                  if (!res.ok || res.usedFallback) allRichOk = false;
                }
                if (allRichOk && needsCoverBackfill) {
                  try {
                    window.localStorage.setItem(coverBackfillKey, "1");
                  } catch {}
                }
              })().catch(() => {});
            } else if (needsCoverBackfill) {
              try {
                window.localStorage.setItem(coverBackfillKey, "1");
              } catch {}
            }

            if (
              newlyPushedCheckIns.length > 0 ||
              (!lastSyncAt && Object.keys(reconciledCheckIns).length > 0)
            ) {
              publishPublicProfile(
                storageNamespace,
                loadedCommunitySettings.displayName,
                user?.picture,
                reconciledCheckIns
              ).catch(() => {});
            }
          }

          // Background Base64 -> Cloudflare D1 photo migration (idempotent, zero user action)
          if (isPhotoCloudConfigured()) {
            const toMigrate = Object.values(reconciledCheckIns).filter((rec) =>
              hasInlineDataUrlImages(rec)
            );
            if (toMigrate.length > 0) {
              (async () => {
                for (const rec of toMigrate) {
                  if (!active) return;
                  const { record: migrated, uploadedCount } =
                    await uploadCheckInImagesToCloud(rec);
                  if (!active || uploadedCount === 0) continue;
                  // Skip if user edited or deleted this castle while upload was in flight
                  if (checkInsRef.current[rec.castleId]?.updatedAt !== rec.updatedAt) {
                    continue;
                  }
                  await saveUserCheckIn(migrated, storageNamespace);
                  const nextMap = {
                    ...checkInsRef.current,
                    [migrated.castleId]: migrated,
                  };
                  checkInsRef.current = nextMap;
                  if (active) setCheckIns(nextMap);
                  await pushCheckInToFirestore(storageNamespace, migrated);
                  if (communitySettingsRef.current.isPublic) {
                    const pubName =
                      communitySettingsRef.current.displayName ||
                      user?.name ||
                      "Traveler";
                    await publishPublicCheckIn(
                      storageNamespace,
                      pubName,
                      user?.picture,
                      migrated
                    );
                  }
                }
              })().catch(() => {});
            }
          }

          if (remoteWishlistRes.data) {
            const mergedW: Record<number, WishlistItem> = {};
            const remoteWIds = new Set(remoteWishlistRes.data.map((w) => w.castleId));
            for (const w of remoteWishlistRes.data) {
              mergedW[w.castleId] = w;
            }
            for (const w of Object.values(localWishlist)) {
              if (
                !remoteWIds.has(w.castleId) &&
                (!lastSyncAt || mergedGuestWishlistSet.has(w.castleId))
              ) {
                mergedW[w.castleId] = w;
                await syncWishlistItemToFirestore(storageNamespace, w.castleId, false, w);
              }
            }
            await syncLocalWishlistSnapshot(Object.values(mergedW), storageNamespace);
            if (active) setWishlist(mergedW);
          }

          try {
            window.localStorage.setItem(syncKey, new Date().toISOString());
          } catch {}

          if (!active) return;

          // Real-time cross-device listeners (adds, edits & deletions sync automatically)
          unsubCheckIns = subscribeCheckInsFromFirestore(
            storageNamespace,
            (records) => {
              if (!active) return;
              const nextMap: Record<number, CheckInRecord> = {};
              for (const rec of records) {
                nextMap[rec.castleId] = rec;
              }
              // Never wipe newer local records whose initial cloud push failed
              for (const [cid, localRec] of protectedLocalRecords.entries()) {
                const cloudRec = nextMap[cid];
                if (!cloudRec || localRec.updatedAt > cloudRec.updatedAt) {
                  nextMap[cid] = localRec;
                } else {
                  protectedLocalRecords.delete(cid);
                }
              }
              setCheckIns(nextMap);
              if (protectedLocalRecords.size === 0) setSyncError(null);
              syncLocalCheckInsSnapshot(Object.values(nextMap), storageNamespace).catch(
                () => {}
              );
              try {
                window.localStorage.setItem(syncKey, new Date().toISOString());
              } catch {}
            },
            (errCode) => {
              if (active) setSyncError(errCode);
            }
          );

          unsubWishlist = subscribeWishlistFromFirestore(
            storageNamespace,
            (items) => {
              if (!active) return;
              const nextMap: Record<number, WishlistItem> = {};
              for (const w of items) {
                nextMap[w.castleId] = w;
              }
              setWishlist(nextMap);
              setSyncError(null);
              syncLocalWishlistSnapshot(items, storageNamespace).catch(() => {});
              try {
                window.localStorage.setItem(syncKey, new Date().toISOString());
              } catch {}
            },
            (errCode) => {
              if (active) setSyncError(errCode);
            }
          );
        } finally {
          if (active) setSyncingCloud(false);
        }
      }
    })();

    return () => {
      active = false;
      unsubCheckIns?.();
      unsubWishlist?.();
    };
  }, [storageNamespace, user?.name, user?.picture]);

  const wishlistIds = useMemo(
    () => new Set(Object.keys(wishlist).map(Number)),
    [wishlist]
  );

  const tripIdsSet = useMemo(
    () => new Set(tripPlan.castleIds),
    [tripPlan.castleIds]
  );

  const persistTripPlan = useCallback((next: TripPlan) => {
    setTripPlan(next);
    try {
      window.localStorage.setItem("meijo_trip_plan", JSON.stringify(next));
    } catch {}
  }, []);

  // Filtered + Sorted castles (matches across all 5 languages!)
  const filteredCastles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nowDate = new Date();
    const list = CASTLES.filter((c) => {
      if (seriesFilter !== "all" && c.series !== seriesFilter) return false;
      if (regionFilter !== "all" && c.regionId !== regionFilter) return false;
      if (prefectureFilter !== "all" && c.prefectureCode !== prefectureFilter) {
        return false;
      }

      const isStamped = Boolean(checkIns[c.id]);
      if (statusFilter === "stamped" && !isStamped) return false;
      if (statusFilter === "unstamped" && isStamped) return false;
      if (statusFilter === "wishlist" && !wishlistIds.has(c.id)) return false;

      if (openNowOnly && !c.stamps.some((s) => isStampOpenNow(s, nowDate))) {
        return false;
      }

      if (curatedTag === "offsite") {
        if (!c.stamps.some((s) => s.isOffsite)) return false;
      } else if (curatedTag !== "all") {
        if (!c.tags.includes(curatedTag)) return false;
      }

      if (q) {
        const stampText = c.stamps.map((s) => `${s.nameZh} ${s.nameJa}`).join(" ");
        const prefLocalized = getPrefectureName(c.prefectureCode, locale);
        const hay =
          `${c.code} ${c.id} ${c.nameZh} ${c.nameZhCn || ""} ${c.nameJa} ${c.nameKo || ""} ${c.nameEn || ""} ${c.kana} ${c.alias || ""} ${c.prefectureZh} ${c.prefectureJa} ${prefLocalized} ${c.cityZh} ${c.oldProvince} ${c.castleType} ${stampText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortByDistance && userCoords) {
      return [...list].sort(
        (a, b) =>
          haversineKm(userCoords.lat, userCoords.lng, a.lat, a.lng) -
          haversineKm(userCoords.lat, userCoords.lng, b.lat, b.lng)
      );
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    query,
    seriesFilter,
    regionFilter,
    prefectureFilter,
    statusFilter,
    curatedTag,
    openNowOnly,
    jstTick,
    checkIns,
    wishlistIds,
    sortByDistance,
    userCoords,
    locale,
  ]);

  const stampedCount = Object.keys(checkIns).length;
  const totalPhotos = useMemo(
    () =>
      Object.values(checkIns).reduce(
        (sum, r) => sum + (r.photos?.length || 0),
        0
      ),
    [checkIns]
  );

  // Handlers
  const handleSelectCastle = useCallback(
    (castle: Castle, source: "map" | "list" = "list") => {
      setSelectedCastle(castle);
      setActiveStampIdx(0);
      setActiveTab("map");
      setIsDesktopSidebarOpen(true);
      // On mobile: tapping a map pin shows the sleek compact preview first (1 tap to expand full);
      // picking from list / stampbook / community opens the full detail card immediately.
      setMobileSheet(source === "map" ? "collapsed" : "expanded");
      setFocusRequest({
        type: "castle",
        castleId: castle.id,
        nonce: Date.now(),
      });
    },
    []
  );

  const handleMapEmptyClick = useCallback(() => {
    setMobileSheet((prev) => (prev === "expanded" ? "collapsed" : prev));
  }, []);

  const handleSaveCheckIn = useCallback(
    async (record: CheckInRecord) => {
      await saveUserCheckIn(record, storageNamespace);
      const nextAll = { ...checkInsRef.current, [record.castleId]: record };
      checkInsRef.current = nextAll;
      setCheckIns(nextAll);
      if (storageNamespace !== "guest" && isFirebaseConfigured()) {
        (async () => {
          let recordToSync = record;
          if (isPhotoCloudConfigured()) {
            const { record: cloudRecord, uploadedCount } =
              await uploadCheckInImagesToCloud(record);
            recordToSync = cloudRecord;
            if (
              uploadedCount > 0 &&
              checkInsRef.current[record.castleId]?.updatedAt === record.updatedAt
            ) {
              await saveUserCheckIn(cloudRecord, storageNamespace);
              const upgradedAll = {
                ...checkInsRef.current,
                [cloudRecord.castleId]: cloudRecord,
              };
              checkInsRef.current = upgradedAll;
              setCheckIns(upgradedAll);
            }
            cleanupCastlePhotosInCloud(
              record.castleId,
              collectCloudPhotoIds(recordToSync)
            ).catch(() => {});
          }

          const pushRes = await pushCheckInToFirestore(
            storageNamespace,
            recordToSync
          );
          if (!pushRes.ok && pushRes.errorCode) setSyncError(pushRes.errorCode);
          else if (pushRes.ok) setSyncError(null);

          const cs = communitySettingsRef.current;
          if (cs.isPublic) {
            const pubName = cs.displayName || user?.name || "Traveler";
            const pubRes = await publishPublicCheckIn(
              storageNamespace,
              pubName,
              user?.picture,
              recordToSync
            );
            if (!pubRes.ok && pubRes.errorCode) setSyncError(pubRes.errorCode);

            const profRes = await publishPublicProfile(
              storageNamespace,
              pubName,
              user?.picture,
              checkInsRef.current
            );
            if (!profRes.ok && profRes.errorCode) setSyncError(profRes.errorCode);
          }
        })().catch(() => {});
      }
      const c = CASTLE_BY_ID.get(record.castleId);
      if (c) showToast(t.toastSaved(c.code, getCastleName(c, locale)));
    },
    [storageNamespace, user?.name, user?.picture, showToast, t, locale]
  );

  const handleDeleteCheckIn = useCallback(
    async (castleId: number) => {
      await deleteUserCheckIn(castleId, storageNamespace);
      const nextAll = { ...checkInsRef.current };
      delete nextAll[castleId];
      checkInsRef.current = nextAll;
      setCheckIns(nextAll);
      if (storageNamespace !== "guest" && isFirebaseConfigured()) {
        if (isPhotoCloudConfigured()) {
          cleanupCastlePhotosInCloud(castleId, []).catch(() => {});
        }
        deleteCheckInFromFirestore(storageNamespace, castleId).then((res) => {
          if (!res.ok && res.errorCode) setSyncError(res.errorCode);
          else if (res.ok) setSyncError(null);
        });
        removePublicCheckIn(storageNamespace, castleId).catch(() => {});
        const cs = communitySettingsRef.current;
        if (cs.isPublic) {
          const pubName = cs.displayName || user?.name || "Traveler";
          publishPublicProfile(storageNamespace, pubName, user?.picture, nextAll).catch(
            () => {}
          );
        }
      }
      showToast(t.toastRevoked);
    },
    [storageNamespace, user?.name, user?.picture, showToast, t]
  );

  const handleToggleWishlist = useCallback(
    async (castleId: number) => {
      const exists = Boolean(wishlist[castleId]);
      await toggleUserWishlist(castleId, exists, storageNamespace);
      const newItem: WishlistItem = {
        castleId,
        addedAt: new Date().toISOString().slice(0, 10),
      };
      setWishlist((prev) => {
        const next = { ...prev };
        if (exists) {
          delete next[castleId];
        } else {
          next[castleId] = newItem;
        }
        return next;
      });
      if (storageNamespace !== "guest" && isFirebaseConfigured()) {
        syncWishlistItemToFirestore(storageNamespace, castleId, exists, newItem).then(
          (res) => {
            if (!res.ok && res.errorCode) setSyncError(res.errorCode);
            else if (res.ok) setSyncError(null);
          }
        );
      }
      showToast(exists ? t.toastWishRemoved : t.toastWishAdded);
    },
    [wishlist, storageNamespace, showToast, t]
  );

  const handleLocateUser = () => {
    if (!navigator.geolocation) {
      showToast(t.toastLocateUnsupported);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(pt);
        setSortByDistance(true);
        setLocating(false);
        setFocusRequest({ type: "user", nonce: Date.now() });
        showToast(t.toastLocated);
      },
      () => {
        setLocating(false);
        showToast(t.toastLocateDenied);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleJumpToRegion = (regionId: RegionId) => {
    setQuery("");
    setStatusFilter("all");
    setCuratedTag("all");
    setOpenNowOnly(false);
    setPrefectureFilter("all");
    setRegionFilter(regionId);
    setActiveTab("map");
    setSelectedCastle(null);
    setFocusRequest({ type: "region", regionId, nonce: Date.now() });
  };

  const handleJumpToPrefecture = (prefCode: string) => {
    setQuery("");
    setStatusFilter("all");
    setCuratedTag("all");
    setOpenNowOnly(false);
    setRegionFilter("all");
    setPrefectureFilter(prefCode);
    setActiveTab("map");
    setSelectedCastle(null);
    setFocusRequest({ type: "fit-filtered", nonce: Date.now() });
  };

  const handleToggleTripCastle = useCallback(
    (castleId: number) => {
      const c = CASTLE_BY_ID.get(castleId);
      const exists = tripPlan.castleIds.includes(castleId);
      const nextIds = exists
        ? tripPlan.castleIds.filter((id) => id !== castleId)
        : [...tripPlan.castleIds, castleId];
      persistTripPlan({ ...tripPlan, castleIds: nextIds });
      if (c) {
        const name = getCastleName(c, locale);
        showToast(exists ? t.tripRemovedToast(name) : t.tripAddedToast(name));
      }
    },
    [tripPlan, persistTripPlan, locale, showToast, t]
  );

  const handleOptimizeTrip = () => {
    const optimized = optimizeCastleRouteOrder(tripPlan.castleIds, userCoords);
    persistTripPlan({ ...tripPlan, castleIds: optimized });
    setFocusRequest({ type: "fit-trip", nonce: Date.now() });
    showToast(t.tripOptimizedToast);
  };

  const handleGoogleSignIn = async () => {
    const signedIn = await signInWithGoogleFirebase();
    if (signedIn) {
      setUser(signedIn);
      setAuthModalOpen(false);
      showToast(t.toastSignedIn);
    }
  };

  const handleLogout = async () => {
    await signOutFirebase();
    setUser(null);
    showToast(t.toastSignedOut);
  };

  const handleToggleCommunityPublic = async (nextPublic: boolean) => {
    if (!user) return;
    const nextSettings: CommunitySettings = {
      isPublic: nextPublic,
      displayName: communitySettings.displayName || user.name || "Traveler",
    };
    setCommunitySettings(nextSettings);
    communitySettingsRef.current = nextSettings;
    await saveCommunitySettings(user.id, nextSettings);
    if (nextPublic) {
      await republishAllPublicData(
        user.id,
        nextSettings.displayName,
        user.picture,
        checkIns
      );
      showToast(t.toastPrivacyPublic);
    } else {
      await removeAllPublicData(user.id, Object.keys(checkIns).map(Number));
      showToast(t.toastPrivacyPrivate);
    }
  };

  const handleUpdatePublicNickname = async (nextName: string) => {
    if (!user) return;
    const trimmed = nextName.trim();
    if (!trimmed) return;
    const nextSettings: CommunitySettings = {
      ...communitySettings,
      displayName: trimmed,
    };
    setCommunitySettings(nextSettings);
    communitySettingsRef.current = nextSettings;
    await saveCommunitySettings(user.id, nextSettings);
    if (nextSettings.isPublic) {
      await republishAllPublicData(user.id, trimmed, user.picture, checkIns);
    }
    showToast(t.toastNicknameUpdated);
  };

  const handleExportBackup = async () => {
    const payload = await exportJournalBackup(storageNamespace);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `meijo-techo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleImportBackup = async (file: File) => {
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      throw new Error("Backup file too large");
    }
    const text = await file.text();
    const parsed = JSON.parse(text) as JournalBackupPayload;
    if (parsed.app !== "meijo-techo") {
      throw new Error("Invalid backup file");
    }
    await importJournalBackup(parsed, storageNamespace);
    const [nextC, nextW] = await Promise.all([
      loadUserCheckIns(storageNamespace),
      loadUserWishlist(storageNamespace),
    ]);
    setCheckIns(nextC);
    setWishlist(nextW);

    // Sync restored backup records to Cloud Firestore when signed in
    if (storageNamespace !== "guest" && isFirebaseConfigured()) {
      await Promise.all([
        ...Object.values(nextC).map((rec) =>
          pushCheckInToFirestore(storageNamespace, rec)
        ),
        ...Object.values(nextW).map((w) =>
          syncWishlistItemToFirestore(storageNamespace, w.castleId, false, w)
        ),
      ]);
      const cs = communitySettingsRef.current;
      if (cs.isPublic) {
        await republishAllPublicData(
          storageNamespace,
          cs.displayName || user?.name || "Traveler",
          user?.picture,
          nextC
        );
      }
    }
    showToast(t.backupImportedMsg);
  };

  const hasActiveFilters =
    seriesFilter !== "all" ||
    statusFilter !== "all" ||
    curatedTag !== "all" ||
    openNowOnly ||
    regionFilter !== "all" ||
    prefectureFilter !== "all" ||
    query.trim().length > 0;

  const clearAllFilters = () => {
    setSeriesFilter("all");
    setStatusFilter("all");
    setCuratedTag("all");
    setOpenNowOnly(false);
    setRegionFilter("all");
    setPrefectureFilter("all");
    setQuery("");
  };

  const currentLocaleMeta =
    LOCALES.find((l) => l.id === locale) || LOCALES[0];

  // Reusable Castle List Renderer
  const renderCastleList = () => (
    <div className="flex h-full flex-col">
      {/* Search + Filters Header */}
      <div className="border-washi bg-washi-card/95 shrink-0 space-y-2 border-b px-4 py-3">
        {/* Desktop Search Input */}
        <div className="relative hidden lg:block">
          <Search className="text-ink-soft pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="border-washi bg-washi-base text-ink placeholder:text-ink-soft w-full rounded-xl border py-2 pl-9 pr-8 text-xs focus:border-[var(--shuniku)] focus:bg-[var(--washi-card)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-ink-soft absolute right-2.5 top-1/2 -translate-y-1/2 hover:text-ink"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Series Switch + Direct Toggle Filters (nowrap + clean flex-wrap at narrow widths) */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="bg-washi-tint inline-flex shrink-0 rounded-lg p-0.5">
            {(
              [
                { id: "all", label: t.filterAll200 },
                { id: "100", label: t.filter100 },
                { id: "zoku100", label: t.filterZoku },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSeriesFilter(s.id)}
                className={`whitespace-nowrap rounded-md px-2 py-1 text-[10.5px] font-semibold transition xl:px-2.5 xl:text-[11px] ${
                  seriesFilter === s.id
                    ? "bg-washi-card text-ink shadow-2xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {(
              [
                { id: "unstamped", label: t.filterUnstamped },
                { id: "stamped", label: t.filterStamped },
                { id: "wishlist", label: t.filterWishlist },
              ] as const
            ).map((st) => {
              const active = statusFilter === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(active ? "all" : st.id)}
                  className={`whitespace-nowrap rounded-md border px-2 py-1 text-[10.5px] font-medium transition ${
                    active
                      ? "border-[var(--shuniku)] bg-shuniku-tint text-shuniku"
                      : "border-washi text-ink-muted hover:text-ink"
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggleable Architectural & Live Open-Now Filter Chips (wrap cleanly — zero clipped words!) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = !openNowOnly;
              setOpenNowOnly(next);
              setSelectedCastle(null);
            }}
            aria-pressed={openNowOnly}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
              openNowOnly
                ? "border-[var(--tokiwa)] bg-[var(--tokiwa-tint)] text-[var(--tokiwa)]"
                : "border-washi text-ink-muted bg-transparent hover:border-[var(--washi-line-strong)] hover:text-ink"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--tokiwa)]" />
            {t.filterOpenNow}
          </button>
          {(
            [
              { id: "現存12天守", label: t.filterExisting12 },
              { id: "國寶5城", label: t.filterNational5 },
              { id: "世界遺產", label: t.filterWorldHeritage },
              { id: "offsite", label: t.filterOffsite },
            ] as const
          ).map((chip) => {
            const active = curatedTag === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  const next = active ? "all" : chip.id;
                  setCuratedTag(next);
                  setSelectedCastle(null);
                  if (next !== "all") {
                    setFocusRequest({ type: "fit-filtered", nonce: Date.now() });
                  } else {
                    setFocusRequest({ type: "japan", nonce: Date.now() });
                  }
                }}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? chip.id === "offsite"
                      ? "border-[var(--kuchiba)] bg-[var(--kuchiba-tint)] text-[var(--kuchiba)]"
                      : "border-[var(--sumi-ink)] bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                    : "border-washi text-ink-muted bg-transparent hover:border-[var(--washi-line-strong)] hover:text-ink"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Summary & Reset Row */}
        <div className="text-ink-soft flex items-center justify-between pt-0.5 text-[11px]">
          <span>
            {t.showingCount(filteredCastles.length)}
            {regionFilter !== "all" && (
              <span className="text-shuniku ml-1">
                · {REGION_NAMES[locale][regionFilter]}
              </span>
            )}
            {prefectureFilter !== "all" && (
              <span className="text-shuniku ml-1">
                · {getPrefectureName(prefectureFilter, locale)}
              </span>
            )}
          </span>
          <div className="flex items-center gap-2">
            {userCoords && (
              <button
                type="button"
                onClick={() => setSortByDistance((v) => !v)}
                className={`text-[10.5px] font-medium ${
                  sortByDistance ? "text-aizome underline" : "text-ink-soft"
                }`}
              >
                {sortByDistance ? t.sortByDist : t.sortByNo}
              </button>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-shuniku font-medium hover:underline"
              >
                {t.resetFilters}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Castle Mini-Cards */}
      <div className="flex-1 divide-y divide-[var(--washi-line)] overflow-y-auto px-3 py-2 washi-scroll">
        {filteredCastles.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-ink font-editorial text-base font-bold">
              {t.emptyFilterTitle}
            </p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-3 rounded-lg bg-[var(--sumi-ink)] px-3.5 py-1.5 text-xs font-medium text-[var(--washi-card)]"
            >
              {t.showAll200Btn}
            </button>
          </div>
        ) : (
          filteredCastles.map((castle) => {
            const rec = checkIns[castle.id];
            const isStamped = Boolean(rec);
            const isWish = wishlistIds.has(castle.id);
            const primaryStamp = castle.stamps[0];
            const status =
              jstNow && primaryStamp
                ? evaluateStampStatus(primaryStamp, locale)
                : null;
            const distKm = userCoords
              ? haversineKm(userCoords.lat, userCoords.lng, castle.lat, castle.lng)
              : null;

            return (
              <div
                key={castle.id}
                onClick={() => handleSelectCastle(castle)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleSelectCastle(castle);
                  }
                }}
                className="group flex cursor-pointer gap-3 rounded-xl px-2 py-3 transition hover:bg-[var(--washi-hover)]"
              >
                {/* Thumbnail */}
                <div className="border-washi relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border">
                  <CastleImage
                    castle={castle}
                    locale={locale}
                    userPhotoUrl={rec?.photos?.[0]?.dataUrl}
                    aspectClass="h-full w-full"
                  />
                  <span
                    className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 font-tabular text-[9.5px] font-semibold text-[#FBF9F3] ${
                      castle.series === "100" ? "bg-[#1A1916]/85" : "bg-[#29425B]/88"
                    }`}
                  >
                    {castle.code}
                  </span>
                </div>

                {/* Metadata */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-ink truncate font-editorial text-[15px] font-bold group-hover:text-shuniku">
                        {getCastleName(castle, locale)}
                      </h3>
                      <p className="text-ink-muted truncate text-[11px]">
                        {getPrefectureName(castle.prefectureCode, locale)} ·{" "}
                        {getCastleTypeLabel(castle.castleType, locale)}
                        {distKm !== null && (
                          <span className="text-aizome ml-1.5 font-tabular">
                            ({distKm.toFixed(0)} km)
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {isWish && !isStamped && (
                        <Bookmark className="h-3.5 w-3.5 fill-[var(--kuchiba)] text-[var(--kuchiba)]" />
                      )}
                      {isStamped && (
                        <span className="border-[var(--shuniku)]/50 bg-shuniku-tint text-shuniku flex h-6 w-6 items-center justify-center rounded-md border font-editorial text-[11px] font-bold">
                          印
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Primary Stamp Line & Live JST Status Dot */}
                  <div className="text-ink-muted mt-1.5 flex items-center gap-1.5 text-[10.5px]">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        status?.kind === "open" || status?.kind === "always-open"
                          ? "bg-[var(--tokiwa)]"
                          : status?.kind === "closing-soon" ||
                              status?.kind === "winter-warn"
                            ? "bg-[var(--kuchiba)]"
                            : "bg-shuniku"
                      }`}
                    />
                    <span className="truncate">
                      {t.stampLabelPrefix}
                      {primaryStamp ? getStampSpotName(primaryStamp, locale) : ""}
                    </span>
                  </div>

                  {/* Tags / Off-site indicator */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {castle.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="bg-washi-tint text-ink-muted rounded px-1.5 py-0.5 text-[9.5px] font-medium"
                      >
                        {getTagLabel(tag, locale)}
                      </span>
                    ))}
                    {primaryStamp?.isOffsite && (
                      <span className="bg-[var(--kuchiba-tint)] text-[var(--kuchiba)] inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9.5px] font-medium">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        {t.offsiteBadge}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Crawlable static directory & GitHub Star links */}
        <div className="flex items-center justify-center gap-2.5 py-4 text-[11px]">
          <Link
            href="/castles/"
            className="text-ink-soft hover:text-shuniku transition"
          >
            {locale === "en"
              ? "Browse all 200 castle guides →"
              : locale === "ja"
                ? "全200城ガイド一覧を見る →"
                : locale === "ko"
                  ? "200명성 전체 가이드 보기 →"
                  : locale === "zh-CN"
                    ? "查看 200 座名城完整总览 →"
                    : "查看 200 座名城完整總覽 →"}
          </Link>
          <span className="text-ink-soft/50" aria-hidden="true">·</span>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="GitHub"
            className="text-ink-soft hover:text-ink inline-flex items-center gap-1 transition"
          >
            <GitHubIcon className="h-3.5 w-3.5" />
            <span>GitHub</span>
          </a>
        </div>
      </div>
    </div>
  );

  return (
    <div className="bg-washi-base relative h-[100dvh] w-screen overflow-hidden">
      {/* LAYER 1: PERSISTENT FULL-VIEWPORT INTERACTIVE MAP */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${
          activeTab === "map" ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <CastleMap
          castles={filteredCastles}
          selectedCastle={selectedCastle}
          activeStampIdx={activeStampIdx}
          checkIns={checkIns}
          wishlistIds={wishlistIds}
          mapTheme={mapTheme}
          themeMode={themeMode}
          locale={locale}
          userCoords={userCoords}
          focusRequest={focusRequest}
          tripCastleIds={tripPlan.castleIds}
          onSelectCastle={handleSelectCastle}
          onMapEmptyClick={handleMapEmptyClick}
          isDesktopSidebarOpen={isDesktopSidebarOpen}
        />
      </div>

      {/* LAYER 2: ALTERNATE FULLSCREEN VIEWS */}
      {activeTab === "stampbook" && (
        <div className="absolute inset-0 z-10">
          <StampBookView
            castles={CASTLES}
            locale={locale}
            themeMode={themeMode}
            user={user}
            checkIns={checkIns}
            onSelectOnMap={handleSelectCastle}
            onOpenCheckIn={(c) => setCheckInModalCastle(c)}
          />
        </div>
      )}

      {activeTab === "conquest" && (
        <div className="absolute inset-0 z-10">
          <ConquestDashboard
            castles={CASTLES}
            locale={locale}
            themeMode={themeMode}
            checkIns={checkIns}
            user={user}
            onJumpToRegionOnMap={handleJumpToRegion}
            onJumpToPrefectureOnMap={handleJumpToPrefecture}
            onSelectCastleOnMap={handleSelectCastle}
          />
        </div>
      )}

      {activeTab === "community" && (
        <div className="absolute inset-0 z-10">
          <CommunityView
            locale={locale}
            user={user}
            communitySettings={communitySettings}
            onSelectCastleOnMap={handleSelectCastle}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onNotify={showToast}
          />
        </div>
      )}

      {/* ==================================================================== */}
      {/* DESKTOP TOP-LEFT BRAND PILL (when sidebar collapsed / alternate tab) */}
      {/* ==================================================================== */}
      {(activeTab !== "map" || !isDesktopSidebarOpen) && (
        <div className="fixed left-5 top-3.5 z-40 hidden lg:block">
          <button
            type="button"
            onClick={() => {
              setActiveTab("map");
              setIsDesktopSidebarOpen(true);
            }}
            className="washi-surface border-washi-strong group flex items-center gap-2 rounded-full border px-3.5 py-2 shadow-sm transition hover:border-[var(--shuniku)]/50"
            title={t.expandSheet}
            aria-label={`${t.brandName} — ${t.expandSheet}`}
          >
            <span className="bg-shuniku flex h-6 w-6 items-center justify-center rounded-md font-editorial text-xs font-bold text-[#FBF9F3]">
              城
            </span>
            <span className="text-ink font-editorial text-base font-bold tracking-wider">
              {t.brandName}
            </span>
            <span className="bg-washi-base text-shuniku rounded-full px-2 py-0.5 font-tabular text-[11px] font-semibold">
              {stampedCount}/200
            </span>
            <ChevronRight className="text-ink-soft h-3.5 w-3.5 transition group-hover:translate-x-0.5 group-hover:text-ink" />
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* DESKTOP FLOATING TOP-RIGHT NAV + LANG + DARK MODE + GOOGLE ACCOUNT   */}
      {/* ==================================================================== */}
      <header className="fixed right-4 top-3.5 z-40 hidden items-center gap-1.5 lg:flex xl:right-5 xl:gap-2">
        {/* Live JST Time Pill */}
        <div
          className="washi-surface border-washi text-ink-muted hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] shadow-xs 2xl:flex"
          title={t.jstLabel}
        >
          <Clock className="text-ink-soft h-3.5 w-3.5" />
          <span>{t.jstLabel}</span>
          <span className="text-ink font-tabular font-semibold">
            {jstNow ? jstNow.jstTimeText : "--:--"}
          </span>
          <span className="text-ink-soft">
            {jstNow ? `(${jstNow.weekdayZh})` : ""}
          </span>
        </div>

        {/* Mode Tabs */}
        <nav
          aria-label="Primary Navigation"
          className="washi-surface border-washi-strong flex items-center rounded-full border p-1 shadow-sm"
        >
          {(
            [
              { id: "map", label: t.navMap, icon: MapIcon },
              { id: "stampbook", label: t.navStampBook, icon: BookOpen },
              { id: "conquest", label: t.navConquest, icon: BarChart3 },
              { id: "community", label: t.navCommunity, icon: Users },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold transition xl:gap-1.5 xl:px-3.5 ${
                  active
                    ? "bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* 5-Language Switcher Popover */}
        <div ref={langMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setLangMenuOpen((v) => !v)}
            className="washi-surface border-washi-strong text-ink inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-sm transition hover:border-[var(--shuniku)]/60"
            aria-label="Switch language"
          >
            <Globe className="text-ink-muted h-3.5 w-3.5" />
            <span>{currentLocaleMeta.short}</span>
          </button>

          {langMenuOpen && (
            <div className="washi-surface border-washi-strong absolute right-0 mt-2 w-36 overflow-hidden rounded-xl border p-1 shadow-xl">
              {LOCALES.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => handleChangeLocale(loc.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    locale === loc.id
                      ? "bg-shuniku text-[#FBF9F3] font-semibold"
                      : "text-ink hover:bg-[var(--washi-tint)]"
                  }`}
                >
                  <span>{loc.native}</span>
                  <span className="font-tabular text-[10px] opacity-75">
                    {loc.short}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Sumi-Night Dark Mode Toggle */}
        <button
          type="button"
          onClick={handleToggleTheme}
          title={themeMode === "dark" ? t.lightMode : t.darkMode}
          aria-label={themeMode === "dark" ? t.lightMode : t.darkMode}
          className="washi-surface border-washi-strong text-ink inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border shadow-sm transition hover:border-[var(--shuniku)]/60"
        >
          {themeMode === "dark" ? (
            <Sun className="h-4 w-4 text-[#E2A354]" />
          ) : (
            <Moon className="h-4 w-4 text-aizome" />
          )}
        </button>

        {/* GitHub Link */}
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="GitHub"
          aria-label="GitHub"
          className="washi-surface border-washi-strong text-ink inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border shadow-sm transition hover:border-[var(--shuniku)]/60"
        >
          <GitHubIcon className="h-4 w-4" />
        </a>

        {/* Google Account Pill */}
        <button
          type="button"
          onClick={() => {
            setTripModalOpen(false);
            setAuthModalOpen(true);
          }}
          className="washi-surface border-washi-strong text-ink inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold shadow-sm transition hover:border-[var(--shuniku)]/60 xl:gap-2 xl:px-3.5"
        >
          {user ? (
            <>
              {user.picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.picture}
                  alt={user.name}
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : (
                <span className="bg-shuniku flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-[#FBF9F3]">
                  {user.name.slice(0, 1)}
                </span>
              )}
              <span className="max-w-[72px] truncate xl:max-w-[96px]">{user.name}</span>
            </>
          ) : (
            <>
              <GoogleMiniG />
              <span>{t.googleLoginBtn}</span>
            </>
          )}
        </button>
      </header>

      {/* ==================================================================== */}
      {/* DESKTOP LEFT FLOATING EDITORIAL SIDEBAR (Map View Only)             */}
      {/* ==================================================================== */}
      {activeTab === "map" && (
        <aside
          className={`fixed bottom-4 left-4 top-4 z-20 hidden transition-transform duration-300 ease-out lg:flex ${
            isDesktopSidebarOpen ? "translate-x-0" : "-translate-x-[calc(100%+20px)]"
          }`}
        >
          <div className="washi-surface border-washi-strong flex h-full w-[344px] flex-col overflow-hidden rounded-2xl border shadow-[0_14px_44px_rgba(0,0,0,0.16)] xl:w-[392px]">
            {!selectedCastle && (
              <div className="border-washi flex shrink-0 items-baseline justify-between border-b px-4 py-3.5">
                <div className="flex items-baseline gap-2.5">
                  <h1 className="text-ink font-editorial text-lg font-bold tracking-wider">
                    {t.brandName}
                  </h1>
                  <span className="text-ink-soft text-[11px]">
                    {t.brandSubtitle}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("conquest")}
                  className="text-ink-muted hover:text-shuniku font-tabular text-xs font-semibold transition"
                >
                  <span className="text-shuniku">{stampedCount}</span>/200
                </button>
              </div>
            )}

            <div className="min-h-0 flex-1">
              {selectedCastle ? (
                <CastleDetailCard
                  castle={selectedCastle}
                  locale={locale}
                  user={user}
                  checkIn={checkIns[selectedCastle.id]}
                  isWishlisted={wishlistIds.has(selectedCastle.id)}
                  isInTrip={tripIdsSet.has(selectedCastle.id)}
                  activeStampIdx={activeStampIdx}
                  onChangeStampIdx={(idx) => {
                    setActiveStampIdx(idx);
                    setFocusRequest({ type: "dual-pin", nonce: Date.now() });
                  }}
                  onBack={() => setSelectedCastle(null)}
                  onOpenCheckIn={() => setCheckInModalCastle(selectedCastle)}
                  onToggleWishlist={() => handleToggleWishlist(selectedCastle.id)}
                  onToggleTrip={() => handleToggleTripCastle(selectedCastle.id)}
                  onFocusDualPin={() =>
                    setFocusRequest({ type: "dual-pin", nonce: Date.now() })
                  }
                  onSelectNearbyCastle={handleSelectCastle}
                  onOpenAuthModal={() => setAuthModalOpen(true)}
                  onNotify={showToast}
                  jstTick={jstTick}
                />
              ) : (
                renderCastleList()
              )}
            </div>

            {/* Clean Integrated Cartographic Legend Footer (Never overlaps MapLibre bottom-right controls!) */}
            <div className="border-washi bg-washi-base/90 text-ink-muted flex shrink-0 items-center justify-between gap-2 border-t px-4 py-2 text-[10.5px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-white bg-[#1C1B18] shadow-xs dark:border-[#151411] dark:bg-[#F4EFE4]" />
                {t.legend100}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-white bg-[#0E7490] shadow-xs dark:border-[#151411] dark:bg-[#38BDF8]" />
                {t.legendZoku}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-white bg-[#D93829] shadow-xs dark:border-[#151411] dark:bg-[#F05A47]" />
                {t.legendStamped}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-[3px] bg-[#D93829] font-editorial text-[8.5px] font-bold text-white dark:bg-[#F05A47]">
                  印
                </span>
                {t.legendStampSpot}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsDesktopSidebarOpen((v) => !v)}
            className="washi-surface border-washi-strong text-ink-muted my-auto -ml-px flex h-12 w-6 items-center justify-center rounded-r-xl border border-l-0 shadow-sm transition hover:text-ink"
            aria-label={isDesktopSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          >
            {isDesktopSidebarOpen ? (
              <ChevronLeft className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        </aside>
      )}

      {/* ==================================================================== */}
      {/* DESKTOP BOTTOM REGION JUMP & FLOATING MAP CONTROLS                  */}
      {/* ==================================================================== */}
      {activeTab === "map" && (
        <>
          <div
            className={`pointer-events-none fixed bottom-9 z-10 hidden transition-all duration-300 lg:flex ${
              isDesktopSidebarOpen
                ? "left-[386px] right-16 xl:left-[432px] xl:right-20"
                : "left-6 right-16 xl:right-20"
            } items-end justify-start`}
          >
            <div className="washi-surface border-washi-strong pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full border px-2 py-1.5 shadow-sm no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setRegionFilter("all");
                  setPrefectureFilter("all");
                  setFocusRequest({ type: "japan", nonce: Date.now() });
                }}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  regionFilter === "all" && prefectureFilter === "all"
                    ? "bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                    : "text-ink-muted hover:bg-[var(--washi-tint)]"
                }`}
              >
                {t.allJapan}
              </button>
              {REGIONS.map((reg) => (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => {
                    setPrefectureFilter("all");
                    setRegionFilter(reg.id);
                    setFocusRequest({
                      type: "region",
                      regionId: reg.id,
                      nonce: Date.now(),
                    });
                  }}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    regionFilter === reg.id
                      ? "bg-shuniku font-semibold text-[#FBF9F3]"
                      : "text-ink-muted hover:bg-[var(--washi-tint)]"
                  }`}
                >
                  {REGION_NAMES[locale][reg.id]}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`fixed right-3 z-20 flex flex-col gap-2 transition-[top] duration-200 lg:right-5 lg:top-20 ${
              showMobileFilterBar && mobileSheet !== "expanded"
                ? "top-[calc(env(safe-area-inset-top,0px)+118px)]"
                : "top-[calc(env(safe-area-inset-top,0px)+74px)]"
            }`}
          >
            <button
              type="button"
              onClick={() =>
                setMapTheme((m) => (m === "washi" ? "gsi-topo" : "washi"))
              }
              title={mapTheme === "washi" ? t.mapTopo : t.mapWashi}
              className="washi-surface border-washi-strong text-ink inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-semibold shadow-sm transition hover:border-[var(--shuniku)]/50 lg:h-auto lg:w-auto lg:px-3 lg:py-2"
            >
              <Layers className="text-aizome h-4 w-4 lg:h-3.5 lg:w-3.5" />
              <span className="hidden lg:inline">
                {mapTheme === "washi" ? t.mapTopo : t.mapWashi}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLocateUser}
              disabled={locating}
              title={t.locateMe}
              className="washi-surface border-washi-strong text-ink inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-semibold shadow-sm transition hover:border-[var(--aizome)] lg:h-auto lg:w-auto lg:px-3 lg:py-2"
            >
              <LocateFixed
                className={`h-4 w-4 lg:h-3.5 lg:w-3.5 ${
                  locating ? "text-shuniku animate-spin" : "text-aizome"
                }`}
              />
              <span className="hidden lg:inline">{t.locateMe}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRegionFilter("all");
                setPrefectureFilter("all");
                setFocusRequest({ type: "japan", nonce: Date.now() });
              }}
              title={t.resetJapan}
              className="washi-surface border-washi-strong text-ink-muted inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-semibold shadow-sm transition hover:text-ink lg:h-auto lg:w-auto lg:px-3 lg:py-2"
            >
              <RotateCcw className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
              <span className="hidden lg:inline">{t.resetJapan}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthModalOpen(false);
                setTripModalOpen(true);
                if (tripPlan.castleIds.length > 0) {
                  setFocusRequest({ type: "fit-trip", nonce: Date.now() });
                }
              }}
              title={t.tripBtnLabel(tripPlan.castleIds.length)}
              aria-label={t.tripBtnLabel(tripPlan.castleIds.length)}
              className={`relative inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-semibold shadow-sm transition lg:h-auto lg:w-auto lg:px-3 lg:py-2 ${
                tripPlan.castleIds.length > 0
                  ? "border-[var(--shuniku)] bg-shuniku text-[#FBF9F3] hover:bg-[var(--shuniku-dark)]"
                  : "washi-surface border-washi-strong text-ink hover:border-[var(--shuniku)]/50"
              }`}
            >
              <Route className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
              <span className="hidden lg:inline">
                {t.tripBtnLabel(tripPlan.castleIds.length)}
              </span>
              {tripPlan.castleIds.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--sumi-ink)] px-1 font-tabular text-[9.5px] font-bold text-[var(--washi-card)] lg:hidden"
                >
                  {tripPlan.castleIds.length}
                </span>
              )}
            </button>
          </div>
        </>
      )}

      {/* ==================================================================== */}
      {/* MOBILE / TABLET TOP FLOATING HEADER (RWD < 1024px)                   */}
      {/* ==================================================================== */}
      <div className="fixed inset-x-0 top-0 z-30 px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] lg:hidden">
        <div className="washi-surface border-washi-strong mx-auto flex max-w-2xl items-center gap-1.5 rounded-2xl border px-2.5 py-1.5 shadow-md">
          <button
            type="button"
            onClick={() => {
              setActiveTab("map");
              setSelectedCastle(null);
              setMobileSheet("collapsed");
            }}
            className="bg-shuniku flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-editorial text-sm font-bold text-[#FBF9F3]"
            aria-label={t.brandName}
          >
            城
          </button>

          {activeTab === "map" ? (
            <div className="relative flex-1">
              <Search className="text-ink-soft pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onClick={() => {
                  if (selectedCastle) setSelectedCastle(null);
                  setMobileSheet("expanded");
                  setShowMobileFilterBar(false);
                }}
                onFocus={() => {
                  if (selectedCastle) setSelectedCastle(null);
                  setMobileSheet("expanded");
                  setShowMobileFilterBar(false);
                }}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (selectedCastle) setSelectedCastle(null);
                  setMobileSheet("expanded");
                  setShowMobileFilterBar(false);
                }}
                placeholder={t.searchPlaceholderMobile}
                className={`bg-washi-tint text-ink placeholder:text-ink-soft w-full rounded-xl py-1.5 pl-8 text-[16px] leading-snug focus:outline-none sm:text-sm ${
                  query ? "pr-8" : "pr-2.5"
                }`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    if (selectedCastle) setSelectedCastle(null);
                    setMobileSheet("expanded");
                  }}
                  className="text-ink-soft absolute right-2 top-1/2 -translate-y-1/2 p-1"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : (
            <div className="min-w-0 flex-1 pl-1">
              <p className="text-ink truncate font-editorial text-sm font-bold">
                {t.brandName}
              </p>
              <p className="text-ink-soft font-tabular text-[10.5px]">
                JST {jstNow ? jstNow.jstTimeText : "--:--"} · {stampedCount}/200
              </p>
            </div>
          )}

          {/* Quick Theme Toggle on Mobile */}
          <button
            type="button"
            onClick={handleToggleTheme}
            className="border-washi bg-washi-base flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
            aria-label={themeMode === "dark" ? t.lightMode : t.darkMode}
          >
            {themeMode === "dark" ? (
              <Sun className="h-4 w-4 text-[#E2A354]" />
            ) : (
              <Moon className="h-4 w-4 text-aizome" />
            )}
          </button>

          {activeTab === "map" && (
            <button
              type="button"
              onClick={() => {
                const next = !(showMobileFilterBar && mobileSheet !== "expanded");
                setShowMobileFilterBar(next);
                if (next) setMobileSheet("collapsed");
              }}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                (showMobileFilterBar && mobileSheet !== "expanded") || hasActiveFilters
                  ? "border-[var(--shuniku)] bg-shuniku-tint text-shuniku"
                  : "border-washi bg-washi-base text-ink-muted"
              }`}
              aria-label="Filters"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="border-washi-strong bg-washi-base flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border"
            aria-label={t.navAccount}
          >
            {user?.picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.picture}
                alt={user.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <GoogleMiniG />
            )}
          </button>
        </div>

        {/* Collapsible Mobile Quick Filter Ribbon */}
        {activeTab === "map" && showMobileFilterBar && mobileSheet !== "expanded" && (
          <div className="scroll-fade-x mx-auto mt-2 flex max-w-2xl items-center gap-1.5 overflow-x-auto pb-1 pr-6 no-scrollbar">
            {[
              {
                label: t.filterOpenNow,
                active: openNowOnly,
                onClick: () => setOpenNowOnly((v) => !v),
              },
              { label: t.filterAll200, active: seriesFilter === "all", onClick: () => setSeriesFilter("all") },
              { label: t.filter100, active: seriesFilter === "100", onClick: () => setSeriesFilter("100") },
              { label: t.filterZoku, active: seriesFilter === "zoku100", onClick: () => setSeriesFilter("zoku100") },
              {
                label: t.filterExisting12,
                active: curatedTag === "現存12天守",
                onClick: () => {
                  const next = curatedTag === "現存12天守" ? "all" : "現存12天守";
                  setCuratedTag(next);
                  setSelectedCastle(null);
                  setFocusRequest({
                    type: next === "all" ? "japan" : "fit-filtered",
                    nonce: Date.now(),
                  });
                },
              },
              {
                label: t.filterOffsite,
                active: curatedTag === "offsite",
                onClick: () => {
                  const next = curatedTag === "offsite" ? "all" : "offsite";
                  setCuratedTag(next);
                  setSelectedCastle(null);
                  setFocusRequest({
                    type: next === "all" ? "japan" : "fit-filtered",
                    nonce: Date.now(),
                  });
                },
              },
              {
                label: t.filterStamped,
                active: statusFilter === "stamped",
                onClick: () =>
                  setStatusFilter(statusFilter === "stamped" ? "all" : "stamped"),
              },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                aria-pressed={chip.active}
                onClick={chip.onClick}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-xs ${
                  chip.active
                    ? "border-[var(--shuniku)] bg-shuniku text-[#FBF9F3]"
                    : "border-washi-strong bg-washi-card/95 text-ink-muted"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* MOBILE / TABLET 2-STATE BOTTOM SHEET WITH SWIPE (RWD < 1024px)       */}
      {/* ==================================================================== */}
      {activeTab === "map" && (
        <div
          className={`washi-surface border-washi-strong fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom,0px))] z-20 mx-auto flex max-w-2xl flex-col overflow-hidden overscroll-contain rounded-t-3xl border-t shadow-[0_-10px_36px_rgba(0,0,0,0.18)] transition-[height] duration-300 ease-out md:border-x lg:hidden ${
            mobileSheet === "expanded"
              ? "h-[calc(100dvh-132px-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))]"
              : selectedCastle
                ? "h-[154px]"
                : "h-[62px]"
          }`}
        >
          {/* Interactive Grab Bar: 1-tap expand/collapse + real vertical swipe */}
          <div
            onTouchStart={(e) => {
              sheetTouchStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const startY = sheetTouchStartYRef.current;
              sheetTouchStartYRef.current = null;
              if (startY === null) return;
              const endY = e.changedTouches[0]?.clientY ?? startY;
              const delta = endY - startY;
              if (delta < -28) {
                setMobileSheet("expanded");
                setShowMobileFilterBar(false);
              } else if (delta > 28) {
                setMobileSheet("collapsed");
              }
            }}
            className="border-washi flex shrink-0 touch-none flex-col items-center border-b px-4 pt-2 pb-2"
          >
            <span className="h-1 w-10 rounded-full bg-[var(--washi-line-strong)]" />
            <div className="mt-1.5 flex w-full items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  const next: MobileSheetState =
                    mobileSheet === "collapsed" ? "expanded" : "collapsed";
                  setMobileSheet(next);
                  if (next === "expanded") setShowMobileFilterBar(false);
                }}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                aria-expanded={mobileSheet === "expanded"}
              >
                {selectedCastle ? (
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-shuniku shrink-0 font-tabular text-[11px] font-semibold">
                      NO.{selectedCastle.code}
                    </span>
                    <span className="text-ink truncate font-editorial text-sm font-bold">
                      {getCastleName(selectedCastle, locale)}
                    </span>
                    <span className="text-ink-soft shrink-0 text-[11px]">
                      {getPrefectureName(selectedCastle.prefectureCode, locale)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-ink font-editorial text-sm font-bold">
                      {t.exploreCount(filteredCastles.length)}
                    </span>
                    <span className="bg-shuniku-tint text-shuniku rounded-full px-2 py-0.5 font-tabular text-[10px] font-semibold">
                      {t.stampedShort} {stampedCount}
                    </span>
                  </div>
                )}
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const next: MobileSheetState =
                      mobileSheet === "collapsed" ? "expanded" : "collapsed";
                    setMobileSheet(next);
                    if (next === "expanded") setShowMobileFilterBar(false);
                  }}
                  className="text-ink-muted hover:bg-[var(--washi-tint)] hover:text-ink inline-flex min-h-[32px] items-center gap-0.5 rounded-lg px-2 py-1 text-xs font-medium transition"
                >
                  {mobileSheet === "expanded" ? (
                    <>
                      <span>{t.collapseSheet}</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      <span>{t.expandSheet}</span>
                      <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
                {selectedCastle && mobileSheet === "collapsed" && (
                  <button
                    type="button"
                    onClick={() => setSelectedCastle(null)}
                    className="text-ink-soft hover:bg-[var(--washi-tint)] hover:text-ink inline-flex h-8 w-8 items-center justify-center rounded-full transition"
                    aria-label="Close preview"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {mobileSheet === "collapsed" && selectedCastle ? (
            <div className="flex items-center gap-3 px-4 py-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileSheet("expanded");
                  setShowMobileFilterBar(false);
                }}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <div className="border-washi relative h-14 w-16 shrink-0 overflow-hidden rounded-xl border">
                  <CastleImage
                    castle={selectedCastle}
                    locale={locale}
                    userPhotoUrl={checkIns[selectedCastle.id]?.photos?.[0]?.dataUrl}
                    aspectClass="h-full w-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-ink truncate text-xs font-medium">
                    {t.stampLabelPrefix}
                    {selectedCastle.stamps[0]
                      ? getStampSpotName(selectedCastle.stamps[0], locale)
                      : ""}
                  </p>
                  <p className="text-ink-soft mt-1 text-[11px]">
                    {t.tapExpandHint}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setCheckInModalCastle(selectedCastle)}
                className="bg-shuniku inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#FBF9F3]"
              >
                <Stamp className="h-3.5 w-3.5" />
                {checkIns[selectedCastle.id] ? t.stampedShort : t.quickStampBtn}
              </button>
            </div>
          ) : mobileSheet === "expanded" ? (
            <div className="min-h-0 flex-1">
              {selectedCastle ? (
                <CastleDetailCard
                  castle={selectedCastle}
                  locale={locale}
                  user={user}
                  checkIn={checkIns[selectedCastle.id]}
                  isWishlisted={wishlistIds.has(selectedCastle.id)}
                  isInTrip={tripIdsSet.has(selectedCastle.id)}
                  activeStampIdx={activeStampIdx}
                  onChangeStampIdx={(idx) => {
                    setActiveStampIdx(idx);
                    setFocusRequest({ type: "dual-pin", nonce: Date.now() });
                  }}
                  onBack={() => {
                    setSelectedCastle(null);
                    setMobileSheet("expanded");
                  }}
                  onOpenCheckIn={() => setCheckInModalCastle(selectedCastle)}
                  onToggleWishlist={() => handleToggleWishlist(selectedCastle.id)}
                  onToggleTrip={() => handleToggleTripCastle(selectedCastle.id)}
                  onFocusDualPin={() => {
                    setMobileSheet("collapsed");
                    setFocusRequest({ type: "dual-pin", nonce: Date.now() });
                  }}
                  onSelectNearbyCastle={handleSelectCastle}
                  onOpenAuthModal={() => setAuthModalOpen(true)}
                  onNotify={showToast}
                  jstTick={jstTick}
                />
              ) : (
                renderCastleList()
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* ==================================================================== */}
      {/* MOBILE FIXED BOTTOM NAVIGATION BAR (< 1024px)                       */}
      {/* ==================================================================== */}
      <nav
        aria-label="Mobile Navigation"
        className="washi-surface border-washi fixed inset-x-0 bottom-0 z-30 grid h-[calc(60px+env(safe-area-inset-bottom,0px))] grid-cols-5 border-t pb-[env(safe-area-inset-bottom,0px)] lg:hidden"
      >
        {(
          [
            { id: "map", label: t.navMap, icon: MapIcon },
            { id: "stampbook", label: t.navStampBook, icon: BookOpen },
            { id: "conquest", label: t.navConquest, icon: BarChart3 },
            { id: "community", label: t.navCommunity, icon: Users },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition ${
                active ? "text-shuniku font-bold" : "text-ink-muted"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="text-ink-muted flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium"
        >
          <UserIcon className="h-4 w-4" />
          <span>{user ? t.navAccount : t.navLogin}</span>
        </button>
      </nav>

      {/* MODALS */}
      {checkInModalCastle && (
        <CheckInModal
          castle={checkInModalCastle}
          locale={locale}
          existing={checkIns[checkInModalCastle.id]}
          onClose={() => setCheckInModalCastle(null)}
          onSave={handleSaveCheckIn}
          onDelete={handleDeleteCheckIn}
        />
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        user={user}
        firebaseReady={firebaseReady}
        syncingCloud={syncingCloud}
        syncError={syncError}
        communitySettings={communitySettings}
        stampedCount={stampedCount}
        photoCount={totalPhotos}
        locale={locale}
        themeMode={themeMode}
        onChangeLocale={handleChangeLocale}
        onToggleTheme={handleToggleTheme}
        onGoogleSignIn={handleGoogleSignIn}
        onLogout={handleLogout}
        onToggleCommunityPublic={handleToggleCommunityPublic}
        onUpdatePublicNickname={handleUpdatePublicNickname}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
      />

      <TripPlannerModal
        open={tripModalOpen}
        onClose={() => setTripModalOpen(false)}
        tripPlan={tripPlan}
        locale={locale}
        userCoords={userCoords}
        onChangeDate={(isoDate) => persistTripPlan({ ...tripPlan, date: isoDate })}
        onReorderIds={(nextIds) => persistTripPlan({ ...tripPlan, castleIds: nextIds })}
        onRemoveCastle={(cid) => handleToggleTripCastle(cid)}
        onClearAll={() => persistTripPlan({ ...tripPlan, castleIds: [] })}
        onSelectCastleOnMap={(c) => handleSelectCastle(c, "list")}
        onOptimize={handleOptimizeTrip}
      />

      {/* Minimal Toast Banner */}
      {toast && (
        <div className="pointer-events-none fixed bottom-[calc(76px+env(safe-area-inset-bottom,0px))] left-1/2 z-[60] -translate-x-1/2 lg:bottom-[72px]">
          <div className="flex items-center gap-2 rounded-full border border-[#3B362F] bg-[#1A1916]/95 px-4 py-2 text-xs font-medium text-[#FBF9F3] shadow-lg backdrop-blur-sm dark:border-[#554E42] dark:bg-[#282520]/95">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--shuniku)]" />
            <span>{toast}</span>
          </div>
        </div>
      )}
    </div>
  );
}

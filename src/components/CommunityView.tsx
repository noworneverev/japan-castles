"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Heart,
  MapPin,
  Star,
  CheckCircle2,
  X,
  Lock,
  Globe,
  AlertCircle,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { CASTLE_BY_ID } from "@/data/castles";
import type {
  AuthUser,
  Castle,
  CommunitySettings,
  Locale,
  PublicCheckIn,
  PublicProfile,
} from "@/types/castle";
import { UI_COPY } from "@/lib/i18n/translations";
import { getCastleName, getPrefectureName } from "@/lib/i18n/castleText";
import {
  extractRawUid,
  fetchCommunityFeedCached,
  fetchLeaderboardCached,
  fetchTravelerPublicCheckIns,
  togglePublicCheckInLike,
} from "@/lib/firebase/communitySync";

interface CommunityViewProps {
  locale: Locale;
  user: AuthUser | null;
  communitySettings: CommunitySettings;
  onSelectCastleOnMap: (castle: Castle) => void;
  onOpenAuthModal: () => void;
  onNotify: (msg: string) => void;
}

type CommunitySubTab = "feed" | "ranking";
type FeedFilter = "all" | "photos" | "notes";
type RankingMetric = "total" | "100" | "zoku" | "existing12" | "prefs";

/**
 * Editorial photo gallery + physical stamp renderer for Community Feed cards.
 * - Cleanly supports 1–3 travel/Gojoin photos in balanced full-width grids
 * - Renders physical stamps as sleek, single-border compact Washi Hanko seals
 * - Gracefully handles legacy single-coverPhoto entries (auto-detecting square stamps)
 */
function FeedCardMediaBody({
  entry,
  castleName,
  fieldTagLabels,
  compact = false,
  onOpenLightbox,
}: {
  entry: PublicCheckIn;
  castleName: string;
  fieldTagLabels: Record<string, string>;
  compact?: boolean;
  onOpenLightbox: (url: string) => void;
}) {
  const [legacyIsStamp, setLegacyIsStamp] = useState(false);

  const hasRichFields = Boolean(
    (entry.photos && entry.photos.length > 0) || entry.stampPhoto
  );
  const galleryPhotos: string[] = hasRichFields
    ? entry.photos || []
    : entry.coverPhoto && !legacyIsStamp
      ? [entry.coverPhoto]
      : [];
  const stampSrc: string | undefined = hasRichFields
    ? entry.stampPhoto
    : entry.coverPhoto && legacyIsStamp
      ? entry.coverPhoto
      : undefined;

  const handleLegacyDetect = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (hasRichFields) return;
    const w = e.currentTarget.naturalWidth;
    const h = e.currentTarget.naturalHeight;
    if (w > 0 && h > 0 && Math.abs(w - h) <= 2 && w <= 860) {
      setLegacyIsStamp(true);
    }
  };

  const hasTextOrTags = Boolean(
    entry.note || (entry.fieldTags && entry.fieldTags.length > 0)
  );

  return (
    <div className="mt-2.5 space-y-2.5">
      {/* Row 1: Stars + Note + Field Tags on left, Compact Physical Stamp Seal on right */}
      <div
        className={`flex justify-between gap-4 ${
          hasTextOrTags ? "items-start" : "items-center"
        }`}
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="text-shuniku flex items-center gap-0.5">
            {Array.from({ length: entry.rating || 5 }).map((_, i) => (
              <Star key={i} className="h-3 w-3 fill-[var(--shuniku)]" />
            ))}
          </div>

          {entry.note && (
            <p
              className={`text-ink-body whitespace-pre-line leading-relaxed ${
                compact ? "text-xs" : "text-[13.5px]"
              }`}
            >
              {entry.note}
            </p>
          )}

          {entry.fieldTags && entry.fieldTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {entry.fieldTags.map((tagId) => (
                <span
                  key={tagId}
                  className="border-washi bg-washi-base text-ink-muted rounded-full border px-2 py-0.5 text-[10.5px] font-medium"
                >
                  {fieldTagLabels[tagId]}
                </span>
              ))}
            </div>
          )}
        </div>

        {stampSrc && (
          <button
            type="button"
            onClick={() => onOpenLightbox(stampSrc)}
            title={`${castleName}`}
            className={`border-[var(--shuniku)]/35 group shrink-0 overflow-hidden rounded-xl border bg-[#FBF9F3] shadow-2xs transition hover:border-[var(--shuniku)] ${
              compact ? "h-16 w-16" : "h-[76px] w-[76px] sm:h-[84px] sm:w-[84px]"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={stampSrc}
              alt={`${castleName} stamp`}
              loading="lazy"
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
            />
          </button>
        )}
      </div>

      {/* Row 2: Balanced Editorial Travel Photo Gallery (1, 2, or 3 photos) */}
      {galleryPhotos.length === 1 && (
        <button
          type="button"
          onClick={() => onOpenLightbox(galleryPhotos[0])}
          className={`border-washi bg-washi-tint group block w-full overflow-hidden rounded-xl border ${
            compact ? "max-w-sm" : "max-w-lg"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={galleryPhotos[0]}
            alt={castleName}
            loading="lazy"
            onLoad={handleLegacyDetect}
            className={`w-full object-cover object-center transition duration-300 group-hover:scale-[1.015] ${
              compact ? "aspect-[4/3] max-h-48" : "aspect-[4/3] max-h-[360px]"
            }`}
          />
        </button>
      )}

      {galleryPhotos.length === 2 && (
        <div className="grid grid-cols-2 gap-1.5">
          {galleryPhotos.map((src, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onOpenLightbox(src)}
              className="border-washi bg-washi-tint group block overflow-hidden rounded-xl border"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`${castleName} ${idx + 1}`}
                loading="lazy"
                className={`w-full object-cover object-center transition duration-300 group-hover:scale-[1.02] ${
                  compact ? "aspect-[4/3]" : "aspect-[4/3]"
                }`}
              />
            </button>
          ))}
        </div>
      )}

      {galleryPhotos.length >= 3 && (
        <div className="grid grid-cols-3 gap-1.5">
          {galleryPhotos.slice(0, 3).map((src, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onOpenLightbox(src)}
              className="border-washi bg-washi-tint group block overflow-hidden rounded-xl border"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`${castleName} ${idx + 1}`}
                loading="lazy"
                className="aspect-square w-full object-cover object-center transition duration-300 group-hover:scale-[1.03]"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AvatarBadge({
  name,
  photoURL,
  size = "md",
}: {
  name: string;
  photoURL?: string;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "lg"
      ? "h-12 w-12 text-base"
      : size === "sm"
        ? "h-7 w-7 text-[11px]"
        : "h-9 w-9 text-xs";
  if (photoURL) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoURL}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${dim} border-washi shrink-0 rounded-full border object-cover`}
      />
    );
  }
  return (
    <span
      className={`${dim} bg-washi-tint text-ink border-washi inline-flex shrink-0 items-center justify-center rounded-full border font-editorial font-bold`}
    >
      {(name || "旅").slice(0, 1)}
    </span>
  );
}

export function CommunityView({
  locale,
  user,
  communitySettings,
  onSelectCastleOnMap,
  onOpenAuthModal,
  onNotify,
}: CommunityViewProps) {
  const t = UI_COPY[locale];
  const [subTab, setSubTab] = useState<CommunitySubTab>("feed");
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");
  const [rankMetric, setRankMetric] = useState<RankingMetric>("total");

  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [feed, setFeed] = useState<PublicCheckIn[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [permError, setPermError] = useState<string | null>(null);

  const [selectedProfile, setSelectedProfile] = useState<PublicProfile | null>(null);
  const [profileEntries, setProfileEntries] = useState<PublicCheckIn[]>([]);
  const [loadingProfileEntries, setLoadingProfileEntries] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [optimisticLikes, setOptimisticLikes] = useState<Record<string, boolean>>({});
  const pendingLikesRef = useRef<Set<string>>(new Set());

  const myRawUid = user ? extractRawUid(user.id) : null;

  const loadCommunityData = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const [lbRes, feedRes] = await Promise.all([
        fetchLeaderboardCached(force),
        fetchCommunityFeedCached(force),
      ]);
      setProfiles(lbRes.data);
      setFeed(feedRes.data);
      setPermError(lbRes.errorCode || feedRes.errorCode || null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [lbRes, feedRes] = await Promise.all([
        fetchLeaderboardCached(false),
        fetchCommunityFeedCached(false),
      ]);
      if (!active) return;
      setProfiles(lbRes.data);
      setFeed(feedRes.data);
      setPermError(lbRes.errorCode || feedRes.errorCode || null);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedProfile && !lightboxUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (lightboxUrl) setLightboxUrl(null);
      else if (selectedProfile) setSelectedProfile(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedProfile, lightboxUrl]);

  const openProfileModal = async (profile: PublicProfile) => {
    setSelectedProfile(profile);
    setProfileEntries([]);
    setLoadingProfileEntries(true);
    const items = await fetchTravelerPublicCheckIns(profile.uid);
    setProfileEntries(items);
    setLoadingProfileEntries(false);
  };

  const openProfileByUid = (uid: string, fallbackName: string, fallbackPhoto?: string) => {
    const found = profiles.find((p) => p.uid === uid);
    if (found) {
      openProfileModal(found);
    } else {
      openProfileModal({
        uid,
        displayName: fallbackName,
        photoURL: fallbackPhoto,
        totalCastles: 0,
        count100: 0,
        countZoku: 0,
        existing12: 0,
        national5: 0,
        prefecturesCount: 0,
        recentCastleIds: [],
        updatedAt: "",
      });
    }
  };

  const getLikeState = (entry: PublicCheckIn) => {
    const baseLikes = entry.likes || {};
    const serverLiked = Boolean(myRawUid && baseLikes[myRawUid]);
    const hasOverride = entry.id in optimisticLikes;
    const liked = hasOverride ? optimisticLikes[entry.id] : serverLiked;
    const baseCount = Object.keys(baseLikes).length;
    let count = baseCount;
    if (hasOverride && liked !== serverLiked) {
      count = Math.max(0, baseCount + (liked ? 1 : -1));
    }
    return { liked, count };
  };

  const handleToggleLike = async (entry: PublicCheckIn) => {
    if (!user) {
      setSelectedProfile(null);
      onNotify(t.feedSignInToLike);
      onOpenAuthModal();
      return;
    }
    if (pendingLikesRef.current.has(entry.id)) return;
    pendingLikesRef.current.add(entry.id);

    const { liked } = getLikeState(entry);
    const nextLiked = !liked;
    setOptimisticLikes((prev) => ({ ...prev, [entry.id]: nextLiked }));

    try {
      const res = await togglePublicCheckInLike(entry.id, user.id, liked);
      if (!res.ok) {
        if (res.errorCode === "permission-denied") {
          onNotify(t.communityPermissionHint);
        }
      } else {
        // Update both feed & profileEntries local state cleanly (no re-fetch needed!)
        const applyLikePatch = (list: PublicCheckIn[]) =>
          list.map((item) => {
            if (item.id !== entry.id || !myRawUid) return item;
            const nextLikes = { ...(item.likes || {}) };
            if (nextLiked) nextLikes[myRawUid] = true;
            else delete nextLikes[myRawUid];
            return { ...item, likes: nextLikes };
          });
        setFeed(applyLikePatch);
        setProfileEntries(applyLikePatch);
      }
    } finally {
      pendingLikesRef.current.delete(entry.id);
      setOptimisticLikes((prev) => {
        if (!(entry.id in prev)) return prev;
        const copy = { ...prev };
        delete copy[entry.id];
        return copy;
      });
    }
  };

  const filteredFeed = useMemo(() => {
    if (feedFilter === "photos") {
      return feed.filter((e) =>
        Boolean(e.coverPhoto || e.stampPhoto || (e.photos && e.photos.length > 0))
      );
    }
    if (feedFilter === "notes") return feed.filter((e) => e.note.trim().length > 0);
    return feed;
  }, [feed, feedFilter]);

  const sortedProfiles = useMemo(() => {
    const copy = [...profiles];
    const score = (p: PublicProfile) => {
      switch (rankMetric) {
        case "100":
          return p.count100;
        case "zoku":
          return p.countZoku;
        case "existing12":
          return p.existing12;
        case "prefs":
          return p.prefecturesCount;
        default:
          return p.totalCastles;
      }
    };
    copy.sort((a, b) => score(b) - score(a) || b.totalCastles - a.totalCastles);
    return copy;
  }, [profiles, rankMetric]);

  const myRankInfo = useMemo(() => {
    if (!myRawUid) return null;
    const idx = sortedProfiles.findIndex((p) => p.uid === myRawUid);
    if (idx === -1) return null;
    return { rank: idx + 1, profile: sortedProfiles[idx] };
  }, [sortedProfiles, myRawUid]);

  const metricDenominator = (m: RankingMetric) => {
    if (m === "100" || m === "zoku") return 100;
    if (m === "existing12") return 12;
    if (m === "prefs") return 47;
    return 200;
  };

  const metricValue = (p: PublicProfile, m: RankingMetric) => {
    if (m === "100") return p.count100;
    if (m === "zoku") return p.countZoku;
    if (m === "existing12") return p.existing12;
    if (m === "prefs") return p.prefecturesCount;
    return p.totalCastles;
  };

  return (
    <div className="washi-paper h-full w-full overflow-y-auto overscroll-contain pt-[calc(env(safe-area-inset-top,0px)+76px)] pb-[calc(env(safe-area-inset-bottom,0px)+84px)] lg:pt-20 lg:pb-12 washi-scroll">
      <div className="mx-auto max-w-4xl space-y-6 px-4 sm:px-6 lg:px-8">
        {/* Clean Editorial Header (div instead of duplicate banner landmark) */}
        <div className="border-washi flex flex-col justify-between gap-3 border-b pb-5 sm:flex-row sm:items-end">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <h1 className="text-ink font-editorial text-2xl font-bold sm:text-3xl">
              {subTab === "ranking" ? t.communityTabRanking : t.communityTitle}
            </h1>
            <div className="bg-washi-tint inline-flex rounded-full p-0.5">
              {(
                [
                  { id: "feed", label: t.communityTabFeed },
                  { id: "ranking", label: t.communityTabRanking },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    subTab === tab.id
                      ? "bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => loadCommunityData(true)}
              className="border-washi-strong bg-washi-card text-ink-muted hover:text-ink inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:opacity-50"
              aria-label={t.communityRefreshBtn}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>{t.communityRefreshBtn}</span>
            </button>
            {user && (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="border-washi-strong bg-washi-card text-ink-muted hover:text-ink inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition"
              >
                {communitySettings.isPublic ? (
                  <>
                    <Globe className="h-3.5 w-3.5 text-[var(--tokiwa)]" />
                    <span>{communitySettings.displayName}</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5 text-[var(--kuchiba)]" />
                    <span>{t.privacyOffDesc.split(/[:：—-]/)[0].trim()}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {permError && (
          <div className="border-[var(--kuchiba)]/35 bg-[var(--kuchiba-tint)] flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs text-ink-body">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--kuchiba)]" />
            <span>{t.communityPermissionHint}</span>
          </div>
        )}

        {/* ================================================================ */}
        {/* SUB-TAB 1: LIVE COMMUNITY FEED                                   */}
        {/* ================================================================ */}
        {subTab === "feed" && (
          <div className="space-y-4">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: t.feedFilterAll },
                  { id: "photos", label: t.feedFilterPhotos },
                  { id: "notes", label: t.feedFilterNotes },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFeedFilter(f.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                    feedFilter === f.id
                      ? "border-[var(--sumi-ink)] bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                      : "border-washi bg-washi-card text-ink-muted hover:text-ink"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="washi-surface border-washi h-32 animate-pulse rounded-2xl border p-5"
                  />
                ))}
              </div>
            ) : filteredFeed.length === 0 ? (
              <div className="washi-surface border-washi rounded-2xl border px-4 py-14 text-center">
                <p className="text-ink font-editorial text-base font-bold">
                  {feed.length > 0 && feedFilter !== "all"
                    ? t.feedFilterEmptyTitle
                    : t.feedEmptyTitle}
                </p>
                {feed.length > 0 && feedFilter !== "all" ? (
                  <button
                    type="button"
                    onClick={() => setFeedFilter("all")}
                    className="mt-3 rounded-xl bg-[var(--sumi-ink)] px-4 py-2 text-xs font-semibold text-[var(--washi-card)] transition hover:opacity-90"
                  >
                    {t.feedFilterClearBtn}
                  </button>
                ) : (
                  <p className="text-ink-muted mt-1.5 text-xs">{t.feedEmptyDesc}</p>
                )}
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredFeed.map((entry) => {
                  const castle = CASTLE_BY_ID.get(entry.castleId);
                  if (!castle) return null;
                  const { liked, count } = getLikeState(entry);
                  return (
                    <article
                      key={entry.id}
                      className="washi-surface border-washi rounded-2xl border p-4 sm:p-5"
                    >
                      {/* Author & Date Row */}
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            openProfileByUid(
                              entry.uid,
                              entry.authorName,
                              entry.authorPhoto
                            )
                          }
                          className="group flex min-w-0 items-center gap-2.5 text-left"
                        >
                          <AvatarBadge
                            name={entry.authorName}
                            photoURL={entry.authorPhoto}
                          />
                          <div className="min-w-0">
                            <p className="text-ink truncate text-sm font-semibold group-hover:text-shuniku">
                              {entry.authorName}
                            </p>
                            <div className="text-ink-soft flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-tabular text-[11px]">
                              <span className="shrink-0 whitespace-nowrap">
                                {entry.stampedAt}
                              </span>
                              {entry.weather && (
                                <span className="shrink-0 whitespace-nowrap">
                                  · {t.weatherOptions[entry.weather]}
                                </span>
                              )}
                              {entry.verifiedByGps && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[var(--tokiwa)]">
                                  · <CheckCircle2 className="h-3 w-3" /> GPS
                                </span>
                              )}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectCastleOnMap(castle)}
                          className="border-washi bg-washi-base hover:border-[var(--shuniku)]/50 inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left transition"
                        >
                          <span
                            className={`font-tabular text-[10px] font-semibold ${
                              castle.series === "100" ? "text-ink" : "text-aizome"
                            }`}
                          >
                            {castle.code}
                          </span>
                          <span className="text-ink font-editorial text-xs font-bold">
                            {getCastleName(castle, locale)}
                          </span>
                          <span className="text-ink-soft hidden text-[10.5px] sm:inline">
                            {getPrefectureName(castle.prefectureCode, locale)}
                          </span>
                        </button>
                      </div>

                      {/* Rating, Note, Field Tags, Compact Physical Stamp & Photo Gallery */}
                      <FeedCardMediaBody
                        entry={entry}
                        castleName={getCastleName(castle, locale)}
                        fieldTagLabels={t.fieldTags}
                        onOpenLightbox={(url) => setLightboxUrl(url)}
                      />

                      {/* Footer Actions */}
                      <div className="border-washi mt-3 flex items-center justify-between border-t pt-2">
                        <button
                          type="button"
                          onClick={() => handleToggleLike(entry)}
                          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                            liked
                              ? "bg-shuniku-tint text-shuniku"
                              : "text-ink-muted hover:bg-[var(--washi-tint)] hover:text-ink"
                          }`}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              liked ? "fill-[var(--shuniku)] text-shuniku" : ""
                            }`}
                          />
                          <span className="font-tabular">{count}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectCastleOnMap(castle)}
                          className="text-ink-muted hover:bg-[var(--washi-tint)] hover:text-ink inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>{t.feedViewOnMap}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* SUB-TAB 2: LEADERBOARD                                           */}
        {/* ================================================================ */}
        {subTab === "ranking" && (
          <div className="space-y-4">
            {/* Metric Selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "total", label: t.rankingSortAll },
                  { id: "100", label: t.rankingSort100 },
                  { id: "zoku", label: t.rankingSortZoku },
                  { id: "existing12", label: t.rankingSort12 },
                  { id: "prefs", label: t.rankingSortPrefs },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRankMetric(m.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    rankMetric === m.id
                      ? "border-[var(--sumi-ink)] bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                      : "border-washi bg-washi-card text-ink-muted hover:text-ink"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Own Rank Summary or Private Note */}
            {user && !communitySettings.isPublic && (
              <div className="border-washi bg-washi-card flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs">
                <span className="text-ink-muted">{t.rankingPrivateNote}</span>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="text-shuniku font-medium hover:underline"
                >
                  {t.navAccount}
                </button>
              </div>
            )}

            {myRankInfo && (
              <div className="border-[var(--shuniku)]/30 bg-shuniku-tint/60 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs">
                <span className="text-shuniku font-tabular font-semibold">
                  {t.rankingYourRank(myRankInfo.rank, myRankInfo.profile.totalCastles)}
                </span>
                <span className="text-ink-muted font-tabular">
                  {t.rankingPrefShort(myRankInfo.profile.prefecturesCount)}
                </span>
              </div>
            )}

            {/* Ranked List */}
            {loading ? (
              <div className="washi-surface border-washi h-64 animate-pulse rounded-2xl border" />
            ) : sortedProfiles.length === 0 ? (
              <div className="washi-surface border-washi rounded-2xl border py-14 text-center">
                <p className="text-ink font-editorial text-base font-bold">
                  {t.rankingEmptyTitle}
                </p>
                <p className="text-ink-muted mt-1.5 text-xs">
                  {t.rankingEmptyDesc}
                </p>
              </div>
            ) : (
              <div className="washi-surface border-washi divide-y divide-[var(--washi-line)] overflow-hidden rounded-2xl border">
                {sortedProfiles.map((p, idx) => {
                  const rank = idx + 1;
                  const val = metricValue(p, rankMetric);
                  const denom = metricDenominator(rankMetric);
                  const pct = Math.min(100, Math.round((val / denom) * 100));
                  const isMe = myRawUid === p.uid;

                  return (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => openProfileModal(p)}
                      className={`hover:bg-[var(--washi-hover)] flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition sm:px-5 ${
                        isMe ? "bg-shuniku-tint/35" : ""
                      }`}
                    >
                      <span
                        className={`w-7 shrink-0 text-center font-tabular text-sm font-bold ${
                          rank <= 3 ? "text-shuniku" : "text-ink-soft"
                        }`}
                      >
                        {String(rank).padStart(2, "0")}
                      </span>

                      <AvatarBadge name={p.displayName} photoURL={p.photoURL} />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-ink truncate text-sm font-semibold">
                            {p.displayName}
                          </span>
                          {isMe && (
                            <span className="bg-shuniku-tint text-shuniku rounded px-1.5 py-0.5 text-[9.5px] font-semibold">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-ink-muted mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-tabular text-[11px]">
                          <span>
                            {t.filter100} {p.count100}
                          </span>
                          <span className="opacity-45" aria-hidden="true">·</span>
                          <span>
                            {t.filterZoku} {p.countZoku}
                          </span>
                          <span className="opacity-45" aria-hidden="true">·</span>
                          <span>
                            {t.filterExisting12} {p.existing12}
                          </span>
                          <span className="opacity-45" aria-hidden="true">·</span>
                          <span>{t.rankingPrefShort(p.prefecturesCount)}</span>
                        </div>
                        <div className="bg-washi-tint mt-2 h-1 w-full max-w-xs overflow-hidden rounded-full">
                          <div
                            className="bg-shuniku h-full rounded-full"
                            style={{ width: `${Math.max(val > 0 ? 3 : 0, pct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-ink font-tabular text-lg font-bold leading-none">
                          {val}
                          <span className="text-ink-soft ml-0.5 text-[11px] font-normal">
                            /{denom}
                          </span>
                        </p>
                      </div>

                      <ChevronRight className="text-ink-soft h-4 w-4 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ================================================================== */}
      {/* TRAVELER PUBLIC PROFILE MODAL                                      */}
      {/* ================================================================== */}
      {selectedProfile && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setSelectedProfile(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-modal-title"
            className="washi-surface border-washi-strong flex max-h-[86dvh] w-full max-w-lg flex-col overflow-hidden overscroll-contain rounded-t-3xl border pb-[env(safe-area-inset-bottom,0px)] shadow-2xl sm:rounded-2xl sm:pb-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-washi flex items-center justify-between border-b px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <AvatarBadge
                  name={selectedProfile.displayName}
                  photoURL={selectedProfile.photoURL}
                  size="lg"
                />
                <div className="min-w-0">
                  <h2
                    id="profile-modal-title"
                    className="text-ink truncate font-editorial text-lg font-bold"
                  >
                    {selectedProfile.displayName}
                  </h2>
                  <p className="text-ink-muted font-tabular text-xs">
                    {selectedProfile.totalCastles} / 200 ·{" "}
                    {t.rankingPrefShort(selectedProfile.prefecturesCount)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="text-ink-muted inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition hover:bg-[var(--washi-tint)] hover:text-ink"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 washi-scroll">
              {/* Compact Metric Strip */}
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: t.filter100, val: `${selectedProfile.count100}/100` },
                  { label: t.filterZoku, val: `${selectedProfile.countZoku}/100` },
                  { label: t.filterExisting12, val: `${selectedProfile.existing12}/12` },
                  { label: t.filterNational5, val: `${selectedProfile.national5}/5` },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="border-washi bg-washi-base rounded-xl border px-2 py-2.5"
                  >
                    <p className="text-ink-soft truncate text-[10px]">{stat.label}</p>
                    <p className="text-ink mt-1 font-tabular text-xs font-bold">
                      {stat.val}
                    </p>
                  </div>
                ))}
              </div>

              {/* Recent Public Visits */}
              <div>
                <h3 className="text-ink font-editorial text-sm font-bold">
                  {t.profileRecentVisits}
                </h3>
                {loadingProfileEntries ? (
                  <div className="mt-3 space-y-2">
                    <div className="bg-washi-base h-16 animate-pulse rounded-xl" />
                    <div className="bg-washi-base h-16 animate-pulse rounded-xl" />
                  </div>
                ) : profileEntries.length === 0 ? (
                  <p className="text-ink-soft mt-3 text-xs">{t.profileNoRecent}</p>
                ) : (
                  <div className="mt-2.5 divide-y divide-[var(--washi-line)]">
                    {profileEntries.map((entry) => {
                      const c = CASTLE_BY_ID.get(entry.castleId);
                      if (!c) return null;
                      const { liked, count } = getLikeState(entry);
                      return (
                        <div key={entry.id} className="space-y-2 py-3">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProfile(null);
                                onSelectCastleOnMap(c);
                              }}
                              className="text-ink hover:text-shuniku min-w-0 truncate font-editorial text-sm font-bold"
                            >
                              <span className="text-ink-soft mr-1.5 font-tabular text-[11px] font-medium">
                                {c.code}
                              </span>
                              {getCastleName(c, locale)}
                            </button>
                            <span className="text-ink-soft shrink-0 font-tabular text-[11px]">
                              {entry.stampedAt}
                            </span>
                          </div>

                          <FeedCardMediaBody
                            entry={entry}
                            castleName={getCastleName(c, locale)}
                            fieldTagLabels={t.fieldTags}
                            compact
                            onOpenLightbox={(url) => setLightboxUrl(url)}
                          />

                          <div className="flex items-center justify-between pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleToggleLike(entry)}
                              className={`inline-flex items-center gap-1 text-[11px] ${
                                liked ? "text-shuniku font-medium" : "text-ink-soft"
                              }`}
                            >
                              <Heart
                                className={`h-3 w-3 ${
                                  liked ? "fill-[var(--shuniku)] text-shuniku" : ""
                                }`}
                              />
                              <span className="font-tabular">{count}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProfile(null);
                                onSelectCastleOnMap(c);
                              }}
                              className="text-ink-soft hover:text-ink text-[11px]"
                            >
                              {t.feedViewOnMap}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Photo Lightbox (Portaled to body so z-40 navbar never covers Close button) */}
      {lightboxUrl &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
            onClick={() => setLightboxUrl(null)}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxUrl}
              alt="Travel photo"
              className="max-h-[88dvh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )}
    </div>
  );
}

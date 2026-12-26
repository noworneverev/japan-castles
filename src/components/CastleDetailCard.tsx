"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  Navigation,
  MapPin,
  ExternalLink,
  Stamp,
  Star,
  CheckCircle2,
  X,
  Copy,
  Check,
  Heart,
  Route,
  Flag,
  Plus,
} from "lucide-react";
import type {
  AuthUser,
  Castle,
  CheckInRecord,
  FieldTagId,
  Locale,
  PublicCheckIn,
} from "@/types/castle";
import { getCastlesNearby } from "@/data/castles";
import {
  extractRawUid,
  fetchCastleCommunityCached,
  togglePublicCheckInLike,
} from "@/lib/firebase/communitySync";
import {
  buildGoogleMapsDirectionUrl,
  evaluateStampStatus,
  formatDistance,
  isStampOpenNow,
} from "@/lib/jstHours";
import { GITHUB_REPO_URL } from "@/lib/seo";
import { UI_COPY } from "@/lib/i18n/translations";
import {
  getCastleName,
  getCastleSummary,
  getCastleTypeLabel,
  getPrefectureName,
  getStampClosedNote,
  getStampSpotName,
  getStampWinterNote,
  getTagLabel,
  toSimplifiedQuick,
} from "@/lib/i18n/castleText";
import { CastleImage } from "./CastleImage";
import { CastleSeal } from "./CastleSeal";

interface CastleDetailCardProps {
  castle: Castle;
  locale: Locale;
  user: AuthUser | null;
  checkIn?: CheckInRecord;
  allCheckIns?: Record<number, CheckInRecord>;
  isWishlisted: boolean;
  isInTrip: boolean;
  tripIdsSet?: Set<number>;
  activeStampIdx: number;
  onChangeStampIdx: (idx: number) => void;
  onBack: () => void;
  onOpenCheckIn: () => void;
  onToggleWishlist: () => void;
  onToggleTrip: () => void;
  onToggleNearbyTrip?: (castleId: number) => void;
  onFocusDualPin: () => void;
  onSelectNearbyCastle: (castle: Castle) => void;
  onOpenAuthModal: () => void;
  onNotify: (msg: string) => void;
  jstTick: number;
}

function CastleCommunityEntryMedia({
  entry,
  onOpen,
}: {
  entry: PublicCheckIn;
  onOpen: (url: string) => void;
}) {
  const [legacyIsStamp, setLegacyIsStamp] = useState(false);

  const hasRich = Boolean(
    (entry.photos && entry.photos.length > 0) || entry.stampPhoto
  );
  const photos = hasRich
    ? entry.photos || []
    : entry.coverPhoto && !legacyIsStamp
      ? [entry.coverPhoto]
      : [];
  const stamp = hasRich
    ? entry.stampPhoto
    : entry.coverPhoto && legacyIsStamp
      ? entry.coverPhoto
      : undefined;

  if (photos.length === 0 && !stamp) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
      {photos.map((src, idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => onOpen(src)}
          className="border-washi bg-washi-tint h-20 w-24 overflow-hidden rounded-lg border"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={`${entry.authorName} ${idx + 1}`}
            loading="lazy"
            onLoad={(e) => {
              if (hasRich) return;
              const w = e.currentTarget.naturalWidth;
              const h = e.currentTarget.naturalHeight;
              if (w > 0 && h > 0 && Math.abs(w - h) <= 2 && w <= 860) {
                setLegacyIsStamp(true);
              }
            }}
            className="h-full w-full object-cover transition hover:opacity-95"
          />
        </button>
      ))}
      {stamp && (
        <button
          type="button"
          onClick={() => onOpen(stamp)}
          className="border-[var(--shuniku)]/35 h-20 w-20 overflow-hidden rounded-xl border bg-[#FBF9F3] shadow-2xs transition hover:border-[var(--shuniku)]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={stamp}
            alt={`${entry.authorName} stamp`}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        </button>
      )}
    </div>
  );
}

export function CastleDetailCard({
  castle,
  locale,
  user,
  checkIn,
  allCheckIns,
  isWishlisted,
  isInTrip,
  tripIdsSet,
  activeStampIdx,
  onChangeStampIdx,
  onBack,
  onOpenCheckIn,
  onToggleWishlist,
  onToggleTrip,
  onToggleNearbyTrip,
  onFocusDualPin,
  onSelectNearbyCastle,
  onOpenAuthModal,
  onNotify,
  jstTick,
}: CastleDetailCardProps) {
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [copiedSpot, setCopiedSpot] = useState(false);
  const [communityState, setCommunityState] = useState<{
    castleId: number;
    entries: PublicCheckIn[];
  }>({ castleId: castle.id, entries: [] });
  const communityEntries = useMemo(
    () => (communityState.castleId === castle.id ? communityState.entries : []),
    [communityState, castle.id]
  );
  const [optimisticLikes, setOptimisticLikes] = useState<Record<string, boolean>>({});
  const pendingLikesRef = useRef<Set<string>>(new Set());
  const t = UI_COPY[locale];
  const myRawUid = user ? extractRawUid(user.id) : null;

  useEffect(() => {
    if (!lightboxUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxUrl(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxUrl]);

  useEffect(() => {
    let active = true;
    const targetId = castle.id;
    fetchCastleCommunityCached(targetId, false).then((res) => {
      if (active) setCommunityState({ castleId: targetId, entries: res.data });
    });
    return () => {
      active = false;
    };
  }, [castle.id]);

  const handleToggleCommunityLike = async (entry: PublicCheckIn) => {
    if (!user) {
      onNotify(t.feedSignInToLike);
      onOpenAuthModal();
      return;
    }
    if (pendingLikesRef.current.has(entry.id)) return;
    pendingLikesRef.current.add(entry.id);

    const baseLikes = entry.likes || {};
    const serverLiked = Boolean(myRawUid && baseLikes[myRawUid]);
    const currentLiked =
      entry.id in optimisticLikes ? optimisticLikes[entry.id] : serverLiked;
    const nextLiked = !currentLiked;
    setOptimisticLikes((prev) => ({ ...prev, [entry.id]: nextLiked }));

    try {
      const res = await togglePublicCheckInLike(entry.id, user.id, currentLiked);
      if (res.ok && myRawUid) {
        setCommunityState((prev) => ({
          ...prev,
          entries: prev.entries.map((item) => {
            if (item.id !== entry.id) return item;
            const nextLikes = { ...(item.likes || {}) };
            if (nextLiked) nextLikes[myRawUid] = true;
            else delete nextLikes[myRawUid];
            return { ...item, likes: nextLikes };
          }),
        }));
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

  const handleCopySpotName = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSpot(true);
      setTimeout(() => setCopiedSpot(false), 1800);
    } catch {}
  };

  const activeSpot = castle.stamps[activeStampIdx] || castle.stamps[0];
  const liveStatus = useMemo(
    () => (activeSpot ? evaluateStampStatus(activeSpot, locale) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSpot, locale, jstTick]
  );

  const nearbyCastles = useMemo(() => getCastlesNearby(castle, 4), [castle]);
  const aggregatedFieldTags = useMemo(() => {
    const counts = new Map<FieldTagId, number>();
    for (const entry of communityEntries) {
      for (const tag of entry.fieldTags || []) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [communityEntries]);
  const userCoverPhoto = checkIn?.photos?.[0]?.dataUrl;
  const displayName = getCastleName(castle, locale);
  const prefName = getPrefectureName(castle.prefectureCode, locale);
  const cityLabel =
    locale === "zh-TW"
      ? castle.cityZh
      : locale === "zh-CN"
        ? toSimplifiedQuick(castle.cityZh)
        : castle.cityJa;

  const statusTextColor = (() => {
    if (!liveStatus) return "text-ink-muted";
    switch (liveStatus.kind) {
      case "open":
      case "always-open":
        return "text-[var(--tokiwa)]";
      case "closing-soon":
      case "winter-warn":
        return "text-[var(--kuchiba)]";
      default:
        return "text-shuniku";
    }
  })();

  const statusDot = (() => {
    if (!liveStatus) return "bg-[var(--sumi-soft)]";
    switch (liveStatus.kind) {
      case "open":
      case "always-open":
        return "bg-[var(--tokiwa)]";
      case "closing-soon":
      case "winter-warn":
        return "bg-[var(--kuchiba)]";
      default:
        return "bg-shuniku";
    }
  })();

  const winterNote = activeSpot ? getStampWinterNote(activeSpot, locale) : undefined;
  const diffInfo = t.difficultyLabels[castle.difficulty];

  const specRows = [
    {
      label: t.specStructure,
      value:
        locale === "zh-TW"
          ? castle.structureDetail || castle.castleType
          : locale === "zh-CN"
            ? toSimplifiedQuick(castle.structureDetail || castle.castleType)
            : getCastleTypeLabel(castle.castleType, locale),
    },
    {
      label: t.specDifficulty,
      value:
        locale === "en" || locale === "ko"
          ? `${diffInfo.label} (${diffInfo.desc})`
          : `${diffInfo.label}（${diffInfo.desc}）`,
    },
    castle.builtYear
      ? {
          label: t.specBuiltYear,
          value:
            locale === "zh-CN"
              ? toSimplifiedQuick(castle.builtYear)
              : castle.builtYear,
        }
      : null,
    castle.lords
      ? {
          label: t.specLords,
          value:
            locale === "zh-CN" ? toSimplifiedQuick(castle.lords) : castle.lords,
        }
      : null,
    castle.remains
      ? {
          label: t.specRemains,
          value:
            locale === "zh-CN"
              ? toSimplifiedQuick(castle.remains)
              : castle.remains,
        }
      : null,
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <div className="flex h-full flex-col">
      {/* Minimal Top Bar with proper >=36px touch targets */}
      <div className="border-washi bg-washi-card flex shrink-0 items-center justify-between gap-1 border-b px-3 py-1.5">
        <button
          type="button"
          onClick={onBack}
          className="text-ink-muted hover:bg-[var(--washi-tint)] hover:text-ink inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t.backToList}
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleTrip}
            className={`hover:bg-[var(--washi-tint)] inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              isInTrip
                ? "text-shuniku"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Route className="h-3.5 w-3.5" />
            {isInTrip ? t.tripAddedBtn : t.tripAddBtn}
          </button>

          <button
            type="button"
            onClick={onToggleWishlist}
            className={`hover:bg-[var(--washi-tint)] inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              isWishlisted
                ? "text-[var(--kuchiba)]"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${
                isWishlisted ? "fill-[var(--kuchiba)] text-[var(--kuchiba)]" : ""
              }`}
            />
            {isWishlisted ? t.wishlisted : t.addWishlist}
          </button>
        </div>
      </div>

      {/* Scrollable Clean Editorial Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain washi-scroll">
        {/* Clean Full-Bleed Photography */}
        <div className="group relative">
          <CastleImage
            castle={castle}
            locale={locale}
            userPhotoUrl={userCoverPhoto}
            aspectClass="aspect-[16/10]"
            showBadge
            photoBadgeLabel={t.coverTag}
          />
          <span className="absolute bottom-3 left-4 font-tabular text-[11px] font-semibold tracking-wider text-white/95 drop-shadow">
            NO.{castle.code} ·{" "}
            {castle.series === "100" ? t.series100Label : t.seriesZokuLabel}
          </span>
        </div>

        <div className="px-5 py-5">
          {/* Title + Seal Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-ink-soft text-[11px]">
                {prefName} {cityLabel}
                {castle.oldProvince && (
                  <span className="ml-1.5">
                    · {t.oldProvincePrefix}
                    {locale === "zh-CN"
                      ? toSimplifiedQuick(castle.oldProvince)
                      : castle.oldProvince}
                  </span>
                )}
              </p>

              <h1 className="text-ink mt-1 font-editorial text-2xl font-bold leading-snug">
                {displayName}
              </h1>

              <p className="text-ink-soft mt-0.5 text-xs">
                {locale !== "ja" ? `${castle.nameJa} ` : ""}
                {castle.kana}
                {castle.alias &&
                castle.alias !== castle.nameZh &&
                castle.alias !== castle.nameJa
                  ? ` · ${t.aliasPrefix} ${
                      locale === "zh-CN"
                        ? toSimplifiedQuick(castle.alias)
                        : castle.alias
                    }`
                  : ""}
              </p>

              {castle.tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {castle.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="text-ink-muted border-washi rounded border px-1.5 py-0.5 text-[10.5px]"
                    >
                      {getTagLabel(tag, locale)}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenCheckIn}
              aria-label={`${displayName} ${t.stampRadarTitle}`}
              className="shrink-0 rounded-xl transition hover:opacity-85"
            >
              <CastleSeal
                castle={castle}
                stamped={Boolean(checkIn)}
                stampPhotoUrl={checkIn?.stampPhotoUrl}
                stampedDate={checkIn?.stampedAt}
                size={76}
              />
            </button>
          </div>

          {/* Compact Stamped Summary Row (when already stamped; primary CTA lives in sticky footer) */}
          {checkIn && (
            <div className="border-washi mt-4 flex items-center justify-between gap-2 border-y py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-shuniku inline-flex items-center gap-1 text-xs font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t.stampedTitle}
                  </span>
                  <span className="text-ink-muted font-tabular text-xs">
                    {checkIn.stampedAt}
                  </span>
                  {checkIn.verifiedByGps && (
                    <span className="text-[10.5px] font-medium text-[var(--tokiwa)]">
                      · {t.gpsVerifiedBadge}
                    </span>
                  )}
                </div>
                <div className="text-ink-soft mt-1 flex items-center gap-2.5 text-[11px]">
                  <span className="text-shuniku inline-flex items-center gap-0.5">
                    {Array.from({ length: checkIn.rating }).map((_, i) => (
                      <Star key={i} className="h-2.5 w-2.5 fill-[var(--shuniku)]" />
                    ))}
                  </span>
                  {checkIn.weather && (
                    <span>{t.weatherOptions[checkIn.weather]}</span>
                  )}
                  <span>{t.photosCount(checkIn.photos.length)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenCheckIn}
                className="border-washi-strong text-ink hover:border-[var(--shuniku)] hover:text-shuniku inline-flex min-h-[34px] shrink-0 items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition"
              >
                {t.editJournalBtn}
              </button>
            </div>
          )}

          {/* ============================================================== */}
          {/* STAMP LOCATION SECTION (Flat, clean, zero nested rounded boxes!) */}
          {/* ============================================================== */}
          <section className="border-washi mt-5 border-t pt-5">
            <div className="flex items-center justify-between">
              <h2 className="text-ink font-editorial text-sm font-bold">
                {t.stampRadarTitle}
              </h2>
              <button
                type="button"
                onClick={onFocusDualPin}
                className="text-aizome hover:bg-[var(--washi-tint)] inline-flex min-h-[32px] items-center rounded-lg px-2.5 py-1 text-xs font-medium transition"
              >
                {t.compareDualPinBtn}
              </button>
            </div>

            {castle.stamps.length > 1 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {castle.stamps.map((sp, idx) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => onChangeStampIdx(idx)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                      activeStampIdx === idx
                        ? "border-[var(--sumi-ink)] bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                        : "border-washi text-ink-muted hover:text-ink"
                    }`}
                  >
                    {idx === 0 ? t.primaryStampTab : t.backupStampTab(idx)}
                  </button>
                ))}
              </div>
            )}

            {activeSpot && (
              <div className="mt-3 space-y-3">
                {/* Facility Name + Copy JP */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-ink text-[15px] font-semibold leading-snug">
                      {getStampSpotName(activeSpot, locale)}
                    </p>
                    {activeSpot.nameJa !== getStampSpotName(activeSpot, locale) && (
                      <p className="text-ink-soft mt-0.5 text-xs">
                        {activeSpot.nameJa}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopySpotName(activeSpot.nameJa)}
                    className="border-washi text-ink-muted hover:text-ink inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] transition"
                  >
                    {copiedSpot ? (
                      <>
                        <Check className="h-3 w-3 text-[var(--tokiwa)]" />
                        <span>{t.copiedBtn}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>{t.copyJpBtn}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Live JST Status Line (Clean inline typography, zero heavy colored box) */}
                {liveStatus && (
                  <div className="text-xs">
                    <div className={`flex items-center gap-1.5 font-semibold ${statusTextColor}`}>
                      <span className={`h-2 w-2 rounded-full ${statusDot}`} />
                      <span>{liveStatus.labelZh}</span>
                    </div>
                    <p className="text-ink-soft mt-0.5 pl-3.5 text-[11px]">
                      {liveStatus.detailZh}
                    </p>
                  </div>
                )}

                {/* Compact Factual Details */}
                <div className="text-ink-muted space-y-1 text-xs">
                  {activeSpot.isOffsite && (
                    <p className="font-medium text-[var(--kuchiba)]">
                      {t.offsiteAlertTitle}
                      {t.offsiteAlertBody(formatDistance(activeSpot.distanceFromCastleM))}
                    </p>
                  )}
                  <p>
                    {activeSpot.is24h
                      ? t.hours24h
                      : t.hoursRef(activeSpot.openTime, activeSpot.closeTime)}
                    <span className="mx-1.5 opacity-50">·</span>
                    {activeSpot.admissionRequired ? t.admissionPaid : t.admissionFree}
                  </p>
                  <p className="text-ink-soft text-[11.5px]">
                    {getStampClosedNote(activeSpot, locale)}
                  </p>
                  {winterNote && (
                    <p className="text-[11.5px] text-[var(--kuchiba)]">
                      {winterNote}
                    </p>
                  )}
                </div>

                {/* Clean Google Maps Navigation: single button for on-site, dual buttons for off-site */}
                {activeSpot.isOffsite ? (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href={buildGoogleMapsDirectionUrl(
                        activeSpot.lat,
                        activeSpot.lng
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--sumi-ink)] px-3 py-2 text-xs font-medium text-[var(--washi-card)] transition hover:opacity-90"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      {t.navToStampBtn}
                    </a>
                    <a
                      href={buildGoogleMapsDirectionUrl(castle.lat, castle.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="border-washi-strong text-ink hover:bg-[var(--washi-tint)] inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {t.navToCastleBtn}
                    </a>
                  </div>
                ) : (
                  <div className="pt-1">
                    <a
                      href={buildGoogleMapsDirectionUrl(
                        activeSpot.lat,
                        activeSpot.lng
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--sumi-ink)] px-3 py-2 text-xs font-medium text-[var(--washi-card)] transition hover:opacity-90"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      {t.navGoogleMapsBtn}
                    </a>
                  </div>
                )}
                {/* Zero-backend Data Freshness & Crowdsource Issue Report */}
                <div className="text-ink-soft flex flex-wrap items-center justify-between gap-2 pt-1 text-[10.5px]">
                  <span className="min-w-0 flex-1 leading-snug">
                    {t.dataFreshnessNote}
                  </span>
                  <a
                    href={`${GITHUB_REPO_URL}/issues/new?title=${encodeURIComponent(
                      `[Data] NO.${castle.code} ${castle.nameZh} (${castle.nameJa}) 印章資訊異動`
                    )}&body=${encodeURIComponent(
                      `### 城池資訊\n- 編號：NO.${castle.code} ${castle.nameZh} (${castle.nameJa})\n- 目前收錄印章點：${activeSpot.nameJa} (${activeSpot.openTime}–${activeSpot.closeTime})\n\n### 現場實際情況（請補充搬遷位置／營業時間／公休日變動）\n`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ink-muted hover:text-shuniku inline-flex shrink-0 items-center gap-1 font-medium underline underline-offset-2 transition"
                  >
                    <Flag className="h-2.5 w-2.5" />
                    <span>{t.reportDataIssueBtn}</span>
                  </a>
                </div>
              </div>
            )}
          </section>

          {/* Traveler's Own Photos, Physical Stamp, Gojoin, Field Tags & Notes */}
          {checkIn &&
            (checkIn.note ||
              checkIn.stampPhotoUrl ||
              checkIn.photos.length > 0 ||
              (checkIn.gojoin && checkIn.gojoin.length > 0) ||
              (checkIn.fieldTags && checkIn.fieldTags.length > 0)) && (
            <section className="border-washi mt-5 space-y-3 border-t pt-5">
              <div className="flex items-center justify-between">
                <h2 className="text-ink font-editorial text-sm font-bold">
                  {t.myJournalTitle}
                </h2>
                <button
                  type="button"
                  onClick={onOpenCheckIn}
                  className="text-shuniku text-xs hover:underline"
                >
                  {t.manageAlbumBtn}
                </button>
              </div>

              {checkIn.fieldTags && checkIn.fieldTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {checkIn.fieldTags.map((tagId) => (
                    <span
                      key={tagId}
                      className="border-[var(--shuniku)]/30 bg-shuniku-tint text-shuniku rounded-full border px-2 py-0.5 text-[10.5px] font-medium"
                    >
                      {t.fieldTags[tagId]}
                    </span>
                  ))}
                </div>
              )}

              {checkIn.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-1.5">
                  {checkIn.photos.map((ph, idx) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setLightboxUrl(ph.dataUrl)}
                      className="bg-washi-tint group aspect-square overflow-hidden rounded-lg"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ph.dataUrl}
                        alt={`${displayName} ${idx + 1}`}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              )}

              {(checkIn.stampPhotoUrl ||
                (checkIn.gojoin && checkIn.gojoin.length > 0)) && (
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {checkIn.stampPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(checkIn.stampPhotoUrl!)}
                      className="border-[var(--shuniku)]/45 relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border bg-[#FBF9F3]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={checkIn.stampPhotoUrl}
                        alt={`${displayName} ${t.stampbookModeStamp}`}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-x-0 bottom-0 truncate bg-[#1A1916]/75 px-1 py-0.5 text-[8.5px] text-[#FBF9F3]">
                        {t.legendStampSpot}
                      </span>
                    </button>
                  )}
                  {checkIn.gojoin?.map((gj) => (
                    <button
                      key={gj.id}
                      type="button"
                      onClick={() => setLightboxUrl(gj.dataUrl)}
                      className="border-washi bg-washi-tint relative h-24 w-16 shrink-0 overflow-hidden rounded-lg border"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={gj.dataUrl}
                        alt={t.gojoinEditions[gj.edition]}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-x-0 bottom-0 truncate bg-[#1A1916]/75 px-1 py-0.5 text-[8.5px] text-[#FBF9F3]">
                        {gj.title?.trim() || t.gojoinEditions[gj.edition]}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {checkIn.note && (
                <p className="text-ink-body border-l-2 border-[var(--shuniku)] pl-3 text-xs leading-relaxed">
                  {checkIn.note}
                </p>
              )}
            </section>
          )}

          {/* Editorial Overview & Hairline Spec Table (Zero nested cards!) */}
          <section className="border-washi mt-5 space-y-3 border-t pt-5">
            <h2 className="text-ink font-editorial text-sm font-bold">
              {t.archiveTitle}
            </h2>
            <p className="text-ink-body text-[13px] leading-[1.8]">
              {getCastleSummary(castle, locale)}
            </p>

            <dl className="divide-y divide-[var(--washi-line)] border-y border-[var(--washi-line)] text-xs">
              {specRows.map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[76px_1fr] gap-3 py-2"
                >
                  <dt className="text-ink-soft">{row.label}</dt>
                  <dd className="text-ink font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={castle.wikiUrlJa}
                target="_blank"
                rel="noopener noreferrer"
                className="border-washi bg-washi-base text-ink-muted hover:text-ink inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition"
              >
                {t.wikiLink}
                <ExternalLink className="h-3 w-3" />
              </a>
              <Link
                href={`/castles/${castle.code}/`}
                className="border-washi bg-washi-base text-ink-muted hover:text-shuniku inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition"
              >
                {locale === "en"
                  ? "Permalink & Guide"
                  : locale === "ja"
                    ? "個別ガイドページ"
                    : locale === "ko"
                      ? "개별 가이드 페이지"
                      : locale === "zh-CN"
                        ? "独立指南页"
                        : "獨立指南頁"}
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </section>

          {/* Community On-Site Notes for this Castle */}
          <section className="border-washi mt-5 border-t pt-5">
            <h2 className="text-ink font-editorial text-sm font-bold">
              {t.castleCommunityTitle(communityEntries.length)}
            </h2>

            {aggregatedFieldTags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {aggregatedFieldTags.map(([tagId, cnt]) => (
                  <span
                    key={tagId}
                    className="border-washi bg-washi-base text-ink-muted inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium"
                  >
                    <span>{t.fieldTags[tagId]}</span>
                    <span className="text-shuniku font-tabular font-semibold">
                      {cnt}
                    </span>
                  </span>
                ))}
              </div>
            )}

            {communityEntries.length === 0 ? (
              <p className="text-ink-soft mt-2 text-xs leading-relaxed">
                {t.castleCommunityEmpty}
              </p>
            ) : (
              <div className="mt-2.5 divide-y divide-[var(--washi-line)]">
                {communityEntries.slice(0, 8).map((entry) => {
                  const baseLikes = entry.likes || {};
                  const serverLiked = Boolean(myRawUid && baseLikes[myRawUid]);
                  const hasOverride = entry.id in optimisticLikes;
                  const liked = hasOverride ? optimisticLikes[entry.id] : serverLiked;
                  const baseCount = Object.keys(baseLikes).length;
                  const count =
                    hasOverride && liked !== serverLiked
                      ? Math.max(0, baseCount + (liked ? 1 : -1))
                      : baseCount;

                  return (
                    <div key={entry.id} className="space-y-1.5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {entry.authorPhoto ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={entry.authorPhoto}
                              alt={entry.authorName}
                              referrerPolicy="no-referrer"
                              className="h-5 w-5 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <span className="bg-washi-tint text-ink inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-editorial text-[10px] font-bold">
                              {(entry.authorName || "旅").slice(0, 1)}
                            </span>
                          )}
                          <span className="text-ink truncate text-xs font-semibold">
                            {entry.authorName}
                          </span>
                          {entry.verifiedByGps && (
                            <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--tokiwa)]" />
                          )}
                        </div>
                        <span className="text-ink-soft shrink-0 font-tabular text-[10.5px]">
                          {entry.stampedAt}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[10.5px]">
                        <span className="text-shuniku inline-flex items-center gap-0.5">
                          {Array.from({ length: entry.rating || 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className="h-2.5 w-2.5 fill-[var(--shuniku)]"
                            />
                          ))}
                        </span>
                        {entry.weather && (
                          <span className="text-ink-soft">
                            {t.weatherOptions[entry.weather]}
                          </span>
                        )}
                      </div>

                      {entry.note && (
                        <p className="text-ink-body text-xs leading-relaxed">
                          {entry.note}
                        </p>
                      )}

                      {entry.fieldTags && entry.fieldTags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {entry.fieldTags.map((tagId) => (
                            <span
                              key={tagId}
                              className="bg-washi-tint text-ink-muted rounded px-1.5 py-0.5 text-[9.5px]"
                            >
                              {t.fieldTags[tagId]}
                            </span>
                          ))}
                        </div>
                      )}

                      <CastleCommunityEntryMedia
                        entry={entry}
                        onOpen={(url) => setLightboxUrl(url)}
                      />

                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleToggleCommunityLike(entry)}
                          className={`inline-flex items-center gap-1 text-[11px] transition ${
                            liked
                              ? "text-shuniku font-medium"
                              : "text-ink-soft hover:text-ink"
                          }`}
                        >
                          <Heart
                            className={`h-3 w-3 ${
                              liked ? "fill-[var(--shuniku)] text-shuniku" : ""
                            }`}
                          />
                          <span className="font-tabular">{count}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
                {/* Zero-backend Data Freshness & Crowdsource Issue Report */}
                <div className="text-ink-soft flex flex-wrap items-center justify-between gap-2 pt-1 text-[10.5px]">
                  <span className="min-w-0 flex-1 leading-snug">
                    {t.dataFreshnessNote}
                  </span>
                  <a
                    href={`${GITHUB_REPO_URL}/issues/new?title=${encodeURIComponent(
                      `[Data] NO.${castle.code} ${castle.nameZh} (${castle.nameJa}) 印章資訊異動`
                    )}&body=${encodeURIComponent(
                      `### 城池資訊\n- 編號：NO.${castle.code} ${castle.nameZh} (${castle.nameJa})\n- 目前收錄印章點：${activeSpot.nameJa} (${activeSpot.openTime}–${activeSpot.closeTime})\n\n### 現場實際情況（請補充搬遷位置／營業時間／公休日變動）\n`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ink-muted hover:text-shuniku inline-flex shrink-0 items-center gap-1 font-medium underline underline-offset-2 transition"
                  >
                    <Flag className="h-2.5 w-2.5" />
                    <span>{t.reportDataIssueBtn}</span>
                  </a>
                </div>
              </div>
            )}
          </section>

          {/* Nearby Castles (with Stamped badge, Live Open indicator & 1-tap Trip Quick-Add) */}
          <section className="border-washi mt-5 border-t pt-5 pb-4">
            <h2 className="text-ink font-editorial text-sm font-bold">
              {t.nearbyTitle}
            </h2>
            <div className="mt-2.5 divide-y divide-[var(--washi-line)]">
              {nearbyCastles.map(({ castle: near, distanceKm }) => {
                const nearStamped = Boolean(allCheckIns?.[near.id]);
                const nearInTrip = Boolean(tripIdsSet?.has(near.id));
                const nearOpen = near.stamps.some((sp) => isStampOpenNow(sp));
                return (
                  <div
                    key={near.id}
                    className="hover:bg-[var(--washi-hover)] flex items-center justify-between gap-2 px-1 py-2 transition"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectNearbyCastle(near)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span
                        title={nearOpen ? t.filterOpenNow : ""}
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          nearOpen ? "bg-[var(--tokiwa)]" : "bg-[var(--sumi-soft)]/50"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-ink-soft font-tabular text-[10.5px]">
                            {near.code}
                          </span>
                          <span className="text-ink truncate font-editorial text-sm font-semibold">
                            {getCastleName(near, locale)}
                          </span>
                          {nearStamped && (
                            <span className="bg-shuniku-tint text-shuniku shrink-0 rounded px-1 py-0.5 font-editorial text-[9.5px] font-bold">
                              印
                            </span>
                          )}
                        </div>
                        <p className="text-ink-soft truncate text-[10.5px]">
                          {getPrefectureName(near.prefectureCode, locale)} ·{" "}
                          {distanceKm.toFixed(0)} km
                        </p>
                      </div>
                    </button>

                    {onToggleNearbyTrip && (
                      <button
                        type="button"
                        onClick={() => onToggleNearbyTrip(near.id)}
                        aria-label={`${getCastleName(near, locale)} ${nearInTrip ? t.tripAddedBtn : t.tripAddBtn}`}
                        className={`inline-flex min-h-[28px] shrink-0 items-center gap-0.5 rounded-lg border px-2 py-1 text-[10.5px] font-medium transition ${
                          nearInTrip
                            ? "border-[var(--shuniku)]/50 bg-shuniku-tint text-shuniku"
                            : "border-washi bg-washi-base text-ink-muted hover:border-[var(--shuniku)]/50 hover:text-ink"
                        }`}
                      >
                        {nearInTrip ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Plus className="h-3 w-3" />
                        )}
                        <span>{nearInTrip ? t.tripAddedBtn : t.tripAddBtn}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Sticky Bottom Primary Action Bar (Always 1-tap reachable while scrolling) */}
      <div className="border-washi bg-washi-card/95 flex shrink-0 items-center gap-2 border-t px-4 py-2.5 backdrop-blur-sm">
        <button
          type="button"
          onClick={onOpenCheckIn}
          className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            checkIn
              ? "border-washi-strong bg-washi-base text-ink hover:border-[var(--shuniku)] hover:text-shuniku border"
              : "bg-shuniku text-[#FBF9F3] hover:bg-[var(--shuniku-dark)]"
          }`}
        >
          <Stamp className="h-3.5 w-3.5" />
          <span>{checkIn ? t.editJournalBtn : t.stampCtaBtn}</span>
        </button>
        <a
          href={buildGoogleMapsDirectionUrl(
            activeSpot?.isOffsite ? activeSpot.lat : castle.lat,
            activeSpot?.isOffsite ? activeSpot.lng : castle.lng
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--sumi-ink)] px-3.5 py-2 text-xs font-semibold text-[var(--washi-card)] transition hover:opacity-90"
        >
          <Navigation className="h-3.5 w-3.5" />
          <span>{activeSpot?.isOffsite ? t.navToStampBtn : t.navToCastleBtn}</span>
        </a>
      </div>

      {/* Full-Viewport Lightbox (Portaled to body so sidebar CSS transform never clips it) */}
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
              alt={displayName}
              className="max-h-[88dvh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )}
    </div>
  );
}

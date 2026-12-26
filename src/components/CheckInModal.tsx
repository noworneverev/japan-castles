"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Camera,
  MapPin,
  Star,
  Trash2,
  Check,
  LocateFixed,
  Sun,
  Cloud,
  CloudRain,
  Flower2,
  Leaf,
  Snowflake,
  ScrollText,
  Tag,
} from "lucide-react";
import type {
  Castle,
  CheckInPhoto,
  CheckInRecord,
  FieldTagId,
  GojoinEdition,
  GojoinEntry,
  Locale,
} from "@/types/castle";
import { CastleSeal } from "./CastleSeal";
import { StampCropModal } from "./StampCropModal";
import {
  compressPhotoFile,
  readImageFileForCrop,
} from "@/lib/storage/castleStore";
import { MAX_GOJOIN_ENTRIES, MAX_TRAVEL_PHOTOS } from "@/lib/security";
import { haversineKm } from "@/data/castles";
import { formatDistance } from "@/lib/jstHours";
import { UI_COPY } from "@/lib/i18n/translations";
import { getCastleName, getStampSpotName } from "@/lib/i18n/castleText";

interface CheckInModalProps {
  castle: Castle;
  locale: Locale;
  existing?: CheckInRecord;
  onClose: () => void;
  onSave: (record: CheckInRecord) => Promise<void>;
  onDelete?: (castleId: number) => Promise<void>;
}

const WEATHER_ICONS: {
  id: NonNullable<CheckInRecord["weather"]>;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "sunny", icon: Sun },
  { id: "cloudy", icon: Cloud },
  { id: "rainy", icon: CloudRain },
  { id: "sakura", icon: Flower2 },
  { id: "autumn", icon: Leaf },
  { id: "snow", icon: Snowflake },
];

const FIELD_TAG_IDS: FieldTagId[] = [
  "gojoin-available",
  "free-stamp",
  "easy-parking",
  "hiking-shoes",
  "ink-faint",
  "bus-sparse",
];

const GOJOIN_EDITIONS: GojoinEdition[] = [
  "standard",
  "seasonal",
  "limited",
  "night",
  "special",
];

function getTodayJstIso(): string {
  const jst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(0, 10);
}

export function CheckInModal({
  castle,
  locale,
  existing,
  onClose,
  onSave,
  onDelete,
}: CheckInModalProps) {
  const t = UI_COPY[locale];
  const displayName = getCastleName(castle, locale);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const stampScanRef = useRef<HTMLInputElement | null>(null);
  const [stampedAt, setStampedAt] = useState(
    existing?.stampedAt || getTodayJstIso()
  );
  const [stampSpotName, setStampSpotName] = useState(() => {
    const validNames = new Set(
      castle.stamps.flatMap((s) => [
        s.nameZh,
        s.nameJa,
        getStampSpotName(s, locale),
      ])
    );
    if (existing?.stampSpotName && validNames.has(existing.stampSpotName)) {
      return existing.stampSpotName;
    }
    return castle.stamps[0] ? getStampSpotName(castle.stamps[0], locale) : "";
  });
  const [stampPhotoUrl, setStampPhotoUrl] = useState<string | undefined>(
    existing?.stampPhotoUrl
  );
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(
    existing?.rating || 5
  );
  const [weather, setWeather] = useState<NonNullable<CheckInRecord["weather"]>>(
    existing?.weather || "sunny"
  );
  const [note, setNote] = useState(existing?.note || "");
  const [photos, setPhotos] = useState<CheckInPhoto[]>(existing?.photos || []);
  const [gojoin, setGojoin] = useState<GojoinEntry[]>(existing?.gojoin || []);
  const [fieldTags, setFieldTags] = useState<FieldTagId[]>(
    existing?.fieldTags || []
  );
  const gojoinRef = useRef<HTMLInputElement | null>(null);
  const [verifiedByGps, setVerifiedByGps] = useState(
    Boolean(existing?.verifiedByGps)
  );
  const [userDistanceM, setUserDistanceM] = useState<number | undefined>(
    existing?.userDistanceM
  );
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [showStampRitual, setShowStampRitual] = useState(false);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const rawStampSourceRef = useRef<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revokeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [initialSnapshot] = useState(() => ({
    stampedAt: existing?.stampedAt || getTodayJstIso(),
    stampPhotoUrl: existing?.stampPhotoUrl,
    rating: existing?.rating || 5,
    weather: existing?.weather || "sunny",
    note: existing?.note || "",
    photosCount: existing?.photos?.length || 0,
    gojoinCount: existing?.gojoin?.length || 0,
    fieldTagsKey: (existing?.fieldTags || []).join(","),
  }));

  const isDirty =
    stampedAt !== initialSnapshot.stampedAt ||
    stampPhotoUrl !== initialSnapshot.stampPhotoUrl ||
    rating !== initialSnapshot.rating ||
    weather !== initialSnapshot.weather ||
    note !== initialSnapshot.note ||
    photos.length !== initialSnapshot.photosCount ||
    gojoin.length !== initialSnapshot.gojoinCount ||
    fieldTags.join(",") !== initialSnapshot.fieldTagsKey;

  const requestClose = () => {
    if (saving || cropSourceUrl) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving && !cropSourceUrl) {
        if (isDirty) {
          setShowDiscardConfirm((prev) => !prev);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, saving, cropSourceUrl, isDirty]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (revokeTimerRef.current) clearTimeout(revokeTimerRef.current);
    };
  }, []);

  const handleStampScanSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const rawDataUrl = await readImageFileForCrop(file);
      rawStampSourceRef.current = rawDataUrl;
      setCropSourceUrl(rawDataUrl);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : "無法處理此圖片檔案"
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    setUploadError(null);
    try {
      const slots = Math.max(0, MAX_TRAVEL_PHOTOS - photos.length);
      const added: CheckInPhoto[] = [];
      for (const file of files.slice(0, slots)) {
        const dataUrl = await compressPhotoFile(file, 1080, 0.82);
        added.push({
          id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          caption: "",
          takenAt: stampedAt || getTodayJstIso(),
        });
      }
      setPhotos((prev) => [...prev, ...added]);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : "無法處理此圖片檔案"
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleGojoinSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    setUploadError(null);
    try {
      const slots = Math.max(0, MAX_GOJOIN_ENTRIES - gojoin.length);
      const added: GojoinEntry[] = [];
      for (const file of files.slice(0, slots)) {
        const dataUrl = await compressPhotoFile(file, 1080, 0.84);
        added.push({
          id: `gj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          edition: "standard",
          acquiredAt: stampedAt || getTodayJstIso(),
          title: "",
        });
      }
      setGojoin((prev) => [...prev, ...added]);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : "無法處理此圖片檔案"
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const toggleFieldTag = (tagId: FieldTagId) => {
    setFieldTags((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleGpsVerify = () => {
    if (!navigator.geolocation) {
      setGpsStatus(t.gpsUnsupported);
      return;
    }
    setGpsStatus(t.gpsDetecting);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const distCastleM = Math.round(
          haversineKm(latitude, longitude, castle.lat, castle.lng) * 1000
        );
        const stampDistances = castle.stamps.map((sp) =>
          Math.round(haversineKm(latitude, longitude, sp.lat, sp.lng) * 1000)
        );
        const minDist = Math.min(distCastleM, ...stampDistances);
        setUserDistanceM(minDist);
        if (minDist <= 2500) {
          setVerifiedByGps(true);
          setGpsStatus(t.gpsSuccess(formatDistance(minDist)));
        } else {
          setVerifiedByGps(false);
          setGpsStatus(t.gpsFar(formatDistance(minDist)));
        }
      },
      () => {
        setGpsStatus(t.gpsDenied);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploading) return;
    setSaving(true);
    const safeStampedAt = stampedAt.trim() || getTodayJstIso();
    const record: CheckInRecord = {
      castleId: castle.id,
      stampedAt: safeStampedAt,
      updatedAt: new Date().toISOString(),
      stampSpotName,
      stampPhotoUrl,
      gojoin: gojoin.length > 0 ? gojoin : undefined,
      fieldTags: fieldTags.length > 0 ? fieldTags : undefined,
      rating,
      weather,
      note: note.trim().slice(0, 2000),
      photos,
      verifiedByGps,
      userDistanceM,
    };

    setShowStampRitual(true);
    try {
      await onSave(record);
      closeTimerRef.current = setTimeout(() => {
        onClose();
      }, 650);
    } catch {
      setShowStampRitual(false);
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={requestClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkin-modal-title"
        className="washi-surface border-washi-strong relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden overscroll-contain rounded-t-3xl border pb-[env(safe-area-inset-bottom,0px)] shadow-2xl sm:rounded-2xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Vermilion Stamp Press Ritual Overlay */}
        {showStampRitual && (
          <div className="washi-paper absolute inset-0 z-30 flex flex-col items-center justify-center p-6 text-center">
            <CastleSeal
              castle={castle}
              stamped
              stampPhotoUrl={stampPhotoUrl}
              animate
              stampedDate={stampedAt}
              size={156}
            />
            <p className="text-shuniku mt-5 font-editorial text-xl font-bold tracking-wider">
              {t.stampRitualDone}
            </p>
            <p className="text-ink-muted mt-1 font-tabular text-xs">
              NO.{castle.code} {displayName} · {stampedAt}
            </p>
          </div>
        )}

        {/* Header */}
        <div className="border-washi flex items-center justify-between border-b px-5 py-4">
          <div className="min-w-0">
            <p className="text-shuniku font-tabular text-[10.5px] font-semibold tracking-[0.14em]">
              NO.{castle.code} ·{" "}
              {castle.series === "100" ? t.metric100 : t.metricZoku}
            </p>
            <h2
              id="checkin-modal-title"
              className="text-ink truncate font-editorial text-lg font-bold"
            >
              {existing
                ? t.checkInEditTitle(displayName)
                : t.checkInNewTitle(displayName)}
            </h2>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="text-ink-muted inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition hover:bg-[var(--washi-tint)] hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Unsaved Draft Discard Guard */}
        {showDiscardConfirm && (
          <div className="border-washi bg-[var(--kuchiba-tint)] flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-xs">
            <span className="text-ink font-medium">{t.discardDraftPrompt}</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="border-washi-strong bg-washi-card text-ink rounded-lg border px-2.5 py-1 text-[11px] font-medium"
              >
                {t.discardDraftKeepBtn}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="bg-shuniku rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#FBF9F3]"
              >
                {t.discardDraftConfirmBtn}
              </button>
            </div>
          </div>
        )}

        {/* Form Body + Sticky Save Footer */}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 washi-scroll">
          {/* Preview Seal + Real Physical Stamp Scan + Date & GPS Verify */}
          <div className="border-washi bg-washi-base/85 flex items-start gap-4 rounded-xl border p-3.5">
            <div className="flex shrink-0 flex-col items-center gap-1.5">
              <CastleSeal
                castle={castle}
                stamped
                stampPhotoUrl={stampPhotoUrl}
                stampedDate={stampedAt}
                size={84}
              />
              <button
                type="button"
                onClick={() => stampScanRef.current?.click()}
                className="border-washi-strong bg-washi-card text-ink-muted hover:border-[var(--shuniku)] hover:text-shuniku rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition"
              >
                {stampPhotoUrl ? t.changeStampBtn : t.scanStampBtn}
              </button>
              {stampPhotoUrl && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCropSourceUrl(rawStampSourceRef.current || stampPhotoUrl)
                    }
                    className="text-aizome text-[9.5px] font-medium hover:underline"
                  >
                    {t.reCropStampBtn}
                  </button>
                  <span className="text-ink-soft text-[9px] opacity-50">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      rawStampSourceRef.current = null;
                      setStampPhotoUrl(undefined);
                    }}
                    className="text-ink-soft text-[9.5px] hover:text-shuniku"
                  >
                    {t.resetDigitalSealBtn}
                  </button>
                </div>
              )}
              <input
                ref={stampScanRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleStampScanSelect}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <label className="text-ink-muted block text-[11px] font-medium">
                  {t.visitDateLabel}
                </label>
                <input
                  type="date"
                  value={stampedAt}
                  onChange={(e) => setStampedAt(e.target.value)}
                  required
                  className="border-washi-strong bg-washi-card text-ink mt-1 w-full rounded-lg border px-2.5 py-1.5 font-tabular text-[16px] sm:text-xs focus:border-[var(--shuniku)] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleGpsVerify}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  verifiedByGps
                    ? "border-[var(--tokiwa)]/40 bg-[var(--tokiwa-tint)] text-[var(--tokiwa)]"
                    : "border-washi-strong bg-washi-card text-ink-muted hover:text-ink"
                }`}
              >
                <LocateFixed className="h-3.5 w-3.5" />
                {verifiedByGps ? t.gpsVerifiedBtn : t.gpsVerifyBtn}
              </button>
              {gpsStatus && (
                <p className="text-ink-muted text-[11px] leading-snug">
                  {gpsStatus}
                </p>
              )}
            </div>
          </div>

          {/* Stamp Location Selector */}
          <div>
            <label className="text-ink flex items-center gap-1.5 text-xs font-semibold">
              <MapPin className="text-shuniku h-3.5 w-3.5" />
              {t.actualStampSpotLabel}
            </label>
            <div className="mt-2 space-y-1.5">
              {castle.stamps.map((s) => {
                const sName = getStampSpotName(s, locale);
                const active = stampSpotName === sName;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStampSpotName(sName)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      active
                        ? "border-[var(--shuniku)] bg-shuniku-tint text-ink font-medium"
                        : "border-washi bg-washi-card text-ink-muted hover:border-[var(--washi-line-strong)]"
                    }`}
                  >
                    <span className="truncate pr-2">{sName}</span>
                    {active && <Check className="text-shuniku h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Photo Upload Wall */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-ink flex items-center gap-1.5 text-xs font-semibold">
                <Camera className="text-shuniku h-3.5 w-3.5" />
                {t.photoUploadLabel}
              </label>
              <span className="text-ink-soft font-tabular text-[11px]">
                {photos.length}/{MAX_TRAVEL_PHOTOS}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-2">
              {photos.map((ph, index) => (
                <div
                  key={ph.id}
                  className="border-washi bg-washi-tint group relative aspect-[4/3] overflow-hidden rounded-xl border"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ph.dataUrl}
                    alt={`${displayName} ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                  {index === 0 && (
                    <span className="absolute bottom-1 left-1 rounded bg-[#1A1916]/80 px-1.5 py-0.5 text-[9px] text-[#FBF9F3]">
                      {t.coverTag}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPhotos((prev) => prev.filter((p) => p.id !== ph.id))
                    }
                    className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white transition hover:bg-[#B93728]"
                    aria-label="Remove"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}

              {photos.length < MAX_TRAVEL_PHOTOS && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                  className="border-washi-strong bg-washi-base text-ink-muted flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-xl border border-dashed transition hover:border-[var(--shuniku)] hover:text-shuniku"
                >
                  <Camera className="h-4 w-4" />
                  <span className="text-[11px] font-medium">
                    {uploading ? t.processingPhoto : t.uploadPhotoBtn}
                  </span>
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handlePhotoSelect}
            />
          </div>

          {/* Digital Gojoin (御城印) Collection */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-ink flex items-center gap-1.5 text-xs font-semibold">
                <ScrollText className="text-shuniku h-3.5 w-3.5" />
                {t.gojoinUploadLabel}
              </label>
              <span className="text-ink-soft font-tabular text-[11px]">
                {gojoin.length}/{MAX_GOJOIN_ENTRIES}
              </span>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-3">
              {gojoin.map((gj) => (
                <div
                  key={gj.id}
                  className="border-washi bg-washi-base flex flex-col overflow-hidden rounded-xl border"
                >
                  <div className="bg-washi-tint relative aspect-[2/3] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={gj.dataUrl}
                      alt={`${displayName} Gojoin`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setGojoin((prev) => prev.filter((item) => item.id !== gj.id))
                      }
                      className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white hover:bg-[#B93728]"
                      aria-label="Remove Gojoin"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="space-y-1.5 p-2">
                    <select
                      value={gj.edition}
                      onChange={(e) => {
                        const nextEd = e.target.value as GojoinEdition;
                        setGojoin((prev) =>
                          prev.map((item) =>
                            item.id === gj.id ? { ...item, edition: nextEd } : item
                          )
                        );
                      }}
                      className="border-washi bg-washi-card text-ink w-full rounded-md border px-1.5 py-1 text-[16px] sm:text-[11px] focus:border-[var(--shuniku)] focus:outline-none"
                    >
                      {GOJOIN_EDITIONS.map((ed) => (
                        <option key={ed} value={ed}>
                          {t.gojoinEditions[ed]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      maxLength={20}
                      value={gj.title || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setGojoin((prev) =>
                          prev.map((item) =>
                            item.id === gj.id ? { ...item, title: val } : item
                          )
                        );
                      }}
                      placeholder={t.gojoinTitlePlaceholder}
                      className="border-washi bg-washi-card text-ink placeholder:text-ink-soft w-full rounded-md border px-2 py-1 text-[16px] sm:text-[11px] focus:border-[var(--shuniku)] focus:outline-none"
                    />
                  </div>
                </div>
              ))}

              {gojoin.length < MAX_GOJOIN_ENTRIES && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => gojoinRef.current?.click()}
                  className={`border-washi-strong bg-washi-base text-ink-muted flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed p-3 text-center transition hover:border-[var(--shuniku)] hover:text-shuniku ${
                    gojoin.length === 0 ? "col-span-2 h-24" : "min-h-[120px]"
                  }`}
                >
                  <ScrollText className="h-4 w-4" />
                  <span className="text-xs font-medium">
                    {uploading ? t.processingPhoto : t.gojoinAddBtn}
                  </span>
                </button>
              )}
            </div>
            <input
              ref={gojoinRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleGojoinSelect}
            />
          </div>

          {/* One-Tap Practical On-Site Field Tags */}
          <div>
            <label className="text-ink flex items-center gap-1.5 text-xs font-semibold">
              <Tag className="text-shuniku h-3.5 w-3.5" />
              {t.fieldTagsLabel}
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {FIELD_TAG_IDS.map((tagId) => {
                const active = fieldTags.includes(tagId);
                return (
                  <button
                    key={tagId}
                    type="button"
                    onClick={() => toggleFieldTag(tagId)}
                    className={`rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition ${
                      active
                        ? "border-[var(--shuniku)] bg-shuniku-tint text-shuniku"
                        : "border-washi bg-washi-card text-ink-muted hover:text-ink"
                    }`}
                  >
                    {t.fieldTags[tagId]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Season/Weather + Rating */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-ink block text-xs font-semibold">
                {t.weatherLabel}
              </label>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {WEATHER_ICONS.map((w) => {
                  const Icon = w.icon;
                  const active = weather === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWeather(w.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border py-2 text-xs font-medium transition ${
                        active
                          ? "border-[var(--sumi-ink)] bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                          : "border-washi bg-washi-card text-ink-muted hover:border-[var(--washi-line-strong)]"
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      {t.weatherOptions[w.id]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-ink block text-xs font-semibold">
                {t.ratingLabel}
              </label>
              <div className="border-washi bg-washi-base/70 mt-2 flex items-center gap-1 rounded-xl border px-2 py-1">
                {([1, 2, 3, 4, 5] as const).map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg transition hover:bg-[var(--washi-tint)]"
                    aria-label={`${star}`}
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= rating
                          ? "fill-[var(--shuniku)] text-[var(--shuniku)]"
                          : "text-[var(--washi-line-strong)]"
                      }`}
                    />
                  </button>
                ))}
                <span className="text-ink-muted ml-auto pr-1.5 font-tabular text-xs font-semibold">
                  {rating}.0
                </span>
              </div>
            </div>
          </div>

          {uploadError && (
            <div className="border-[var(--shuniku)]/40 bg-shuniku-tint text-shuniku rounded-xl border px-3.5 py-2 text-xs font-medium">
              {uploadError}
            </div>
          )}

          {/* Journal Note */}
          <div>
            <label className="text-ink block text-xs font-semibold">
              {t.noteLabel}
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onFocus={(e) => {
                const target = e.currentTarget;
                setTimeout(() => {
                  target.scrollIntoView({ behavior: "smooth", block: "center" });
                }, 260);
              }}
              placeholder={t.notePlaceholder}
              className="border-washi-strong bg-washi-card text-ink placeholder:text-ink-soft mt-1.5 w-full resize-none rounded-xl border px-3.5 py-2.5 text-[16px] sm:text-sm leading-relaxed focus:border-[var(--shuniku)] focus:outline-none"
            />
          </div>

          </div>

          {/* Sticky Footer Buttons — Always reachable without scrolling */}
          <div className="border-washi bg-washi-card/95 flex shrink-0 items-center gap-2.5 border-t px-5 py-3.5 backdrop-blur-sm">
            {existing && onDelete && (
              <button
                type="button"
                disabled={saving || uploading}
                onClick={async () => {
                  if (!confirmRevoke) {
                    setConfirmRevoke(true);
                    if (revokeTimerRef.current) clearTimeout(revokeTimerRef.current);
                    revokeTimerRef.current = setTimeout(
                      () => setConfirmRevoke(false),
                      4000
                    );
                    return;
                  }
                  setSaving(true);
                  try {
                    await onDelete(castle.id);
                    onClose();
                  } catch {
                    setSaving(false);
                    setConfirmRevoke(false);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-xl border px-3.5 py-3 text-xs font-medium transition disabled:opacity-50 ${
                  confirmRevoke
                    ? "border-[var(--shuniku)] bg-shuniku text-[#FBF9F3] font-semibold"
                    : "border-washi text-ink-muted hover:border-[var(--shuniku)] hover:text-shuniku"
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmRevoke ? t.confirmRevokeBtn : t.revokeStampBtn}
              </button>
            )}
            <button
              type="submit"
              disabled={saving || uploading}
              className="bg-shuniku flex-1 rounded-xl px-5 py-3 text-sm font-semibold tracking-wide text-[#FBF9F3] shadow-sm transition hover:bg-[var(--shuniku-dark)] active:scale-[0.99] disabled:opacity-60"
            >
              {existing ? t.updateJournalBtn : t.saveStampBtn}
            </button>
          </div>
        </form>
      </div>

      {cropSourceUrl && (
        <StampCropModal
          sourceUrl={cropSourceUrl}
          locale={locale}
          sealShape={castle.sealShape}
          onCancel={() => setCropSourceUrl(null)}
          onApply={(cropped) => {
            setStampPhotoUrl(cropped);
            setCropSourceUrl(null);
          }}
          onError={(msg) => {
            setUploadError(msg);
            setCropSourceUrl(null);
          }}
        />
      )}
    </div>
  );
}

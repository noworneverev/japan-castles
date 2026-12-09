"use client";

import React, { useRef, useState } from "react";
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
} from "lucide-react";
import type { Castle, CheckInPhoto, CheckInRecord, Locale } from "@/types/castle";
import { CastleSeal } from "./CastleSeal";
import { compressPhotoFile } from "@/lib/storage/castleStore";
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
  const [stampSpotName, setStampSpotName] = useState(
    existing?.stampSpotName ||
      (castle.stamps[0] ? getStampSpotName(castle.stamps[0], locale) : "")
  );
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
  const [verifiedByGps, setVerifiedByGps] = useState(
    Boolean(existing?.verifiedByGps)
  );
  const [userDistanceM, setUserDistanceM] = useState<number | undefined>(
    existing?.userDistanceM
  );
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showStampRitual, setShowStampRitual] = useState(false);

  const handleStampScanSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressPhotoFile(file, 900);
      setStampPhotoUrl(compressed);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const added: CheckInPhoto[] = [];
      for (const file of files.slice(0, 6 - photos.length)) {
        const dataUrl = await compressPhotoFile(file, 1400);
        added.push({
          id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          caption: "",
          takenAt: stampedAt,
        });
      }
      setPhotos((prev) => [...prev, ...added]);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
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
        const distStampM = castle.stamps[0]
          ? Math.round(
              haversineKm(
                latitude,
                longitude,
                castle.stamps[0].lat,
                castle.stamps[0].lng
              ) * 1000
            )
          : distCastleM;
        const minDist = Math.min(distCastleM, distStampM);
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
    const record: CheckInRecord = {
      castleId: castle.id,
      stampedAt,
      updatedAt: new Date().toISOString(),
      stampSpotName,
      stampPhotoUrl,
      rating,
      weather,
      note: note.trim(),
      photos,
      verifiedByGps,
      userDistanceM,
    };

    setShowStampRitual(true);
    await onSave(record);
    setTimeout(() => {
      onClose();
    }, 980);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="washi-surface border-washi-strong relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-2xl"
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
            <h2 className="text-ink truncate font-editorial text-lg font-bold">
              {existing
                ? t.checkInEditTitle(displayName)
                : t.checkInNewTitle(displayName)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-muted rounded-lg p-1.5 transition hover:bg-[var(--washi-tint)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-5 overflow-y-auto px-5 py-5 washi-scroll"
        >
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
                className="border-washi-strong bg-washi-card text-ink-muted hover:border-[var(--shuniku)] hover:text-shuniku rounded-md border px-2 py-0.5 text-[10px] font-medium transition"
              >
                {stampPhotoUrl
                  ? locale === "en"
                    ? "Change Stamp"
                    : locale === "ja"
                      ? "印影を変更"
                      : locale === "ko"
                        ? "스탬프 변경"
                        : "更換實體印"
                  : locale === "en"
                    ? "Scan Real Stamp"
                    : locale === "ja"
                      ? "実物スタンプ撮影"
                      : locale === "ko"
                        ? "실물 스탬프 촬영"
                        : "翻拍實體印章"}
              </button>
              {stampPhotoUrl && (
                <button
                  type="button"
                  onClick={() => setStampPhotoUrl(undefined)}
                  className="text-ink-soft text-[9.5px] hover:text-shuniku"
                >
                  {locale === "en" ? "Use digital seal" : locale === "ja" ? "デジタル印に戻す" : "改回數位印"}
                </button>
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
                  className="border-washi-strong bg-washi-card text-ink mt-1 w-full rounded-lg border px-2.5 py-1.5 font-tabular text-xs focus:border-[var(--shuniku)] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleGpsVerify}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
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
                {photos.length}/6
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

              {photos.length < 6 && (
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
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-medium transition ${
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
              <div className="border-washi bg-washi-base/70 mt-2 flex items-center gap-1.5 rounded-xl border px-3 py-2">
                {([1, 2, 3, 4, 5] as const).map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-0.5 transition hover:scale-110"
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
                <span className="text-ink-muted ml-auto font-tabular text-xs font-semibold">
                  {rating}.0
                </span>
              </div>
            </div>
          </div>

          {/* Journal Note */}
          <div>
            <label className="text-ink block text-xs font-semibold">
              {t.noteLabel}
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.notePlaceholder}
              className="border-washi-strong bg-washi-card text-ink placeholder:text-ink-soft mt-1.5 w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed focus:border-[var(--shuniku)] focus:outline-none"
            />
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center gap-2.5 pt-1">
            {existing && onDelete && (
              <button
                type="button"
                onClick={async () => {
                  await onDelete(castle.id);
                  onClose();
                }}
                className="border-washi text-ink-muted inline-flex items-center gap-1 rounded-xl border px-3.5 py-3 text-xs font-medium transition hover:border-[var(--shuniku)] hover:text-shuniku"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t.revokeStampBtn}
              </button>
            )}
            <button
              type="submit"
              className="bg-shuniku flex-1 rounded-xl px-5 py-3 text-sm font-semibold tracking-wide text-[#FBF9F3] shadow-sm transition hover:bg-[var(--shuniku-dark)] active:scale-[0.99]"
            >
              {existing ? t.updateJournalBtn : t.saveStampBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

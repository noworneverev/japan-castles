"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  Route,
  Navigation,
  AlertTriangle,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Trash2,
  Calendar,
  Share2,
  Download,
  Check,
} from "lucide-react";
import { CASTLE_BY_ID, haversineKm } from "@/data/castles";
import type { Castle, Locale, TripPlan } from "@/types/castle";
import {
  buildGoogleMapsMultiStopUrl,
  evaluateStampForDate,
  formatDistance,
} from "@/lib/jstHours";
import {
  buildTripGpx,
  buildTripIcs,
  buildTripKml,
  serializeTripParam,
  triggerTextDownload,
} from "@/lib/tripExport";
import { UI_COPY } from "@/lib/i18n/translations";
import {
  getCastleName,
  getPrefectureName,
  getStampSpotName,
} from "@/lib/i18n/castleText";

interface TripPlannerModalProps {
  open: boolean;
  onClose: () => void;
  tripPlan: TripPlan;
  locale: Locale;
  userCoords: { lat: number; lng: number } | null;
  onChangeDate: (isoDate: string) => void;
  onReorderIds: (nextIds: number[]) => void;
  onRemoveCastle: (castleId: number) => void;
  onClearAll: () => void;
  onSelectCastleOnMap: (castle: Castle) => void;
  onOptimize: () => void;
  onNotify?: (msg: string) => void;
}

export { optimizeCastleRouteOrder } from "@/lib/tripExport";

export function TripPlannerModal({
  open,
  onClose,
  tripPlan,
  locale,
  onChangeDate,
  onReorderIds,
  onRemoveCastle,
  onClearAll,
  onSelectCastleOnMap,
  onOptimize,
  onNotify,
}: TripPlannerModalProps) {
  const t = UI_COPY[locale];
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  const handleCopyShareLink = async () => {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    const param = serializeTripParam(tripPlan);
    const shareUrl = `${window.location.origin}${basePath}/?trip=${encodeURIComponent(param)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      onNotify?.(t.tripLinkCopiedToast);
    } catch {
      onNotify?.(shareUrl);
    }
  };

  const stops = useMemo(() => {
    return tripPlan.castleIds
      .map((id) => CASTLE_BY_ID.get(id))
      .filter((c): c is Castle => Boolean(c))
      .map((castle) => {
        const primary = castle.stamps[0];
        const dateCheck = primary
          ? evaluateStampForDate(primary, tripPlan.date, locale)
          : { kind: "ok" as const, weekdayLabel: "" };
        return { castle, primary, dateCheck };
      });
  }, [tripPlan.castleIds, tripPlan.date, locale]);

  const { totalKm, legKms, warningCount, multiStopUrl } = useMemo(() => {
    const legs: number[] = [];
    let sum = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i].castle;
      const b = stops[i + 1].castle;
      const d = haversineKm(a.lat, a.lng, b.lat, b.lng);
      legs.push(d);
      sum += d;
    }
    const warns = stops.filter((s) => s.dateCheck.kind !== "ok").length;
    const pts = stops.map((s) =>
      s.primary
        ? { lat: s.primary.lat, lng: s.primary.lng }
        : { lat: s.castle.lat, lng: s.castle.lng }
    );
    return {
      totalKm: Math.round(sum),
      legKms: legs,
      warningCount: warns,
      multiStopUrl: buildGoogleMapsMultiStopUrl(pts),
    };
  }, [stops]);

  if (!open) return null;

  const moveStop = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= tripPlan.castleIds.length) return;
    const next = [...tripPlan.castleIds];
    [next[idx], next[target]] = [next[target], next[idx]];
    onReorderIds(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-modal-title"
        className="washi-surface border-washi-strong flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden overscroll-contain rounded-t-3xl border pb-[env(safe-area-inset-bottom,0px)] shadow-2xl sm:rounded-2xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-washi flex items-center justify-between border-b px-5 py-4">
          <div className="flex items-center gap-2">
            <Route className="text-shuniku h-4 w-4" />
            <h2
              id="trip-modal-title"
              className="text-ink font-editorial text-lg font-bold"
            >
              {t.tripTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-muted inline-flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-[var(--washi-tint)] hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Date Picker & Quick Status Bar */}
        <div className="border-washi bg-washi-base/75 space-y-3 border-b px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-ink-muted inline-flex items-center gap-1.5 text-xs font-medium">
              <Calendar className="h-3.5 w-3.5" />
              <span>{t.tripDateLabel}</span>
            </label>
            <input
              type="date"
              value={tripPlan.date}
              onChange={(e) => {
                if (e.target.value) onChangeDate(e.target.value);
              }}
              className="border-washi-strong bg-washi-card text-ink rounded-lg border px-2.5 py-1 font-tabular text-[16px] sm:text-xs focus:border-[var(--shuniku)] focus:outline-none"
            />
          </div>

          {stops.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-ink font-tabular font-medium">
                {t.tripSummaryLine(stops.length, totalKm)}
              </span>
              {warningCount > 0 ? (
                <span className="inline-flex items-center gap-1 font-medium text-shuniku">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {t.tripWarningsCount(warningCount)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-[var(--tokiwa)]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t.tripAllClear}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Stops List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 washi-scroll">
          {stops.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-ink font-editorial text-base font-bold">
                {t.tripEmptyTitle}
              </p>
              <p className="text-ink-muted mx-auto mt-1.5 max-w-xs text-xs leading-relaxed">
                {t.tripEmptyDesc}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {stops.map(({ castle, primary, dateCheck }, idx) => (
                <React.Fragment key={castle.id}>
                  <div
                    className={`rounded-xl border p-3 ${
                      dateCheck.kind !== "ok"
                        ? "border-[var(--shuniku)]/45 bg-shuniku-tint/35"
                        : "border-washi bg-washi-card"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="bg-shuniku mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-tabular text-xs font-bold text-[#FBF9F3]">
                        {idx + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectCastleOnMap(castle);
                          }}
                          className="text-ink hover:text-shuniku block truncate text-left font-editorial text-[15px] font-bold"
                        >
                          <span className="text-ink-soft mr-1.5 font-tabular text-[11px] font-medium">
                            NO.{castle.code}
                          </span>
                          {getCastleName(castle, locale)}
                        </button>

                        <p className="text-ink-muted mt-0.5 text-[11.5px]">
                          {getPrefectureName(castle.prefectureCode, locale)}
                          {primary && (
                            <>
                              {" · "}
                              {primary.is24h
                                ? t.hours24h
                                : t.hoursRef(primary.openTime, primary.closeTime)}
                            </>
                          )}
                        </p>

                        {primary && (
                          <p className="text-ink-soft mt-0.5 truncate text-[11px]">
                            {t.stampLabelPrefix}
                            {getStampSpotName(primary, locale)}
                            {primary.isOffsite && (
                              <span className="ml-1.5 text-[var(--kuchiba)]">
                                ({t.offsiteBadge}{" "}
                                {formatDistance(primary.distanceFromCastleM)})
                              </span>
                            )}
                          </p>
                        )}

                        {dateCheck.warning && (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-shuniku">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{dateCheck.warning}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveStop(idx, -1)}
                          className="border-washi bg-washi-base text-ink-muted hover:text-ink inline-flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:opacity-25"
                          aria-label="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === stops.length - 1}
                          onClick={() => moveStop(idx, 1)}
                          className="border-washi bg-washi-base text-ink-muted hover:text-ink inline-flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:opacity-25"
                          aria-label="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveCastle(castle.id)}
                          className="text-ink-soft hover:bg-shuniku-tint hover:text-shuniku ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg transition"
                          aria-label="Remove stop"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {idx < legKms.length && (
                    <div className="text-ink-soft flex items-center gap-2 pl-5 font-tabular text-[10.5px]">
                      <span className="h-3 w-px bg-[var(--washi-line-strong)]" />
                      <span>↓ {Math.round(legKms[idx])} km</span>
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {stops.length > 0 && (
          <div className="border-washi space-y-2.5 border-t px-5 py-3.5">
            {stops.length >= 3 && (
              <button
                type="button"
                onClick={onOptimize}
                className="border-washi-strong bg-washi-base text-ink hover:border-[var(--shuniku)] hover:text-shuniku inline-flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {t.tripOptimizeBtn}
              </button>
            )}

            {stops.length > 10 && (
              <p className="text-ink-soft text-center text-[10.5px]">
                {locale === "en"
                  ? "Google Maps navigation supports up to 10 stops per link (first 9 + final destination)."
                  : locale === "ja"
                    ? "Google マップの連続案内は最大10か所まで対応しています（先頭9城＋最終目的地）。"
                    : locale === "ko"
                      ? "Google 지도 다중 경로는 링크당 최대 10곳까지 지원합니다."
                      : locale === "zh-CN"
                        ? "Google 地图单次多点导航上限 10 站（包含前 9 座与终点）。"
                        : "Google 地圖單次多點導航上限 10 站（包含前 9 座與終點）。"}
              </p>
            )}

            {/* Cross-Tool Interop: Share URL + GPX (YAMAP/Garmin) + KML (Google My Maps) + Calendar (.ics) */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="border-washi bg-washi-base text-ink-muted hover:border-[var(--shuniku)]/60 hover:text-ink inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition"
              >
                {copiedLink ? (
                  <Check className="h-3 w-3 text-[var(--tokiwa)]" />
                ) : (
                  <Share2 className="h-3 w-3" />
                )}
                <span className="truncate">{t.tripShareLinkBtn}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerTextDownload(
                    buildTripGpx(tripPlan, locale),
                    `meijo-trip-${tripPlan.date}.gpx`,
                    "application/gpx+xml;charset=utf-8"
                  )
                }
                className="border-washi bg-washi-base text-ink-muted hover:border-[var(--shuniku)]/60 hover:text-ink inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition"
              >
                <Download className="h-3 w-3" />
                <span>GPX</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerTextDownload(
                    buildTripKml(tripPlan, locale),
                    `meijo-trip-${tripPlan.date}.kml`,
                    "application/vnd.google-earth.kml+xml;charset=utf-8"
                  )
                }
                className="border-washi bg-washi-base text-ink-muted hover:border-[var(--shuniku)]/60 hover:text-ink inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition"
              >
                <Download className="h-3 w-3" />
                <span>KML</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerTextDownload(
                    buildTripIcs(tripPlan, locale),
                    `meijo-trip-${tripPlan.date}.ics`,
                    "text/calendar;charset=utf-8"
                  )
                }
                className="border-washi bg-washi-base text-ink-muted hover:border-[var(--shuniku)]/60 hover:text-ink inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition"
              >
                <Calendar className="h-3 w-3" />
                <span className="truncate">{t.tripExportIcsBtn}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true);
                    if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
                    clearTimerRef.current = setTimeout(
                      () => setConfirmClear(false),
                      4000
                    );
                    return;
                  }
                  setConfirmClear(false);
                  onClearAll();
                }}
                className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border px-3.5 py-3 text-xs font-medium transition ${
                  confirmClear
                    ? "border-[var(--shuniku)] bg-shuniku text-[#FBF9F3] font-semibold"
                    : "border-washi text-ink-muted hover:border-[var(--shuniku)] hover:text-shuniku"
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmClear ? t.confirmClearTripBtn : t.tripClearBtn}
              </button>
              <a
                href={multiStopUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--sumi-ink)] px-4 py-3 text-xs font-semibold text-[var(--washi-card)] transition hover:opacity-90"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>{t.tripOpenGoogleRouteBtn}</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

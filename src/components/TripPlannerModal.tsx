"use client";

import React, { useEffect, useMemo } from "react";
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
} from "lucide-react";
import { CASTLE_BY_ID, haversineKm } from "@/data/castles";
import type { Castle, Locale, TripPlan } from "@/types/castle";
import {
  buildGoogleMapsMultiStopUrl,
  evaluateStampForDate,
  formatDistance,
} from "@/lib/jstHours";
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
}

/**
 * Nearest-neighbor + 2-opt geographic route optimizer so multi-castle
 * day trips minimize backtracking across Japan.
 */
export function optimizeCastleRouteOrder(
  castleIds: number[],
  startCoords?: { lat: number; lng: number } | null
): number[] {
  const castles = castleIds
    .map((id) => CASTLE_BY_ID.get(id))
    .filter((c): c is Castle => Boolean(c));
  if (castles.length <= 2) return castles.map((c) => c.id);

  // Choose anchor: closest to user GPS if available, otherwise keep user's first stop
  let firstIdx = 0;
  if (startCoords) {
    let bestDist = Infinity;
    castles.forEach((c, idx) => {
      const d = haversineKm(startCoords.lat, startCoords.lng, c.lat, c.lng);
      if (d < bestDist) {
        bestDist = d;
        firstIdx = idx;
      }
    });
  }

  const remaining = [...castles];
  const route: Castle[] = [remaining.splice(firstIdx, 1)[0]];

  while (remaining.length > 0) {
    const last = route[route.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    remaining.forEach((cand, idx) => {
      const d = haversineKm(last.lat, last.lng, cand.lat, cand.lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    route.push(remaining.splice(bestIdx, 1)[0]);
  }

  // Quick 2-opt refinement (keeps start anchor fixed)
  const routeLength = (arr: Castle[]) => {
    let total = 0;
    for (let i = 0; i < arr.length - 1; i++) {
      total += haversineKm(arr[i].lat, arr[i].lng, arr[i + 1].lat, arr[i + 1].lng);
    }
    return total;
  };

  let improved = true;
  let guard = 0;
  while (improved && guard < 20) {
    improved = false;
    guard++;
    const curBest = routeLength(route);
    for (let i = 1; i < route.length - 1; i++) {
      for (let k = i + 1; k < route.length; k++) {
        const candidate = [
          ...route.slice(0, i),
          ...route.slice(i, k + 1).reverse(),
          ...route.slice(k + 1),
        ];
        if (routeLength(candidate) + 0.01 < curBest) {
          route.splice(0, route.length, ...candidate);
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }

  return route.map((c) => c.id);
}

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
}: TripPlannerModalProps) {
  const t = UI_COPY[locale];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClearAll}
                className="border-washi text-ink-muted hover:border-[var(--shuniku)] hover:text-shuniku inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border px-3.5 py-3 text-xs font-medium transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t.tripClearBtn}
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

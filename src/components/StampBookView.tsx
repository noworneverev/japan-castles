"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  MapPin,
  Search,
  CheckCircle2,
  Camera,
  Stamp,
  ScrollText,
  X,
} from "lucide-react";
import type {
  AuthUser,
  Castle,
  CheckInRecord,
  GojoinEntry,
  Locale,
  RegionId,
  ThemeMode,
} from "@/types/castle";
import { REGIONS } from "@/data/castles";
import { REGION_NAMES, UI_COPY } from "@/lib/i18n/translations";
import {
  getCastleName,
  getCastleTypeLabel,
  getPrefectureName,
} from "@/lib/i18n/castleText";
import { CastleSeal } from "./CastleSeal";
import { CastlePassportView } from "./CastlePassportView";

interface StampBookViewProps {
  castles: Castle[];
  locale: Locale;
  themeMode: ThemeMode;
  user: AuthUser | null;
  checkIns: Record<number, CheckInRecord>;
  onSelectOnMap: (castle: Castle) => void;
  onOpenCheckIn: (castle: Castle) => void;
}

export function StampBookView({
  castles,
  locale,
  themeMode,
  user,
  checkIns,
  onSelectOnMap,
  onOpenCheckIn,
}: StampBookViewProps) {
  const t = UI_COPY[locale];
  const [viewMode, setViewMode] = useState<"passport" | "stamps" | "gojoin">(
    "passport"
  );
  const [seriesTab, setSeriesTab] = useState<"all" | "100" | "zoku100">("all");
  const [statusTab, setStatusTab] = useState<"all" | "stamped" | "unstamped">("all");
  const [regionFilter, setRegionFilter] = useState<RegionId | "all">("all");
  const [query, setQuery] = useState("");
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!lightboxUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxUrl(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxUrl]);

  const gojoinGallery = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items: { castle: Castle; entry: GojoinEntry }[] = [];
    for (const c of castles) {
      if (seriesTab !== "all" && c.series !== seriesTab) continue;
      if (regionFilter !== "all" && c.regionId !== regionFilter) continue;
      const rec = checkIns[c.id];
      if (!rec?.gojoin || rec.gojoin.length === 0) continue;
      if (q) {
        const hay = `${c.code} ${c.nameZh} ${c.nameZhCn || ""} ${c.nameJa} ${c.nameKo || ""} ${c.nameEn || ""} ${getPrefectureName(c.prefectureCode, locale)}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      for (const entry of rec.gojoin) {
        items.push({ castle: c, entry });
      }
    }
    return items.sort((a, b) =>
      (b.entry.acquiredAt || "").localeCompare(a.entry.acquiredAt || "")
    );
  }, [castles, checkIns, seriesTab, regionFilter, query, locale]);

  const totalGojoinCount = useMemo(
    () =>
      Object.values(checkIns).reduce((sum, r) => sum + (r.gojoin?.length || 0), 0),
    [checkIns]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return castles.filter((c) => {
      if (seriesTab !== "all" && c.series !== seriesTab) return false;
      const stamped = Boolean(checkIns[c.id]);
      if (statusTab === "stamped" && !stamped) return false;
      if (statusTab === "unstamped" && stamped) return false;
      if (regionFilter !== "all" && c.regionId !== regionFilter) return false;
      if (q) {
        const hay = `${c.code} ${c.nameZh} ${c.nameZhCn || ""} ${c.nameJa} ${c.nameKo || ""} ${c.nameEn || ""} ${c.kana} ${getPrefectureName(c.prefectureCode, locale)} ${c.prefectureJa} ${c.cityZh} ${c.oldProvince}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [castles, checkIns, seriesTab, statusTab, regionFilter, query, locale]);

  const stamped100 = castles.filter((c) => c.series === "100" && checkIns[c.id]).length;
  const stampedZoku = castles.filter((c) => c.series === "zoku100" && checkIns[c.id]).length;

  return (
    <div className="washi-paper h-full w-full overflow-y-auto overscroll-contain pt-[calc(env(safe-area-inset-top,0px)+76px)] pb-[calc(env(safe-area-inset-bottom,0px)+84px)] lg:pt-20 lg:pb-12 washi-scroll">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Minimal Header (div instead of duplicate banner landmark) */}
        <div
          className={`border-washi flex flex-col justify-between gap-3 md:flex-row md:items-end ${
            viewMode === "passport" ? "pb-2" : "border-b pb-5"
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-ink font-editorial text-2xl font-bold sm:text-3xl">
                {t.stampbookTitle}
              </h1>
              <div className="bg-washi-tint inline-flex flex-wrap items-center rounded-full p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("passport")}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    viewMode === "passport"
                      ? "bg-shuniku text-[#FBF9F3]"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {t.stampbookModePassport}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("stamps")}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    viewMode === "stamps"
                      ? "bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {t.stampbookModeStamp}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("gojoin")}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    viewMode === "gojoin"
                      ? "bg-shuniku text-[#FBF9F3]"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <span>{t.stampbookModeGojoin}</span>
                  {totalGojoinCount > 0 && (
                    <span className="font-tabular text-[10.5px] opacity-85">
                      ({totalGojoinCount})
                    </span>
                  )}
                </button>
              </div>
            </div>
            {viewMode !== "passport" && (
              <p className="text-ink-soft mt-1.5 text-[11.5px]">
                {t.stampbookNote}
              </p>
            )}
          </div>

          {viewMode !== "passport" && (
            <div className="flex items-center gap-3">
              <div className="border-washi bg-washi-card rounded-xl border px-4 py-2.5 text-right">
                <p className="text-ink-soft text-[10px] tracking-wider">{t.metric100}</p>
                <p className="text-ink font-tabular text-lg font-bold">
                  <span className="text-shuniku">{stamped100}</span>
                  <span className="text-ink-soft text-xs font-normal"> / 100</span>
                </p>
              </div>
              <div className="border-washi bg-washi-card rounded-xl border px-4 py-2.5 text-right">
                <p className="text-ink-soft text-[10px] tracking-wider">{t.metricZoku}</p>
                <p className="text-aizome font-tabular text-lg font-bold">
                  <span className="text-shuniku">{stampedZoku}</span>
                  <span className="text-ink-soft text-xs font-normal"> / 100</span>
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Filter Toolbar & Region Chips (only for flat Stamp Grid & Gojoin Gallery) */}
        {viewMode !== "passport" && (
          <>
            <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="bg-washi-tint inline-flex items-center rounded-full p-0.5">
                  {(
                    [
                      { id: "all", label: t.filterAll200 },
                      { id: "100", label: t.metric100 },
                      { id: "zoku100", label: t.metricZoku },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSeriesTab(tab.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        seriesTab === tab.id
                          ? "bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                          : "text-ink-muted hover:text-ink"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {viewMode === "stamps" && (
                  <div className="bg-washi-tint inline-flex items-center rounded-full p-0.5">
                    {(
                      [
                        { id: "all", label: t.filterStatusAll },
                        { id: "stamped", label: t.filterStamped },
                        { id: "unstamped", label: t.filterUnstamped },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStatusTab(st.id)}
                        className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                          statusTab === st.id
                            ? "bg-shuniku text-[#FBF9F3] font-semibold"
                            : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative w-full md:w-64">
                <Search className="text-ink-soft pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.stampbookSearchPlaceholder}
                  className="border-washi-strong bg-washi-card text-ink placeholder:text-ink-soft w-full rounded-full border py-1.5 pl-9 pr-3 text-[16px] sm:text-xs focus:border-[var(--shuniku)] focus:outline-none"
                />
              </div>
            </div>

            {/* Region Filter Chips with right-edge scroll fade affordance */}
            <div className="scroll-fade-x mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 pr-6 no-scrollbar">
              <button
                type="button"
                onClick={() => setRegionFilter("all")}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  regionFilter === "all"
                    ? "bg-washi-tint text-ink font-semibold"
                    : "text-ink-muted hover:bg-[var(--washi-tint)]/60"
                }`}
              >
                {t.allJapan}
              </button>
              {REGIONS.map((reg) => (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => setRegionFilter(reg.id)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    regionFilter === reg.id
                      ? "bg-washi-tint text-ink font-semibold"
                      : "text-ink-muted hover:bg-[var(--washi-tint)]/60"
                  }`}
                >
                  {REGION_NAMES[locale][reg.id]}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Castle Passport Booklet OR Digital Gojoin Album OR Stamp Notebook Grid */}
        {viewMode === "passport" ? (
          <CastlePassportView
            castles={castles}
            locale={locale}
            themeMode={themeMode}
            user={user}
            checkIns={checkIns}
            onSelectOnMap={onSelectOnMap}
            onOpenCheckIn={onOpenCheckIn}
          />
        ) : viewMode === "gojoin" ? (
          gojoinGallery.length === 0 ? (
            <div className="washi-surface border-washi mt-10 rounded-2xl border py-14 px-6 text-center">
              <ScrollText className="text-ink-soft mx-auto h-7 w-7 opacity-60" />
              <p className="text-ink mt-3 font-editorial text-lg font-bold">
                {t.gojoinEmptyTitle}
              </p>
              <p className="text-ink-muted mx-auto mt-1.5 max-w-md text-xs leading-relaxed">
                {t.gojoinEmptyDesc}
              </p>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {gojoinGallery.map(({ castle, entry }) => (
                <article
                  key={entry.id}
                  className="washi-surface border-washi group flex flex-col overflow-hidden rounded-2xl border transition hover:border-[var(--shuniku)]/50"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(entry.dataUrl)}
                    className="bg-washi-tint relative aspect-[2/3] w-full overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={entry.dataUrl}
                      alt={`${getCastleName(castle, locale)} ${t.gojoinEditions[entry.edition]}`}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <span className="absolute left-2 top-2 rounded-md bg-[#1A1916]/80 px-2 py-0.5 text-[10px] font-medium text-[#FBF9F3] backdrop-blur-xs">
                      {entry.title?.trim() || t.gojoinEditions[entry.edition]}
                    </span>
                  </button>
                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div>
                      <p className="text-ink-soft font-tabular text-[10px]">
                        NO.{castle.code} · {entry.acquiredAt}
                      </p>
                      <h3 className="text-ink mt-0.5 truncate font-editorial text-sm font-bold">
                        {getCastleName(castle, locale)}
                      </h3>
                    </div>
                    <div className="border-washi mt-2.5 grid grid-cols-2 gap-1.5 border-t pt-2">
                      <button
                        type="button"
                        onClick={() => onSelectOnMap(castle)}
                        className="bg-washi-base text-ink-muted hover:text-ink rounded-lg py-1 text-[10.5px] font-medium transition"
                      >
                        {t.cardMapBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCheckIn(castle)}
                        className="bg-shuniku-tint text-shuniku hover:bg-shuniku hover:text-[#FBF9F3] rounded-lg py-1 text-[10.5px] font-semibold transition"
                      >
                        {t.cardNoteBtn}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : filtered.length === 0 ? (
          <div className="border-washi-strong bg-washi-card/70 mt-12 rounded-2xl border border-dashed p-12 text-center">
            <p className="text-ink font-editorial text-lg font-semibold">
              {t.stampbookEmptyTitle}
            </p>
            <p className="text-ink-muted mt-1 text-xs">
              {t.stampbookEmptyDesc}
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filtered.map((castle) => {
              const rec = checkIns[castle.id];
              const isStamped = Boolean(rec);
              const name = getCastleName(castle, locale);
              return (
                <article
                  key={castle.id}
                  className={`group relative flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                    isStamped
                      ? "border-[var(--shuniku)]/40 bg-washi-card shadow-[0_2px_12px_rgba(185,55,40,0.08)]"
                      : "border-washi bg-washi-card/85 hover:border-[var(--washi-line-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`font-tabular text-[10.5px] font-semibold ${
                        castle.series === "100" ? "text-ink" : "text-aizome"
                      }`}
                    >
                      NO.{castle.code}
                    </span>
                    <div className="flex items-center gap-1">
                      {rec?.gojoin && rec.gojoin.length > 0 && (
                        <span
                          className="bg-shuniku-tint text-shuniku inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-tabular text-[9.5px] font-semibold"
                          title={t.gojoinCountLabel(rec.gojoin.length)}
                        >
                          <ScrollText className="h-2.5 w-2.5" />
                          {rec.gojoin.length}
                        </span>
                      )}
                      {rec?.photos && rec.photos.length > 0 && (
                        <span className="bg-washi-tint text-ink-muted inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-tabular text-[9.5px]">
                          <Camera className="h-2.5 w-2.5" />
                          {rec.photos.length}
                        </span>
                      )}
                      {isStamped && (
                        <CheckCircle2 className="text-shuniku h-3.5 w-3.5" />
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenCheckIn(castle)}
                    className="my-2.5 flex items-center justify-center transition duration-200 group-hover:scale-105"
                    aria-label={`NO.${castle.code} ${name}`}
                  >
                    <CastleSeal
                      castle={castle}
                      stamped={isStamped}
                      stampPhotoUrl={rec?.stampPhotoUrl}
                      stampedDate={rec?.stampedAt}
                      size={92}
                    />
                  </button>

                  <div className="text-center">
                    <h3 className="text-ink truncate font-editorial text-sm font-bold">
                      {name}
                    </h3>
                    <p className="text-ink-muted mt-0.5 truncate text-[10.5px]">
                      {getPrefectureName(castle.prefectureCode, locale)} ·{" "}
                      {getCastleTypeLabel(castle.castleType, locale)}
                    </p>
                  </div>

                  <div className="border-washi mt-3 grid grid-cols-2 gap-1.5 border-t pt-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectOnMap(castle)}
                      className="bg-washi-base text-ink-muted inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition hover:bg-[var(--washi-tint)] hover:text-ink"
                    >
                      <MapPin className="h-3 w-3" />
                      {t.cardMapBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenCheckIn(castle)}
                      className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
                        isStamped
                          ? "bg-shuniku-tint text-shuniku hover:bg-[var(--shuniku)] hover:text-[#FBF9F3]"
                          : "bg-[var(--sumi-ink)] text-[var(--washi-card)] hover:bg-[var(--shuniku)] hover:text-[#FBF9F3]"
                      }`}
                    >
                      <Stamp className="h-3 w-3" />
                      {isStamped ? t.cardNoteBtn : t.cardStampBtn}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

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
              alt="Gojoin"
              className="max-h-[88dvh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>,
          document.body
        )}
    </div>
  );
}

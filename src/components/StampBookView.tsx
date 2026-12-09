"use client";

import React, { useMemo, useState } from "react";
import { MapPin, Search, CheckCircle2, Camera, Stamp } from "lucide-react";
import type { Castle, CheckInRecord, Locale, RegionId } from "@/types/castle";
import { REGIONS } from "@/data/castles";
import { REGION_NAMES, UI_COPY } from "@/lib/i18n/translations";
import {
  getCastleName,
  getCastleTypeLabel,
  getPrefectureName,
} from "@/lib/i18n/castleText";
import { CastleSeal } from "./CastleSeal";

interface StampBookViewProps {
  castles: Castle[];
  locale: Locale;
  checkIns: Record<number, CheckInRecord>;
  onSelectOnMap: (castle: Castle) => void;
  onOpenCheckIn: (castle: Castle) => void;
}

export function StampBookView({
  castles,
  locale,
  checkIns,
  onSelectOnMap,
  onOpenCheckIn,
}: StampBookViewProps) {
  const t = UI_COPY[locale];
  const [seriesTab, setSeriesTab] = useState<"all" | "100" | "zoku100">("all");
  const [statusTab, setStatusTab] = useState<"all" | "stamped" | "unstamped">("all");
  const [regionFilter, setRegionFilter] = useState<RegionId | "all">("all");
  const [query, setQuery] = useState("");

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
    <div className="washi-paper h-full w-full overflow-y-auto pt-16 pb-24 lg:pt-20 lg:pb-12 washi-scroll">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Minimal Header (Zero AI eyebrow / marketing pitch) */}
        <header className="border-washi flex flex-col justify-between gap-4 border-b pb-5 md:flex-row md:items-end">
          <div>
            <h1 className="text-ink font-editorial text-2xl font-bold sm:text-3xl">
              {t.stampbookTitle}
            </h1>
            <p className="text-ink-soft mt-1.5 text-[11.5px]">
              {locale === "en"
                ? "Default graphics are digital commemorative seals. Tap any castle to upload a scan of your real physical ink stamp."
                : locale === "ja"
                  ? "初期印影はデジタル記念印です。現地で押印した実物スタンプや御城印の写真も各枠に保存できます。"
                  : locale === "ko"
                    ? "기본 도장은 디지털 기념인이며, 현장에서 찍은 실물 스탬프 사진을 업로드해 교체할 수 있습니다."
                    : "預設為數位紀念印，可於打卡時翻拍上傳現場蓋印的實體章或御城印。"}
            </p>
          </div>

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
        </header>

        {/* Filter Toolbar */}
        <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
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
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  seriesTab === tab.id
                    ? "border-[var(--sumi-ink)] bg-[var(--sumi-ink)] text-[var(--washi-card)]"
                    : "border-washi bg-washi-card text-ink-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <span className="bg-[var(--washi-line)] mx-1 h-4 w-px" />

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
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  statusTab === st.id
                    ? "border-[var(--shuniku)] bg-shuniku-tint text-shuniku"
                    : "border-washi bg-washi-card text-ink-muted hover:text-ink"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="text-ink-soft pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.stampbookSearchPlaceholder}
              className="border-washi-strong bg-washi-card text-ink placeholder:text-ink-soft w-full rounded-full border py-1.5 pl-9 pr-3 text-xs focus:border-[var(--shuniku)] focus:outline-none"
            />
          </div>
        </div>

        {/* Region Filter Chips */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setRegionFilter("all")}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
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
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                regionFilter === reg.id
                  ? "bg-washi-tint text-ink font-semibold"
                  : "text-ink-muted hover:bg-[var(--washi-tint)]/60"
              }`}
            >
              {REGION_NAMES[locale][reg.id]}
            </button>
          ))}
        </div>

        {/* Stamp Notebook Grid */}
        {filtered.length === 0 ? (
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
                    title={isStamped ? t.cardNoteBtn : t.cardStampBtn}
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
                      className="bg-washi-base text-ink-muted inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-medium transition hover:bg-[var(--washi-tint)] hover:text-ink"
                    >
                      <MapPin className="h-3 w-3" />
                      {t.cardMapBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenCheckIn(castle)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-semibold transition ${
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
    </div>
  );
}

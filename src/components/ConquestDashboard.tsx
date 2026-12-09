"use client";

import React, { useMemo, useState } from "react";
import {
  Download,
  Award,
  Compass,
  Camera,
  Sparkles,
  CheckCircle2,
  MapPin,
} from "lucide-react";
import type {
  AuthUser,
  Castle,
  CheckInRecord,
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
  getPrefectureShort,
} from "@/lib/i18n/castleText";
import { CastleSeal } from "./CastleSeal";

interface ConquestDashboardProps {
  castles: Castle[];
  locale: Locale;
  themeMode: ThemeMode;
  checkIns: Record<number, CheckInRecord>;
  user: AuthUser | null;
  onJumpToRegionOnMap: (regionId: RegionId) => void;
  onSelectCastleOnMap: (castle: Castle) => void;
  onLoadDemoRecords: () => Promise<void>;
}

function getConquestRank(count: number, locale: Locale) {
  const r = UI_COPY[locale].ranks;
  if (count >= 200) return r.r200;
  if (count >= 150) return r.r150;
  if (count >= 100) return r.r100;
  if (count >= 60) return r.r60;
  if (count >= 30) return r.r30;
  if (count >= 10) return r.r10;
  if (count >= 1) return r.r1;
  return r.r0;
}

export function ConquestDashboard({
  castles,
  locale,
  themeMode,
  checkIns,
  user,
  onJumpToRegionOnMap,
  onSelectCastleOnMap,
  onLoadDemoRecords,
}: ConquestDashboardProps) {
  const t = UI_COPY[locale];
  const [exporting, setExporting] = useState(false);
  const [customTitleName, setCustomTitleName] = useState(user?.name || "");

  const stats = useMemo(() => {
    const stampedList = castles.filter((c) => Boolean(checkIns[c.id]));
    const countAll = stampedList.length;
    const count100 = stampedList.filter((c) => c.series === "100").length;
    const countZoku = stampedList.filter((c) => c.series === "zoku100").length;
    const existing12 = stampedList.filter((c) => c.tags.includes("現存12天守")).length;
    const national5 = stampedList.filter((c) => c.tags.includes("國寶5城")).length;
    const worldHeritage = stampedList.filter((c) => c.tags.includes("世界遺產")).length;
    const totalPhotos = Object.values(checkIns).reduce(
      (sum, r) => sum + (r.photos?.length || 0),
      0
    );

    const regionStats = REGIONS.map((reg) => {
      const regCastles = castles.filter((c) => c.regionId === reg.id);
      const regStamped = regCastles.filter((c) => Boolean(checkIns[c.id])).length;
      return {
        ...reg,
        label: REGION_NAMES[locale][reg.id],
        total: regCastles.length,
        stamped: regStamped,
        pct: regCastles.length ? Math.round((regStamped / regCastles.length) * 100) : 0,
      };
    });

    const prefMap = new Map<
      string,
      { code: string; regionId: RegionId; total: number; stamped: number }
    >();
    for (const c of castles) {
      const existing = prefMap.get(c.prefectureCode);
      const hit = checkIns[c.id] ? 1 : 0;
      if (existing) {
        existing.total += 1;
        existing.stamped += hit;
      } else {
        prefMap.set(c.prefectureCode, {
          code: c.prefectureCode,
          regionId: c.regionId,
          total: 1,
          stamped: hit,
        });
      }
    }
    const prefStats = [...prefMap.values()].sort((a, b) => a.code.localeCompare(b.code));
    const conqueredPrefs = prefStats.filter((p) => p.stamped > 0).length;
    const fullyConqueredPrefs = prefStats.filter((p) => p.stamped === p.total).length;

    const recentStamped = stampedList
      .map((c) => ({ castle: c, record: checkIns[c.id] }))
      .sort((a, b) => (b.record.stampedAt || "").localeCompare(a.record.stampedAt || ""))
      .slice(0, 6);

    return {
      countAll,
      count100,
      countZoku,
      existing12,
      national5,
      worldHeritage,
      totalPhotos,
      regionStats,
      prefStats,
      conqueredPrefs,
      fullyConqueredPrefs,
      recentStamped,
      rank: getConquestRank(countAll, locale),
    };
  }, [castles, checkIns, locale]);

  /**
   * High-res 1080x1350 editorial PNG poster adapting cleanly to current Locale AND Day/Sumi-Night Theme!
   */
  const handleDownloadShareCard = async () => {
    setExporting(true);
    try {
      const W = 1080;
      const H = 1350;
      const isDark = themeMode === "dark";
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const pal = isDark
        ? {
            bg: "#151411",
            card: "#1E1C18",
            dot: "rgba(242, 237, 226, 0.04)",
            border: "#4B453B",
            borderSoft: "#36322B",
            ink: "#F2EDE2",
            muted: "#ABA394",
            soft: "#7E776A",
            vermilion: "#E05645",
            track: "#2E2A24",
            green: "#5CA97D",
          }
        : {
            bg: "#F6F2E8",
            card: "#FBF9F3",
            dot: "rgba(110, 96, 74, 0.05)",
            border: "#C6BCAA",
            borderSoft: "#E2DAC8",
            ink: "#1A1916",
            muted: "#5B564C",
            soft: "#8A8275",
            vermilion: "#B93728",
            track: "#E5DEC9",
            green: "#2E6346",
          };

      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = pal.dot;
      for (let i = 0; i < 1800; i++) {
        ctx.fillRect((i * 197.3) % W, (i * 353.7) % H, 2, 2);
      }

      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(44, 44, W - 88, H - 88);
      ctx.strokeStyle = pal.borderSoft;
      ctx.lineWidth = 1;
      ctx.strokeRect(56, 56, W - 112, H - 112);

      ctx.fillStyle = pal.soft;
      ctx.font = "600 20px monospace";
      ctx.fillText("MEIJŌ TECHŌ · JAPAN 200 FAMOUS CASTLES LOG", 92, 114);

      const today = new Date(Date.now() + 9 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, ".");
      ctx.textAlign = "right";
      ctx.fillText(`JST ${today}`, W - 92, 114);
      ctx.textAlign = "left";

      ctx.fillStyle = pal.ink;
      ctx.font = locale === "en" ? "700 46px serif" : "700 58px serif";
      ctx.fillText(t.shareCardTitle, 92, 194);

      const handle = (
        customTitleName ||
        user?.name ||
        t.shareCardDefaultHandle
      ).trim();
      ctx.fillStyle = pal.muted;
      ctx.font = "500 26px sans-serif";
      ctx.fillText(`${handle}  |  ${t.shareCardRankPrefix}${stats.rank.title}`, 92, 248);

      // Vermilion hanko seal
      ctx.save();
      ctx.translate(W - 168, 198);
      ctx.rotate(-0.08);
      ctx.strokeStyle = pal.vermilion;
      ctx.lineWidth = 5;
      ctx.strokeRect(-56, -56, 112, 112);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-48, -48, 96, 96);
      ctx.fillStyle = isDark ? "rgba(224, 86, 69, 0.12)" : "rgba(185, 55, 40, 0.07)";
      ctx.fillRect(-48, -48, 96, 96);
      ctx.fillStyle = pal.vermilion;
      ctx.textAlign = "center";
      ctx.font = "700 32px serif";
      ctx.fillText("登城", 0, -8);
      ctx.fillText("制霸", 0, 34);
      ctx.restore();
      ctx.textAlign = "left";

      ctx.strokeStyle = pal.borderSoft;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(92, 290);
      ctx.lineTo(W - 92, 290);
      ctx.stroke();

      ctx.fillStyle = pal.card;
      ctx.fillRect(92, 326, W - 184, 210);
      ctx.strokeStyle = pal.borderSoft;
      ctx.strokeRect(92, 326, W - 184, 210);

      ctx.fillStyle = pal.soft;
      ctx.font = "600 21px sans-serif";
      ctx.fillText(t.shareCardTotalLabel, 132, 382);

      ctx.fillStyle = pal.vermilion;
      ctx.font = "700 104px monospace";
      ctx.fillText(String(stats.countAll).padStart(3, "0"), 128, 492);

      ctx.fillStyle = pal.soft;
      ctx.font = "500 38px monospace";
      ctx.fillText("/ 200", 330, 492);

      const subMetrics = [
        { label: t.metric100, val: `${stats.count100} / 100` },
        { label: t.metricZoku, val: `${stats.countZoku} / 100` },
        { label: t.metricExisting12, val: `${stats.existing12} / 12` },
        { label: t.metricNational5, val: `${stats.national5} / 5` },
      ];
      subMetrics.forEach((m, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const bx = 530 + col * 230;
        const by = 378 + row * 82;
        ctx.fillStyle = pal.muted;
        ctx.font = "500 19px sans-serif";
        ctx.fillText(m.label, bx, by);
        ctx.fillStyle = pal.ink;
        ctx.font = "700 32px monospace";
        ctx.fillText(m.val, bx, by + 38);
      });

      ctx.fillStyle = pal.ink;
      ctx.font = "700 28px serif";
      ctx.fillText(t.shareCardRegionTitle, 92, 600);

      stats.regionStats.forEach((r, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const rx = 92 + col * 468;
        const ry = 648 + row * 84;
        const barW = 428;

        ctx.fillStyle = pal.ink;
        ctx.font = "600 21px sans-serif";
        ctx.fillText(r.label, rx, ry);

        ctx.textAlign = "right";
        ctx.fillStyle = pal.muted;
        ctx.font = "600 21px monospace";
        ctx.fillText(`${r.stamped} / ${r.total}`, rx + barW, ry);
        ctx.textAlign = "left";

        ctx.fillStyle = pal.track;
        ctx.fillRect(rx, ry + 16, barW, 14);
        ctx.fillStyle = r.stamped === r.total && r.total > 0 ? pal.green : pal.vermilion;
        const fillW = r.total > 0 ? Math.max(r.stamped > 0 ? 12 : 0, (r.stamped / r.total) * barW) : 0;
        ctx.fillRect(rx, ry + 16, fillW, 14);
      });

      ctx.fillStyle = pal.ink;
      ctx.font = "700 28px serif";
      ctx.fillText(t.shareCardRecentTitle, 92, 1020);

      if (stats.recentStamped.length === 0) {
        ctx.fillStyle = pal.soft;
        ctx.font = "500 23px sans-serif";
        ctx.fillText(t.shareCardRecentEmpty, 92, 1085);
      } else {
        stats.recentStamped.slice(0, 6).forEach(({ castle, record }, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const cx = 92 + col * 308;
          const cy = 1048 + row * 94;

          ctx.fillStyle = pal.card;
          ctx.fillRect(cx, cy, 286, 76);
          ctx.strokeStyle = pal.borderSoft;
          ctx.strokeRect(cx, cy, 286, 76);

          ctx.fillStyle = pal.vermilion;
          ctx.font = "700 18px monospace";
          ctx.fillText(`NO.${castle.code}`, cx + 18, cy + 31);

          ctx.fillStyle = pal.soft;
          ctx.textAlign = "right";
          ctx.font = "500 17px monospace";
          ctx.fillText(record.stampedAt.replace(/-/g, "."), cx + 268, cy + 31);
          ctx.textAlign = "left";

          ctx.fillStyle = pal.ink;
          ctx.font = locale === "en" ? "700 19px serif" : "700 23px serif";
          ctx.fillText(getCastleName(castle, locale).slice(0, 14), cx + 18, cy + 62);
        });
      }

      ctx.strokeStyle = pal.borderSoft;
      ctx.beginPath();
      ctx.moveTo(92, 1255);
      ctx.lineTo(W - 92, 1255);
      ctx.stroke();

      ctx.fillStyle = pal.muted;
      ctx.font = "500 20px sans-serif";
      ctx.fillText(t.shareCardFooter(stats.conqueredPrefs, stats.totalPhotos), 92, 1292);
      ctx.textAlign = "right";
      ctx.fillStyle = pal.soft;
      ctx.font = "600 19px monospace";
      ctx.fillText("名城手帖 MEIJŌ TECHŌ", W - 92, 1292);

      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `meijo-techo-conquest-${stats.countAll}of200.png`;
      a.click();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="washi-paper h-full w-full overflow-y-auto pt-16 pb-24 lg:pt-20 lg:pb-12 washi-scroll">
      <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6 lg:px-8">
        {/* Minimal Masthead (Zero AI eyebrow / self-explanation fluff) */}
        <header className="border-washi flex flex-col justify-between gap-4 border-b pb-5 md:flex-row md:items-end">
          <div>
            <h1 className="text-ink font-editorial text-2xl font-bold sm:text-3xl">
              {t.conquestTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {stats.countAll < 3 && (
              <button
                type="button"
                onClick={onLoadDemoRecords}
                className="border-washi-strong bg-washi-card text-ink-muted inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition hover:border-[var(--shuniku)] hover:text-shuniku"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t.loadDemoBtn}
              </button>
            )}
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadShareCard}
              className="bg-shuniku inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold tracking-wider text-[#FBF9F3] shadow-xs transition hover:bg-[var(--shuniku-dark)]"
            >
              <Download className="h-4 w-4" />
              {exporting ? t.exportingCardBtn : t.exportCardBtn}
            </button>
          </div>
        </header>

        {/* Primary Rank & KPI Overview */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="washi-surface border-washi flex flex-col justify-between rounded-2xl border p-6 lg:col-span-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="bg-shuniku-tint text-shuniku inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold">
                  <Award className="h-3.5 w-3.5" />
                  {t.currentRankLabel}
                </span>
                <h2 className="text-ink mt-3 font-editorial text-2xl font-bold sm:text-3xl">
                  {stats.rank.title}
                </h2>
                <p className="text-ink-muted mt-1 text-xs">
                  {stats.rank.subtitle}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-shuniku font-tabular text-4xl font-bold">
                  {stats.countAll}
                  <span className="text-ink-soft text-base font-normal">/200</span>
                </p>
                <p className="text-ink-muted mt-0.5 font-tabular text-xs">
                  {t.conquestRate(((stats.countAll / 200) * 100).toFixed(1))}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <div className="bg-washi-tint h-2.5 w-full overflow-hidden rounded-full">
                <div
                  className="bg-shuniku h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${Math.max(stats.countAll > 0 ? 2 : 0, (stats.countAll / 200) * 100)}%`,
                  }}
                />
              </div>
              <div className="text-ink-muted mt-3 flex items-center justify-between text-[11px]">
                <span>{t.prefecturesVisited(stats.conqueredPrefs)}</span>
                <span className="font-tabular font-semibold text-[var(--tokiwa)]">
                  {t.prefecturesFull(stats.fullyConqueredPrefs)}
                </span>
              </div>
            </div>

            <div className="border-washi mt-5 border-t pt-4">
              <label className="text-ink-muted block text-[11px] font-medium">
                {t.cardSignatureLabel}
              </label>
              <input
                type="text"
                value={customTitleName}
                onChange={(e) => setCustomTitleName(e.target.value)}
                placeholder={user?.name || t.cardSignaturePlaceholder}
                className="border-washi-strong bg-washi-base text-ink placeholder:text-ink-soft mt-1.5 w-full rounded-xl border px-3 py-2 text-xs focus:border-[var(--shuniku)] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-7">
            {[
              { label: t.metric100, val: stats.count100, total: 100, tone: "text-ink", bar: "bg-[var(--sumi-ink)]" },
              { label: t.metricZoku, val: stats.countZoku, total: 100, tone: "text-aizome", bar: "bg-[var(--aizome)]" },
              { label: t.metricExisting12, val: stats.existing12, total: 12, tone: "text-shuniku", bar: "bg-shuniku" },
              { label: t.metricNational5, val: stats.national5, total: 5, tone: "text-[var(--kuchiba)]", bar: "bg-[var(--kuchiba)]" },
              { label: t.metricWorldHeritage, val: stats.worldHeritage, total: 7, tone: "text-[var(--tokiwa)]", bar: "bg-[var(--tokiwa)]" },
              { label: t.metricPhotos, val: stats.totalPhotos, total: null, tone: "text-ink", bar: "bg-[var(--sumi-soft)]" },
            ].map((item) => (
              <div
                key={item.label}
                className="washi-surface border-washi flex flex-col justify-between rounded-2xl border p-4"
              >
                <p className="text-ink-muted text-xs font-medium">{item.label}</p>
                <div className="mt-3">
                  <p className={`font-tabular text-2xl font-bold ${item.tone}`}>
                    {item.val}
                    {item.total !== null && (
                      <span className="text-ink-soft text-xs font-normal">
                        {" "}
                        / {item.total}
                      </span>
                    )}
                  </p>
                  {item.total !== null ? (
                    <div className="bg-washi-tint mt-2 h-1.5 w-full overflow-hidden rounded-full">
                      <div
                        className={`h-full rounded-full ${item.bar} transition-all duration-500`}
                        style={{ width: `${(item.val / item.total) * 100}%` }}
                      />
                    </div>
                  ) : (
                    <p className="text-ink-soft mt-1.5 inline-flex items-center gap-1 text-[10.5px]">
                      <Camera className="h-3 w-3" />
                      {t.metricPhotosSub}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 8-Region Progress */}
        <section className="washi-surface border-washi rounded-2xl border p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-ink font-editorial text-lg font-bold">
              {t.regionSectionTitle}
            </h2>
            <span className="text-ink-soft text-[11px]">{t.regionSectionHint}</span>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {stats.regionStats.map((reg) => (
              <button
                key={reg.id}
                type="button"
                onClick={() => onJumpToRegionOnMap(reg.id)}
                className="border-washi bg-washi-base/75 group rounded-xl border p-3.5 text-left transition hover:border-[var(--shuniku)]/50 hover:bg-[var(--washi-card)]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-ink font-editorial text-base font-bold group-hover:text-shuniku">
                    {reg.label}
                  </span>
                  <span className="text-ink-muted font-tabular text-xs font-semibold">
                    {reg.stamped}/{reg.total}
                  </span>
                </div>
                <div className="bg-washi-tint mt-2.5 h-1.5 w-full overflow-hidden rounded-full">
                  <div
                    className={`h-full rounded-full transition-all ${
                      reg.stamped === reg.total && reg.total > 0
                        ? "bg-[var(--tokiwa)]"
                        : "bg-shuniku"
                    }`}
                    style={{ width: `${reg.pct}%` }}
                  />
                </div>
                <div className="text-ink-soft mt-1.5 flex items-center justify-between text-[10.5px]">
                  <span>{t.regionRate(reg.pct)}</span>
                  <Compass className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 47 Prefectures Grid */}
        <section className="washi-surface border-washi rounded-2xl border p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-ink font-editorial text-lg font-bold">
              {t.prefSectionTitle}
            </h2>
            <div className="text-ink-muted flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <span className="border-washi bg-washi-base h-2.5 w-2.5 rounded-xs border" />
                {t.prefLegendNone}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="bg-shuniku-tint border-[var(--shuniku)]/40 h-2.5 w-2.5 rounded-xs border" />
                {t.prefLegendPartial}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="bg-shuniku h-2.5 w-2.5 rounded-xs" />
                {t.prefLegendFull}
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
            {stats.prefStats.map((p) => {
              const isFull = p.stamped === p.total && p.total > 0;
              const isPartial = p.stamped > 0 && !isFull;
              return (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => onJumpToRegionOnMap(p.regionId)}
                  className={`rounded-xl border px-2 py-2 text-center transition hover:scale-[1.03] ${
                    isFull
                      ? "border-[var(--shuniku)] bg-shuniku text-[#FBF9F3]"
                      : isPartial
                        ? "border-[var(--shuniku)]/45 bg-shuniku-tint text-shuniku"
                        : "border-washi bg-washi-base/75 text-ink-muted hover:border-[var(--washi-line-strong)]"
                  }`}
                >
                  <p className="truncate text-[11px] font-semibold">
                    {getPrefectureShort(p.code, locale)}
                  </p>
                  <p
                    className={`mt-0.5 font-tabular text-[10px] ${
                      isFull ? "text-[#FBF9F3]/85" : "opacity-75"
                    }`}
                  >
                    {p.stamped}/{p.total}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Recent Stamped Entries */}
        {stats.recentStamped.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-ink font-editorial text-lg font-bold">
              {t.recentSectionTitle}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stats.recentStamped.map(({ castle, record }) => (
                <button
                  key={castle.id}
                  type="button"
                  onClick={() => onSelectCastleOnMap(castle)}
                  className="washi-surface border-washi flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition hover:border-[var(--shuniku)]/50"
                >
                  <CastleSeal
                    castle={castle}
                    stamped
                    stampPhotoUrl={record.stampPhotoUrl}
                    stampedDate={record.stampedAt}
                    size={64}
                    className="shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-ink-soft flex items-center gap-1.5 font-tabular text-[10.5px]">
                      <span>NO.{castle.code}</span>
                      <span>·</span>
                      <span>{record.stampedAt}</span>
                      {record.verifiedByGps && (
                        <CheckCircle2 className="h-3 w-3 text-[var(--tokiwa)]" />
                      )}
                    </div>
                    <p className="text-ink mt-0.5 truncate font-editorial text-base font-bold">
                      {getCastleName(castle, locale)}
                    </p>
                    <p className="text-ink-muted mt-0.5 line-clamp-1 text-[11px]">
                      {record.note ||
                        `${getPrefectureName(castle.prefectureCode, locale)} · ${getCastleTypeLabel(castle.castleType, locale)}`}
                    </p>
                  </div>
                  <MapPin className="text-ink-soft h-4 w-4 shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

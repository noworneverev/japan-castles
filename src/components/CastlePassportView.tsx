"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  CheckCircle2,
  Camera,
  Download,
  Award,
  BookOpen,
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
import { getCastleName, getPrefectureName } from "@/lib/i18n/castleText";
import { CastleSeal } from "./CastleSeal";

interface CastlePassportViewProps {
  castles: Castle[];
  locale: Locale;
  themeMode: ThemeMode;
  user: AuthUser | null;
  checkIns: Record<number, CheckInRecord>;
  onSelectOnMap: (castle: Castle) => void;
  onOpenCheckIn: (castle: Castle) => void;
}

type PassportVolume = "100" | "zoku100";

type LogicalPage =
  | { kind: "cover" }
  | { kind: "holder" }
  | {
      kind: "castles";
      pageNum: number; // 1..17 (Vol I) or 1..25 (Vol II)
      castles: Castle[];
      isFinalCastlePage: boolean;
    }
  | { kind: "cert" };

const RANK_THRESHOLDS = [0, 10, 30, 50, 100] as const;

function getRankInfo(count: number, ranks: [string, string, string, string, string]) {
  let rankIdx = 0;
  for (let i = RANK_THRESHOLDS.length - 1; i >= 0; i--) {
    if (count >= RANK_THRESHOLDS[i]) {
      rankIdx = i;
      break;
    }
  }
  const nextThreshold =
    rankIdx < RANK_THRESHOLDS.length - 1 ? RANK_THRESHOLDS[rankIdx + 1] : null;
  const nextRankTitle =
    rankIdx < ranks.length - 1 ? ranks[rankIdx + 1] : null;
  return {
    rankIdx,
    rankTitle: ranks[rankIdx],
    nextThreshold,
    nextRankTitle,
    remaining: nextThreshold !== null ? Math.max(0, nextThreshold - count) : 0,
  };
}

export function CastlePassportView({
  castles,
  locale,
  themeMode,
  user,
  checkIns,
  onSelectOnMap,
  onOpenCheckIn,
}: CastlePassportViewProps) {
  const t = UI_COPY[locale];
  const [volume, setVolume] = useState<PassportVolume>("100");
  // Logical page index (0 = Cover, 1 = Holder, 2..N-2 = Castle Pages, N-1 = Cert)
  // Desktop shows spread [evenIdx, evenIdx + 1]; Mobile shows single page [pageIdx].
  const [pageIdx, setPageIdx] = useState(0);
  const [turnDir, setTurnDir] = useState<"next" | "prev">("next");
  const [turnNonce, setTurnNonce] = useState(0);
  const [isDesktop, setIsDesktop] = useState(false);
  const [exporting, setExporting] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Official physical booklet cadence: Top 100 = 6 per page (2x3), Continued 100 = 4 per page (2x2)
  const perPage = volume === "100" ? 6 : 4;

  const volumeCastles = useMemo(
    () =>
      castles
        .filter((c) => c.series === volume)
        .sort((a, b) => a.id - b.id),
    [castles, volume]
  );

  const pages = useMemo<LogicalPage[]>(() => {
    const out: LogicalPage[] = [{ kind: "cover" }, { kind: "holder" }];
    const totalCastlePages = Math.ceil(volumeCastles.length / perPage);
    for (let i = 0; i < totalCastlePages; i++) {
      out.push({
        kind: "castles",
        pageNum: i + 1,
        castles: volumeCastles.slice(i * perPage, (i + 1) * perPage),
        isFinalCastlePage: i === totalCastlePages - 1,
      });
    }
    out.push({ kind: "cert" });
    return out;
  }, [volumeCastles, perPage]);

  const totalPages = pages.length; // 20 (Vol I -> 10 spreads) | 28 (Vol II -> 14 spreads)
  const totalSpreads = Math.ceil(totalPages / 2);

  // Align active index cleanly when toggling desktop <-> mobile
  const activeSpreadIdx = Math.min(
    totalSpreads - 1,
    Math.floor(pageIdx / 2)
  );
  const activeMobileIdx = Math.min(totalPages - 1, pageIdx);

  const goToPage = useCallback(
    (targetPageIdx: number) => {
      const clamped = Math.max(0, Math.min(totalPages - 1, targetPageIdx));
      const normalized = isDesktop ? Math.floor(clamped / 2) * 2 : clamped;
      setTurnDir(normalized >= pageIdx ? "next" : "prev");
      setPageIdx(normalized);
      setTurnNonce((n) => n + 1);
    },
    [totalPages, isDesktop, pageIdx]
  );

  const stepPage = useCallback(
    (delta: -1 | 1) => {
      const step = isDesktop ? 2 : 1;
      const base = isDesktop ? activeSpreadIdx * 2 : activeMobileIdx;
      const next = base + delta * step;
      if (next < 0 || next >= totalPages) return;
      setTurnDir(delta > 0 ? "next" : "prev");
      setPageIdx(next);
      setTurnNonce((n) => n + 1);
    },
    [isDesktop, activeSpreadIdx, activeMobileIdx, totalPages]
  );

  const handleSwitchVolume = (nextVol: PassportVolume) => {
    if (nextVol === volume) return;
    setVolume(nextVol);
    setPageIdx(0);
    setTurnDir("next");
    setTurnNonce((n) => n + 1);
  };

  // Keyboard arrow flipping (when not focused in an input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        stepPage(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepPage(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stepPage]);

  // Volume statistics (stamped count, first visit date, GPS count, physical stamps, per-region progress)
  const volumeStats = useMemo(() => {
    const stampedRecords: { castle: Castle; record: CheckInRecord }[] = [];
    for (const c of volumeCastles) {
      const rec = checkIns[c.id];
      if (rec) stampedRecords.push({ castle: c, record: rec });
    }
    const sortedDates = stampedRecords
      .map((x) => x.record.stampedAt)
      .filter(Boolean)
      .sort();
    const firstDate = sortedDates[0] || null;
    const latestDate = sortedDates[sortedDates.length - 1] || null;
    const physicalStampCount = stampedRecords.filter((x) =>
      Boolean(x.record.stampPhotoUrl)
    ).length;
    const gpsCount = stampedRecords.filter((x) => x.record.verifiedByGps).length;

    const regionBreakdown = REGIONS.map((reg) => {
      const regCastles = volumeCastles.filter((c) => c.regionId === reg.id);
      const stamped = regCastles.filter((c) => Boolean(checkIns[c.id])).length;
      const firstCastleIdx = volumeCastles.findIndex(
        (c) => c.regionId === reg.id
      );
      const startPageIdx =
        firstCastleIdx >= 0 ? 2 + Math.floor(firstCastleIdx / perPage) : 2;
      return {
        id: reg.id as RegionId,
        label: REGION_NAMES[locale][reg.id],
        total: regCastles.length,
        stamped,
        startPageIdx,
      };
    });

    return {
      stampedCount: stampedRecords.length,
      firstDate,
      latestDate,
      physicalStampCount,
      gpsCount,
      regionBreakdown,
    };
  }, [volumeCastles, checkIns, perPage, locale]);

  const rankInfo = useMemo(
    () => getRankInfo(volumeStats.stampedCount, t.passportCertRanks),
    [volumeStats.stampedCount, t.passportCertRanks]
  );

  // Determine which region tab is currently active for visual bookmark highlight
  const activeRegionsOnView = useMemo(() => {
    const visiblePages: LogicalPage[] = isDesktop
      ? [pages[activeSpreadIdx * 2], pages[activeSpreadIdx * 2 + 1]].filter(Boolean)
      : [pages[activeMobileIdx]].filter(Boolean);
    const set = new Set<string>();
    for (const pg of visiblePages) {
      if (pg.kind === "cover" || pg.kind === "holder") set.add("cover");
      else if (pg.kind === "cert") set.add("cert");
      else {
        for (const c of pg.castles) set.add(c.regionId);
      }
    }
    return set;
  }, [isDesktop, pages, activeSpreadIdx, activeMobileIdx]);

  const isVol1 = volume === "100";
  const accentText = isVol1 ? "text-shuniku" : "text-aizome";
  const accentBg = isVol1 ? "bg-shuniku" : "bg-[#29425B] dark:bg-[#2F5376]";
  const coverStyle = isVol1
    ? "bg-gradient-to-br from-[#6E2219] via-[#7E281E] to-[#561912] text-[#FBF5E8] border-[#C8A464]/55"
    : "bg-gradient-to-br from-[#1B2E43] via-[#233B54] to-[#142233] text-[#F3F6F9] border-[#A7BDD1]/45";
  const coverFrameColor = isVol1
    ? "border-[#D8B878]/50"
    : "border-[#B8CCE0]/40";
  const coverAccentInk = isVol1 ? "text-[#E9CC8E]" : "text-[#BFD6EC]";

  const holderName = user?.name || t.shareCardDefaultHandle;

  // Export 1080x1350 Collectible Passport Card PNG (Volume Cover + 10x10 100-Castle Stamp Matrix)
  const handleExportPassportCard = async () => {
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

      const pal = isVol1
        ? isDark
          ? {
              bg: "#161311",
              card: "#201B18",
              accent: "#E05645",
              accentSoft: "rgba(224, 86, 69, 0.18)",
              gold: "#D8B878",
              ink: "#F4EFE4",
              muted: "#AFA697",
              line: "#3A332D",
              emptyFill: "#1A1714",
            }
          : {
              bg: "#F6F1E6",
              card: "#FBF9F3",
              accent: "#B93728",
              accentSoft: "#F7E8E5",
              gold: "#A8833D",
              ink: "#1A1916",
              muted: "#5B564C",
              line: "#DDD5C5",
              emptyFill: "#F2ECE0",
            }
        : isDark
          ? {
              bg: "#11161C",
              card: "#182029",
              accent: "#6EA6D8",
              accentSoft: "rgba(110, 166, 216, 0.18)",
              gold: "#B8CCE0",
              ink: "#F0F4F8",
              muted: "#9FB0C2",
              line: "#2A3644",
              emptyFill: "#141B23",
            }
          : {
              bg: "#F2F4F6",
              card: "#FAFBFD",
              accent: "#29425B",
              accentSoft: "#E4ECF3",
              gold: "#55718D",
              ink: "#17202A",
              muted: "#506070",
              line: "#D2DCE5",
              emptyFill: "#ECEFF3",
            };

      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      // Double Passport Outer Frame
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(42, 42, W - 84, H - 84);
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(54, 54, W - 108, H - 108);

      // Header Banner
      ctx.fillStyle = pal.gold;
      ctx.font = "600 18px monospace";
      ctx.fillText(
        isVol1 ? "JAPAN CASTLE PASSPORT · VOL. I (NO.001–100)" : "JAPAN CASTLE PASSPORT · VOL. II (NO.101–200)",
        88,
        106
      );
      ctx.textAlign = "right";
      ctx.fillText(
        new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, "."),
        W - 88,
        106
      );
      ctx.textAlign = "left";

      ctx.fillStyle = pal.ink;
      ctx.font = locale === "en" ? "700 44px serif" : "700 54px serif";
      ctx.fillText(isVol1 ? t.passportVol1Title : t.passportVol2Title, 88, 178, W - 340);

      ctx.fillStyle = pal.muted;
      ctx.font = "500 23px sans-serif";
      ctx.fillText(
        `${t.passportHolderLabel}：${holderName.slice(0, 24)}   ·   ${rankInfo.rankTitle}`,
        88,
        226,
        W - 340
      );

      // Progress Hanko Stamp (top-right)
      ctx.save();
      ctx.translate(W - 154, 176);
      ctx.rotate(-0.07);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 4;
      ctx.strokeRect(-54, -54, 108, 108);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-47, -47, 94, 94);
      ctx.fillStyle = pal.accentSoft;
      ctx.fillRect(-47, -47, 94, 94);
      ctx.fillStyle = pal.accent;
      ctx.textAlign = "center";
      ctx.font = "700 40px monospace";
      ctx.fillText(String(volumeStats.stampedCount), 0, 4);
      ctx.font = "600 17px monospace";
      ctx.fillText("/ 100", 0, 32);
      ctx.restore();
      ctx.textAlign = "left";

      // Divider
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(88, 266);
      ctx.lineTo(W - 88, 266);
      ctx.stroke();

      // 10 x 10 Mini Stamp Matrix (all 100 castles in this volume!)
      const gridX = 88;
      const gridY = 298;
      const cols = 10;
      const gap = 10;
      const cellSize = Math.floor((W - 176 - gap * (cols - 1)) / cols); // ~81px

      volumeCastles.forEach((castle, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = gridX + col * (cellSize + gap);
        const cy = gridY + row * (cellSize + gap);
        const stamped = Boolean(checkIns[castle.id]);

        ctx.fillStyle = stamped ? pal.accentSoft : pal.emptyFill;
        ctx.fillRect(cx, cy, cellSize, cellSize);
        ctx.strokeStyle = stamped ? pal.accent : pal.line;
        ctx.lineWidth = stamped ? 2 : 1;
        ctx.strokeRect(cx, cy, cellSize, cellSize);

        if (stamped) {
          ctx.beginPath();
          ctx.arc(cx + cellSize / 2, cy + cellSize / 2, cellSize * 0.34, 0, Math.PI * 2);
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        ctx.textAlign = "center";
        ctx.fillStyle = stamped ? pal.accent : pal.muted;
        ctx.font = stamped ? "700 16px monospace" : "500 14px monospace";
        ctx.fillText(castle.code, cx + cellSize / 2, cy + cellSize / 2 + 5);
      });
      ctx.textAlign = "left";

      // Footer
      const footerY = gridY + 10 * (cellSize + gap) + 36;
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(88, footerY);
      ctx.lineTo(W - 88, footerY);
      ctx.stroke();

      ctx.fillStyle = pal.muted;
      ctx.font = "500 20px sans-serif";
      const issuedText = volumeStats.firstDate
        ? `${t.passportIssuedLabel} ${volumeStats.firstDate.replace(/-/g, ".")}`
        : t.passportNotIssued;
      ctx.fillText(
        `${issuedText}  ·  ${isVol1 ? t.passportVol1Layout : t.passportVol2Layout}`,
        88,
        footerY + 42
      );
      ctx.textAlign = "right";
      ctx.fillStyle = pal.gold;
      ctx.font = "700 21px serif";
      ctx.fillText(t.brandName, W - 88, footerY + 42);

      const fileName = `meijo-passport-${volume}-${volumeStats.stampedCount}of100.png`;
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } finally {
      setExporting(false);
    }
  };

  // Reusable Page Renderer (Cover, Holder Frontispiece, Castle Stamp Grid 6/page or 4/page, Certification)
  const renderPage = (page: LogicalPage, side: "left" | "right" | "single") => {
    const gutterClass =
      side === "left"
        ? "passport-gutter-left"
        : side === "right"
          ? "passport-gutter-right"
          : "";

    if (page.kind === "cover") {
      return (
        <div
          className={`relative flex min-h-[490px] flex-col justify-between overflow-hidden rounded-2xl border p-6 shadow-md sm:min-h-[520px] sm:p-7 lg:rounded-r-none ${coverStyle}`}
        >
          {/* Debossed Inner Hairline Gold/Silver Border */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-3.5 rounded-xl border ${coverFrameColor}`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-5 rounded-lg border border-dashed opacity-45 ${coverFrameColor}`}
          />

          <div className="relative z-10 flex items-center justify-between pt-2">
            <span className={`font-tabular text-[11px] font-semibold tracking-[0.22em] uppercase ${coverAccentInk}`}>
              {isVol1 ? "VOLUME I · 001–100" : "VOLUME II · 101–200"}
            </span>
            <span className="rounded-full border border-white/25 bg-black/20 px-2.5 py-0.5 font-tabular text-[11px] font-semibold">
              {volumeStats.stampedCount} / 100
            </span>
          </div>

          {/* Center Official Crest & Title */}
          <div className="relative z-10 my-auto flex flex-col items-center py-6 text-center">
            <div
              className={`flex h-20 w-20 items-center justify-center rounded-2xl border-2 bg-black/15 shadow-inner ${coverFrameColor}`}
            >
              <span className={`font-editorial text-3xl font-bold tracking-widest ${coverAccentInk}`}>
                {isVol1 ? "百城" : "續百"}
              </span>
            </div>

            <p className={`mt-5 font-tabular text-[11px] tracking-[0.28em] uppercase opacity-80 ${coverAccentInk}`}>
              JAPAN CASTLE PASSPORT
            </p>
            <h2 className="mt-2 font-editorial text-2xl font-bold tracking-wider sm:text-3xl">
              {isVol1 ? t.passportVol1Title : t.passportVol2Title}
            </h2>
            <p className="mt-2 text-xs opacity-80">
              {isVol1 ? t.passportVol1Layout : t.passportVol2Layout}
            </p>

            {/* Holder Nameplate */}
            <div className={`mt-7 w-full max-w-[240px] rounded-xl border bg-black/15 px-4 py-2.5 ${coverFrameColor}`}>
              <p className={`text-[10px] tracking-widest uppercase opacity-75 ${coverAccentInk}`}>
                {t.passportHolderLabel}
              </p>
              <p className="mt-0.5 truncate font-editorial text-sm font-bold">
                {holderName}
              </p>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between pb-1">
            <span className={`font-editorial text-xs tracking-[0.2em] opacity-80 ${coverAccentInk}`}>
              {t.brandName}
            </span>
            <button
              type="button"
              onClick={() => goToPage(2)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3.5 py-1.5 text-xs font-semibold backdrop-blur-xs transition hover:bg-white/25"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{t.passportOpenBookBtn}</span>
            </button>
          </div>
        </div>
      );
    }

    if (page.kind === "holder") {
      return (
        <div
          className={`washi-surface border-washi relative flex min-h-[490px] flex-col justify-between rounded-2xl border p-5 sm:min-h-[520px] sm:p-6 lg:rounded-l-none ${gutterClass}`}
        >
          {/* Running Header */}
          <div className="border-washi flex items-center justify-between border-b pb-2.5">
            <span className={`font-editorial text-xs font-bold tracking-wider ${accentText}`}>
              {t.passportHolderTitle}
            </span>
            <span className="text-ink-soft font-tabular text-[10.5px]">
              {isVol1 ? "JP-100" : "JP-ZOKU100"}
            </span>
          </div>

          {/* Holder Profile Block */}
          <div className="my-4 space-y-5">
            <div className="border-washi bg-washi-base/80 flex items-center gap-4 rounded-xl border p-4">
              {user?.picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.picture}
                  alt={holderName}
                  className="border-washi-strong h-14 w-14 shrink-0 rounded-xl border object-cover"
                />
              ) : (
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl font-editorial text-xl font-bold text-[#FBF9F3] ${accentBg}`}
                >
                  {holderName.slice(0, 1)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-ink-soft text-[10.5px] tracking-wider">
                  {t.passportHolderLabel}
                </p>
                <p className="text-ink truncate font-editorial text-lg font-bold">
                  {holderName}
                </p>
                <div className="text-ink-muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-tabular text-[11px]">
                  <span>
                    {t.passportIssuedLabel}：
                    {volumeStats.firstDate
                      ? volumeStats.firstDate.replace(/-/g, ".")
                      : t.passportNotIssued}
                  </span>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <span
                  className={`inline-block rounded-lg border px-2 py-1 font-editorial text-[11px] font-bold ${
                    isVol1
                      ? "border-[var(--shuniku)]/40 bg-shuniku-tint text-shuniku"
                      : "border-[var(--aizome)]/40 bg-[var(--aizome)]/10 text-aizome"
                  }`}
                >
                  {rankInfo.rankTitle}
                </span>
              </div>
            </div>

            {/* Volume Progress */}
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-ink-muted text-xs font-semibold">
                  {t.passportProgressLabel}
                </span>
                <span className={`font-tabular text-xl font-bold ${accentText}`}>
                  {volumeStats.stampedCount}
                  <span className="text-ink-soft ml-1 text-xs font-normal">/ 100</span>
                </span>
              </div>
              <div className="bg-washi-tint mt-2 h-2 w-full overflow-hidden rounded-full">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${accentBg}`}
                  style={{
                    width: `${Math.max(
                      volumeStats.stampedCount > 0 ? 2 : 0,
                      volumeStats.stampedCount
                    )}%`,
                  }}
                />
              </div>
            </div>

            {/* 8-Region Quick Jump Grid */}
            <div>
              <p className="text-ink-muted mb-2 text-xs font-semibold">
                {t.passportRegionBreakdown}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {volumeStats.regionBreakdown.map((reg) => {
                  const full = reg.total > 0 && reg.stamped === reg.total;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => goToPage(reg.startPageIdx)}
                      className={`border-washi bg-washi-base/70 hover:border-[var(--shuniku)]/50 flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                        full ? "border-[var(--tokiwa)]/45 bg-[var(--tokiwa-tint)]/40" : ""
                      }`}
                    >
                      <span className="text-ink truncate font-medium">{reg.label}</span>
                      <span
                        className={`shrink-0 font-tabular text-[11px] font-semibold ${
                          full
                            ? "text-[var(--tokiwa)]"
                            : reg.stamped > 0
                              ? accentText
                              : "text-ink-soft"
                        }`}
                      >
                        {reg.stamped}/{reg.total}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="border-washi text-ink-soft flex items-center justify-between border-t pt-2.5 font-tabular text-[10.5px]">
            <span>{isVol1 ? t.passportVol1Layout : t.passportVol2Layout}</span>
            <span>i</span>
          </div>
        </div>
      );
    }

    if (page.kind === "cert") {
      return (
        <div
          className={`washi-surface border-washi relative flex min-h-[490px] flex-col justify-between rounded-2xl border p-6 sm:min-h-[520px] sm:p-7 lg:rounded-l-none ${gutterClass}`}
        >
          {/* Formal Inner Certificate Frame */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-4 rounded-xl border ${
              isVol1 ? "border-[var(--shuniku)]/30" : "border-[var(--aizome)]/30"
            }`}
          />

          <div className="relative z-10 text-center pt-3">
            <p className="text-ink-soft font-tabular text-[10.5px] tracking-[0.26em] uppercase">
              CERTIFICATE OF CONQUEST
            </p>
            <h2 className="text-ink mt-1.5 font-editorial text-2xl font-bold tracking-[0.18em]">
              {t.passportCertTitle}
            </h2>
            <p className="text-ink-muted mx-auto mt-2 max-w-xs text-xs leading-relaxed">
              {t.passportCertSubtitle}
            </p>
          </div>

          {/* Center Seal & Milestone Track */}
          <div className="relative z-10 my-5 flex flex-col items-center">
            <div
              className={`flex h-28 w-28 flex-col items-center justify-center rounded-2xl border-2 text-center shadow-xs ${
                volumeStats.stampedCount === 100
                  ? isVol1
                    ? "border-[var(--shuniku)] bg-shuniku-tint text-shuniku"
                    : "border-[var(--aizome)] bg-[var(--aizome)]/12 text-aizome"
                  : "border-washi-strong bg-washi-base text-ink"
              }`}
              style={{ transform: "rotate(-3deg)" }}
            >
              <Award className={`h-6 w-6 ${accentText}`} />
              <p className={`mt-1 font-editorial text-sm font-bold ${accentText}`}>
                {rankInfo.rankTitle}
              </p>
              <p className="text-ink-muted font-tabular text-xs font-semibold">
                {volumeStats.stampedCount} / 100
              </p>
            </div>

            <p className="text-ink mt-4 font-editorial text-base font-bold">
              {holderName}
            </p>
            <p className="text-ink-muted mt-1 text-xs">
              {rankInfo.nextRankTitle
                ? t.passportCertNextGoal(rankInfo.remaining, rankInfo.nextRankTitle)
                : t.passportCertComplete}
            </p>

            {/* Official 10 / 30 / 50 / 100 Milestone Seals */}
            <div className="mt-5 grid w-full max-w-sm grid-cols-4 gap-2">
              {([10, 30, 50, 100] as const).map((goal, idx) => {
                const unlocked = volumeStats.stampedCount >= goal;
                return (
                  <div
                    key={goal}
                    className={`rounded-xl border px-2 py-2.5 text-center ${
                      unlocked
                        ? isVol1
                          ? "border-[var(--shuniku)]/50 bg-shuniku-tint/70 text-shuniku"
                          : "border-[var(--aizome)]/50 bg-[var(--aizome)]/12 text-aizome"
                        : "border-washi border-dashed bg-washi-base/60 text-ink-soft"
                    }`}
                  >
                    <p className="font-tabular text-xs font-bold">{goal}</p>
                    <p className="mt-0.5 truncate text-[10px] font-medium">
                      {t.passportCertRanks[idx + 1]}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Export Passport Collectible Card */}
          <div className="relative z-10 flex flex-col items-center gap-2 pb-1">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPassportCard}
              className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-[#FBF9F3] shadow-xs transition hover:opacity-92 disabled:opacity-60 ${accentBg}`}
            >
              <Download className="h-4 w-4" />
              <span>{exporting ? t.exportingCardBtn : t.passportExportBtn}</span>
            </button>
            <p className="text-ink-soft font-tabular text-[10.5px]">
              {isVol1 ? "P. 18" : "P. 26"} · {t.brandName}
            </p>
          </div>
        </div>
      );
    }

    // Castle Stamp Page — Vol I: 6 castles (2x3) | Vol II: 4 castles (2x2)
    const firstCastle = page.castles[0];
    const lastCastle = page.castles[page.castles.length - 1];
    const pageRegionLabels = Array.from(
      new Set(page.castles.map((c) => REGION_NAMES[locale][c.regionId]))
    ).join("・");
    const isSixPerPage = volume === "100";

    return (
      <div
        className={`washi-surface border-washi relative flex min-h-[490px] flex-col justify-between rounded-2xl border p-3.5 sm:min-h-[520px] sm:p-4 ${
          side === "left"
            ? "lg:rounded-r-none"
            : side === "right"
              ? "lg:rounded-l-none"
              : ""
        } ${gutterClass}`}
      >
        {/* Running Page Header */}
        <div className="border-washi flex items-center justify-between gap-2 border-b pb-1.5">
          <span className={`truncate font-editorial text-xs font-bold ${accentText}`}>
            {pageRegionLabels}
          </span>
          <span className="text-ink-soft shrink-0 font-tabular text-[10.5px]">
            NO.{firstCastle?.code}–{lastCastle?.code}
          </span>
        </div>

        {/* Authentic Grid: 2x3 (6/page) for Top 100 | 2x2 (4/page) for Continued 100 */}
        <div
          className={`my-2 grid flex-1 grid-cols-2 ${
            isSixPerPage ? "grid-rows-3 gap-1.5" : "grid-rows-2 gap-2.5"
          }`}
        >
          {page.castles.map((castle) => {
            const rec = checkIns[castle.id];
            const isStamped = Boolean(rec);
            const name = getCastleName(castle, locale);
            const pref = getPrefectureName(castle.prefectureCode, locale);
            // Subtle deterministic hand-stamped tilt angle (-2.8deg .. +2.8deg)
            const tiltDeg = (((castle.id * 17) % 11) - 5) * 0.55;

            return (
              <div
                key={castle.id}
                className={`group relative flex min-w-0 flex-col justify-between rounded-xl border transition ${
                  isSixPerPage ? "p-2" : "p-3"
                } ${
                  isStamped
                    ? isVol1
                      ? "border-[var(--shuniku)]/45 bg-shuniku-tint/20"
                      : "border-[var(--aizome)]/45 bg-[var(--aizome)]/6"
                    : "border-washi border-dashed bg-washi-base/55 hover:border-[var(--washi-line-strong)]"
                }`}
              >
                {/* Slot Header: No. + Castle Name + Map Shortcut */}
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span
                        className={`font-tabular text-[10px] font-bold ${
                          isStamped ? accentText : "text-ink-soft"
                        }`}
                      >
                        {castle.code}
                      </span>
                      <span className="text-ink-soft truncate text-[9.5px]">
                        {pref}
                      </span>
                    </div>
                    <h3 className="text-ink truncate font-editorial text-xs font-bold sm:text-[13px]">
                      {name}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectOnMap(castle)}
                    title={t.cardMapBtn}
                    aria-label={`${name} — ${t.cardMapBtn}`}
                    className="text-ink-soft hover:bg-[var(--washi-tint)] hover:text-ink inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Center Stamp Impression Area (click directly to stamp/edit) */}
                <button
                  type="button"
                  onClick={() => onOpenCheckIn(castle)}
                  aria-label={`${name} — ${isStamped ? t.cardNoteBtn : t.passportTapToStamp}`}
                  className="my-1 flex flex-1 flex-col items-center justify-center rounded-lg transition hover:scale-[1.03]"
                >
                  {isStamped ? (
                    <div style={{ transform: `rotate(${tiltDeg}deg)` }}>
                      <CastleSeal
                        castle={castle}
                        stamped
                        stampPhotoUrl={rec.stampPhotoUrl}
                        stampedDate={rec.stampedAt}
                        size={isSixPerPage ? 68 : 96}
                      />
                    </div>
                  ) : (
                    <div
                      className={`border-washi-strong/70 text-ink-soft flex flex-col items-center justify-center rounded-xl border border-dashed transition ${
                        isVol1
                          ? "group-hover:border-[var(--shuniku)]/60 group-hover:text-shuniku"
                          : "group-hover:border-[var(--aizome)]/60 group-hover:text-aizome"
                      } ${
                        isSixPerPage ? "h-[60px] w-[60px]" : "h-[92px] w-[92px]"
                      }`}
                    >
                      <span className="font-editorial text-base opacity-40">印</span>
                      <span className="mt-0.5 text-[9.5px] font-medium opacity-75">
                        {t.passportTapToStamp}
                      </span>
                    </div>
                  )}
                </button>

                {/* Slot Footer: Visit Date, GPS/Photo cues, and Zoku-100 Roomy Note Line */}
                <div className="flex items-center justify-between gap-1 pt-0.5 font-tabular text-[10px]">
                  {isStamped ? (
                    <>
                      <span className={`truncate font-semibold ${accentText}`}>
                        {rec.stampedAt.replace(/-/g, ".")}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {rec.verifiedByGps && (
                          <CheckCircle2
                            className="h-3 w-3 text-[var(--tokiwa)]"
                            aria-label="GPS"
                          />
                        )}
                        {rec.photos.length > 0 && (
                          <span className="text-ink-soft inline-flex items-center gap-0.5 text-[9.5px]">
                            <Camera className="h-2.5 w-2.5" />
                            {rec.photos.length}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <span className="text-ink-soft/75 truncate text-[9.5px]">
                      NO.{castle.code}
                    </span>
                  )}
                </div>

                {/* Extra spacious note preview on Volume II (4 per page!) */}
                {!isSixPerPage && isStamped && rec.note && (
                  <p className="text-ink-muted mt-1 line-clamp-1 border-t border-[var(--washi-line)] pt-1 text-[10.5px]">
                    {rec.note}
                  </p>
                )}
              </div>
            );
          })}

          {/* Volume I Page 17 has NO.097–100 (4 slots); fill bottom row gracefully with Official Booklet Margin */}
          {isSixPerPage && page.isFinalCastlePage && (
            <div className="border-washi bg-washi-base/60 col-span-2 flex flex-col items-center justify-center rounded-xl border border-dashed p-3 text-center">
              <p className="text-ink font-editorial text-xs font-bold">
                {t.passportBonusMemoTitle}
              </p>
              <p className="text-ink-soft mt-1 max-w-xs text-[10.5px] leading-relaxed">
                {t.passportBonusMemoDesc}
              </p>
              <div className="text-ink-muted mt-2 flex items-center gap-3 font-tabular text-[10.5px]">
                <span>
                  {t.stampedShort} {volumeStats.stampedCount}/100
                </span>
                <span>·</span>
                <span>GPS {volumeStats.gpsCount}</span>
                <span>·</span>
                <span>
                  {t.stampbookModeStamp} {volumeStats.physicalStampCount}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Running Page Number Footer */}
        <div
          className={`border-washi text-ink-soft flex items-center border-t pt-2 font-tabular text-[10.5px] ${
            side === "left"
              ? "justify-between"
              : side === "right"
                ? "justify-between flex-row-reverse"
                : "justify-between"
          }`}
        >
          <span>P. {String(page.pageNum).padStart(2, "0")}</span>
          <span className="opacity-75">
            {isVol1 ? t.metric100 : t.metricZoku}
          </span>
        </div>
      </div>
    );
  };

  const canPrev = isDesktop ? activeSpreadIdx > 0 : activeMobileIdx > 0;
  const canNext = isDesktop
    ? activeSpreadIdx < totalSpreads - 1
    : activeMobileIdx < totalPages - 1;

  return (
    <div className="mt-3.5 space-y-2.5">
      {/* Volume Bookshelf Switcher (Book I: Top 100 6/page | Book II: Zoku 100 4/page) */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(
          [
            {
              id: "100" as const,
              title: t.passportVol1Title,
              sub: t.passportVol1Layout,
              count: castles.filter((c) => c.series === "100" && checkIns[c.id])
                .length,
              badge: "百",
              activeCls:
                "border-[var(--shuniku)] bg-shuniku-tint/55 shadow-xs",
              iconCls: "bg-shuniku text-[#FBF9F3]",
              countCls: "text-shuniku",
            },
            {
              id: "zoku100" as const,
              title: t.passportVol2Title,
              sub: t.passportVol2Layout,
              count: castles.filter(
                (c) => c.series === "zoku100" && checkIns[c.id]
              ).length,
              badge: "續",
              activeCls:
                "border-[var(--aizome)] bg-[var(--aizome)]/10 shadow-xs",
              iconCls: "bg-[#29425B] dark:bg-[#2F5376] text-[#FBF9F3]",
              countCls: "text-aizome",
            },
          ] as const
        ).map((vol) => {
          const active = volume === vol.id;
          return (
            <button
              key={vol.id}
              type="button"
              onClick={() => handleSwitchVolume(vol.id)}
              aria-pressed={active}
              className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                active
                  ? vol.activeCls
                  : "border-washi bg-washi-card hover:border-[var(--washi-line-strong)]"
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-editorial text-base font-bold ${vol.iconCls}`}
              >
                {vol.badge}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-ink truncate font-editorial text-sm font-bold">
                  {vol.title}
                </p>
                <p className="text-ink-muted mt-0.5 truncate text-[11px]">
                  {vol.sub}
                </p>
              </div>
              <div className="shrink-0 text-right font-tabular">
                <span className={`text-lg font-bold ${vol.countCls}`}>
                  {vol.count}
                </span>
                <span className="text-ink-soft text-[11px]">/100</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Physical Paper Edge Bookmark Tabs (Cover -> 8 Regions -> Certificate) */}
      <div className="scroll-fade-x flex items-center gap-1.5 overflow-x-auto pb-1 pr-6 no-scrollbar">
        <button
          type="button"
          onClick={() => goToPage(0)}
          className={`shrink-0 rounded-t-lg rounded-b-sm border px-3 py-1.5 text-xs font-semibold transition ${
            activeRegionsOnView.has("cover")
              ? isVol1
                ? "border-[var(--shuniku)] bg-shuniku text-[#FBF9F3]"
                : "border-[#29425B] dark:border-[#4B759E] bg-[#29425B] dark:bg-[#2F5376] text-[#FBF9F3]"
              : "border-washi bg-washi-card text-ink-muted hover:text-ink"
          }`}
        >
          {t.passportTabCover}
        </button>

        {volumeStats.regionBreakdown.map((reg) => {
          const active = activeRegionsOnView.has(reg.id);
          return (
            <button
              key={reg.id}
              type="button"
              onClick={() => goToPage(reg.startPageIdx)}
              className={`shrink-0 rounded-t-lg rounded-b-sm border px-2.5 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-[var(--sumi-ink)] bg-[var(--sumi-ink)] text-[var(--washi-card)] font-semibold"
                  : "border-washi bg-washi-card text-ink-muted hover:text-ink"
              }`}
            >
              <span>{reg.label}</span>
              {reg.stamped > 0 && (
                <span className="ml-1 font-tabular text-[10px] opacity-80">
                  {reg.stamped}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => goToPage(totalPages - 1)}
          className={`shrink-0 rounded-t-lg rounded-b-sm border px-3 py-1.5 text-xs font-semibold transition ${
            activeRegionsOnView.has("cert")
              ? isVol1
                ? "border-[var(--shuniku)] bg-shuniku text-[#FBF9F3]"
                : "border-[#29425B] dark:border-[#4B759E] bg-[#29425B] dark:bg-[#2F5376] text-[#FBF9F3]"
              : "border-washi bg-washi-card text-ink-muted hover:text-ink"
          }`}
        >
          {t.passportTabCert}
        </button>
      </div>

      {/* Open Booklet Frame (Desktop 2-Page Spread | Mobile Touch-Swipe Single Page) */}
      <div
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (touch) {
            touchStartRef.current = { x: touch.clientX, y: touch.clientY };
          }
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          touchStartRef.current = null;
          const touch = e.changedTouches[0];
          if (!start || !touch) return;
          const dx = touch.clientX - start.x;
          const dy = touch.clientY - start.y;
          if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            if (dx < 0) stepPage(1);
            else stepPage(-1);
          }
        }}
        className={`rounded-3xl border p-2 shadow-[0_14px_40px_rgba(0,0,0,0.12)] sm:p-2.5 ${
          isVol1
            ? "border-[#7E281E]/35 bg-[#7E281E]/10 dark:border-[#E05645]/25 dark:bg-[#231917]"
            : "border-[#233B54]/35 bg-[#233B54]/10 dark:border-[#7AA2C7]/25 dark:bg-[#161E27]"
        }`}
      >
        <div
          key={`${volume}-${turnNonce}`}
          className={
            turnDir === "next" ? "animate-page-next" : "animate-page-prev"
          }
        >
          {isDesktop ? (
            <div className="relative grid grid-cols-2">
              {renderPage(pages[activeSpreadIdx * 2], "left")}
              {pages[activeSpreadIdx * 2 + 1] &&
                renderPage(pages[activeSpreadIdx * 2 + 1], "right")}
              {/* Center Book Spine Crease Hairline */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-black/15 dark:bg-black/45"
              />
            </div>
          ) : (
            renderPage(pages[activeMobileIdx], "single")
          )}
        </div>
      </div>

      {/* Bottom Page-Turn Bar */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => stepPage(-1)}
          className="border-washi-strong bg-washi-card text-ink hover:border-[var(--shuniku)]/60 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold shadow-2xs transition disabled:opacity-35"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>{t.passportPrevPage}</span>
        </button>

        <div className="text-center">
          <p className="text-ink font-tabular text-xs font-semibold">
            {isDesktop
              ? `${activeSpreadIdx + 1} / ${totalSpreads}`
              : `${activeMobileIdx + 1} / ${totalPages}`}
          </p>
          <p className="text-ink-soft hidden text-[10.5px] sm:block">
            {t.passportSwipeHint}
          </p>
        </div>

        <button
          type="button"
          disabled={!canNext}
          onClick={() => stepPage(1)}
          className="border-washi-strong bg-washi-card text-ink hover:border-[var(--shuniku)]/60 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold shadow-2xs transition disabled:opacity-35"
        >
          <span>{t.passportNextPage}</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

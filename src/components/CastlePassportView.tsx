"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  CheckCircle2,
  Camera,
  Download,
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

interface ActiveFlip {
  id: number;
  fromIdx: number;
  toIdx: number;
  dir: "next" | "prev";
  mode: "desktop" | "mobile";
}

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
  const [pageIdx, setPageIdx] = useState(0);
  const [flip, setFlip] = useState<ActiveFlip | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const [exporting, setExporting] = useState(false);

  const flipIdRef = useRef(0);
  const flipTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => {
      setIsDesktop(mq.matches);
      setFlip(null);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
    };
  }, []);

  // Physical booklet cadence: Top 100 = 6 per page (2x3), Continued 100 = 4 per page (2x2)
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

  const activeSpreadIdx = Math.min(
    totalSpreads - 1,
    Math.floor(pageIdx / 2)
  );
  const activeMobileIdx = Math.min(totalPages - 1, pageIdx);

  const goToPage = useCallback(
    (targetPageIdx: number) => {
      const clamped = Math.max(0, Math.min(totalPages - 1, targetPageIdx));
      const target = isDesktop ? Math.floor(clamped / 2) * 2 : clamped;
      const current = isDesktop ? activeSpreadIdx * 2 : activeMobileIdx;
      if (target === current) return;

      if (flipTimerRef.current) {
        window.clearTimeout(flipTimerRef.current);
        flipTimerRef.current = null;
      }

      const dir: "next" | "prev" = target > current ? "next" : "prev";
      const mode: "desktop" | "mobile" = isDesktop ? "desktop" : "mobile";
      const nextId = ++flipIdRef.current;

      setPageIdx(target);
      setFlip({ id: nextId, fromIdx: current, toIdx: target, dir, mode });

      const duration = mode === "desktop" ? 590 : 470;
      flipTimerRef.current = window.setTimeout(() => {
        setFlip((curr) => (curr && curr.id === nextId ? null : curr));
        flipTimerRef.current = null;
      }, duration);
    },
    [totalPages, isDesktop, activeSpreadIdx, activeMobileIdx]
  );

  const stepPage = useCallback(
    (delta: -1 | 1) => {
      const step = isDesktop ? 2 : 1;
      const base = isDesktop ? activeSpreadIdx * 2 : activeMobileIdx;
      const next = base + delta * step;
      if (next < 0 || next >= totalPages) return;
      goToPage(next);
    },
    [isDesktop, activeSpreadIdx, activeMobileIdx, totalPages, goToPage]
  );

  const handleSwitchVolume = (nextVol: PassportVolume) => {
    if (nextVol === volume) return;
    if (flipTimerRef.current) {
      window.clearTimeout(flipTimerRef.current);
      flipTimerRef.current = null;
    }
    setFlip(null);
    setVolume(nextVol);
    setPageIdx(0);
  };

  // Keyboard arrow flipping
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

  const stamped100Count = useMemo(
    () => castles.filter((c) => c.series === "100" && checkIns[c.id]).length,
    [castles, checkIns]
  );
  const stampedZokuCount = useMemo(
    () => castles.filter((c) => c.series === "zoku100" && checkIns[c.id]).length,
    [castles, checkIns]
  );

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
      physicalStampCount,
      gpsCount,
      regionBreakdown,
    };
  }, [volumeCastles, checkIns, perPage, locale]);

  const rankInfo = useMemo(
    () => getRankInfo(volumeStats.stampedCount, t.passportCertRanks),
    [volumeStats.stampedCount, t.passportCertRanks]
  );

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
  const accentRule = isVol1
    ? "border-[#7E281E]/25 dark:border-[#E05645]/30"
    : "border-[#233B54]/25 dark:border-[#7AA2C7]/30";
  const accentCorner = isVol1
    ? "border-[#8B3328]/35 dark:border-[#E05645]/40 group-hover:border-[var(--shuniku)]"
    : "border-[#29425B]/35 dark:border-[#7AA2C7]/40 group-hover:border-[var(--aizome)]";
  const accentSolidBtn = isVol1
    ? "bg-[#7E281E] hover:bg-[#6A1F16] dark:bg-[#B93728] dark:hover:bg-[#C84434] text-[#FAF5EA]"
    : "bg-[#223950] hover:bg-[#192B3E] dark:bg-[#2F5376] dark:hover:bg-[#3A648C] text-[#F3F6FA]";

  const holderName = user?.name || t.shareCardDefaultHandle;
  const isVerticalScript =
    locale === "zh-TW" || locale === "zh-CN" || locale === "ja";

  const daisenText = useMemo(() => {
    if (locale === "ja") {
      return isVol1 ? "日本百名城 登城帖" : "続日本百名城 登城帖";
    }
    if (locale === "zh-CN") {
      return isVol1 ? "日本百名城 登城帖" : "续日本百名城 登城帖";
    }
    if (locale === "zh-TW") {
      return isVol1 ? "日本百名城 登城帖" : "續日本百名城 登城帖";
    }
    return isVol1 ? t.passportVol1Title : t.passportVol2Title;
  }, [locale, isVol1, t.passportVol1Title, t.passportVol2Title]);

  // Dynamic book fore-edge page stack thickness (shifts from right to left as you read!)
  const progressRatio = isDesktop
    ? activeSpreadIdx / Math.max(1, totalSpreads - 1)
    : activeMobileIdx / Math.max(1, totalPages - 1);
  const leftStackPx = Math.round(3 + progressRatio * 7);
  const rightStackPx = Math.round(10 - progressRatio * 7);

  // Folio caption (e.g. "P. 01–02 / 18" or "封面・扉頁")
  const folioLabel = useMemo(() => {
    if (isDesktop) {
      const leftPg = pages[activeSpreadIdx * 2];
      const rightPg = pages[activeSpreadIdx * 2 + 1];
      if (leftPg?.kind === "cover") return t.passportTabCover;
      if (leftPg?.kind === "castles" && rightPg?.kind === "castles") {
        return `P. ${String(leftPg.pageNum).padStart(2, "0")}–${String(rightPg.pageNum).padStart(2, "0")} / ${isVol1 ? 18 : 26}`;
      }
      if (leftPg?.kind === "castles" && rightPg?.kind === "cert") {
        return `P. ${String(leftPg.pageNum).padStart(2, "0")} · ${t.passportTabCert}`;
      }
      return `${activeSpreadIdx + 1} / ${totalSpreads}`;
    }
    const pg = pages[activeMobileIdx];
    if (pg?.kind === "cover") return t.passportTabCover;
    if (pg?.kind === "holder") return t.passportHolderTitle;
    if (pg?.kind === "cert") return t.passportTabCert;
    if (pg?.kind === "castles") {
      return `P. ${String(pg.pageNum).padStart(2, "0")} / ${isVol1 ? 18 : 26}`;
    }
    return `${activeMobileIdx + 1} / ${totalPages}`;
  }, [isDesktop, pages, activeSpreadIdx, activeMobileIdx, totalSpreads, totalPages, isVol1, t]);

  // Export 1080x1350 Collectible Record Card PNG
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
              accent: "#E05645",
              accentSoft: "rgba(224, 86, 69, 0.18)",
              gold: "#D8B878",
              ink: "#F4EFE4",
              muted: "#AFA697",
              line: "#3A332D",
              emptyFill: "#1C1815",
            }
          : {
              bg: "#F8F2E4",
              accent: "#A82E22",
              accentSoft: "#F5E4E0",
              gold: "#9C7A3C",
              ink: "#1E1B17",
              muted: "#5E564B",
              line: "#D7CEBC",
              emptyFill: "#F2EBDC",
            }
        : isDark
          ? {
              bg: "#11161C",
              accent: "#6EA6D8",
              accentSoft: "rgba(110, 166, 216, 0.18)",
              gold: "#B8CCE0",
              ink: "#F0F4F8",
              muted: "#9FB0C2",
              line: "#2A3644",
              emptyFill: "#161E27",
            }
          : {
              bg: "#F3F5F7",
              accent: "#223950",
              accentSoft: "#E2EAF2",
              gold: "#55718D",
              ink: "#17202A",
              muted: "#506070",
              line: "#CFD9E3",
              emptyFill: "#EAEFF4",
            };

      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      // Traditional Japanese Komochikei (thick outer + thin inner rule)
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 3;
      ctx.strokeRect(44, 44, W - 88, H - 88);
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(54, 54, W - 108, H - 108);

      ctx.fillStyle = pal.gold;
      ctx.font = "600 17px monospace";
      ctx.fillText(
        isVol1
          ? "JAPAN CASTLE PASSPORT · VOL. I (001–100)"
          : "JAPAN CASTLE PASSPORT · VOL. II (101–200)",
        88,
        106
      );
      ctx.textAlign = "right";
      ctx.fillText(
        new Date(Date.now() + 9 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10)
          .replace(/-/g, "."),
        W - 88,
        106
      );
      ctx.textAlign = "left";

      ctx.fillStyle = pal.ink;
      ctx.font = locale === "en" ? "700 42px serif" : "700 52px serif";
      ctx.fillText(
        isVol1 ? t.passportVol1Title : t.passportVol2Title,
        88,
        178,
        W - 340
      );

      ctx.fillStyle = pal.muted;
      ctx.font = "500 22px sans-serif";
      ctx.fillText(
        `${t.passportHolderLabel}：${holderName.slice(0, 24)}   ·   ${rankInfo.rankTitle}`,
        88,
        226,
        W - 340
      );

      // Square Hanko Stamp
      ctx.save();
      ctx.translate(W - 154, 176);
      ctx.rotate(-0.06);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(-52, -52, 104, 104);
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-45, -45, 90, 90);
      ctx.fillStyle = pal.accentSoft;
      ctx.fillRect(-45, -45, 90, 90);
      ctx.fillStyle = pal.accent;
      ctx.textAlign = "center";
      ctx.font = "700 38px monospace";
      ctx.fillText(String(volumeStats.stampedCount), 0, 4);
      ctx.font = "600 16px monospace";
      ctx.fillText("/ 100", 0, 30);
      ctx.restore();
      ctx.textAlign = "left";

      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(88, 266);
      ctx.lineTo(W - 88, 266);
      ctx.stroke();

      // 10 x 10 Printed Stamp Matrix
      const gridX = 88;
      const gridY = 298;
      const cols = 10;
      const gap = 8;
      const cellSize = Math.floor((W - 176 - gap * (cols - 1)) / cols);

      volumeCastles.forEach((castle, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = gridX + col * (cellSize + gap);
        const cy = gridY + row * (cellSize + gap);
        const stamped = Boolean(checkIns[castle.id]);

        ctx.fillStyle = stamped ? pal.accentSoft : pal.emptyFill;
        ctx.fillRect(cx, cy, cellSize, cellSize);
        ctx.strokeStyle = stamped ? pal.accent : pal.line;
        ctx.lineWidth = stamped ? 1.8 : 0.9;
        ctx.strokeRect(cx, cy, cellSize, cellSize);

        if (stamped) {
          ctx.beginPath();
          ctx.arc(
            cx + cellSize / 2,
            cy + cellSize / 2,
            cellSize * 0.34,
            0,
            Math.PI * 2
          );
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        ctx.textAlign = "center";
        ctx.fillStyle = stamped ? pal.accent : pal.muted;
        ctx.font = stamped ? "700 15px monospace" : "500 13px monospace";
        ctx.fillText(castle.code, cx + cellSize / 2, cy + cellSize / 2 + 5);
      });
      ctx.textAlign = "left";

      const footerY = gridY + 10 * (cellSize + gap) + 34;
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(88, footerY);
      ctx.lineTo(W - 88, footerY);
      ctx.stroke();

      ctx.fillStyle = pal.muted;
      ctx.font = "500 19px sans-serif";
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
      ctx.font = "700 20px serif";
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

  // Render a single physical book page (used for static underlay AND 3D turning leaf!)
  const renderPage = (
    page: LogicalPage,
    side: "left" | "right" | "single",
    isAnimatingLeaf = false
  ) => {
    const gutterClass =
      side === "left"
        ? "passport-gutter-left"
        : side === "right"
          ? "passport-gutter-right"
          : "";

    const baseHeightClass = "min-h-[500px] lg:h-[512px] lg:min-h-0";

    // =========================================================================
    // COVER PAGE — Clothbound Linen Hardcover with Pasted Washi 題簽 (Daisen)
    // =========================================================================
    if (page.kind === "cover") {
      const clothCls = isVol1 ? "passport-cloth-vol1" : "passport-cloth-vol2";
      const foilColor = isVol1 ? "text-[#E2C284]" : "text-[#C4D7EA]";
      const foilLine = isVol1
        ? "border-[#D6B472]/40"
        : "border-[#B4CBE0]/35";
      const daisenRule = isVol1
        ? "border-[#8A2B20]/55 text-[#221B15]"
        : "border-[#213B56]/55 text-[#17222D]";

      return (
        <div
          className={`relative flex ${baseHeightClass} flex-col justify-between overflow-hidden px-7 py-7 sm:px-9 sm:py-8 ${clothCls} passport-cover-hinge`}
        >
          {/* Blind-debossed inner foil border */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-4 border ${foilLine}`}
          />

          {/* Top Volume Mark */}
          <div className="relative z-10 flex items-center justify-between pl-4">
            <span
              className={`font-tabular text-[10px] tracking-[0.26em] uppercase opacity-80 ${foilColor}`}
            >
              {isVol1 ? "VOL. I · 001–100" : "VOL. II · 101–200"}
            </span>
            <span
              className={`font-tabular text-[11px] tracking-widest opacity-85 ${foilColor}`}
            >
              {String(volumeStats.stampedCount).padStart(2, "0")} / 100
            </span>
          </div>

          {/* Center-Left Authentic Pasted Washi Title Slip (題簽) */}
          <div className="relative z-10 my-auto flex items-center justify-between gap-6 pl-4 pr-2">
            {isVerticalScript ? (
              <div className="passport-paper relative flex items-center justify-center px-3.5 py-5 shadow-[0_6px_20px_rgba(0,0,0,0.34)]">
                <div
                  className={`border px-2.5 py-4 ${daisenRule}`}
                >
                  <h2 className="passport-daisen-vertical font-editorial text-xl font-bold tracking-[0.24em] sm:text-[22px]">
                    {daisenText}
                  </h2>
                </div>
              </div>
            ) : (
              <div className="passport-paper relative max-w-[260px] px-4 py-4 shadow-[0_6px_20px_rgba(0,0,0,0.34)]">
                <div className={`border px-3.5 py-3 ${daisenRule}`}>
                  <p className="font-tabular text-[9px] tracking-[0.22em] uppercase opacity-65">
                    {isVol1 ? "FIRST VOLUME" : "SECOND VOLUME"}
                  </p>
                  <h2 className="mt-1 font-editorial text-lg font-bold leading-snug">
                    {daisenText}
                  </h2>
                </div>
              </div>
            )}

            {/* Quiet Foil Stamp Mark on Right */}
            <div className="flex flex-col items-end text-right">
              <div
                className={`flex h-14 w-14 items-center justify-center border ${foilLine}`}
              >
                <span
                  className={`font-editorial text-lg font-bold tracking-widest ${foilColor}`}
                >
                  {isVol1 ? "百城" : "續百"}
                </span>
              </div>
              <p className={`mt-4 text-[10px] tracking-[0.18em] opacity-70 ${foilColor}`}>
                {t.passportHolderLabel}
              </p>
              <p className="mt-0.5 max-w-[140px] truncate font-editorial text-sm font-medium text-[#FAF3E4]">
                {holderName}
              </p>
            </div>
          </div>

          {/* Bottom Imprint & Subtle Open Action */}
          <div className="relative z-10 flex items-center justify-between pl-4">
            <span
              className={`font-editorial text-[11px] tracking-[0.24em] opacity-75 ${foilColor}`}
            >
              {t.brandName}
            </span>
            {!isAnimatingLeaf && (
              <button
                type="button"
                onClick={() => goToPage(2)}
                className={`inline-flex items-center gap-1 border-b border-current/40 pb-0.5 font-editorial text-xs tracking-wider transition hover:border-current ${foilColor}`}
              >
                <span>{t.passportOpenBookBtn}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      );
    }

    // =========================================================================
    // HOLDER FRONTISPIECE (扉頁) — Japanese Book Colophon & Dotted Regional Index
    // =========================================================================
    if (page.kind === "holder") {
      return (
        <div
          className={`passport-paper relative flex ${baseHeightClass} flex-col justify-between px-6 py-6 sm:px-8 sm:py-7 ${gutterClass}`}
        >
          {/* Running Header */}
          <div className="border-washi flex items-baseline justify-between border-b pb-2">
            <span className={`font-editorial text-xs font-bold tracking-[0.16em] ${accentText}`}>
              {t.passportHolderTitle}
            </span>
            <span className="text-ink-soft font-tabular text-[10px] tracking-widest">
              {isVol1 ? "NO.001–100" : "NO.101–200"}
            </span>
          </div>

          {/* Identity Colophon Block */}
          <div className="my-auto space-y-5 py-3">
            <div className={`border-y py-3.5 ${accentRule}`}>
              <div className="flex items-center gap-3.5">
                {user?.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.picture}
                    alt={holderName}
                    className="border-washi-strong h-12 w-12 shrink-0 border object-cover"
                  />
                ) : (
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center border font-editorial text-lg font-bold ${accentRule} ${accentText}`}
                  >
                    {holderName.slice(0, 1)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="text-ink-soft text-[10px] tracking-[0.16em]">
                    {t.passportHolderLabel}
                  </p>
                  <p className="text-ink truncate font-editorial text-lg font-bold">
                    {holderName}
                  </p>
                  <p className="text-ink-muted mt-0.5 font-tabular text-[10.5px]">
                    {t.passportIssuedLabel}：
                    {volumeStats.firstDate
                      ? volumeStats.firstDate.replace(/-/g, ".")
                      : t.passportNotIssued}
                  </p>
                </div>

                {/* Printed Stamp Rank Frame */}
                <div
                  className={`shrink-0 border px-2 py-1 text-center ${accentRule}`}
                  style={{ transform: "rotate(-2deg)" }}
                >
                  <span className={`font-editorial text-[11px] font-bold ${accentText}`}>
                    {rankInfo.rankTitle}
                  </span>
                </div>
              </div>
            </div>

            {/* Thin Editorial Progress Rule */}
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-ink-muted text-[11px] tracking-wider">
                  {t.passportProgressLabel}
                </span>
                <span className={`font-tabular text-base font-bold ${accentText}`}>
                  {volumeStats.stampedCount}
                  <span className="text-ink-soft ml-1 text-[11px] font-normal">
                    / 100
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-[3px] w-full bg-[var(--washi-line)]">
                <div
                  className={`h-full transition-all duration-500 ${
                    isVol1 ? "bg-shuniku" : "bg-[#29425B] dark:bg-[#7AA2C7]"
                  }`}
                  style={{
                    width: `${volumeStats.stampedCount}%`,
                  }}
                />
              </div>
            </div>

            {/* Printed Table of Contents (8-Region Dotted Leaders) */}
            <div>
              <p className="text-ink-soft mb-2 text-[10.5px] tracking-[0.18em]">
                {t.passportRegionBreakdown}
              </p>
              <div className="grid grid-cols-2 gap-x-5 gap-y-1.5">
                {volumeStats.regionBreakdown.map((reg) => {
                  const full = reg.total > 0 && reg.stamped === reg.total;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      disabled={isAnimatingLeaf}
                      onClick={() => goToPage(reg.startPageIdx)}
                      className="group flex items-baseline gap-1.5 py-1 text-left text-xs transition hover:text-[var(--shuniku)]"
                    >
                      <span className="text-ink group-hover:text-shuniku shrink-0 font-editorial font-medium transition">
                        {reg.label}
                      </span>
                      <span
                        aria-hidden="true"
                        className="border-washi-strong/60 flex-1 border-b border-dotted"
                      />
                      <span
                        className={`shrink-0 font-tabular text-[11px] ${
                          full
                            ? "font-bold text-[var(--tokiwa)]"
                            : reg.stamped > 0
                              ? `font-semibold ${accentText}`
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

          {/* Running Footer */}
          <div className="border-washi text-ink-soft flex items-center justify-between border-t pt-2 font-tabular text-[10px]">
            <span>{isVol1 ? t.passportVol1Layout : t.passportVol2Layout}</span>
            <span>i</span>
          </div>
        </div>
      );
    }

    // =========================================================================
    // CERTIFICATION PAGE (巻末 登城認定書) — Traditional Komochikei Border
    // =========================================================================
    if (page.kind === "cert") {
      return (
        <div
          className={`passport-paper relative flex ${baseHeightClass} flex-col justify-between px-7 py-6 sm:px-9 sm:py-7 ${gutterClass}`}
        >
          {/* Komochikei (thick outer + thin inner traditional Japanese print frame) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-4 border-2 ${accentRule}`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-[21px] border ${accentRule}`}
          />

          <div className="relative z-10 pt-3 text-center">
            <p className="text-ink-soft font-tabular text-[9.5px] tracking-[0.28em] uppercase">
              CERTIFICATE OF CONQUEST
            </p>
            <h2 className="text-ink mt-1.5 font-editorial text-2xl font-bold tracking-[0.22em]">
              {t.passportCertTitle}
            </h2>
            <p className="text-ink-muted mt-1 text-[11px] tracking-wider">
              {t.passportCertSubtitle}
            </p>
          </div>

          {/* Center Hanko Rank Seal & Milestone Ink Stamps */}
          <div className="relative z-10 my-auto flex flex-col items-center py-2">
            <div
              className={`passport-seal-ink flex h-24 w-24 flex-col items-center justify-center border-2 text-center ${
                volumeStats.stampedCount > 0
                  ? isVol1
                    ? "border-[var(--shuniku)] text-shuniku"
                    : "border-[var(--aizome)] text-aizome"
                  : "border-washi-strong text-ink-soft"
              }`}
              style={{ transform: "rotate(-3.5deg)" }}
            >
              <div className="border-current/40 flex h-[86px] w-[86px] flex-col items-center justify-center border">
                <span className="font-editorial text-xs font-bold leading-tight">
                  {rankInfo.rankTitle}
                </span>
                <span className="mt-1 font-tabular text-sm font-bold">
                  {volumeStats.stampedCount}/100
                </span>
              </div>
            </div>

            <p className="text-ink mt-3.5 font-editorial text-base font-bold tracking-wider">
              {holderName}
            </p>
            <p className="text-ink-muted mt-0.5 text-[11px]">
              {rankInfo.nextRankTitle
                ? t.passportCertNextGoal(rankInfo.remaining, rankInfo.nextRankTitle)
                : t.passportCertComplete}
            </p>

            {/* 4 Official Milestone Stamps */}
            <div className="mt-4 grid w-full max-w-[330px] grid-cols-4 border border-[var(--washi-line)]">
              {([10, 30, 50, 100] as const).map((goal, idx) => {
                const unlocked = volumeStats.stampedCount >= goal;
                return (
                  <div
                    key={goal}
                    className={`border-r border-[var(--washi-line)] px-1.5 py-2 text-center last:border-r-0 ${
                      unlocked
                        ? isVol1
                          ? "bg-shuniku-tint/50 text-shuniku"
                          : "bg-[var(--aizome)]/10 text-aizome"
                        : "text-ink-soft"
                    }`}
                  >
                    <p className="font-tabular text-xs font-bold">{goal}</p>
                    <p className="mt-0.5 truncate text-[9.5px]">
                      {t.passportCertRanks[idx + 1]}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stationery Export Action */}
          <div className="relative z-10 flex flex-col items-center gap-1.5 pb-1">
            {!isAnimatingLeaf && (
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportPassportCard}
                className={`inline-flex min-h-[36px] items-center gap-1.5 px-4 py-1.5 text-xs font-medium tracking-wider transition disabled:opacity-55 ${accentSolidBtn}`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exporting ? t.exportingCardBtn : t.passportExportBtn}</span>
              </button>
            )}
            <p className="text-ink-soft font-tabular text-[10px]">
              P. {isVol1 ? "18" : "26"} · {t.brandName}
            </p>
          </div>
        </div>
      );
    }

    // =========================================================================
    // CASTLE STAMP PAGE — Printed Hairline Editorial Grid Directly on Paper
    // Vol I: 6 per page (2x3) | Vol II: 4 per page (2x2)
    // =========================================================================
    const firstCastle = page.castles[0];
    const lastCastle = page.castles[page.castles.length - 1];
    const pageRegionLabels = Array.from(
      new Set(page.castles.map((c) => REGION_NAMES[locale][c.regionId]))
    ).join("・");
    const isSixPerPage = volume === "100";

    return (
      <div
        className={`passport-paper relative flex ${baseHeightClass} flex-col justify-between px-4 py-3.5 sm:px-5 sm:py-4 ${gutterClass}`}
      >
        {/* Running Page Header */}
        <div className="border-washi flex items-baseline justify-between gap-2 border-b pb-1.5">
          <span className={`truncate font-editorial text-[11.5px] font-bold tracking-wider ${accentText}`}>
            {pageRegionLabels}
          </span>
          <span className="text-ink-soft shrink-0 font-tabular text-[10px] tracking-wider">
            NO.{firstCastle?.code}–{lastCastle?.code}
          </span>
        </div>

        {/* Printed Book Table Grid — Zero Rounded SaaS Cards! */}
        <div
          className={`my-2 grid flex-1 grid-cols-2 border border-[var(--washi-line-strong)]/80 ${
            isSixPerPage ? "grid-rows-3" : "grid-rows-2"
          }`}
        >
          {page.castles.map((castle, idx) => {
            const rec = checkIns[castle.id];
            const isStamped = Boolean(rec);
            const name = getCastleName(castle, locale);
            const pref = getPrefectureName(castle.prefectureCode, locale);
            const tiltDeg = (((castle.id * 17) % 11) - 5) * 0.55;

            const isLeftCol = idx % 2 === 0;
            const totalRows = isSixPerPage ? 3 : 2;
            const rowIdx = Math.floor(idx / 2);
            const hasBottomBorder =
              rowIdx < totalRows - 1 ||
              (isSixPerPage && page.isFinalCastlePage && rowIdx === 1);

            return (
              <div
                key={castle.id}
                className={`group relative flex min-w-0 flex-col justify-between transition-colors hover:bg-[var(--washi-tint)]/35 ${
                  isSixPerPage ? "px-2.5 py-2" : "px-3.5 py-2.5"
                } ${isLeftCol ? "border-r border-[var(--washi-line-strong)]/70" : ""} ${
                  hasBottomBorder ? "border-b border-[var(--washi-line-strong)]/70" : ""
                }`}
              >
                {/* Top Editorial Cell Line */}
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`font-tabular text-[10px] font-bold tracking-tight ${
                          isStamped ? accentText : "text-ink-soft"
                        }`}
                      >
                        {castle.code}
                      </span>
                      <span className="text-ink-soft truncate text-[9.5px]">
                        {pref}
                      </span>
                    </div>
                    <h3 className="text-ink truncate font-editorial text-[12.5px] font-bold leading-snug sm:text-[13px]">
                      {name}
                    </h3>
                  </div>

                  {!isAnimatingLeaf && (
                    <button
                      type="button"
                      onClick={() => onSelectOnMap(castle)}
                      title={t.cardMapBtn}
                      aria-label={`${name} — ${t.cardMapBtn}`}
                      className="text-ink-soft/60 hover:text-ink -mr-1 -mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center transition group-hover:text-ink-muted"
                    >
                      <MapPin className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Center Stamp Impression Area — Registration Crop Marks (トンボ), NOT SaaS Upload Box */}
                <button
                  type="button"
                  disabled={isAnimatingLeaf}
                  onClick={() => onOpenCheckIn(castle)}
                  aria-label={`${name} — ${isStamped ? t.cardNoteBtn : t.passportTapToStamp}`}
                  className="my-0.5 flex flex-1 items-center justify-center"
                >
                  {isStamped ? (
                    <div
                      className="passport-seal-ink transition-transform duration-200 group-hover:scale-[1.04]"
                      style={{ transform: `rotate(${tiltDeg}deg)` }}
                    >
                      <CastleSeal
                        castle={castle}
                        stamped
                        stampPhotoUrl={rec.stampPhotoUrl}
                        stampedDate={rec.stampedAt}
                        size={isSixPerPage ? 66 : 96}
                      />
                    </div>
                  ) : (
                    <div
                      className={`relative flex items-center justify-center ${
                        isSixPerPage ? "h-[58px] w-[58px]" : "h-[86px] w-[86px]"
                      }`}
                    >
                      {/* Four delicate Japanese print crop brackets (トンボ) */}
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-0 h-2.5 w-2.5 border-l border-t transition-colors ${accentCorner}`}
                      />
                      <span
                        aria-hidden="true"
                        className={`absolute right-0 top-0 h-2.5 w-2.5 border-r border-t transition-colors ${accentCorner}`}
                      />
                      <span
                        aria-hidden="true"
                        className={`absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l transition-colors ${accentCorner}`}
                      />
                      <span
                        aria-hidden="true"
                        className={`absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r transition-colors ${accentCorner}`}
                      />
                      {/* Faint watermark registration ring */}
                      <span className="border-[var(--washi-line-strong)]/45 text-[var(--sumi-soft)]/35 group-hover:border-[var(--sumi-muted)]/55 group-hover:text-[var(--sumi-muted)]/75 flex h-[74%] w-[74%] items-center justify-center rounded-full border font-editorial text-sm transition-colors">
                        印
                      </span>
                    </div>
                  )}
                </button>

                {/* Bottom Printed Folio / Stamped Date */}
                <div className="flex items-center justify-between gap-1 font-tabular text-[9.5px]">
                  {isStamped ? (
                    <>
                      <span className={`truncate font-semibold ${accentText}`}>
                        {rec.stampedAt.replace(/-/g, ".")}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {rec.verifiedByGps && (
                          <CheckCircle2
                            className="h-2.5 w-2.5 text-[var(--tokiwa)]"
                            aria-label="GPS"
                          />
                        )}
                        {rec.photos.length > 0 && (
                          <span className="text-ink-soft inline-flex items-center gap-0.5 text-[9px]">
                            <Camera className="h-2.5 w-2.5" />
                            {rec.photos.length}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <span className="text-ink-soft/60 tracking-wider">
                      NO.{castle.code}
                    </span>
                  )}
                </div>

                {/* Vol II (4/page) Ruled Fountain-Pen Memo Line */}
                {!isSixPerPage && (
                  <p className="border-washi text-ink-muted mt-1 min-h-[16px] truncate border-t border-dotted pt-1 font-editorial text-[10px]">
                    {isStamped && rec.note ? rec.note : "\u00A0"}
                  </p>
                )}
              </div>
            );
          })}

          {/* Volume I Page 17 Bottom Row: Ruled Notebook Endpaper Memo Lines */}
          {isSixPerPage && page.isFinalCastlePage && (
            <div className="col-span-2 flex flex-col justify-between px-4 py-2.5">
              <div className="flex items-baseline justify-between">
                <span className="text-ink-muted font-editorial text-[11px] font-bold tracking-widest">
                  {t.passportBonusMemoTitle}
                </span>
                <span className="text-ink-soft font-tabular text-[10px]">
                  {t.stampedShort} {volumeStats.stampedCount}/100 · GPS{" "}
                  {volumeStats.gpsCount}
                </span>
              </div>
              <div className="my-auto space-y-3 py-1">
                <div className="border-washi border-b border-dotted" />
                <div className="border-washi border-b border-dotted" />
                <div className="border-washi border-b border-dotted" />
              </div>
              <p className="text-ink-soft text-right font-tabular text-[9.5px]">
                {t.passportBonusMemoDesc}
              </p>
            </div>
          )}
        </div>

        {/* Running Page Number Footer (inboard of corner page-curl curl area) */}
        <div
          className={`border-washi text-ink-soft flex items-center border-t pt-1.5 font-tabular text-[10px] ${
            side === "right"
              ? "flex-row-reverse justify-between pr-5"
              : side === "left"
                ? "justify-between pl-5"
                : "justify-between px-4"
          }`}
        >
          <span>P. {String(page.pageNum).padStart(2, "0")}</span>
          <span className="opacity-70">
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

  // Determine Desktop static underlay vs 3D turning leaf pages
  const desktopLeftUnderlay = useMemo(() => {
    if (flip && flip.mode === "desktop") {
      return flip.dir === "next" ? pages[flip.fromIdx] : pages[flip.toIdx];
    }
    return pages[activeSpreadIdx * 2];
  }, [flip, pages, activeSpreadIdx]);

  const desktopRightUnderlay = useMemo(() => {
    if (flip && flip.mode === "desktop") {
      return flip.dir === "next"
        ? pages[flip.toIdx + 1]
        : pages[flip.fromIdx + 1];
    }
    return pages[activeSpreadIdx * 2 + 1];
  }, [flip, pages, activeSpreadIdx]);

  return (
    <div className="mt-3 space-y-0">
      {/* Minimal Tactile Clothbound Volume Shelf (Zero SaaS Bento Clutter) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: "100" as const,
                spine: "bg-[#6E231C]",
                label: t.passportVol1Title,
                sub: "NO.001–100 · 6/頁",
                subEn: "001–100 · 6/p",
                count: stamped100Count,
                activeBorder: "border-[#7E281E] dark:border-[#E05645]",
                countText: "text-shuniku",
              },
              {
                id: "zoku100" as const,
                spine: "bg-[#1F354D]",
                label: t.passportVol2Title,
                sub: "NO.101–200 · 4/頁",
                subEn: "101–200 · 4/p",
                count: stampedZokuCount,
                activeBorder: "border-[#233B54] dark:border-[#7AA2C7]",
                countText: "text-aizome",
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
                className={`group flex items-center gap-2.5 rounded-[4px] border bg-washi-card px-3 py-1.5 text-left transition ${
                  active
                    ? `${vol.activeBorder} shadow-2xs`
                    : "border-washi opacity-75 hover:opacity-100"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-6 w-1.5 shrink-0 rounded-[1px] ${vol.spine}`}
                />
                <div className="min-w-0">
                  <p className="text-ink font-editorial text-xs font-bold leading-tight sm:text-[13px]">
                    {vol.label}
                  </p>
                  <p className="text-ink-soft font-tabular text-[10px]">
                    {locale === "en" ? vol.subEn : vol.sub}
                  </p>
                </div>
                <span className={`ml-1 font-tabular text-xs font-bold ${vol.countText}`}>
                  {vol.count}
                  <span className="text-ink-soft font-normal">/100</span>
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-ink-soft hidden font-tabular text-[11px] xl:block">
          {t.passportSwipeHint}
        </p>
      </div>

      {/* Die-Cut Paper Index Tabs (インデックス見出し) Tucked Directly Onto Book Edge */}
      <div className="scroll-fade-x relative z-10 -mb-[1px] flex items-end gap-1 overflow-x-auto pl-2 pr-6 no-scrollbar">
        <button
          type="button"
          onClick={() => goToPage(0)}
          className={`shrink-0 rounded-t-[4px] border border-b-0 px-2.5 py-1 text-[11px] font-medium transition ${
            activeRegionsOnView.has("cover")
              ? isVol1
                ? "border-[#5C1C16] bg-[#5C1C16] text-[#F8EFE0] font-semibold"
                : "border-[#192B3E] bg-[#192B3E] text-[#EEF3F8] font-semibold"
              : "border-washi bg-washi-card/80 text-ink-muted hover:bg-washi-card hover:text-ink"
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
              className={`shrink-0 rounded-t-[4px] border border-b-0 px-2.5 py-1 text-[11px] transition ${
                active
                  ? "passport-paper border-[var(--washi-line-strong)] text-ink font-editorial font-bold shadow-[0_-1px_4px_rgba(0,0,0,0.05)]"
                  : "border-washi bg-washi-tint/65 text-ink-muted hover:bg-washi-card hover:text-ink"
              }`}
            >
              <span>{reg.label}</span>
              {reg.stamped > 0 && (
                <span className={`ml-1 font-tabular text-[9.5px] ${accentText}`}>
                  {reg.stamped}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => goToPage(totalPages - 1)}
          className={`shrink-0 rounded-t-[4px] border border-b-0 px-2.5 py-1 text-[11px] font-medium transition ${
            activeRegionsOnView.has("cert")
              ? isVol1
                ? "border-[#5C1C16] bg-[#5C1C16] text-[#F8EFE0] font-semibold"
                : "border-[#192B3E] bg-[#192B3E] text-[#EEF3F8] font-semibold"
              : "border-washi bg-washi-card/80 text-ink-muted hover:bg-washi-card hover:text-ink"
          }`}
        >
          {t.passportTabCert}
        </button>
      </div>

      {/* Physical Hardcover Book Assembly */}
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
        className={`relative rounded-[5px] p-[7px] shadow-[0_20px_44px_-14px_rgba(24,18,12,0.42),0_4px_12px_rgba(24,18,12,0.18)] sm:p-[9px] ${
          isVol1 ? "passport-cloth-vol1" : "passport-cloth-vol2"
        }`}
      >
        <div className="relative flex items-stretch">
          {/* Dynamic Left Fore-Edge Paper Stack (Desktop) */}
          {isDesktop && (
            <div
              aria-hidden="true"
              className="passport-fore-edge-left shrink-0 rounded-l-[2px] transition-all duration-300"
              style={{ width: `${leftStackPx}px` }}
            />
          )}

          {/* 3D Perspective Stage */}
          <div className="passport-book-stage relative flex-1 overflow-visible rounded-[2px] bg-[#1A1612]/25">
            {isDesktop ? (
              <div className="relative grid grid-cols-2">
                {/* Left Static Underlay Page */}
                <div className="relative">
                  {desktopLeftUnderlay &&
                    renderPage(desktopLeftUnderlay, "left")}
                  {flip && flip.mode === "desktop" && flip.dir === "next" && (
                    <div
                      aria-hidden="true"
                      className="passport-underlay-cover absolute inset-0 bg-gradient-to-l from-black/28 via-black/8 to-transparent"
                    />
                  )}
                  {flip && flip.mode === "desktop" && flip.dir === "prev" && (
                    <div
                      aria-hidden="true"
                      className="passport-underlay-reveal absolute inset-0 bg-gradient-to-l from-black/32 via-black/10 to-transparent"
                    />
                  )}
                </div>

                {/* Right Static Underlay Page */}
                <div className="relative">
                  {desktopRightUnderlay &&
                    renderPage(desktopRightUnderlay, "right")}
                  {flip && flip.mode === "desktop" && flip.dir === "next" && (
                    <div
                      aria-hidden="true"
                      className="passport-underlay-reveal absolute inset-0 bg-gradient-to-r from-black/32 via-black/10 to-transparent"
                    />
                  )}
                  {flip && flip.mode === "desktop" && flip.dir === "prev" && (
                    <div
                      aria-hidden="true"
                      className="passport-underlay-cover absolute inset-0 bg-gradient-to-r from-black/28 via-black/8 to-transparent"
                    />
                  )}
                </div>

                {/* Center Stitched Spine Crease */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-[2px] -translate-x-1/2 bg-gradient-to-b from-black/25 via-black/18 to-black/25 dark:from-black/60 dark:via-black/45 dark:to-black/60"
                />

                {/* 3D Turning Paper Leaf (Desktop Forward / Backward) */}
                {flip && flip.mode === "desktop" && (
                  <div
                    key={flip.id}
                    className={
                      flip.dir === "next"
                        ? "passport-leaf-next"
                        : "passport-leaf-prev"
                    }
                  >
                    {/* Front Face of Turning Sheet */}
                    <div className="passport-leaf-face shadow-[0_12px_28px_rgba(0,0,0,0.22)]">
                      {flip.dir === "next"
                        ? pages[flip.fromIdx + 1] &&
                          renderPage(pages[flip.fromIdx + 1], "right", true)
                        : pages[flip.fromIdx] &&
                          renderPage(pages[flip.fromIdx], "left", true)}
                      <div
                        aria-hidden="true"
                        className={`passport-shade-front absolute inset-0 ${
                          flip.dir === "next"
                            ? "bg-gradient-to-r from-black/35 via-black/10 to-transparent"
                            : "bg-gradient-to-l from-black/35 via-black/10 to-transparent"
                        }`}
                      />
                    </div>

                    {/* Back Face of Turning Sheet */}
                    <div className="passport-leaf-face passport-leaf-back shadow-[0_12px_28px_rgba(0,0,0,0.22)]">
                      {flip.dir === "next"
                        ? pages[flip.toIdx] &&
                          renderPage(pages[flip.toIdx], "left", true)
                        : pages[flip.toIdx + 1] &&
                          renderPage(pages[flip.toIdx + 1], "right", true)}
                      <div
                        aria-hidden="true"
                        className={`passport-shade-back absolute inset-0 ${
                          flip.dir === "next"
                            ? "bg-gradient-to-l from-black/35 via-black/10 to-transparent"
                            : "bg-gradient-to-r from-black/35 via-black/10 to-transparent"
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Mobile Single-Page 3D Turn */
              <div className="relative overflow-hidden">
                {flip && flip.mode === "mobile" ? (
                  <>
                    {/* Static Underlay */}
                    {renderPage(
                      pages[flip.dir === "next" ? flip.toIdx : flip.fromIdx],
                      "single"
                    )}
                    {/* 3D Turning Sheet */}
                    <div
                      key={flip.id}
                      className={
                        flip.dir === "next"
                          ? "passport-mobile-leaf-next"
                          : "passport-mobile-leaf-prev"
                      }
                    >
                      {renderPage(
                        pages[flip.dir === "next" ? flip.fromIdx : flip.toIdx],
                        "single",
                        true
                      )}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-black/5 to-black/22"
                      />
                    </div>
                  </>
                ) : (
                  renderPage(pages[activeMobileIdx], "single")
                )}
              </div>
            )}

            {/* Tactile Interactive Corner Page-Curl Triggers */}
            {canPrev && !flip && (
              <button
                type="button"
                onClick={() => stepPage(-1)}
                aria-label={t.passportPrevPage}
                title={t.passportPrevPage}
                className="passport-corner-btn passport-corner-prev"
              />
            )}
            {canNext && !flip && (
              <button
                type="button"
                onClick={() => stepPage(1)}
                aria-label={t.passportNextPage}
                title={t.passportNextPage}
                className="passport-corner-btn passport-corner-next"
              />
            )}
          </div>

          {/* Dynamic Right Fore-Edge Paper Stack (Desktop) */}
          {isDesktop && (
            <div
              aria-hidden="true"
              className="passport-fore-edge-right shrink-0 rounded-r-[2px] transition-all duration-300"
              style={{ width: `${rightStackPx}px` }}
            />
          )}
        </div>
      </div>

      {/* Restrained Editorial Page-Turn Footer */}
      <div className="flex items-center justify-between gap-3 pt-3">
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => stepPage(-1)}
          className="border-washi-strong bg-washi-card text-ink hover:border-[var(--sumi-ink)]/50 inline-flex min-h-[38px] items-center gap-1 rounded-[4px] border px-3.5 py-1.5 text-xs font-medium transition disabled:opacity-30"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>{t.passportPrevPage}</span>
        </button>

        <div className="flex flex-col items-center gap-1">
          <p className="text-ink font-tabular text-xs font-medium tracking-wider">
            {folioLabel}
          </p>
          {/* Thin Clickable Page Position Rail */}
          <div className="hidden items-center gap-1 sm:flex">
            {Array.from({ length: isDesktop ? totalSpreads : totalPages }).map(
              (_, i) => {
                const isCurr = isDesktop
                  ? i === activeSpreadIdx
                  : i === activeMobileIdx;
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Page ${i + 1}`}
                    onClick={() => goToPage(isDesktop ? i * 2 : i)}
                    className={`h-1.5 transition-all ${
                      isCurr
                        ? `w-4 rounded-[1px] ${
                            isVol1
                              ? "bg-shuniku"
                              : "bg-[#29425B] dark:bg-[#7AA2C7]"
                          }`
                        : "w-1.5 rounded-[1px] bg-[var(--washi-line-strong)] hover:bg-[var(--sumi-muted)]"
                    }`}
                  />
                );
              }
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={!canNext}
          onClick={() => stepPage(1)}
          className="border-washi-strong bg-washi-card text-ink hover:border-[var(--sumi-ink)]/50 inline-flex min-h-[38px] items-center gap-1 rounded-[4px] border px-3.5 py-1.5 text-xs font-medium transition disabled:opacity-30"
        >
          <span>{t.passportNextPage}</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

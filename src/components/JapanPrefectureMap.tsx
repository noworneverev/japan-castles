"use client";

import React from "react";
import type { Locale } from "@/types/castle";
import { getPrefectureName, getPrefectureShort } from "@/lib/i18n/castleText";

export interface PrefTileDef {
  code: string;
  col: number;
  row: number;
  w: number;
  h: number;
}

/**
 * Precision 15x12 Japanese Tilegram (カラム地図) covering all 47 prefectures (01–47)
 * with zero collisions and faithful Hokkaido -> Okinawa silhouette.
 */
export const JAPAN_PREF_TILES: PrefTileDef[] = [
  // Hokkaido
  { code: "01", col: 12, row: 0, w: 3, h: 2 },
  // Tohoku
  { code: "02", col: 12, row: 2, w: 2, h: 1 },
  { code: "05", col: 12, row: 3, w: 1, h: 1 },
  { code: "03", col: 13, row: 3, w: 1, h: 1 },
  { code: "06", col: 12, row: 4, w: 1, h: 1 },
  { code: "04", col: 13, row: 4, w: 1, h: 1 },
  { code: "07", col: 12, row: 5, w: 2, h: 1 },
  // Kanto
  { code: "10", col: 11, row: 6, w: 1, h: 1 },
  { code: "09", col: 12, row: 6, w: 1, h: 1 },
  { code: "08", col: 13, row: 6, w: 1, h: 1 },
  { code: "11", col: 11, row: 7, w: 2, h: 1 },
  { code: "12", col: 13, row: 7, w: 1, h: 2 },
  { code: "13", col: 11, row: 8, w: 2, h: 1 },
  { code: "14", col: 11, row: 9, w: 2, h: 1 },
  // Chubu
  { code: "15", col: 10, row: 5, w: 2, h: 1 },
  { code: "17", col: 8, row: 5, w: 1, h: 1 },
  { code: "16", col: 9, row: 5, w: 1, h: 1 },
  { code: "18", col: 8, row: 6, w: 1, h: 1 },
  { code: "21", col: 9, row: 6, w: 1, h: 2 },
  { code: "20", col: 10, row: 6, w: 1, h: 2 },
  { code: "19", col: 10, row: 8, w: 1, h: 1 },
  { code: "23", col: 9, row: 8, w: 1, h: 1 },
  { code: "22", col: 10, row: 9, w: 1, h: 1 },
  // Kinki
  { code: "25", col: 8, row: 7, w: 1, h: 1 },
  { code: "26", col: 7, row: 7, w: 1, h: 1 },
  { code: "28", col: 6, row: 7, w: 1, h: 2 },
  { code: "27", col: 7, row: 8, w: 1, h: 1 },
  { code: "29", col: 8, row: 8, w: 1, h: 1 },
  { code: "24", col: 9, row: 9, w: 1, h: 1 },
  { code: "30", col: 7, row: 9, w: 2, h: 1 },
  // Chugoku
  { code: "31", col: 5, row: 7, w: 1, h: 1 },
  { code: "32", col: 4, row: 7, w: 1, h: 1 },
  { code: "33", col: 5, row: 8, w: 1, h: 1 },
  { code: "34", col: 4, row: 8, w: 1, h: 1 },
  { code: "35", col: 3, row: 7, w: 1, h: 2 },
  // Shikoku
  { code: "38", col: 4, row: 10, w: 1, h: 1 },
  { code: "37", col: 5, row: 10, w: 1, h: 1 },
  { code: "39", col: 4, row: 11, w: 1, h: 1 },
  { code: "36", col: 5, row: 11, w: 1, h: 1 },
  // Kyushu
  { code: "41", col: 0, row: 8, w: 1, h: 1 },
  { code: "40", col: 1, row: 8, w: 1, h: 1 },
  { code: "44", col: 2, row: 8, w: 1, h: 1 },
  { code: "42", col: 0, row: 9, w: 1, h: 1 },
  { code: "43", col: 1, row: 9, w: 1, h: 1 },
  { code: "45", col: 2, row: 9, w: 1, h: 2 },
  { code: "46", col: 1, row: 10, w: 1, h: 1 },
  // Okinawa
  { code: "47", col: 0, row: 11, w: 2, h: 1 },
];

export interface PrefStatEntry {
  code: string;
  total: number;
  stamped: number;
}

interface JapanPrefectureMapProps {
  prefStats: PrefStatEntry[];
  locale: Locale;
  onSelectPrefecture: (prefCode: string) => void;
}

export function JapanPrefectureMap({
  prefStats,
  locale,
  onSelectPrefecture,
}: JapanPrefectureMapProps) {
  const byCode = new Map(prefStats.map((p) => [p.code, p]));
  const cell = 44;
  const gap = 4;
  const pad = 8;
  const W = pad * 2 + 15 * cell + 14 * gap;
  const H = pad * 2 + 12 * cell + 11 * gap;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mx-auto block h-auto w-full max-w-[740px] select-none"
        role="group"
        aria-label="Japan 47 Prefectures Castle Map"
      >
        {/* Subtle inset divider around Okinawa */}
        <path
          d={`M ${pad - 2} ${pad + 10.65 * (cell + gap)} L ${pad + 2.25 * (cell + gap)} ${pad + 10.65 * (cell + gap)} L ${pad + 2.25 * (cell + gap)} ${H - 4}`}
          fill="none"
          stroke="var(--washi-line-strong)"
          strokeWidth="1.2"
          strokeDasharray="4 4"
          opacity="0.7"
        />

        {JAPAN_PREF_TILES.map((tile) => {
          const stat = byCode.get(tile.code) || {
            code: tile.code,
            total: 0,
            stamped: 0,
          };
          const isFull = stat.total > 0 && stat.stamped === stat.total;
          const isPartial = stat.stamped > 0 && !isFull;

          const x = pad + tile.col * (cell + gap);
          const y = pad + tile.row * (cell + gap);
          const w = tile.w * cell + (tile.w - 1) * gap;
          const h = tile.h * cell + (tile.h - 1) * gap;
          const label =
            tile.code === "01"
              ? getPrefectureName(tile.code, locale)
              : getPrefectureShort(tile.code, locale);

          const fill = isFull
            ? "var(--shuniku)"
            : isPartial
              ? "var(--shuniku-tint)"
              : "var(--washi-base)";
          const stroke = isFull
            ? "var(--shuniku)"
            : isPartial
              ? "var(--shuniku)"
              : "var(--washi-line)";
          const textFill = isFull
            ? "#FBF9F3"
            : isPartial
              ? "var(--shuniku)"
              : "var(--sumi-muted)";

          const fullName = getPrefectureName(tile.code, locale);

          return (
            <g
              key={tile.code}
              onClick={() => onSelectPrefecture(tile.code)}
              className="cursor-pointer transition-opacity hover:opacity-85 focus:outline-none"
              role="button"
              tabIndex={0}
              aria-label={`${fullName} (${stat.stamped}/${stat.total})`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectPrefecture(tile.code);
                }
              }}
            >
              <title>{`${fullName} (${stat.stamped}/${stat.total})`}</title>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={7}
                fill={fill}
                stroke={stroke}
                strokeWidth={isPartial ? 1.3 : 1}
                strokeOpacity={isPartial ? 0.65 : 1}
              />
              <text
                x={x + w / 2}
                y={y + h / 2 - 4}
                textAnchor="middle"
                dominantBaseline="central"
                fill={textFill}
                fontSize={locale === "en" ? (tile.w > 1 ? 10 : 8.2) : tile.w > 1 ? 12.5 : 10.5}
                fontWeight={isFull || isPartial ? 700 : 600}
              >
                {locale === "en" ? label.slice(0, tile.w > 1 ? 10 : 5) : label}
              </text>
              <text
                x={x + w / 2}
                y={y + h / 2 + 10.5}
                textAnchor="middle"
                dominantBaseline="central"
                fill={textFill}
                opacity={isFull ? 0.9 : 0.72}
                fontSize={9}
                style={{ fontFamily: "var(--font-mono), monospace" }}
              >
                {stat.stamped}/{stat.total}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

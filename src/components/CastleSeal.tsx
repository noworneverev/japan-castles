"use client";

import React, { useId } from "react";
import type { Castle } from "@/types/castle";
import { toKanjiNumber } from "@/lib/jstHours";

interface CastleSealProps {
  castle: Pick<Castle, "id" | "code" | "series" | "nameZh" | "sealMotif" | "sealShape">;
  stamped: boolean;
  stampPhotoUrl?: string;
  size?: number;
  animate?: boolean;
  stampedDate?: string;
  className?: string;
}

function MotifGlyph({ motif, color }: { motif: Castle["sealMotif"]; color: string }) {
  switch (motif) {
    case "star":
      return (
        <polygon
          points="50,18 57,36 76,36 61,47 67,65 50,54 33,65 39,47 24,36 43,36"
          fill="none"
          stroke={color}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      );
    case "tenshu":
      return (
        <g fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M36 28 Q50 22 64 28" />
          <path d="M40 28 L40 36 L60 36 L60 28" />
          <path d="M30 39 Q50 32 70 39" />
          <path d="M34 39 L34 48 L66 48 L66 39" />
          <path d="M24 51 Q50 44 76 51" />
          <path d="M28 51 L24 64 L76 64 L72 51" />
          <line x1="20" y1="64" x2="80" y2="64" />
        </g>
      );
    case "yamajiro":
      return (
        <g fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 62 L40 34 L50 42 L62 28 L82 62" />
          <path d="M34 46 L48 46" />
          <path d="M52 40 L70 40" />
          <path d="M22 62 L78 62" />
        </g>
      );
    case "gusuku":
      return (
        <g fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 62 L24 38 Q50 32 76 38 L78 62" />
          <path d="M41 62 L41 49 A9 9 0 0 1 59 49 L59 62" />
          <path d="M24 46 Q35 44 41 46 M59 46 Q67 44 76 46" />
        </g>
      );
    case "chashi":
      return (
        <g fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 54 Q36 30 58 34 Q74 36 82 48" />
          <path d="M24 60 Q48 52 76 60" />
          <path d="M30 44 L44 38 L58 42" />
        </g>
      );
    case "water":
      return (
        <g fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M32 45 L35 32 L65 32 L68 45" />
          <path d="M28 33 Q50 26 72 33" />
          <path d="M20 53 Q30 47 40 53 T60 53 T80 53" />
          <path d="M24 61 Q34 55 44 61 T64 61 T76 61" />
        </g>
      );
    default:
      return (
        <g fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 63 Q31 44 34 34 L66 34 Q69 44 78 63 Z" />
          <path d="M31 44 L69 44 M27 54 L73 54" />
          <path d="M44 34 L44 44 M56 44 L56 54 M38 54 L38 63 M60 54 L60 63" />
        </g>
      );
  }
}

export function CastleSeal({
  castle,
  stamped,
  stampPhotoUrl,
  size = 96,
  animate = false,
  stampedDate,
  className = "",
}: CastleSealProps) {
  const uid = useId().replace(/:/g, "");

  // When the traveler uploaded a real photo/scan of their physical castle ink stamp or Gojoin, showcase it!
  if (stamped && stampPhotoUrl) {
    return (
      <div
        className={`relative inline-flex items-center justify-center overflow-hidden rounded-xl border-2 border-[var(--shuniku)]/55 bg-[#FBF9F3] p-1 shadow-xs select-none dark:bg-[#F3EFE6] ${
          animate ? "animate-stamp-press" : ""
        } ${className}`}
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={stampPhotoUrl}
          alt={`${castle.nameZh} 實體登城印章`}
          className="h-full w-full rounded-lg object-cover"
        />
        {stampedDate && size >= 70 && (
          <span className="absolute bottom-1 right-1 rounded bg-[#1A1916]/72 px-1 py-0.5 font-tabular text-[8px] text-[#FBF9F3]">
            {stampedDate.replace(/-/g, ".")}
          </span>
        )}
      </div>
    );
  }

  const inkColor = stamped ? "var(--shuniku)" : "var(--sumi-soft)";
  const cleanedName = castle.nameZh.replace(/跡群|（.*）|\(.*\)/g, "").trim();
  const shortName = cleanedName.length > 7 ? cleanedName.slice(0, 6) : cleanedName;
  const nameFontSize =
    shortName.length >= 6 ? "9.5" : shortName.length === 5 ? "11.5" : "14.5";
  const nameLetterSpacing = shortName.length >= 6 ? "0.3" : "1.2";
  const kanjiNo = toKanjiNumber(castle.id);

  const renderOuterBorder = () => {
    switch (castle.sealShape) {
      case "round":
        return (
          <>
            <circle cx="60" cy="60" r="53" fill="none" stroke={inkColor} strokeWidth="3.5" />
            <circle cx="60" cy="60" r="48.5" fill="none" stroke={inkColor} strokeWidth="1" strokeDasharray={stamped ? undefined : "3 3"} />
          </>
        );
      case "octagon":
        return (
          <>
            <polygon
              points="36,8 84,8 112,36 112,84 84,112 36,112 8,84 8,36"
              fill="none"
              stroke={inkColor}
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <polygon
              points="39,13 81,13 107,39 107,81 81,107 39,107 13,81 13,39"
              fill="none"
              stroke={inkColor}
              strokeWidth="1"
              strokeDasharray={stamped ? undefined : "3 3"}
            />
          </>
        );
      case "vertical":
        return (
          <>
            <rect x="16" y="7" width="88" height="106" rx="8" fill="none" stroke={inkColor} strokeWidth="3.5" />
            <rect x="21" y="12" width="78" height="96" rx="5" fill="none" stroke={inkColor} strokeWidth="1" strokeDasharray={stamped ? undefined : "3 3"} />
          </>
        );
      default:
        return (
          <>
            <rect x="9" y="9" width="102" height="102" rx="7" fill="none" stroke={inkColor} strokeWidth="3.5" />
            <rect x="14.5" y="14.5" width="91" height="91" rx="4" fill="none" stroke={inkColor} strokeWidth="1" strokeDasharray={stamped ? undefined : "3 3"} />
          </>
        );
    }
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {animate && stamped && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-1 rounded-full border-2 border-[#B93728]/50 dark:border-[#E05645]/60 animate-ink-ripple"
        />
      )}
      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        className={animate && stamped ? "animate-stamp-press" : ""}
        style={{
          transform:
            stamped && !animate
              ? `rotate(${((castle.id % 7) - 3) * 1.4}deg)`
              : undefined,
          opacity: stamped ? 0.96 : 0.84,
        }}
        role="img"
        aria-label={stamped ? `${castle.nameZh} Digital Commemorative Seal` : `${castle.nameZh} Unstamped Seal`}
      >
        {stamped && (animate || size >= 80) && (
          <defs>
            <filter id={`ink-${uid}`} x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.9"
                numOctaves="2"
                seed={castle.id}
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="1.35"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        )}

        <g filter={stamped && (animate || size >= 80) ? `url(#ink-${uid})` : undefined}>
          {stamped && (
            <circle cx="60" cy="60" r="46" fill="var(--shuniku)" fillOpacity="0.06" />
          )}
          {renderOuterBorder()}

          <text
            x="60"
            y="26"
            textAnchor="middle"
            fill={inkColor}
            fontSize="8.5"
            fontWeight="600"
            letterSpacing="1.6"
            style={{ fontFamily: "var(--font-mincho), serif" }}
          >
            {castle.series === "100" ? "登城記念" : "續百名城"}
          </text>

          <g transform="translate(22, 23) scale(0.76)" opacity={stamped ? 0.88 : 0.65}>
            <MotifGlyph motif={castle.sealMotif} color={inkColor} />
          </g>

          <text
            x="60"
            y="88"
            textAnchor="middle"
            fill={inkColor}
            fontSize={nameFontSize}
            fontWeight="700"
            letterSpacing={nameLetterSpacing}
            style={{ fontFamily: "var(--font-mincho), serif" }}
          >
            {shortName}
          </text>

          <text
            x="60"
            y="101"
            textAnchor="middle"
            fill={inkColor}
            fontSize="7.6"
            fontWeight="500"
            letterSpacing="1.2"
            style={{ fontFamily: "var(--font-mono), monospace" }}
          >
            {stamped && stampedDate ? stampedDate.replace(/-/g, ".") : `第${kanjiNo}番`}
          </text>
        </g>
      </svg>
    </div>
  );
}

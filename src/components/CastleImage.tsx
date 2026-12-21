"use client";

import React, { useState } from "react";
import type { Castle, Locale } from "@/types/castle";
import { getCastleName, getPrefectureName } from "@/lib/i18n/castleText";

interface CastleImageProps {
  castle: Castle;
  locale?: Locale;
  userPhotoUrl?: string;
  aspectClass?: string;
  className?: string;
  showBadge?: boolean;
  photoBadgeLabel?: string;
}

export function CastleImage({
  castle,
  locale = "zh-TW",
  userPhotoUrl,
  aspectClass = "aspect-[16/10]",
  className = "",
  showBadge = false,
  photoBadgeLabel = "我的旅拍",
}: CastleImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = userPhotoUrl || castle.imageUrl;
  const showFallback = !src || failedSrc === src;
  const displayName = getCastleName(castle, locale);
  const prefName = getPrefectureName(castle.prefectureCode, locale);

  return (
    <div
      className={`relative overflow-hidden bg-[#EAE3D3] dark:bg-[#26231E] ${aspectClass} ${className}`}
    >
      {!showFallback ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt={`${displayName} (${prefName})`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div className="relative flex h-full w-full flex-col justify-between bg-gradient-to-br from-[#EFE9DB] via-[#E8E0CE] to-[#DFD5C0] p-4 text-[#3E3930] dark:from-[#26231D] dark:via-[#201D18] dark:to-[#181612] dark:text-[#D8D1C3]">
          <svg
            viewBox="0 0 320 180"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-30"
            preserveAspectRatio="none"
          >
            <path d="M-10 140 Q70 95 150 115 T330 80" fill="none" stroke="currentColor" strokeWidth="1" />
            <path d="M-10 155 Q85 110 165 130 T330 98" fill="none" stroke="currentColor" strokeWidth="0.9" />
            <path d="M-10 118 Q75 70 160 90 T330 52" fill="none" stroke="currentColor" strokeWidth="0.8" strokeDasharray="3 3" />
            <circle cx="248" cy="54" r="36" fill="none" stroke="currentColor" strokeWidth="0.8" />
            <circle cx="248" cy="54" r="22" fill="none" stroke="currentColor" strokeWidth="0.7" />
          </svg>
          <div className="relative flex items-center justify-between font-tabular text-[10px] tracking-widest opacity-70">
            <span>NO.{castle.code}</span>
            <span>{castle.oldProvince}</span>
          </div>
          <div className="relative">
            <p className="font-editorial text-xl font-semibold text-ink">
              {displayName}
            </p>
            <p className="mt-0.5 font-tabular text-[11px] opacity-70">
              {castle.lat.toFixed(4)}°N, {castle.lng.toFixed(4)}°E
            </p>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#1A1916]/55 via-[#1A1916]/12 to-transparent" />

      {showBadge && userPhotoUrl && (
        <span className="absolute left-2.5 top-2.5 rounded-full bg-[#1A1916]/80 px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-[#FBF9F3] backdrop-blur-sm">
          {photoBadgeLabel}
        </span>
      )}
    </div>
  );
}

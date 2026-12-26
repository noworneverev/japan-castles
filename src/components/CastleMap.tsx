"use client";

import React, { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type {
  Castle,
  CheckInRecord,
  Locale,
  RegionId,
  ThemeMode,
} from "@/types/castle";
import { CASTLE_BY_ID, JAPAN_DEFAULT_VIEW, REGIONS } from "@/data/castles";
import { formatDistance } from "@/lib/jstHours";
import {
  getCastleName,
  getCastleTypeLabel,
  getPrefectureName,
} from "@/lib/i18n/castleText";
import { UI_COPY } from "@/lib/i18n/translations";
import { escapeHtml } from "@/lib/security";

export type MapThemeMode = "washi" | "gsi-topo";

interface CastleMapProps {
  castles: Castle[];
  selectedCastle: Castle | null;
  activeStampIdx: number;
  checkIns: Record<number, CheckInRecord>;
  wishlistIds: Set<number>;
  mapTheme: MapThemeMode;
  themeMode: ThemeMode;
  locale: Locale;
  userCoords: { lat: number; lng: number } | null;
  focusRequest: {
    type:
      | "castle"
      | "dual-pin"
      | "region"
      | "japan"
      | "user"
      | "fit-filtered"
      | "fit-trip";
    castleId?: number;
    regionId?: RegionId;
    nonce: number;
  } | null;
  tripCastleIds?: number[];
  onSelectCastle: (castle: Castle, source?: "map" | "list") => void;
  onMapEmptyClick?: () => void;
  isDesktopSidebarOpen: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Generates a 2x Retina RGBA sprite for MapLibre native WebGL symbol rendering.
 * 100% locked to WebGL frames — zero CSS/DOM wobble when dragging or zooming!
 */
function createCastlePillSprite(
  code: string,
  name: string,
  accent: string,
  isDark: boolean,
  isSelected: boolean
): { width: number; height: number; data: Uint8Array } {
  const scale = 2;
  const maxChars = isSelected ? 24 : 18;
  const displayName =
    name.length > maxChars ? `${name.slice(0, maxChars - 1)}…` : name;
  const fontName = isSelected
    ? '700 12.5px "Shippori Mincho", "Noto Sans TC", serif'
    : '600 11.5px "Shippori Mincho", "Noto Sans TC", serif';
  const fontCode = '600 9.5px "JetBrains Mono", ui-monospace, monospace';

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d")!;
  mCtx.font = fontCode;
  const codeW = mCtx.measureText(code).width;
  mCtx.font = fontName;
  const nameW = mCtx.measureText(displayName).width;

  const padX = isSelected ? 11 : 9;
  const gap = 5;
  const pillH = isSelected ? 27 : 23;
  const pillW = Math.ceil(padX * 2 + codeW + gap + nameW);
  const margin = 6;
  const pointerH = 5;
  const totalW = pillW + margin * 2;
  const totalH = pillH + pointerH + margin * 2;

  const canvas = document.createElement("canvas");
  canvas.width = totalW * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);

  const bx = margin;
  const by = margin;
  const radius = pillH / 2;

  // Soft crisp shadow
  ctx.save();
  ctx.shadowColor = isDark ? "rgba(0,0,0,0.65)" : "rgba(26,25,22,0.2)";
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2;

  // Pill fill
  drawRoundedRect(ctx, bx, by, pillW, pillH, radius);
  if (isSelected) {
    ctx.fillStyle = isDark ? "#F2EDE2" : "#1A1916";
  } else {
    ctx.fillStyle = isDark ? "rgba(25, 24, 21, 0.94)" : "rgba(252, 250, 246, 0.96)";
  }
  ctx.fill();
  ctx.restore();

  // Subtle downward pointer triangle
  const cx = totalW / 2;
  ctx.beginPath();
  ctx.moveTo(cx - 4, by + pillH - 1);
  ctx.lineTo(cx + 4, by + pillH - 1);
  ctx.lineTo(cx, by + pillH + pointerH - 1);
  ctx.closePath();
  ctx.fillStyle = isSelected
    ? isDark
      ? "#F2EDE2"
      : "#1A1916"
    : isDark
      ? "rgba(25, 24, 21, 0.94)"
      : "rgba(252, 250, 246, 0.96)";
  ctx.fill();

  // Hairline accent border
  drawRoundedRect(ctx, bx + 0.5, by + 0.5, pillW - 1, pillH - 1, radius);
  ctx.lineWidth = isSelected ? 1.5 : 1.25;
  ctx.strokeStyle = isSelected
    ? isDark
      ? "rgba(21,20,17,0.35)"
      : "rgba(255,255,255,0.65)"
    : accent;
  ctx.stroke();

  // Draw code + name cleanly centered vertically
  ctx.textBaseline = "middle";
  const textY = by + pillH / 2 + 0.5;
  ctx.font = fontCode;
  ctx.fillStyle = isSelected
    ? isDark
      ? "rgba(21,20,17,0.68)"
      : "rgba(251,249,243,0.72)"
    : accent;
  ctx.fillText(code, bx + padX, textY);

  ctx.font = fontName;
  ctx.fillStyle = isSelected
    ? isDark
      ? "#151411"
      : "#FAF8F4"
    : isDark
      ? "#F2EDE2"
      : "#1A1916";
  ctx.fillText(displayName, bx + padX + codeW + gap, textY);

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return {
    width: canvas.width,
    height: canvas.height,
    data: new Uint8Array(imgData.data.buffer),
  };
}

/**
 * Generates a 2x Retina WebGL sprite for the Dual-Pin vermilion "印" Stamp Spot marker.
 */
function createStampSpotSprite(
  labelText: string,
  isDark: boolean
): { width: number; height: number; data: Uint8Array } {
  const scale = 2;
  const vermilion = isDark ? "#E65947" : "#C43426";
  const fontLabel = '600 10.5px "Noto Sans TC", sans-serif';

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d")!;
  mCtx.font = fontLabel;
  const labelW = mCtx.measureText(labelText).width;

  const pillW = Math.ceil(labelW + 16);
  const pillH = 21;
  const boxSize = 24;
  const gap = 4;
  const margin = 6;
  const totalW = Math.max(pillW, boxSize) + margin * 2;
  const totalH = pillH + gap + boxSize + margin * 2;

  const canvas = document.createElement("canvas");
  canvas.width = totalW * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);

  const cx = totalW / 2;

  // Top label pill
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.22)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  drawRoundedRect(ctx, cx - pillW / 2, margin, pillW, pillH, 6);
  ctx.fillStyle = isDark ? "#191815" : "#FFFFFF";
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cx - pillW / 2 + 0.5, margin + 0.5, pillW - 1, pillH - 1, 6);
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = vermilion;
  ctx.stroke();

  ctx.font = fontLabel;
  ctx.fillStyle = vermilion;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(labelText, cx, margin + pillH / 2 + 0.5);

  // Vermilion square "印" seal badge at bottom center
  const boxX = cx - boxSize / 2;
  const boxY = margin + pillH + gap;
  ctx.save();
  ctx.shadowColor = "rgba(196,52,38,0.42)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 5);
  ctx.fillStyle = vermilion;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, boxX + 0.75, boxY + 0.75, boxSize - 1.5, boxSize - 1.5, 5);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = isDark ? "#191815" : "#FFFFFF";
  ctx.stroke();

  ctx.font = '700 13px "Shippori Mincho", serif';
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText("印", cx, boxY + boxSize / 2 + 0.5);

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return {
    width: canvas.width,
    height: canvas.height,
    data: new Uint8Array(imgData.data.buffer),
  };
}

function createTripStopBadgeSprite(
  orderNum: number,
  isDark: boolean
): { width: number; height: number; data: Uint8Array } {
  const dpr = 2;
  const size = 28;
  const canvas = document.createElement("canvas");
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.34)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = isDark ? "#7AA2C7" : "#29425B";
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 11, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 12px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(orderNum), size / 2, size / 2 + 0.5);

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return {
    width: canvas.width,
    height: canvas.height,
    data: new Uint8Array(imgData.data.buffer),
  };
}

function buildMapStyle(
  mapTheme: MapThemeMode,
  themeMode: ThemeMode
): maplibregl.StyleSpecification | string {
  const customStyleUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL;
  if (customStyleUrl && mapTheme === "washi" && themeMode === "light") {
    return customStyleUrl;
  }

  if (themeMode === "dark" && mapTheme === "washi") {
    return "https://tiles.openfreemap.org/styles/dark";
  }

  if (mapTheme === "gsi-topo") {
    const isDark = themeMode === "dark";
    return {
      version: 8,
      sources: {
        "gsi-std": {
          type: "raster",
          tiles: ["https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png"],
          tileSize: 256,
          minzoom: 2,
          maxzoom: 18,
          attribution:
            '&copy; <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">国土地理院 地理院タイル</a>',
        },
        "gsi-hillshade": {
          type: "raster",
          tiles: [
            "https://cyberjapandata.gsi.go.jp/xyz/hillshademap/{z}/{x}/{y}.png",
          ],
          tileSize: 256,
          minzoom: 5,
          maxzoom: 16,
        },
      },
      layers: [
        {
          id: "bg",
          type: "background",
          paint: { "background-color": isDark ? "#171A1E" : "#DFE8EC" },
        },
        {
          id: "gsi-std-layer",
          type: "raster",
          source: "gsi-std",
          paint: isDark
            ? {
                "raster-saturation": -0.5,
                "raster-brightness-min": 0.02,
                "raster-brightness-max": 0.44,
                "raster-contrast": 0.22,
              }
            : {
                "raster-saturation": -0.22,
                "raster-contrast": 0.02,
                "raster-brightness-max": 0.98,
              },
        },
        {
          id: "gsi-hillshade-layer",
          type: "raster",
          source: "gsi-hillshade",
          minzoom: 5,
          paint: { "raster-opacity": isDark ? 0.24 : 0.34 },
        },
      ],
    };
  }

  return {
    version: 8,
    sources: {
      "gsi-overview": {
        type: "raster",
        tiles: ["https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png"],
        tileSize: 256,
        minzoom: 2,
        maxzoom: 5,
        attribution:
          '&copy; <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">国土地理院 地理院タイル</a>',
      },
      "gsi-pale": {
        type: "raster",
        tiles: ["https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"],
        tileSize: 256,
        minzoom: 5,
        maxzoom: 18,
      },
    },
    layers: [
      {
        id: "bg",
        type: "background",
        paint: { "background-color": "#E2EAEE" },
      },
      {
        id: "gsi-overview-layer",
        type: "raster",
        source: "gsi-overview",
        maxzoom: 5.5,
        paint: {
          "raster-saturation": -0.58,
          "raster-brightness-min": 0.22,
          "raster-brightness-max": 0.99,
          "raster-contrast": -0.1,
        },
      },
      {
        id: "gsi-pale-layer",
        type: "raster",
        source: "gsi-pale",
        minzoom: 5,
        paint: {
          "raster-saturation": -0.38,
          "raster-brightness-min": 0.12,
          "raster-brightness-max": 0.99,
          "raster-contrast": -0.04,
        },
      },
    ],
  };
}

function buildCastlesGeoJsonFrom(
  castles: Castle[],
  checkIns: Record<number, CheckInRecord>,
  wishlistIds: Set<number>,
  selectedCastle: Castle | null
): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: castles.map((c) => {
      const stamped = Boolean(checkIns[c.id]);
      const wishlisted = wishlistIds.has(c.id);
      const isSelected = selectedCastle?.id === c.id;
      const hasOffsite = c.stamps.some((s) => s.isOffsite);
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [c.lng, c.lat] },
        properties: {
          id: c.id,
          code: c.code,
          series: c.series,
          stamped: stamped ? 1 : 0,
          wishlisted: wishlisted ? 1 : 0,
          selected: isSelected ? 1 : 0,
          hasOffsite: hasOffsite ? 1 : 0,
          isExisting12: c.tags.includes("現存12天守") ? 1 : 0,
        },
      };
    }),
  };
}

function buildDualPinArcFrom(
  selectedCastle: Castle | null,
  activeStampIdx: number
): GeoJSON.FeatureCollection {
  if (!selectedCastle) return { type: "FeatureCollection", features: [] };
  const spot = selectedCastle.stamps[activeStampIdx] || selectedCastle.stamps[0];
  if (!spot) return { type: "FeatureCollection", features: [] };
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: [
            [selectedCastle.lng, selectedCastle.lat],
            [spot.lng, spot.lat],
          ],
        },
        properties: { distanceM: spot.distanceFromCastleM },
      },
    ],
  };
}

export function CastleMap({
  castles,
  selectedCastle,
  activeStampIdx,
  checkIns,
  wishlistIds,
  mapTheme,
  themeMode,
  locale,
  userCoords,
  focusRequest,
  tripCastleIds = [],
  onSelectCastle,
  onMapEmptyClick,
  isDesktopSidebarOpen,
}: CastleMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const hoverPopupRef = useRef<maplibregl.Popup | null>(null);
  const addedSpritesRef = useRef<Set<string>>(new Set());
  const lastHandledFocusNonceRef = useRef<number>(0);
  const [styleSeq, setStyleSeq] = useState(0);

  const latestRef = useRef({
    castles,
    selectedCastle,
    activeStampIdx,
    checkIns,
    wishlistIds,
    themeMode,
    locale,
    userCoords,
    onSelectCastle,
    onMapEmptyClick,
    castlesById: new Map<number, Castle>(),
  });

  useEffect(() => {
    latestRef.current = {
      castles,
      selectedCastle,
      activeStampIdx,
      checkIns,
      wishlistIds,
      themeMode,
      locale,
      userCoords,
      onSelectCastle,
      onMapEmptyClick,
      castlesById: new Map(castles.map((c) => [c.id, c])),
    };
  }, [
    castles,
    selectedCastle,
    activeStampIdx,
    checkIns,
    wishlistIds,
    themeMode,
    locale,
    userCoords,
    onSelectCastle,
    onMapEmptyClick,
  ]);

  const getMapPadding = () => {
    if (typeof window === "undefined") {
      return { top: 80, bottom: 80, left: 420, right: 60 };
    }
    if (window.innerWidth >= 1024) {
      return {
        top: 90,
        bottom: 90,
        left: isDesktopSidebarOpen ? 440 : 60,
        right: 90,
      };
    }
    return {
      top: 92,
      bottom: selectedCastle ? 220 : 130,
      left: 24,
      right: 24,
    };
  };

  const installDataLayers = (map: maplibregl.Map, mode: ThemeMode) => {
    const isDark = mode === "dark";
    const cur = latestRef.current;
    addedSpritesRef.current.clear();

    const emptyFC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
    const castlesData = buildCastlesGeoJsonFrom(
      cur.castles,
      cur.checkIns,
      cur.wishlistIds,
      cur.selectedCastle
    );
    const arcData = buildDualPinArcFrom(cur.selectedCastle, cur.activeStampIdx);

    const ensureSrc = (id: string, data: GeoJSON.FeatureCollection) => {
      if (!map.getSource(id)) {
        map.addSource(id, { type: "geojson", data });
      } else {
        (map.getSource(id) as maplibregl.GeoJSONSource).setData(data);
      }
    };

    ensureSrc("castles-src", castlesData);
    ensureSrc("trip-route-line-src", emptyFC);
    ensureSrc("trip-route-stops-src", emptyFC);
    ensureSrc("dual-pin-line-src", arcData);
    ensureSrc("filtered-labels-src", emptyFC);
    ensureSrc("selected-pin-src", emptyFC);
    ensureSrc("stamp-pin-src", emptyFC);
    ensureSrc("user-loc-src", emptyFC);

    if (!map.getLayer("trip-route-line-casing")) {
      map.addLayer({
        id: "trip-route-line-casing",
        type: "line",
        source: "trip-route-line-src",
        paint: {
          "line-color": isDark ? "#151411" : "#FFFFFF",
          "line-width": 6,
          "line-opacity": 0.9,
        },
      });
    }

    if (!map.getLayer("trip-route-line")) {
      map.addLayer({
        id: "trip-route-line",
        type: "line",
        source: "trip-route-line-src",
        paint: {
          "line-color": isDark ? "#7AA2C7" : "#29425B",
          "line-width": 3,
          "line-dasharray": [3, 2],
        },
      });
    }

    if (!map.getLayer("dual-pin-line-casing")) {
      map.addLayer({
        id: "dual-pin-line-casing",
        type: "line",
        source: "dual-pin-line-src",
        paint: {
          "line-color": isDark ? "#151411" : "#FFFFFF",
          "line-width": 5.5,
          "line-opacity": 0.92,
        },
      });
    }

    if (!map.getLayer("dual-pin-line")) {
      map.addLayer({
        id: "dual-pin-line",
        type: "line",
        source: "dual-pin-line-src",
        paint: {
          "line-color": isDark ? "#E65947" : "#C43426",
          "line-width": 2.4,
          "line-dasharray": [2.2, 1.8],
        },
      });
    }

    if (!map.getLayer("castles-shadow")) {
      map.addLayer({
        id: "castles-shadow",
        type: "circle",
        source: "castles-src",
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.5,
            9.5,
            8,
            13,
            12,
            15.5,
          ],
          "circle-color": isDark ? "rgba(0, 0, 0, 0.72)" : "rgba(26, 25, 22, 0.26)",
          "circle-blur": 0.55,
          "circle-translate": [0, 1.5],
        },
      });
    }

    if (!map.getLayer("castles-wishlist-ring")) {
      map.addLayer({
        id: "castles-wishlist-ring",
        type: "circle",
        source: "castles-src",
        filter: [
          "all",
          ["==", ["get", "wishlisted"], 1],
          ["==", ["get", "stamped"], 0],
        ],
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.5,
            10.5,
            9,
            15,
            13,
            17,
          ],
          "circle-color": isDark
            ? "rgba(226, 163, 84, 0.24)"
            : "rgba(217, 155, 38, 0.18)",
          "circle-stroke-width": 2,
          "circle-stroke-color": isDark ? "#E2A354" : "#D99B26",
        },
      });
    }

    if (!map.getLayer("castles-points")) {
      map.addLayer({
        id: "castles-points",
        type: "circle",
        source: "castles-src",
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.5,
            ["case", ["==", ["get", "stamped"], 1], 7.4, 6.2],
            7.5,
            ["case", ["==", ["get", "stamped"], 1], 10, 8.6],
            11,
            ["case", ["==", ["get", "stamped"], 1], 12, 10.5],
          ],
          "circle-color": [
            "case",
            ["==", ["get", "stamped"], 1],
            isDark ? "#E65947" : "#C43426",
            ["==", ["get", "series"], "100"],
            isDark ? "#F2EDE2" : "#1C1B18",
            isDark ? "#38BDF8" : "#0E7490",
          ],
          "circle-stroke-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.5,
            2.1,
            9,
            2.6,
          ],
          "circle-stroke-color": [
            "case",
            ["==", ["get", "stamped"], 1],
            isDark ? "#191815" : "#FFFFFF",
            ["==", ["get", "isExisting12"], 1],
            "#D99B26",
            isDark ? "#151411" : "#FFFFFF",
          ],
          "circle-opacity": 0.98,
        },
      });
    }

    if (!map.getLayer("castles-stamped-core")) {
      map.addLayer({
        id: "castles-stamped-core",
        type: "circle",
        source: "castles-src",
        filter: ["==", ["get", "stamped"], 1],
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4.5,
            2.2,
            9,
            3.2,
            12,
            3.8,
          ],
          "circle-color": "#FFFFFF",
          "circle-opacity": 0.96,
        },
      });
    }

    // Selected Castle outer focus halo (native WebGL)
    if (!map.getLayer("selected-pin-halo")) {
      map.addLayer({
        id: "selected-pin-halo",
        type: "circle",
        source: "selected-pin-src",
        paint: {
          "circle-radius": 16,
          "circle-color": isDark
            ? "rgba(230, 89, 71, 0.24)"
            : "rgba(196, 52, 38, 0.16)",
          "circle-stroke-width": 2,
          "circle-stroke-color": isDark ? "#E65947" : "#C43426",
        },
      });
    }

    // User GPS Blue Dot (native WebGL — zero DOM jitter!)
    if (!map.getLayer("user-loc-halo")) {
      map.addLayer({
        id: "user-loc-halo",
        type: "circle",
        source: "user-loc-src",
        paint: {
          "circle-radius": 15,
          "circle-color": "rgba(14, 116, 144, 0.22)",
        },
      });
    }
    if (!map.getLayer("user-loc-dot")) {
      map.addLayer({
        id: "user-loc-dot",
        type: "circle",
        source: "user-loc-src",
        paint: {
          "circle-radius": 6.5,
          "circle-color": "#0E7490",
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    // Filtered Castle Name Labels (60fps native WebGL Canvas Sprites with AUTOMATIC collision avoidance!)
    if (!map.getLayer("filtered-labels-layer")) {
      map.addLayer({
        id: "filtered-labels-layer",
        type: "symbol",
        source: "filtered-labels-src",
        layout: {
          "icon-image": ["get", "imgKey"],
          "icon-anchor": "bottom",
          "icon-offset": [0, -10],
          "icon-allow-overlap": false,
          "icon-padding": 3,
          "symbol-sort-key": ["get", "priority"],
        },
      });
    }

    // Selected Castle prominent label pill (60fps native WebGL)
    if (!map.getLayer("selected-pin-label")) {
      map.addLayer({
        id: "selected-pin-label",
        type: "symbol",
        source: "selected-pin-src",
        layout: {
          "icon-image": ["get", "imgKey"],
          "icon-anchor": "bottom",
          "icon-offset": [0, -14],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
    }

    // Dual-Pin Stamp Spot Vermilion "印" Marker (60fps native WebGL!)
    if (!map.getLayer("stamp-pin-layer")) {
      map.addLayer({
        id: "stamp-pin-layer",
        type: "symbol",
        source: "stamp-pin-src",
        layout: {
          "icon-image": ["get", "imgKey"],
          "icon-anchor": "top",
          "icon-offset": [0, 12],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
    }

    // Numbered Trip Planner Stop Badges (60fps WebGL)
    if (!map.getLayer("trip-route-stops-layer")) {
      map.addLayer({
        id: "trip-route-stops-layer",
        type: "symbol",
        source: "trip-route-stops-src",
        layout: {
          "icon-image": ["get", "imgKey"],
          "icon-anchor": "center",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
    }
  };

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    maplibregl.setWorkerUrl(`${basePath}/maplibre-gl-worker.js`);

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildMapStyle(mapTheme, themeMode),
      center: JAPAN_DEFAULT_VIEW.center,
      zoom: JAPAN_DEFAULT_VIEW.zoom,
      minZoom: 4.1,
      maxZoom: 17.5,
      attributionControl: { compact: true },
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }),
      "bottom-right"
    );

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 14,
      maxWidth: "240px",
    });
    hoverPopupRef.current = popup;

    const ensureLayers = () => {
      installDataLayers(map, latestRef.current.themeMode);
      setStyleSeq((s) => s + 1);
    };

    map.on("load", ensureLayers);
    map.on("style.load", ensureLayers);

    const handleCastleClick = (e: maplibregl.MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      const id = Number(feature?.properties?.id);
      const castle =
        latestRef.current.castlesById.get(id) || CASTLE_BY_ID.get(id);
      if (castle) {
        popup.remove();
        latestRef.current.onSelectCastle(castle, "map");
      }
    };

    const interactiveCastleLayers = [
      "castles-points",
      "filtered-labels-layer",
      "selected-pin-label",
      "trip-route-stops-layer",
    ] as const;

    for (const layerId of interactiveCastleLayers) {
      map.on("click", layerId, handleCastleClick);
    }

    map.on("click", (e) => {
      const hits = map.queryRenderedFeatures(e.point, {
        layers: interactiveCastleLayers.filter((id) => Boolean(map.getLayer(id))),
      });
      if (hits.length === 0) {
        latestRef.current.onMapEmptyClick?.();
      }
    });

    for (const layerId of [
      "filtered-labels-layer",
      "selected-pin-label",
      "trip-route-stops-layer",
    ] as const) {
      map.on("mouseenter", layerId, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layerId, () => {
        map.getCanvas().style.cursor = "";
      });
    }

    map.on("mouseenter", "castles-points", (e: maplibregl.MapLayerMouseEvent) => {
      map.getCanvas().style.cursor = "pointer";
      // Only show hover tooltip on devices with fine pointer hover (prevents sticky touch popups on mobile)
      if (
        typeof window !== "undefined" &&
        !window.matchMedia("(hover: hover) and (pointer: fine)").matches
      ) {
        return;
      }
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      const id = Number(feature.properties?.id);
      const castle = latestRef.current.castlesById.get(id);
      if (!castle) return;

      const loc = latestRef.current.locale;
      const copy = UI_COPY[loc];
      const isDark = latestRef.current.themeMode === "dark";
      const coords = feature.geometry.coordinates as [number, number];
      const isStamped = Number(feature.properties?.stamped) === 1;
      const hasOffsite = Number(feature.properties?.hasOffsite) === 1;
      const seriesLabel =
        castle.series === "100" ? copy.series100Label : copy.seriesZokuLabel;

      const safeCode = escapeHtml(castle.code);
      const safeSeries = escapeHtml(seriesLabel);
      const safeStamped = escapeHtml(copy.stampedShort);
      const safeName = escapeHtml(getCastleName(castle, loc));
      const safeMeta = escapeHtml(
        `${getPrefectureName(castle.prefectureCode, loc)} · ${getCastleTypeLabel(castle.castleType, loc)}`
      );
      const safeOffsite = escapeHtml(copy.offsiteBadge);

      const html = `
        <div style="padding:9px 12px; min-width:168px;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:2px;">
            <span style="font-family:var(--font-mono),monospace; font-size:10px; color:${
              castle.series === "100"
                ? isDark
                  ? "#F2EDE2"
                  : "#1A1916"
                : isDark
                  ? "#38BDF8"
                  : "#0E7490"
            }; font-weight:600;">
              NO.${safeCode} · ${safeSeries}
            </span>
            ${
              isStamped
                ? `<span style="font-size:10px; color:${
                    isDark ? "#E65947" : "#C43426"
                  }; font-weight:700;">● ${safeStamped}</span>`
                : ""
            }
          </div>
          <div style="font-family:var(--font-mincho),serif; font-size:15px; font-weight:700; color:${
            isDark ? "#F2EDE2" : "#1A1916"
          }; line-height:1.25;">
            ${safeName}
          </div>
          <div style="margin-top:3px; font-size:11px; color:${
            isDark ? "#ABA394" : "#5B564C"
          };">
            ${safeMeta}
          </div>
          ${
            hasOffsite
              ? `<div style="margin-top:4px; font-size:10px; color:${
                  isDark ? "#E2A354" : "#A86A1E"
                };">${safeOffsite}</div>`
              : ""
          }
        </div>
      `;
      popup.setLngLat(coords).setHTML(html).addTo(map);
    });

    map.on("mouseleave", "castles-points", () => {
      map.getCanvas().style.cursor = "";
      popup.remove();
    });

    mapRef.current = map;

    return () => {
      hoverPopupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch basemap or Day/Night theme cleanly
  const prevStyleKeyRef = useRef(`${mapTheme}:${themeMode}`);
  useEffect(() => {
    const map = mapRef.current;
    const nextKey = `${mapTheme}:${themeMode}`;
    if (!map || prevStyleKeyRef.current === nextKey) return;
    prevStyleKeyRef.current = nextKey;
    map.setStyle(buildMapStyle(mapTheme, themeMode));
  }, [mapTheme, themeMode]);

  // Sync ALL native WebGL layers (castles, dual-pin arc, filtered Canvas labels, selected pin, stamp pin, GPS dot)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleSeq === 0) return;

    const isDark = themeMode === "dark";
    const copy = UI_COPY[locale];

    // 1. Castles circle layer
    const castlesSrc = map.getSource("castles-src") as
      | maplibregl.GeoJSONSource
      | undefined;
    if (!castlesSrc) {
      if (map.isStyleLoaded()) installDataLayers(map, themeMode);
      return;
    }
    castlesSrc.setData(
      buildCastlesGeoJsonFrom(castles, checkIns, wishlistIds, selectedCastle)
    );

    // 2. Dual-pin connecting dashed arc
    const lineSrc = map.getSource("dual-pin-line-src") as
      | maplibregl.GeoJSONSource
      | undefined;
    if (lineSrc) {
      lineSrc.setData(buildDualPinArcFrom(selectedCastle, activeStampIdx));
    }

    // 3. Filtered castle labels (<= 24 castles) via 60fps WebGL Canvas sprites with collision avoidance!
    const filteredFeatures: GeoJSON.Feature[] = [];
    if (castles.length > 0 && castles.length <= 24) {
      for (const c of castles) {
        if (selectedCastle?.id === c.id) continue;
        const stamped = Boolean(checkIns[c.id]);
        const accent = stamped
          ? isDark
            ? "#E65947"
            : "#C43426"
          : c.series === "100"
            ? isDark
              ? "#F2EDE2"
              : "#1A1916"
            : isDark
              ? "#38BDF8"
              : "#0E7490";
        const imgKey = `pill-${c.id}-${locale}-${themeMode}-${stamped ? 1 : 0}`;
        if (!map.hasImage(imgKey)) {
          const sprite = createCastlePillSprite(
            c.code,
            getCastleName(c, locale),
            accent,
            isDark,
            false
          );
          map.addImage(imgKey, sprite, { pixelRatio: 2 });
          addedSpritesRef.current.add(imgKey);
        }
        filteredFeatures.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: [c.lng, c.lat] },
          properties: {
            id: c.id,
            imgKey,
            priority: stamped ? 1 : 2,
          },
        });
      }
    }
    (map.getSource("filtered-labels-src") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: filteredFeatures,
    });

    // 4. Selected Castle prominent pill sprite (60fps WebGL)
    const selectedFeatures: GeoJSON.Feature[] = [];
    if (selectedCastle) {
      const selKey = `sel-${selectedCastle.id}-${locale}-${themeMode}`;
      if (!map.hasImage(selKey)) {
        const sprite = createCastlePillSprite(
          selectedCastle.code,
          getCastleName(selectedCastle, locale),
          isDark ? "#E65947" : "#C43426",
          isDark,
          true
        );
        map.addImage(selKey, sprite, { pixelRatio: 2 });
        addedSpritesRef.current.add(selKey);
      }
      selectedFeatures.push({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [selectedCastle.lng, selectedCastle.lat],
        },
        properties: { id: selectedCastle.id, imgKey: selKey },
      });
    }
    (map.getSource("selected-pin-src") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: selectedFeatures,
    });

    // 5. Dual-Pin Stamp Spot vermilion "印" sprite (60fps WebGL)
    const stampFeatures: GeoJSON.Feature[] = [];
    if (selectedCastle) {
      const spot = selectedCastle.stamps[activeStampIdx] || selectedCastle.stamps[0];
      if (spot) {
        const labelText = spot.isOffsite
          ? `${copy.legendStampSpot} · ${formatDistance(spot.distanceFromCastleM)}`
          : copy.legendStampSpot;
        const stKey = `stamp-${selectedCastle.id}-${activeStampIdx}-${locale}-${themeMode}`;
        if (!map.hasImage(stKey)) {
          const sprite = createStampSpotSprite(labelText, isDark);
          map.addImage(stKey, sprite, { pixelRatio: 2 });
          addedSpritesRef.current.add(stKey);
        }
        stampFeatures.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: [spot.lng, spot.lat] },
          properties: { imgKey: stKey },
        });
      }
    }
    (map.getSource("stamp-pin-src") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: stampFeatures,
    });

    // 6. User GPS Dot (native WebGL)
    const userFeatures: GeoJSON.Feature[] = userCoords
      ? [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [userCoords.lng, userCoords.lat] },
            properties: {},
          },
        ]
      : [];
    (map.getSource("user-loc-src") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: userFeatures,
    });

    // 7. Trip Planner Route Polyline & Numbered Stop Badges (60fps WebGL)
    const tripStops = tripCastleIds
      .map((id) => CASTLE_BY_ID.get(id))
      .filter((c): c is Castle => Boolean(c));
    const routeLineFeatures: GeoJSON.Feature[] =
      tripStops.length >= 2
        ? [
            {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: tripStops.map((c) => [c.lng, c.lat]),
              },
              properties: {},
            },
          ]
        : [];
    (map.getSource("trip-route-line-src") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: routeLineFeatures,
    });

    const stopBadgeFeatures: GeoJSON.Feature[] = tripStops.map((c, idx) => {
      const num = idx + 1;
      const bKey = `trip-stop-${num}-${themeMode}`;
      if (!map.hasImage(bKey)) {
        const sp = createTripStopBadgeSprite(num, isDark);
        map.addImage(bKey, sp, { pixelRatio: 2 });
        addedSpritesRef.current.add(bKey);
      }
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [c.lng, c.lat] },
        properties: { id: c.id, imgKey: bKey },
      };
    });
    (map.getSource("trip-route-stops-src") as maplibregl.GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: stopBadgeFeatures,
    });

    // Prune unused WebGL sprites if user toggles locales/themes/filters extensively
    if (addedSpritesRef.current.size > 160) {
      const activeKeys = new Set<string>();
      for (const f of filteredFeatures) {
        if (typeof f.properties?.imgKey === "string") activeKeys.add(f.properties.imgKey);
      }
      for (const f of selectedFeatures) {
        if (typeof f.properties?.imgKey === "string") activeKeys.add(f.properties.imgKey);
      }
      for (const f of stampFeatures) {
        if (typeof f.properties?.imgKey === "string") activeKeys.add(f.properties.imgKey);
      }
      for (const f of stopBadgeFeatures) {
        if (typeof f.properties?.imgKey === "string") activeKeys.add(f.properties.imgKey);
      }
      for (const key of Array.from(addedSpritesRef.current)) {
        if (!activeKeys.has(key)) {
          if (map.hasImage(key)) map.removeImage(key);
          addedSpritesRef.current.delete(key);
        }
      }
    }

    map.triggerRepaint();
  }, [
    castles,
    checkIns,
    wishlistIds,
    selectedCastle,
    activeStampIdx,
    userCoords,
    tripCastleIds,
    locale,
    themeMode,
    styleSeq,
  ]);

  // Camera focus requests (each nonce executes once so Dark Mode / style changes never yank camera)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleSeq === 0 || !focusRequest) return;
    if (lastHandledFocusNonceRef.current === focusRequest.nonce) return;
    lastHandledFocusNonceRef.current = focusRequest.nonce;

    const padding = getMapPadding();

    if (focusRequest.type === "japan") {
      const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
      map.flyTo({
        center: JAPAN_DEFAULT_VIEW.center,
        zoom: isDesktop ? JAPAN_DEFAULT_VIEW.zoom : 4.4,
        padding: isDesktop
          ? {
              top: 60,
              bottom: 70,
              left: isDesktopSidebarOpen ? 390 : 40,
              right: 60,
            }
          : {
              top: 84,
              bottom: 120,
              left: 16,
              right: 16,
            },
        duration: 820,
      });
      return;
    }

    if (focusRequest.type === "fit-filtered") {
      const list = latestRef.current.castles;
      if (list.length === 1) {
        map.flyTo({
          center: [list[0].lng, list[0].lat],
          zoom: 11.5,
          padding,
          duration: 800,
        });
      } else if (list.length > 1) {
        const bounds = new maplibregl.LngLatBounds();
        for (const c of list) bounds.extend([c.lng, c.lat]);
        map.fitBounds(bounds, {
          padding: {
            top: padding.top + 36,
            bottom: padding.bottom + 36,
            left: padding.left + 36,
            right: padding.right + 36,
          },
          maxZoom: 11,
          duration: 850,
        });
      }
      return;
    }

    if (focusRequest.type === "fit-trip") {
      const stops = tripCastleIds
        .map((id) => CASTLE_BY_ID.get(id))
        .filter((c): c is Castle => Boolean(c));
      if (stops.length === 1) {
        map.flyTo({
          center: [stops[0].lng, stops[0].lat],
          zoom: 11.5,
          padding,
          duration: 800,
        });
      } else if (stops.length > 1) {
        const bounds = new maplibregl.LngLatBounds();
        for (const c of stops) bounds.extend([c.lng, c.lat]);
        map.fitBounds(bounds, {
          padding: {
            top: padding.top + 40,
            bottom: padding.bottom + 40,
            left: padding.left + 40,
            right: padding.right + 40,
          },
          maxZoom: 12,
          duration: 850,
        });
      }
      return;
    }

    if (focusRequest.type === "region" && focusRequest.regionId) {
      const reg = REGIONS.find((r) => r.id === focusRequest.regionId);
      if (reg) {
        map.flyTo({
          center: reg.center,
          zoom: reg.zoom,
          padding,
          duration: 820,
        });
      }
      return;
    }

    if (focusRequest.type === "user" && userCoords) {
      map.flyTo({
        center: [userCoords.lng, userCoords.lat],
        zoom: 10.5,
        padding,
        duration: 820,
      });
      return;
    }

    if (focusRequest.type === "castle" && selectedCastle) {
      const targetZoom = Math.max(
        map.getZoom(),
        selectedCastle.stamps[0]?.isOffsite ? 11.5 : 12.2
      );
      map.flyTo({
        center: [selectedCastle.lng, selectedCastle.lat],
        zoom: Math.min(targetZoom, 13.5),
        padding,
        duration: 800,
      });
      return;
    }

    if (focusRequest.type === "dual-pin" && selectedCastle) {
      const spot =
        selectedCastle.stamps[activeStampIdx] || selectedCastle.stamps[0];
      if (spot && spot.isOffsite) {
        const bounds = new maplibregl.LngLatBounds();
        bounds.extend([selectedCastle.lng, selectedCastle.lat]);
        bounds.extend([spot.lng, spot.lat]);
        map.fitBounds(bounds, {
          padding: {
            top: padding.top + 50,
            bottom: padding.bottom + 50,
            left: padding.left + 50,
            right: padding.right + 50,
          },
          maxZoom: 15,
          duration: 900,
        });
      } else if (spot) {
        map.flyTo({
          center: [spot.lng, spot.lat],
          zoom: 15.2,
          padding,
          duration: 820,
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest, styleSeq]);

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${
        themeMode === "dark" ? "bg-[#151411]" : "bg-[#E2EAEE]"
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />
      {themeMode === "light" && mapTheme === "washi" && (
        <div className="pointer-events-none absolute inset-0 bg-[#F6F2E8]/28 mix-blend-multiply" />
      )}
    </div>
  );
}

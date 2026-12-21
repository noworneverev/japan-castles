"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  X,
  RotateCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Contrast,
  Check,
} from "lucide-react";
import type { Locale, SealShape } from "@/types/castle";
import { UI_COPY } from "@/lib/i18n/translations";
import {
  encodeCanvasToWebpOrJpeg,
  fitImageDataUrlToBudget,
} from "@/lib/storage/castleStore";

interface StampCropModalProps {
  sourceUrl: string;
  locale: Locale;
  sealShape?: SealShape;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
  onError: (msg: string) => void;
}

const VIEW_SIZE = 280;
const EXPORT_SIZE = 840;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function computeGeometry(
  natW: number,
  natH: number,
  rotation: number,
  zoom: number
) {
  const isQuarterTurn = rotation % 180 !== 0;
  const effW = isQuarterTurn ? natH : natW;
  const effH = isQuarterTurn ? natW : natH;
  const baseScale = Math.max(VIEW_SIZE / effW, VIEW_SIZE / effH);
  const dispW = effW * baseScale * zoom;
  const dispH = effH * baseScale * zoom;
  const maxPanX = Math.max(0, (dispW - VIEW_SIZE) / 2);
  const maxPanY = Math.max(0, (dispH - VIEW_SIZE) / 2);
  return { baseScale, maxPanX, maxPanY };
}

/**
 * Natural stamp scan enhancement: brightens dim/yellowish notebook paper toward
 * clean warm washi white while gently intensifying vermilion/indigo ink contrast.
 * Implemented on ImageData so it works identically on iOS Safari and all browsers.
 */
function applyStampScanEnhance(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    // Gentle contrast + brightness lift
    r = clamp((r - 128) * 1.18 + 142, 0, 255);
    g = clamp((g - 128) * 1.18 + 142, 0, 255);
    b = clamp((b - 128) * 1.18 + 142, 0, 255);

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;

    // Clean low-chroma bright paper background toward warm washi white (#FBF9F3)
    if (chroma < 34 && lum > 158) {
      const t = clamp((lum - 158) / 86, 0, 1);
      const blend = t * t * 0.85;
      r = r + (251 - r) * blend;
      g = g + (249 - g) * blend;
      b = b + (243 - b) * blend;
    } else if (chroma >= 18) {
      // Gently enrich colored stamp ink (vermilion / indigo / purple / green)
      const sat = 1.24;
      r = clamp(lum + (r - lum) * sat, 0, 255);
      g = clamp(lum + (g - lum) * sat, 0, 255);
      b = clamp(lum + (b - lum) * sat, 0, 255);
    }

    d[i] = Math.round(r);
    d[i + 1] = Math.round(g);
    d[i + 2] = Math.round(b);
  }

  ctx.putImageData(imgData, 0, 0);
}

function drawCroppedStamp(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  outSize: number,
  params: {
    rotation: number;
    zoom: number;
    panX: number;
    panY: number;
    enhance: boolean;
  }
) {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return;

  const { baseScale } = computeGeometry(natW, natH, params.rotation, params.zoom);
  const outRatio = outSize / VIEW_SIZE;
  const drawScale = baseScale * params.zoom * outRatio;

  ctx.save();
  ctx.fillStyle = "#FBF9F3";
  ctx.fillRect(0, 0, outSize, outSize);
  ctx.translate(
    outSize / 2 + params.panX * outRatio,
    outSize / 2 + params.panY * outRatio
  );
  ctx.rotate((params.rotation * Math.PI) / 180);
  ctx.scale(drawScale, drawScale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -natW / 2, -natH / 2, natW, natH);
  ctx.restore();

  if (params.enhance) {
    applyStampScanEnhance(ctx, outSize, outSize);
  }
}

export function StampCropModal({
  sourceUrl,
  locale,
  sealShape,
  onCancel,
  onApply,
  onError,
}: StampCropModalProps) {
  const t = UI_COPY[locale];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [imgReady, setImgReady] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [enhance, setEnhance] = useState(false);
  const [applying, setApplying] = useState(false);

  // Active pointer tracking for 1-finger drag + 2-finger pinch zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    zoom: number;
    panX: number;
    panY: number;
  } | null>(null);

  const stateRef = useRef({ rotation, zoom, panX: pan.x, panY: pan.y });
  useEffect(() => {
    stateRef.current = { rotation, zoom, panX: pan.x, panY: pan.y };
  }, [rotation, zoom, pan]);

  // Load source image once
  useEffect(() => {
    let active = true;
    const img = new Image();
    if (/^https?:\/\//i.test(sourceUrl)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      if (!active) return;
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        onError("無效的圖片尺寸");
        return;
      }
      imgRef.current = img;
      setImgReady(true);
    };
    img.onerror = () => {
      if (!active) return;
      onError("無法讀取或解析此圖片格式");
    };
    img.src = sourceUrl;
    return () => {
      active = false;
    };
  }, [sourceUrl, onError]);

  // Escape closes only this cropper modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onCancel]);

  const applyZoom = useCallback((nextZoomRaw: number) => {
    const img = imgRef.current;
    const nextZoom = clamp(nextZoomRaw, MIN_ZOOM, MAX_ZOOM);
    if (!img) {
      setZoom(nextZoom);
      return;
    }
    const { rotation: rot, zoom: prevZoom, panX, panY } = stateRef.current;
    const ratio = prevZoom > 0 ? nextZoom / prevZoom : 1;
    const { maxPanX, maxPanY } = computeGeometry(
      img.naturalWidth,
      img.naturalHeight,
      rot,
      nextZoom
    );
    setZoom(nextZoom);
    setPan({
      x: clamp(panX * ratio, -maxPanX, maxPanX),
      y: clamp(panY * ratio, -maxPanY, maxPanY),
    });
  }, []);

  // Desktop mouse wheel zoom inside the crop stage
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      applyZoom(stateRef.current.zoom * factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyZoom]);

  // Live 2x Retina Canvas render
  useEffect(() => {
    if (!imgReady || !imgRef.current || !canvasRef.current) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pxSize = Math.round(VIEW_SIZE * dpr);
    const canvas = canvasRef.current;
    if (canvas.width !== pxSize || canvas.height !== pxSize) {
      canvas.width = pxSize;
      canvas.height = pxSize;
    }
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    drawCroppedStamp(ctx, imgRef.current, pxSize, {
      rotation,
      zoom,
      panX: pan.x,
      panY: pan.y,
      enhance,
    });
  }, [imgReady, rotation, zoom, pan, enhance]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: stateRef.current.panX,
        panY: stateRef.current.panY,
      };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        midX: (p1.x + p2.x) / 2,
        midY: (p1.y + p2.y) / 2,
        zoom: stateRef.current.zoom,
        panX: stateRef.current.panX,
        panY: stateRef.current.panY,
      };
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const img = imgRef.current;
    if (!img || !pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const start = pinchStartRef.current;
      const nextZoom = clamp(start.zoom * (dist / start.dist), MIN_ZOOM, MAX_ZOOM);
      const ratio = nextZoom / start.zoom;
      const { maxPanX, maxPanY } = computeGeometry(
        img.naturalWidth,
        img.naturalHeight,
        stateRef.current.rotation,
        nextZoom
      );
      setZoom(nextZoom);
      setPan({
        x: clamp(start.panX * ratio + (midX - start.midX), -maxPanX, maxPanX),
        y: clamp(start.panY * ratio + (midY - start.midY), -maxPanY, maxPanY),
      });
    } else if (pointersRef.current.size === 1 && dragStartRef.current) {
      const start = dragStartRef.current;
      const { maxPanX, maxPanY } = computeGeometry(
        img.naturalWidth,
        img.naturalHeight,
        stateRef.current.rotation,
        stateRef.current.zoom
      );
      setPan({
        x: clamp(start.panX + (e.clientX - start.x), -maxPanX, maxPanX),
        y: clamp(start.panY + (e.clientY - start.y), -maxPanY, maxPanY),
      });
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      dragStartRef.current = {
        x: remaining.x,
        y: remaining.y,
        panX: stateRef.current.panX,
        panY: stateRef.current.panY,
      };
      pinchStartRef.current = null;
    } else {
      dragStartRef.current = null;
      pinchStartRef.current = null;
    }
  };

  const handleRotate90 = () => {
    const img = imgRef.current;
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    if (!img) return;
    // Preserve visual stamp position when rotating 90 deg clockwise
    const rotPanX = -pan.y;
    const rotPanY = pan.x;
    const { maxPanX, maxPanY } = computeGeometry(
      img.naturalWidth,
      img.naturalHeight,
      nextRot,
      zoom
    );
    setPan({
      x: clamp(rotPanX, -maxPanX, maxPanX),
      y: clamp(rotPanY, -maxPanY, maxPanY),
    });
  };

  const handleReset = () => {
    setRotation(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setEnhance(false);
  };

  const handleApplyCrop = async () => {
    const img = imgRef.current;
    if (!img || applying) return;
    setApplying(true);
    try {
      const outCanvas = document.createElement("canvas");
      outCanvas.width = EXPORT_SIZE;
      outCanvas.height = EXPORT_SIZE;
      const ctx = outCanvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        onError("無法處理裁切畫布");
        setApplying(false);
        return;
      }
      drawCroppedStamp(ctx, img, EXPORT_SIZE, {
        rotation,
        zoom,
        panX: pan.x,
        panY: pan.y,
        enhance,
      });
      const rawEncoded = encodeCanvasToWebpOrJpeg(outCanvas, 0.84);
      // Guarantee cropped stamp fits cleanly within Firestore Rules (<= 260,000 chars)
      const encoded = await fitImageDataUrlToBudget(rawEncoded, 260_000, [
        { maxDim: 760, quality: 0.76 },
        { maxDim: 640, quality: 0.7 },
        { maxDim: 520, quality: 0.62 },
      ]);
      onApply(encoded);
    } catch {
      onError("裁切圖片時發生錯誤");
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/70 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="crop-modal-title"
        className="washi-surface border-washi-strong flex w-full max-w-md flex-col overflow-hidden overscroll-contain rounded-t-3xl border pb-[env(safe-area-inset-bottom,0px)] shadow-2xl sm:rounded-2xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-washi flex items-center justify-between border-b px-5 py-3.5">
          <div>
            <h3
              id="crop-modal-title"
              className="text-ink font-editorial text-base font-bold"
            >
              {t.cropStampTitle}
            </h3>
            <p className="text-ink-soft mt-0.5 text-[11px]">{t.cropStampHint}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-ink-muted inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition hover:bg-[var(--washi-tint)] hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive 1:1 Cropper Stage */}
        <div className="flex flex-col items-center gap-4 px-5 py-5">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
            className="relative cursor-grab touch-none select-none overflow-hidden rounded-2xl border-2 border-[var(--shuniku)] bg-[#FBF9F3] shadow-inner active:cursor-grabbing"
          >
            <canvas
              ref={canvasRef}
              style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
              className="block h-full w-full"
            />

            {!imgReady && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#FBF9F3]/90 text-xs text-[#5B564C]">
                {t.processingPhoto}
              </div>
            )}

            {/* Subtle Alignment Guide Overlay (Grid + Corner Brackets + Optional Round Guide) */}
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute inset-x-0 top-1/3 h-px bg-[#B93728]/20" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-[#B93728]/20" />
              <div className="absolute inset-y-0 left-1/3 w-px bg-[#B93728]/20" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-[#B93728]/20" />
              {sealShape === "round" && (
                <div className="absolute inset-3 rounded-full border border-dashed border-[#B93728]/45" />
              )}
              <span className="absolute left-2 top-2 h-4 w-4 border-l-2 border-t-2 border-[#B93728]" />
              <span className="absolute right-2 top-2 h-4 w-4 border-r-2 border-t-2 border-[#B93728]" />
              <span className="absolute bottom-2 left-2 h-4 w-4 border-b-2 border-l-2 border-[#B93728]" />
              <span className="absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-[#B93728]" />
            </div>
          </div>

          {/* Zoom Slider */}
          <div className="flex w-full max-w-[300px] items-center gap-2.5">
            <button
              type="button"
              onClick={() => applyZoom(zoom - 0.25)}
              disabled={zoom <= MIN_ZOOM}
              className="text-ink-muted hover:text-ink rounded-lg p-1 disabled:opacity-35"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.05}
              value={zoom}
              onChange={(e) => applyZoom(parseFloat(e.target.value))}
              aria-label={t.cropZoomLabel}
              className="h-1.5 flex-1 cursor-pointer accent-[var(--shuniku)]"
            />
            <button
              type="button"
              onClick={() => applyZoom(zoom + 0.25)}
              disabled={zoom >= MAX_ZOOM}
              className="text-ink-muted hover:text-ink rounded-lg p-1 disabled:opacity-35"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <span className="text-ink-soft w-9 text-right font-tabular text-[11px]">
              {zoom.toFixed(1)}×
            </span>
          </div>

          {/* Rotate, Scan Enhance & Reset Controls */}
          <div className="flex w-full max-w-[300px] items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleRotate90}
              className="border-washi-strong bg-washi-base text-ink hover:border-[var(--shuniku)] inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{t.cropRotateBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setEnhance((v) => !v)}
              aria-pressed={enhance}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                enhance
                  ? "border-[var(--shuniku)] bg-shuniku-tint text-shuniku font-semibold"
                  : "border-washi-strong bg-washi-base text-ink hover:border-[var(--shuniku)]"
              }`}
            >
              <Contrast className="h-3.5 w-3.5" />
              <span>{t.cropEnhanceBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              title={t.cropResetBtn}
              aria-label={t.cropResetBtn}
              className="border-washi bg-washi-base text-ink-muted hover:text-ink inline-flex items-center justify-center rounded-xl border p-2 transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="border-washi flex items-center gap-2.5 border-t px-5 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            className="border-washi-strong text-ink-muted hover:text-ink rounded-xl border px-4 py-2.5 text-xs font-medium transition"
          >
            {t.cropCancelBtn}
          </button>
          <button
            type="button"
            disabled={!imgReady || applying}
            onClick={handleApplyCrop}
            className="bg-shuniku inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-[#FBF9F3] shadow-xs transition hover:bg-[var(--shuniku-dark)] disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            <span>{t.cropApplyBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

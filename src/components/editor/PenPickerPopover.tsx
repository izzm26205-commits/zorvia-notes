"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Lock, RotateCcw, Sparkles, X } from "lucide-react";
import {
  BRUSH_CATEGORIES,
  clampWidthMm,
  mmToLogicalPx,
  PEN_CATALOG,
  type BrushCategory,
  type BrushDefinition,
} from "@/lib/brushes/penCatalog";
import { renderStroke } from "@/lib/brushes/strokeRenderer";
import { useTranslation } from "@/hooks/useTranslation";
import type { StrokePoint, StrokeRecord } from "@/lib/db/zorviaDb";

interface PenPickerPopoverProps {
  open: boolean;
  filterGroup?: "all" | "pen" | "highlighter";
  activeBrushId: string;
  activeColor: string;
  widthMm: number;
  opacity: number;
  stabilization: number;
  isDarkPaper: boolean;
  onSelectBrush: (brush: BrushDefinition) => void;
  onUpdateSettings: (patch: {
    widthMm?: number;
    opacity?: number;
    stabilization?: number;
  }) => void;
  onResetSettings: () => void;
  onLockedBrushClick: (brush: BrushDefinition) => void;
  onClose: () => void;
}

function BrushStrokePreview({
  brush,
  color,
  widthMm,
  opacity,
  isDarkPaper,
}: {
  brush: BrushDefinition;
  color: string;
  widthMm: number;
  opacity: number;
  isDarkPaper: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 280;
    const h = 58;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const points: StrokePoint[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = 18 + t * (w - 36);
      const y = h * 0.5 + Math.sin(t * Math.PI * 2.2) * 14;
      const pressure = 0.28 + Math.sin(t * Math.PI) * 0.68;
      points.push({
        x,
        y,
        pressure,
        tiltX: brush.tiltSensitivity > 0.3 ? 18 : 0,
        tiltY: brush.tiltSensitivity > 0.3 ? 12 : 0,
        timestamp: i * 14,
      });
    }

    const sampleStroke: StrokeRecord = {
      id: "preview",
      pageId: "preview",
      notebookId: "preview",
      brushId: brush.id,
      color,
      width: Math.min(28, mmToLogicalPx(widthMm) * 0.72),
      opacity,
      points,
      blendMode: brush.blendMode,
      layer: brush.layer,
      dashPattern: brush.dashPattern,
      nibAngleDeg: brush.nibAngleDeg,
      nibRatio: brush.nibRatio,
      grainStrength: brush.grainStrength,
      glowBlur: brush.glowBlur,
      createdAt: 0,
    };

    renderStroke(ctx, sampleStroke, isDarkPaper);
  }, [brush, color, widthMm, opacity, isDarkPaper]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-[58px] rounded-xl"
      style={{
        backgroundColor: isDarkPaper ? "#151026" : "#FFFFFF",
      }}
    />
  );
}

export function PenPickerPopover({
  open,
  filterGroup = "all",
  activeBrushId,
  activeColor,
  widthMm,
  opacity,
  stabilization,
  isDarkPaper,
  onSelectBrush,
  onUpdateSettings,
  onResetSettings,
  onLockedBrushClick,
  onClose,
}: PenPickerPopoverProps) {
  const { t, locale } = useTranslation();
  const [category, setCategory] = useState<BrushCategory | "all">(
    filterGroup === "highlighter" ? "highlighters" : "all"
  );

  const activeBrush = useMemo(
    () => PEN_CATALOG.find((b) => b.id === activeBrushId) ?? PEN_CATALOG[0],
    [activeBrushId]
  );

  const filteredBrushes = useMemo(() => {
    return PEN_CATALOG.filter((b) => {
      if (category !== "all") return b.category === category;
      return true;
    }).sort((a, b) => Number(a.isPro) - Number(b.isPro));
  }, [category]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-x-3 top-32 sm:absolute sm:inset-x-auto sm:start-0 sm:top-full sm:mt-2 z-[55] sm:w-[372px] max-h-[76vh] zorvia-dropdown rounded-3xl flex flex-col overflow-hidden"
      role="dialog"
      aria-label={t.editor.canvas.brushesTitle}
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[var(--text-primary)] truncate">
              {t.editor.canvas.brushesTitle}
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
              {t.editor.canvas.freeUnlockedBadge}
            </span>
          </div>
          <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
            {t.editor.canvas.proStagedBadge}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live Preview + Sliders */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] space-y-2.5 shrink-0 bg-violet-500/[0.04]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-[var(--text-primary)] truncate">
            {locale === "ar" ? activeBrush.nameAr : activeBrush.nameEn}
          </span>
          <button
            type="button"
            onClick={onResetSettings}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-[var(--text-muted)] hover:text-violet-500 hover:bg-violet-500/10 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            {t.editor.canvas.resetBrush}
          </button>
        </div>

        <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] shadow-inner">
          <BrushStrokePreview
            brush={activeBrush}
            color={activeColor}
            widthMm={widthMm}
            opacity={opacity}
            isDarkPaper={isDarkPaper}
          />
        </div>

        {/* Sliders */}
        <div className="grid grid-cols-1 gap-2">
          <label className="flex items-center gap-2 text-[11px]">
            <span className="w-20 font-semibold text-[var(--text-secondary)] shrink-0">
              {t.editor.canvas.thicknessLabel}
            </span>
            <input
              type="range"
              min={0.5}
              max={30}
              step={0.1}
              value={widthMm}
              onChange={(e) =>
                onUpdateSettings({ widthMm: clampWidthMm(parseFloat(e.target.value)) })
              }
              className="flex-1 accent-violet-500 cursor-pointer"
            />
            <span className="w-12 text-end font-mono font-bold text-[var(--text-primary)] shrink-0">
              {widthMm.toFixed(1)}mm
            </span>
          </label>

          <label className="flex items-center gap-2 text-[11px]">
            <span className="w-20 font-semibold text-[var(--text-secondary)] shrink-0">
              {t.editor.canvas.opacityLabel}
            </span>
            <input
              type="range"
              min={10}
              max={100}
              step={1}
              value={Math.round(opacity * 100)}
              onChange={(e) =>
                onUpdateSettings({ opacity: parseInt(e.target.value, 10) / 100 })
              }
              className="flex-1 accent-violet-500 cursor-pointer"
            />
            <span className="w-12 text-end font-mono font-bold text-[var(--text-primary)] shrink-0">
              {Math.round(opacity * 100)}%
            </span>
          </label>

          <label className="flex items-center gap-2 text-[11px]">
            <span className="w-20 font-semibold text-[var(--text-secondary)] shrink-0">
              {t.editor.canvas.stabilizationLabel}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(stabilization * 100)}
              onChange={(e) =>
                onUpdateSettings({
                  stabilization: parseInt(e.target.value, 10) / 100,
                })
              }
              className="flex-1 accent-violet-500 cursor-pointer"
            />
            <span className="w-12 text-end font-mono font-bold text-[var(--text-primary)] shrink-0">
              {Math.round(stabilization * 100)}%
            </span>
          </label>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center gap-1 overflow-x-auto shrink-0">
        {BRUSH_CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-2.5 h-7 rounded-full text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                active
                  ? "zorvia-btn-primary"
                  : "text-[var(--text-secondary)] hover:bg-violet-500/12"
              }`}
            >
              {locale === "ar" ? cat.labelAr : cat.labelEn}
            </button>
          );
        })}
      </div>

      {/* Brushes List (14 Free First + 22 Staged Pro/VIP) */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filteredBrushes.map((brush) => {
          const isActive = brush.id === activeBrushId && !brush.isPro;
          return (
            <button
              key={brush.id}
              type="button"
              onClick={() => {
                if (brush.isPro) {
                  onLockedBrushClick(brush);
                } else {
                  onSelectBrush(brush);
                }
              }}
              className={`w-full px-3 py-2 rounded-2xl border flex items-center gap-2.5 text-start transition-all cursor-pointer ${
                isActive
                  ? "border-violet-500 bg-violet-500/15 ring-1 ring-violet-500/35"
                  : brush.isPro
                    ? "border-[var(--border-subtle)] bg-[var(--bg-input)]/60 opacity-75 hover:opacity-95 hover:border-amber-400/40"
                    : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-violet-400/50"
              }`}
            >
              {/* Tip swatch badge */}
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border border-[var(--border-subtle)]"
                style={{
                  backgroundColor: isActive
                    ? activeColor
                    : brush.recommendedColor ?? (brush.isPro ? "#475569" : "#7C3AED"),
                }}
              >
                {brush.isPro ? (
                  <Lock className="w-3.5 h-3.5 text-white/95" />
                ) : (
                  <span
                    className="block rounded-full bg-white/95"
                    style={{
                      width:
                        brush.tipGeometry === "calligraphy" ||
                        brush.tipGeometry === "chisel"
                          ? "14px"
                          : `${Math.max(4, Math.min(16, brush.defaultWidthMm * 1.8))}px`,
                      height:
                        brush.tipGeometry === "calligraphy" ||
                        brush.tipGeometry === "chisel"
                          ? "5px"
                          : `${Math.max(4, Math.min(16, brush.defaultWidthMm * 1.8))}px`,
                      transform:
                        brush.tipGeometry === "calligraphy"
                          ? `rotate(-${brush.nibAngleDeg ?? 45}deg)`
                          : brush.tipGeometry === "chisel"
                            ? "rotate(-30deg)"
                            : undefined,
                    }}
                  />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {locale === "ar" ? brush.nameAr : brush.nameEn}
                  </span>
                  {brush.isPro ? (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-500/18 text-amber-600 dark:text-amber-300 border border-amber-500/35 shrink-0">
                      <Lock className="w-2.5 h-2.5" />
                      {brush.tier === "vip"
                        ? t.editor.canvas.vipBadge
                        : t.editor.canvas.proBadge}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 shrink-0">
                      <Sparkles className="w-2.5 h-2.5" />
                      {t.editor.canvas.freeBadge}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                  {locale === "ar" ? brush.descAr : brush.descEn}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

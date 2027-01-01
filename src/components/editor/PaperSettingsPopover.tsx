"use client";

import React, { useState } from "react";
import {
  Check,
  LayoutTemplate,
  Maximize2,
  RectangleHorizontal,
  RectangleVertical,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { PageOrientation } from "@/lib/db/zorviaDb";
import {
  getTemplateById,
  PAPER_STATS,
  SPACING_PRESETS,
} from "@/lib/templates/paperCatalog";
import { isLightColor } from "@/lib/brushes/colorUtils";
import { ProColorStudio } from "@/components/editor/ProColorStudio";

const PURE_WHITE = "#FFFFFF";
const PURE_OLED_BLACK = "#000000";

interface PaperSettingsPopoverProps {
  open: boolean;
  pageCount: number;
  templateId: string;
  backgroundColor: string;
  spacingMm: number;
  lineOpacity: number;
  orientation: PageOrientation;
  paperEdgeToEdge: boolean;
  classNameOverride?: string;
  style?: React.CSSProperties;
  onToggleEdgeToEdge: () => void;
  onLiveColorChange?: (hex: string) => void;
  onNotify?: (msg: string) => void;
  onApply: (
    patch: {
      backgroundColor: string;
      paperSpacingMm: number;
      paperLineOpacity: number;
      orientation: PageOrientation;
    },
    scope: "current" | "all"
  ) => Promise<void>;
  onOpenTemplateGallery: () => void;
  onClose: () => void;
}

export function PaperSettingsPopover({
  open,
  pageCount,
  templateId,
  backgroundColor,
  spacingMm,
  lineOpacity,
  orientation,
  paperEdgeToEdge,
  classNameOverride,
  style,
  onToggleEdgeToEdge,
  onLiveColorChange,
  onNotify,
  onApply,
  onOpenTemplateGallery,
  onClose,
}: PaperSettingsPopoverProps) {
  if (!open) return null;
  // Omit backgroundColor from resetKey so dragging the custom wheel never remounts the picker
  const resetKey = `${templateId}-${spacingMm}-${lineOpacity}-${orientation}`;
  return (
    <PaperSettingsPopoverInner
      key={resetKey}
      pageCount={pageCount}
      templateId={templateId}
      backgroundColor={backgroundColor}
      spacingMm={spacingMm}
      lineOpacity={lineOpacity}
      orientation={orientation}
      paperEdgeToEdge={paperEdgeToEdge}
      classNameOverride={classNameOverride}
      style={style}
      onToggleEdgeToEdge={onToggleEdgeToEdge}
      onLiveColorChange={onLiveColorChange}
      onNotify={onNotify}
      onApply={onApply}
      onOpenTemplateGallery={onOpenTemplateGallery}
      onClose={onClose}
    />
  );
}

function PaperSettingsPopoverInner({
  pageCount,
  templateId,
  backgroundColor,
  spacingMm,
  lineOpacity,
  orientation,
  paperEdgeToEdge,
  classNameOverride,
  style,
  onToggleEdgeToEdge,
  onLiveColorChange,
  onNotify,
  onApply,
  onOpenTemplateGallery,
  onClose,
}: Omit<PaperSettingsPopoverProps, "open">) {
  const { t, locale } = useTranslation();
  const tpl = getTemplateById(templateId);

  const [color, setColor] = useState(
    (backgroundColor || tpl.defaultBg || PURE_WHITE).toUpperCase()
  );
  const [customPickerOpen, setCustomPickerOpen] = useState(false);
  const [spacing, setSpacing] = useState(spacingMm);
  const [opacity, setOpacity] = useState(lineOpacity);
  const [orient, setOrient] = useState<PageOrientation>(orientation);
  const [applying, setApplying] = useState(false);

  const isWhite = color === PURE_WHITE;
  const isOledBlack = color === PURE_OLED_BLACK;
  const isCustomColor = !isWhite && !isOledBlack;

  const selectPaperColor = (hex: string) => {
    const upper = hex.toUpperCase();
    setColor(upper);
    onLiveColorChange?.(upper);
  };

  const handleApply = async (scope: "current" | "all") => {
    setApplying(true);
    try {
      await onApply(
        {
          backgroundColor: color,
          paperSpacingMm: spacing,
          paperLineOpacity: opacity,
          orientation: orient,
        },
        scope
      );
      onClose();
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      data-testid="paper-settings-popover"
      role="dialog"
      aria-label={t.editor.paper.settingsTitle}
      style={style}
      className={
        classNameOverride ??
        "fixed inset-x-3 top-16 sm:inset-x-auto sm:end-4 sm:w-[348px] max-h-[calc(100vh-5rem)] overflow-y-auto z-[60] zorvia-dropdown rounded-3xl p-4 space-y-4 shadow-2xl border border-[var(--border-glass)]"
      }
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-500 shrink-0">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-[var(--text-primary)] truncate">
              {t.editor.paper.settingsTitle}
            </h3>
            <p className="text-[10px] text-[var(--text-muted)] truncate">
              {locale === "ar" ? tpl.nameAr : tpl.nameEn}
            </p>
          </div>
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

      {/* Quick Link to 105 Paper Templates */}
      <button
        type="button"
        data-testid="open-105-templates-btn"
        onClick={() => {
          onClose();
          onOpenTemplateGallery();
        }}
        className="w-full h-9 px-3 rounded-xl border border-violet-500/40 bg-violet-500/12 hover:bg-violet-500/20 text-violet-700 dark:text-violet-200 text-xs font-bold flex items-center justify-between cursor-pointer transition-all"
      >
        <span className="flex items-center gap-2">
          <LayoutTemplate className="w-3.5 h-3.5" />
          {t.editor.paper.browseAllTemplates}
        </span>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-violet-500/20">
          {PAPER_STATS.total}
        </span>
      </button>

      {/* Orientation Switch */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-bold text-[var(--text-secondary)]">
          {t.workspace.orientationLabel}
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="paper-orient-landscape"
            onClick={() => setOrient("landscape")}
            className={`h-9 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              orient === "landscape"
                ? "bg-violet-500/20 border-violet-500/60 text-violet-700 dark:text-violet-200"
                : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            <RectangleHorizontal className="w-3.5 h-3.5" />
            {t.workspace.landscape}
          </button>
          <button
            type="button"
            data-testid="paper-orient-portrait"
            onClick={() => setOrient("portrait")}
            className={`h-9 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              orient === "portrait"
                ? "bg-violet-500/20 border-violet-500/60 text-violet-700 dark:text-violet-200"
                : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            <RectangleVertical className="w-3.5 h-3.5" />
            {t.workspace.portrait}
          </button>
        </div>
      </div>

      {/* Edge-to-Edge Full-Screen Paper Fit Toggle */}
      <button
        type="button"
        data-testid="paper-edge-to-edge-toggle"
        aria-pressed={paperEdgeToEdge}
        onClick={onToggleEdgeToEdge}
        className={`w-full min-h-[40px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-start cursor-pointer transition-all ${
          paperEdgeToEdge
            ? "bg-emerald-500/16 border-emerald-400/55 text-emerald-700 dark:text-emerald-200"
            : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-emerald-400/40"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Maximize2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span className="min-w-0">
            <span className="block text-[11px] font-bold truncate">
              {t.editor.paper.edgeToEdgeTitle}
            </span>
            <span className="block text-[9px] opacity-75 truncate">
              {paperEdgeToEdge
                ? t.editor.paper.edgeToEdgeDesc
                : t.editor.paper.marginsModeLabel}
            </span>
          </span>
        </span>
        <span
          className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 ${
            paperEdgeToEdge
              ? "bg-emerald-500 text-slate-950"
              : "bg-black/10 dark:bg-white/10 text-[var(--text-muted)]"
          }`}
        >
          {paperEdgeToEdge ? "FULL" : "MARGIN"}
        </span>
      </button>

      {/* Paper Color Picker — STRICTLY 3 ICONS ONLY: Pure White, Pure OLED Black, Custom Spectrum Wheel */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-bold text-[var(--text-secondary)] whitespace-nowrap">
              {t.editor.paper.baseColorLabel}
            </span>
            <span className="font-mono text-[10px] text-[var(--text-muted)] uppercase">
              {color}
            </span>
          </div>

          <div
            data-testid="paper-color-icons"
            className="flex items-center gap-2 shrink-0"
          >
            {/* 1. Pure White (#FFFFFF) */}
            <button
              type="button"
              data-testid="paper-color-white"
              title={t.editor.paper.paperWhite}
              aria-label={t.editor.paper.paperWhite}
              aria-pressed={isWhite}
              onClick={() => selectPaperColor(PURE_WHITE)}
              className={`w-7 h-7 rounded-full border flex items-center justify-center transition-transform cursor-pointer shadow-sm ${
                isWhite
                  ? "scale-110 ring-2 ring-violet-500 border-violet-500"
                  : "border-slate-400/60 hover:scale-105"
              }`}
              style={{ backgroundColor: PURE_WHITE }}
            >
              {isWhite && <Check className="w-3.5 h-3.5 text-slate-900" />}
            </button>

            {/* 2. Pure OLED Black (#000000) */}
            <button
              type="button"
              data-testid="paper-color-oled-black"
              title={t.editor.paper.paperOledBlack}
              aria-label={t.editor.paper.paperOledBlack}
              aria-pressed={isOledBlack}
              onClick={() => selectPaperColor(PURE_OLED_BLACK)}
              className={`w-7 h-7 rounded-full border flex items-center justify-center transition-transform cursor-pointer shadow-sm ${
                isOledBlack
                  ? "scale-110 ring-2 ring-violet-500 border-violet-400"
                  : "border-white/30 hover:scale-105"
              }`}
              style={{ backgroundColor: PURE_OLED_BLACK }}
            >
              {isOledBlack && <Check className="w-3.5 h-3.5 text-white" />}
            </button>

            {/* 3. Rainbow/Spectrum Custom Color Wheel Icon */}
            <button
              type="button"
              data-testid="paper-color-custom-wheel"
              title={t.editor.paper.customColorLabel}
              aria-label={t.editor.paper.customColorLabel}
              aria-expanded={customPickerOpen}
              onClick={() => setCustomPickerOpen((v) => !v)}
              className={`w-7 h-7 rounded-full p-[2px] flex items-center justify-center transition-transform cursor-pointer shadow-sm ${
                customPickerOpen || isCustomColor
                  ? "scale-110 ring-2 ring-violet-500"
                  : "hover:scale-105"
              }`}
              style={{
                background:
                  "conic-gradient(#f43f5e, #f59e0b, #eab308, #22c55e, #06b6d4, #6366f1, #a855f7, #f43f5e)",
              }}
            >
              <span
                className="w-full h-full rounded-full flex items-center justify-center border border-white/80"
                style={{
                  backgroundColor: isCustomColor ? color : "transparent",
                }}
              >
                {isCustomColor && (
                  <Check
                    className={`w-3 h-3 ${
                      isLightColor(color) ? "text-slate-900" : "text-white"
                    }`}
                  />
                )}
              </span>
            </button>
          </div>
        </div>

        {/* Expanded Full-Spectrum Custom Color & Shade Studio (Applies Immediately to Infinite Paper) */}
        {customPickerOpen && (
          <div className="rounded-2xl border border-violet-400/35 bg-[var(--bg-canvas-secondary)]/85 p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold text-violet-600 dark:text-violet-300">
                {t.editor.paper.customColorLabel}
              </span>
              <span className="text-[var(--text-muted)]">
                {t.editor.paper.paperLiveApplied}
              </span>
            </div>
            <ProColorStudio
              color={color}
              onChange={selectPaperColor}
              compact
              showFavorites
              onNotify={onNotify}
              testId="paper-pro-color-studio"
            />
          </div>
        )}
      </div>

      {/* Line / Grid Spacing (6mm / 8mm / 10mm / Custom) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-[var(--text-secondary)]">
            {t.editor.paper.spacingLabel}
          </span>
          <span className="font-mono font-bold text-[var(--text-primary)]">
            {spacing}mm
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {SPACING_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setSpacing(preset.mm)}
              className={`h-8 rounded-lg border text-[11px] font-bold cursor-pointer ${
                spacing === preset.mm
                  ? "bg-violet-600 text-white border-violet-500"
                  : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-violet-400/50"
              }`}
            >
              {locale === "ar" ? preset.labelAr : preset.labelEn}
            </button>
          ))}
        </div>
        <input
          type="range"
          aria-label={t.editor.paper.spacingLabel}
          min={4}
          max={20}
          step={1}
          value={spacing}
          onChange={(e) => setSpacing(parseInt(e.target.value, 10))}
          className="w-full accent-violet-500 cursor-pointer"
        />
      </div>

      {/* Line Opacity Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-[var(--text-secondary)]">
            {t.editor.paper.opacityLabel}
          </span>
          <span className="font-mono font-bold text-[var(--text-primary)]">
            {Math.round(opacity * 100)}%
          </span>
        </div>
        <input
          type="range"
          aria-label={t.editor.paper.opacityLabel}
          min={10}
          max={100}
          step={5}
          value={Math.round(opacity * 100)}
          onChange={(e) => setOpacity(parseInt(e.target.value, 10) / 100)}
          className="w-full accent-sky-500 cursor-pointer"
        />
      </div>

      {/* Apply Scope Actions: Current Page or All Pages */}
      <div className="pt-2 border-t border-[var(--border-subtle)] grid grid-cols-2 gap-2">
        <button
          type="button"
          data-testid="paper-apply-current"
          disabled={applying}
          onClick={() => handleApply("current")}
          className="zorvia-btn-primary h-9 rounded-xl text-[11px] font-bold disabled:opacity-50 cursor-pointer"
        >
          {t.editor.paper.applyCurrentPage}
        </button>
        <button
          type="button"
          data-testid="paper-apply-all"
          disabled={applying}
          onClick={() => handleApply("all")}
          className="h-9 rounded-xl border border-violet-500/45 bg-violet-500/12 hover:bg-violet-500/20 text-violet-700 dark:text-violet-200 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
        >
          {t.editor.paper.applyAllPages} ({pageCount})
        </button>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { Check, Expand, Maximize2, Palette, Sparkles, X } from "lucide-react";
import {
  PDF_MARGIN_COLORS,
  PDF_MARGIN_PATTERNS,
  PDF_MARGIN_PRESETS,
  type PdfMarginConfig,
  type PdfMarginPattern,
} from "@/lib/pdf/pdfMarginConfig";
import { isDarkPaperColor } from "@/lib/templates/paperTemplates";

export interface PdfMarginPopoverProps {
  open: boolean;
  config: PdfMarginConfig;
  pdfPageCount: number;
  dockPosition?: "top" | "left";
  onChange: (patch: Partial<PdfMarginConfig>) => void;
  onApplyAllPdfPages: () => void;
  onFitWithMargins: () => void;
  onFitPdfOnly: () => void;
  onClose: () => void;
}

export function PdfMarginPopover({
  open,
  config,
  pdfPageCount,
  dockPosition = "top",
  onChange,
  onApplyAllPdfPages,
  onFitWithMargins,
  onFitPdfOnly,
  onClose,
}: PdfMarginPopoverProps) {
  if (!open) return null;

  const isDark = isDarkPaperColor(config.color);

  const handlePresetClick = (color: string, pattern: PdfMarginPattern) => {
    onChange({
      enabled: true,
      color: color.toUpperCase(),
      pattern,
    });
  };

  return (
    <div
      data-testid="pdf-margin-popover"
      role="dialog"
      aria-label="إعدادات مساحة الشرح الجانبية"
      onClick={(e) => e.stopPropagation()}
      className={`z-[64] zorvia-dropdown rounded-2xl p-3.5 shadow-2xl border border-emerald-400/45 w-[min(92vw,310px)] space-y-3 ${
        dockPosition === "left"
          ? "fixed left-[60px] top-44 sm:absolute sm:left-full sm:top-0 sm:ml-2.5"
          : "absolute start-1/2 -translate-x-1/2 sm:start-auto sm:translate-x-0 sm:end-4 top-full mt-2"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-500 shrink-0">
            <Expand className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-xs font-extrabold text-[var(--text-primary)] truncate">
              خلفية السبورة المحيطة / الجانبية
            </h3>
            <p className="text-[10px] text-[var(--text-muted)] truncate">
              مساحة لا نهائية في جميع الجهات دون تصغير الـ PDF
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق"
          className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live Preview Mini Card */}
      <div
        className="h-14 rounded-xl border border-black/15 dark:border-white/15 relative overflow-hidden flex items-center justify-center p-1.5"
        style={{
          backgroundColor: config.color,
          backgroundImage:
            config.pattern === "lined"
              ? `repeating-linear-gradient(to bottom, transparent 0, transparent 9px, ${
                  isDark ? "rgba(196,181,253,0.28)" : "rgba(51,65,85,0.2)"
                } 9px, ${
                  isDark ? "rgba(196,181,253,0.28)" : "rgba(51,65,85,0.2)"
                } 10px)`
              : config.pattern === "grid"
                ? `linear-gradient(to right, ${
                    isDark ? "rgba(196,181,253,0.24)" : "rgba(51,65,85,0.16)"
                  } 1px, transparent 1px), linear-gradient(to bottom, ${
                    isDark ? "rgba(196,181,253,0.24)" : "rgba(51,65,85,0.16)"
                  } 1px, transparent 1px)`
                : config.pattern === "dots"
                  ? `radial-gradient(${
                      isDark ? "rgba(216,180,254,0.4)" : "rgba(51,65,85,0.34)"
                    } 1px, transparent 1px)`
                  : undefined,
          backgroundSize:
            config.pattern === "grid" || config.pattern === "dots"
              ? "10px 10px"
              : undefined,
        }}
      >
        <div className="w-10 h-10 bg-white rounded border border-slate-300/80 shadow-sm flex items-center justify-center text-[8px] font-black text-slate-600">
          PDF
        </div>
      </div>

      {/* One-Tap Presets */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[var(--text-secondary)]">
          <Palette className="w-3 h-3 text-emerald-500" />
          <span>خلفية مساحة الكتابة</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {PDF_MARGIN_PRESETS.map((preset) => {
            const selected =
              config.color.toUpperCase() === preset.color.toUpperCase() &&
              config.pattern === preset.pattern;
            const pDark = isDarkPaperColor(preset.color);
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`pdf-margin-preset-${preset.id}`}
                onClick={() => handlePresetClick(preset.color, preset.pattern)}
                className={`rounded-xl p-1.5 border flex items-center gap-1.5 transition-all cursor-pointer text-start ${
                  selected
                    ? "border-emerald-400 bg-emerald-500/18 ring-1 ring-emerald-400/50"
                    : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-emerald-400/45"
                }`}
              >
                <span
                  className="w-5 h-5 rounded-md border border-black/15 shrink-0 flex items-center justify-center relative overflow-hidden"
                  style={{
                    backgroundColor: preset.color,
                    backgroundImage:
                      preset.pattern === "lined"
                        ? "repeating-linear-gradient(to bottom, transparent 0, transparent 4px, rgba(51,65,85,0.35) 4px, rgba(51,65,85,0.35) 5px)"
                        : preset.pattern === "grid"
                          ? "linear-gradient(to right, rgba(51,65,85,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(51,65,85,0.28) 1px, transparent 1px)"
                          : preset.pattern === "dots"
                            ? "radial-gradient(rgba(51,65,85,0.45) 0.9px, transparent 0.9px)"
                            : undefined,
                    backgroundSize:
                      preset.pattern === "grid" || preset.pattern === "dots"
                        ? "5px 5px"
                        : undefined,
                  }}
                >
                  {selected && (
                    <Check
                      className={`w-3 h-3 ${pDark ? "text-white" : "text-slate-900"}`}
                    />
                  )}
                </span>
                <span className="text-[10px] font-extrabold text-[var(--text-primary)] truncate">
                  {preset.labelAr}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Combine Color + Pattern freely */}
      <div className="space-y-2 pt-0.5">
        <div className="space-y-1">
          <div className="text-[9.5px] font-bold text-[var(--text-muted)]">اللون</div>
          <div className="flex items-center gap-1.5">
            {PDF_MARGIN_COLORS.map((c) => {
              const active = config.color.toUpperCase() === c.hex.toUpperCase();
              return (
                <button
                  key={c.id}
                  type="button"
                  title={c.labelAr}
                  onClick={() => onChange({ enabled: true, color: c.hex.toUpperCase() })}
                  className={`w-6 h-6 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                    active
                      ? "ring-2 ring-emerald-400 border-white scale-110"
                      : "border-black/25 dark:border-white/30"
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-[9.5px] font-bold text-[var(--text-muted)]">النمط</div>
          <div className="grid grid-cols-4 gap-1">
            {PDF_MARGIN_PATTERNS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange({ enabled: true, pattern: p.id })}
                className={`h-6 rounded-lg text-[9.5px] font-extrabold border cursor-pointer ${
                  config.pattern === p.id
                    ? "bg-emerald-500/22 border-emerald-400 text-emerald-600 dark:text-emerald-200"
                    : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-emerald-400/40"
                }`}
              >
                {p.labelAr}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* View & Batch Actions */}
      <div className="flex items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => {
            onFitWithMargins();
            onClose();
          }}
          className="flex-1 h-8 rounded-xl bg-white/8 hover:bg-white/15 border border-[var(--border-subtle)] text-[10px] font-extrabold text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
        >
          <Expand className="w-3 h-3 text-emerald-500" />
          <span>عرض الهوامش</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onFitPdfOnly();
            onClose();
          }}
          className="flex-1 h-8 rounded-xl bg-white/8 hover:bg-white/15 border border-[var(--border-subtle)] text-[10px] font-extrabold text-[var(--text-primary)] flex items-center justify-center gap-1 cursor-pointer"
        >
          <Maximize2 className="w-3 h-3 text-sky-500" />
          <span>تركيز على PDF</span>
        </button>
      </div>

      {pdfPageCount > 1 && (
        <button
          type="button"
          data-testid="pdf-margin-apply-all"
          onClick={() => {
            onApplyAllPdfPages();
            onClose();
          }}
          className="w-full h-8 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-400/40 text-emerald-600 dark:text-emerald-200 text-[10.5px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3 h-3" />
          <span>تطبيق على جميع صفحات PDF ({pdfPageCount})</span>
        </button>
      )}
    </div>
  );
}

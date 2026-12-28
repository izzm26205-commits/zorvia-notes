"use client";

import React from "react";
import { Hand, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

interface HandErasePopoverProps {
  open: boolean;
  handEraseMode: boolean;
  handEraseThresholdPx: number;
  onToggleHandErase: () => void;
  onThresholdChange: (px: number) => void;
  onClose: () => void;
}

export function HandErasePopover({
  open,
  handEraseMode,
  handEraseThresholdPx,
  onToggleHandErase,
  onThresholdChange,
  onClose,
}: HandErasePopoverProps) {
  const { t } = useTranslation();

  if (!open) return null;

  const radiusThreshold = handEraseThresholdPx * 0.5;
  const previewTipSize = Math.max(8, Math.min(28, handEraseThresholdPx * 0.72));
  const previewPalmSize = Math.max(18, Math.min(44, handEraseThresholdPx * 1.25));

  return (
    <div
      data-testid="hand-erase-popover"
      role="dialog"
      aria-label={t.editor.canvas.handErasePopoverTitle}
      className="fixed inset-x-3 top-12 sm:inset-x-auto sm:end-16 sm:w-[276px] z-[62] zorvia-dropdown rounded-2xl p-3 space-y-3 shadow-2xl border border-amber-400/40"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Hand className="w-[18px] h-[18px] text-amber-500" />
          <h3 className="text-xs font-extrabold text-[var(--text-primary)]">
            {t.editor.canvas.handErasePopoverTitle}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <button
        type="button"
        data-testid="hand-erase-popover-toggle"
        onClick={onToggleHandErase}
        className={`w-full min-h-[36px] px-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-all ${
          handEraseMode
            ? "bg-amber-500/20 border-amber-400/65 text-amber-700 dark:text-amber-200"
            : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-amber-400/45"
        }`}
      >
        <span>{t.editor.canvas.handEraseTitle}</span>
        <span
          className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
            handEraseMode
              ? "bg-amber-400 text-slate-950"
              : "bg-black/10 dark:bg-white/10 text-[var(--text-muted)]"
          }`}
        >
          {handEraseMode ? "ON" : "OFF"}
        </span>
      </button>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-[var(--text-secondary)]">
            {t.editor.canvas.handEraseThresholdLabel}
          </span>
          <span className="font-mono font-bold text-amber-600 dark:text-amber-300">
            {handEraseThresholdPx}px · r≤{radiusThreshold.toFixed(1)}
          </span>
        </div>

        <input
          type="range"
          data-testid="hand-erase-popover-slider"
          min={8}
          max={40}
          step={1}
          value={handEraseThresholdPx}
          onChange={(e) => onThresholdChange(parseInt(e.target.value, 10))}
          className="w-full accent-amber-500 cursor-pointer"
        />

        {/* Visual comparison: fine stylus tip vs broad palm */}
        <div className="flex items-center justify-around py-1.5 px-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)]">
          <div className="flex flex-col items-center gap-1">
            <span
              className="rounded-full border-2 border-emerald-400 bg-emerald-400/25 flex items-center justify-center"
              style={{ width: `${previewTipSize}px`, height: `${previewTipSize}px` }}
            />
            <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-300">
              ≤{handEraseThresholdPx}px Draw
            </span>
          </div>
          <div className="w-px h-8 bg-[var(--border-subtle)]" />
          <div className="flex flex-col items-center gap-1">
            <span
              className="rounded-full border-2 border-amber-400 bg-amber-400/25 flex items-center justify-center"
              style={{ width: `${previewPalmSize}px`, height: `${previewPalmSize}px` }}
            />
            <span className="text-[9px] font-bold text-amber-600 dark:text-amber-300">
              &gt;{handEraseThresholdPx}px Erase
            </span>
          </div>
        </div>

        <p className="text-[9.5px] text-[var(--text-muted)] leading-snug">
          {t.editor.canvas.handEraseThresholdHint}
        </p>
      </div>
    </div>
  );
}

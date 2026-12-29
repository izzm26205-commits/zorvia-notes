"use client";

import React, { useState } from "react";
import { Eraser, Scissors, Trash2, X } from "lucide-react";
import { BackOfHandEraseIcon } from "@/components/editor/BackOfHandEraseIcon";
import { useTranslation } from "@/hooks/useTranslation";
import type { EraserMode, ToolbarDockPosition } from "@/store/useAppStore";

interface EraserPopoverProps {
  open: boolean;
  dockPosition?: ToolbarDockPosition;
  eraserMode: EraserMode;
  eraserSizeMm: number;
  handEraseMode: boolean;
  handEraseThresholdPx: number;
  hasStrokes: boolean;
  onModeChange: (mode: EraserMode) => void;
  onSizeChange: (sizeMm: number) => void;
  onToggleHandErase: () => void;
  onHandEraseThresholdChange: (px: number) => void;
  onClearPage: () => void;
  onClose: () => void;
}

export function EraserPopover({
  open,
  dockPosition = "top",
  eraserMode,
  eraserSizeMm,
  handEraseMode,
  handEraseThresholdPx,
  hasStrokes,
  onModeChange,
  onSizeChange,
  onToggleHandErase,
  onHandEraseThresholdChange,
  onClearPage,
  onClose,
}: EraserPopoverProps) {
  const { t } = useTranslation();
  const [confirmClear, setConfirmClear] = useState(false);

  if (!open) return null;

  const anchorClass =
    dockPosition === "left"
      ? "fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-full sm:top-16 sm:ml-2.5 sm:w-[300px]"
      : "fixed inset-x-3 top-32 sm:absolute sm:inset-x-auto sm:start-1/2 sm:-translate-x-1/2 sm:top-full sm:mt-2 sm:w-[300px]";

  return (
    <div
      className={`${anchorClass} z-[55] zorvia-dropdown rounded-3xl p-4 space-y-3`}
      role="dialog"
      aria-label={t.editor.canvas.eraserTitle}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Eraser className="w-4 h-4 text-rose-500" />
          <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
            {t.editor.canvas.eraserTitle}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => {
            setConfirmClear(false);
            onClose();
          }}
          aria-label={t.common.close}
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Selection: Stroke vs Precision */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => onModeChange("precision")}
          className={`w-full p-2.5 rounded-2xl border flex items-start gap-2.5 text-start cursor-pointer transition-all ${
            eraserMode === "precision"
              ? "border-rose-400 bg-rose-500/15 ring-1 ring-rose-400/35"
              : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-rose-400/40"
          }`}
        >
          <Scissors className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              {t.editor.canvas.eraserPrecision}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              {t.editor.canvas.eraserPrecisionDesc}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onModeChange("stroke")}
          className={`w-full p-2.5 rounded-2xl border flex items-start gap-2.5 text-start cursor-pointer transition-all ${
            eraserMode === "stroke"
              ? "border-rose-400 bg-rose-500/15 ring-1 ring-rose-400/35"
              : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-rose-400/40"
          }`}
        >
          <Eraser className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              {t.editor.canvas.eraserStroke}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              {t.editor.canvas.eraserStrokeDesc}
            </div>
          </div>
        </button>
      </div>

      {/* Diameter Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-[var(--text-secondary)]">
            {t.editor.canvas.eraserSizeLabel}
          </span>
          <span className="font-mono font-bold text-[var(--text-primary)]">
            {eraserSizeMm}mm
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <input
            type="range"
            min={4}
            max={50}
            step={1}
            value={eraserSizeMm}
            onChange={(e) => onSizeChange(parseInt(e.target.value, 10))}
            className="flex-1 accent-rose-500 cursor-pointer"
          />
          <span
            className="rounded-full border-2 border-rose-400 bg-rose-400/20 shrink-0"
            style={{
              width: `${Math.max(12, Math.min(34, eraserSizeMm * 0.72))}px`,
              height: `${Math.max(12, Math.min(34, eraserSizeMm * 0.72))}px`,
            }}
          />
        </div>
      </div>

      {/* Hand/Finger Erase Mode Quick Toggle + Threshold Slider */}
      <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/60 p-2.5">
        <button
          type="button"
          onClick={onToggleHandErase}
          className={`w-full min-h-[36px] px-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs font-bold cursor-pointer transition-all ${
            handEraseMode
              ? "bg-cyan-500/20 border-cyan-400/60 text-cyan-700 dark:text-cyan-200"
              : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-cyan-400/40"
          }`}
        >
          <span className="flex items-center gap-2">
            <BackOfHandEraseIcon className="w-[18px] h-[18px] text-cyan-500 shrink-0" />
            {t.editor.canvas.handEraseTitle}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
              handEraseMode
                ? "bg-cyan-500 text-slate-950"
                : "bg-black/10 dark:bg-white/10 text-[var(--text-muted)]"
            }`}
          >
            {handEraseMode ? "ON" : "OFF"}
          </span>
        </button>

        <div className="space-y-1 px-0.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-semibold text-[var(--text-secondary)]">
              {t.editor.canvas.handEraseThresholdLabel}
            </span>
            <span className="font-mono font-bold text-cyan-600 dark:text-cyan-300">
              {handEraseThresholdPx}px (r≤{(handEraseThresholdPx * 0.5).toFixed(1)})
            </span>
          </div>
          <input
            type="range"
            data-testid="hand-erase-threshold-slider"
            min={8}
            max={40}
            step={1}
            value={handEraseThresholdPx}
            onChange={(e) =>
              onHandEraseThresholdChange(parseInt(e.target.value, 10))
            }
            className="w-full accent-cyan-500 cursor-pointer"
          />
          <p className="text-[9px] text-[var(--text-muted)] leading-tight">
            {t.editor.canvas.handEraseThresholdHint}
          </p>
        </div>
      </div>

      {/* Clear Page */}
      <div className="pt-2 border-t border-[var(--border-subtle)]">
        {!confirmClear ? (
          <button
            type="button"
            disabled={!hasStrokes}
            onClick={() => setConfirmClear(true)}
            className="w-full h-9 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t.editor.canvas.clearPage}
          </button>
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] text-[var(--text-secondary)] text-center">
              {t.editor.canvas.clearPageConfirm}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="flex-1 h-8 rounded-xl bg-[var(--bg-input)] text-[var(--text-secondary)] text-xs font-bold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onClearPage();
                }}
                className="flex-1 h-8 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                {t.common.confirm}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

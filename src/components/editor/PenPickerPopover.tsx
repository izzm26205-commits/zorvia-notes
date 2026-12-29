"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Crown,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { RealisticPenIcon } from "@/components/editor/RealisticPenIcon";
import {
  BRUSH_CATEGORIES,
  canAccessBrush,
  clampWidthMm,
  mmToLogicalPx,
  normalizePlanType,
  PEN_CATALOG,
  type BrushCategory,
  type BrushDefinition,
  type BrushPressureCurve,
} from "@/lib/brushes/penCatalog";
import { renderStroke } from "@/lib/brushes/strokeRenderer";
import { useTranslation } from "@/hooks/useTranslation";
import type { StrokePoint, StrokeRecord } from "@/lib/db/zorviaDb";
import type {
  BrushOverrideSettings,
  ToolbarDockPosition,
} from "@/store/useAppStore";

interface PenPickerPopoverProps {
  open: boolean;
  filterGroup?: "all" | "pen" | "highlighter";
  dockPosition?: ToolbarDockPosition;
  userPlan?: string | null;
  activeBrushId: string;
  activeColor: string;
  widthMm: number;
  opacity: number;
  stabilization: number;
  pressureCurve?: BrushPressureCurve;
  pressureSensitivity?: number;
  nibAngleDeg?: number;
  grainStrength?: number;
  glowBlur?: number;
  isDarkPaper: boolean;
  onSelectBrush: (brush: BrushDefinition) => void;
  onUpdateSettings: (patch: Partial<BrushOverrideSettings>) => void;
  onResetSettings: () => void;
  onLockedBrushClick: (brush: BrushDefinition) => void;
  onQuickSimulatePlan?: (plan: "FREE" | "VIP" | "VIP_UNLIMITED") => void;
  onClose: () => void;
}

function BrushStrokePreview({
  brush,
  color,
  widthMm,
  opacity,
  pressureCurve,
  pressureSensitivity,
  nibAngleDeg,
  grainStrength,
  glowBlur,
  isDarkPaper,
}: {
  brush: BrushDefinition;
  color: string;
  widthMm: number;
  opacity: number;
  pressureCurve?: BrushPressureCurve;
  pressureSensitivity?: number;
  nibAngleDeg?: number;
  grainStrength?: number;
  glowBlur?: number;
  isDarkPaper: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 310;
    const h = 62;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const points: StrokePoint[] = [];
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = 18 + t * (w - 36);
      const y = h * 0.5 + Math.sin(t * Math.PI * 2.2) * 15;
      const pressure = 0.25 + Math.sin(t * Math.PI) * 0.72;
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
      nibAngleDeg: nibAngleDeg ?? brush.nibAngleDeg,
      nibRatio: brush.nibRatio,
      grainStrength: grainStrength ?? brush.grainStrength,
      glowBlur: glowBlur ?? brush.glowBlur,
      pressureCurve: pressureCurve ?? brush.pressureCurve,
      pressureSensitivity: pressureSensitivity ?? brush.pressureSensitivity,
      renderStyle: brush.renderStyle,
      createdAt: 0,
    };

    renderStroke(ctx, sampleStroke, isDarkPaper);
  }, [
    brush,
    color,
    widthMm,
    opacity,
    pressureCurve,
    pressureSensitivity,
    nibAngleDeg,
    grainStrength,
    glowBlur,
    isDarkPaper,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-[62px] rounded-xl"
      style={{
        backgroundColor: isDarkPaper ? "#151026" : "#FFFFFF",
      }}
    />
  );
}

export function PenPickerPopover({
  open,
  filterGroup = "all",
  dockPosition = "top",
  userPlan = "FREE",
  activeBrushId,
  activeColor,
  widthMm,
  opacity,
  stabilization,
  pressureCurve,
  pressureSensitivity,
  nibAngleDeg,
  grainStrength,
  glowBlur,
  isDarkPaper,
  onSelectBrush,
  onUpdateSettings,
  onResetSettings,
  onLockedBrushClick,
  onQuickSimulatePlan,
  onClose,
}: PenPickerPopoverProps) {
  const { t, locale } = useTranslation();
  const [category, setCategory] = useState<BrushCategory>(
    filterGroup === "highlighter" ? "markers" : "daily"
  );
  const [showAdvanced, setShowAdvanced] = useState(false);

  const normalizedPlan = normalizePlanType(userPlan);
  const allUnlocked =
    normalizedPlan === "VIP" || normalizedPlan === "VIP_UNLIMITED";

  const activeBrush = useMemo(
    () => PEN_CATALOG.find((b) => b.id === activeBrushId) ?? PEN_CATALOG[0],
    [activeBrushId]
  );

  const filteredBrushes = useMemo(() => {
    return PEN_CATALOG.filter((b) => b.category === category);
  }, [category]);

  if (!open) return null;

  const anchorClass =
    dockPosition === "left"
      ? "fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-full sm:top-0 sm:ml-2.5 sm:w-[392px]"
      : "fixed inset-x-3 top-32 sm:absolute sm:inset-x-auto sm:start-0 sm:top-full sm:mt-2 sm:w-[392px]";

  const effectiveCurve = pressureCurve ?? activeBrush.pressureCurve;
  const effectiveSens = pressureSensitivity ?? activeBrush.pressureSensitivity;
  const effectiveNib = nibAngleDeg ?? activeBrush.nibAngleDeg ?? 45;
  const effectiveGrain = grainStrength ?? activeBrush.grainStrength ?? 0.6;
  const effectiveGlow = glowBlur ?? activeBrush.glowBlur ?? 0;

  return (
    <div
      data-testid="pen-picker-popover"
      className={`${anchorClass} z-[55] max-h-[82vh] zorvia-dropdown rounded-3xl flex flex-col overflow-hidden`}
      role="dialog"
      aria-label={t.editor.canvas.brushesTitle}
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-extrabold text-[var(--text-primary)] truncate">
              {t.editor.canvas.brushesTitle}
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[9px] font-bold border whitespace-nowrap ${
                allUnlocked
                  ? "bg-amber-500/18 text-amber-600 dark:text-amber-300 border-amber-500/35"
                  : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30"
              }`}
            >
              {allUnlocked
                ? t.editor.canvas.all36UnlockedBadge
                : t.editor.canvas.freeUnlockedBadge}
            </span>
          </div>
          <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
            {allUnlocked
              ? `${normalizedPlan} · 36 / 36`
              : t.editor.canvas.proStagedBadge}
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

      {/* Live Preview + Core Sliders + Expandable Advanced Pen Settings */}
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] space-y-2 shrink-0 bg-violet-500/[0.04]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <RealisticPenIcon
              kind={activeBrush.iconKind}
              color={activeColor}
              size={24}
            />
            <span className="text-[11px] font-bold text-[var(--text-primary)] truncate">
              {locale === "ar" ? activeBrush.nameAr : activeBrush.nameEn}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="advanced-pen-settings-toggle"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer transition-all ${
                showAdvanced
                  ? "bg-violet-500/20 border-violet-400/55 text-violet-600 dark:text-violet-200"
                  : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-violet-500"
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              {t.editor.canvas.advancedSettings}
              {showAdvanced ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
            <button
              type="button"
              onClick={onResetSettings}
              title={t.editor.canvas.resetBrush}
              className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-violet-500 hover:bg-violet-500/10 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] shadow-inner">
          <BrushStrokePreview
            brush={activeBrush}
            color={activeColor}
            widthMm={widthMm}
            opacity={opacity}
            pressureCurve={effectiveCurve}
            pressureSensitivity={effectiveSens}
            nibAngleDeg={effectiveNib}
            grainStrength={effectiveGrain}
            glowBlur={effectiveGlow}
            isDarkPaper={isDarkPaper}
          />
        </div>

        {/* Core Sliders */}
        <div className="grid grid-cols-1 gap-1.5">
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
                onUpdateSettings({
                  widthMm: clampWidthMm(parseFloat(e.target.value)),
                })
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
                onUpdateSettings({
                  opacity: parseInt(e.target.value, 10) / 100,
                })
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

        {/* Advanced Pen Settings Panel */}
        {showAdvanced && (
          <div className="pt-2 mt-1 border-t border-[var(--border-subtle)] space-y-2">
            {/* Pressure Curve Pills */}
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="font-semibold text-[var(--text-secondary)] shrink-0">
                {t.editor.canvas.pressureCurveLabel}
              </span>
              <div className="flex items-center gap-1">
                {(["linear", "soft", "firm", "flat"] as BrushPressureCurve[]).map(
                  (curve) => (
                    <button
                      key={curve}
                      type="button"
                      onClick={() => onUpdateSettings({ pressureCurve: curve })}
                      className={`px-2 py-0.5 rounded-full font-bold capitalize cursor-pointer transition-all ${
                        effectiveCurve === curve
                          ? "zorvia-btn-primary"
                          : "bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {curve}
                    </button>
                  )
                )}
              </div>
            </div>

            <label className="flex items-center gap-2 text-[10px]">
              <span className="w-24 font-semibold text-[var(--text-secondary)] shrink-0">
                {t.editor.canvas.pressureSensLabel}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(effectiveSens * 100)}
                onChange={(e) =>
                  onUpdateSettings({
                    pressureSensitivity: parseInt(e.target.value, 10) / 100,
                  })
                }
                className="flex-1 accent-violet-500 cursor-pointer"
              />
              <span className="w-10 text-end font-mono font-bold text-[var(--text-primary)]">
                {Math.round(effectiveSens * 100)}%
              </span>
            </label>

            <label className="flex items-center gap-2 text-[10px]">
              <span className="w-24 font-semibold text-[var(--text-secondary)] shrink-0">
                {t.editor.canvas.nibAngleLabel}
              </span>
              <input
                type="range"
                min={0}
                max={90}
                step={1}
                value={Math.round(effectiveNib)}
                onChange={(e) =>
                  onUpdateSettings({
                    nibAngleDeg: parseInt(e.target.value, 10),
                  })
                }
                className="flex-1 accent-violet-500 cursor-pointer"
              />
              <span className="w-10 text-end font-mono font-bold text-[var(--text-primary)]">
                {Math.round(effectiveNib)}°
              </span>
            </label>

            <label className="flex items-center gap-2 text-[10px]">
              <span className="w-24 font-semibold text-[var(--text-secondary)] shrink-0">
                {t.editor.canvas.grainLabel}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(effectiveGrain * 100)}
                onChange={(e) =>
                  onUpdateSettings({
                    grainStrength: parseInt(e.target.value, 10) / 100,
                  })
                }
                className="flex-1 accent-violet-500 cursor-pointer"
              />
              <span className="w-10 text-end font-mono font-bold text-[var(--text-primary)]">
                {Math.round(effectiveGrain * 100)}%
              </span>
            </label>

            <label className="flex items-center gap-2 text-[10px]">
              <span className="w-24 font-semibold text-[var(--text-secondary)] shrink-0">
                {t.editor.canvas.glowLabel}
              </span>
              <input
                type="range"
                min={0}
                max={32}
                step={1}
                value={Math.round(effectiveGlow)}
                onChange={(e) =>
                  onUpdateSettings({
                    glowBlur: parseInt(e.target.value, 10),
                  })
                }
                className="flex-1 accent-violet-500 cursor-pointer"
              />
              <span className="w-10 text-end font-mono font-bold text-[var(--text-primary)]">
                {Math.round(effectiveGlow)}px
              </span>
            </label>
          </div>
        )}
      </div>

      {/* 6 Tabbed Categories */}
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center gap-1 overflow-x-auto shrink-0">
        {BRUSH_CATEGORIES.map((cat) => {
          const active = category === cat.id;
          const catCount = PEN_CATALOG.filter((b) => b.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              data-testid={`brush-tab-${cat.id}`}
              onClick={() => setCategory(cat.id)}
              className={`px-2.5 h-7 rounded-full text-[10px] font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 flex items-center gap-1 ${
                active
                  ? "zorvia-btn-primary"
                  : "text-[var(--text-secondary)] hover:bg-violet-500/12"
              }`}
            >
              <span>{locale === "ar" ? cat.labelAr : cat.labelEn}</span>
              <span className="opacity-70 text-[9px]">({catCount})</span>
            </button>
          );
        })}
      </div>

      {/* Pens Grid/List with Realistic SVG Pen Icons */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filteredBrushes.map((brush) => {
          const unlocked = canAccessBrush(brush, userPlan);
          const isActive = brush.id === activeBrushId && unlocked;
          const displayColor = isActive
            ? activeColor
            : brush.recommendedColor ?? activeColor;

          return (
            <button
              key={brush.id}
              type="button"
              data-testid={`brush-item-${brush.id}`}
              onClick={() => {
                if (!unlocked) {
                  onLockedBrushClick(brush);
                } else {
                  onSelectBrush(brush);
                }
              }}
              className={`w-full px-3 py-2 rounded-2xl border flex items-center gap-2.5 text-start transition-all cursor-pointer ${
                isActive
                  ? "border-violet-500 bg-violet-500/15 ring-1 ring-violet-500/35"
                  : !unlocked
                    ? "border-[var(--border-subtle)] bg-[var(--bg-input)]/65 opacity-80 hover:opacity-100 hover:border-amber-400/50"
                    : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-violet-400/50"
              }`}
            >
              {/* Realistic SVG Pen Illustration Badge */}
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border relative ${
                  isActive
                    ? "border-violet-400/70 bg-violet-500/15 shadow-sm"
                    : "border-[var(--border-subtle)] bg-slate-900/5 dark:bg-white/5"
                }`}
              >
                <RealisticPenIcon
                  kind={brush.iconKind}
                          penId={brush.id}
                  color={displayColor}
                  size={42}
                />
                {!unlocked && (
                  <span className="absolute -bottom-1 -end-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow">
                    <Lock className="w-2.5 h-2.5" />
                  </span>
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {locale === "ar" ? brush.nameAr : brush.nameEn}
                  </span>
                  {brush.isPro ? (
                    <span
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold border shrink-0 ${
                        unlocked
                          ? "bg-amber-500/20 text-amber-600 dark:text-amber-300 border-amber-500/40"
                          : "bg-amber-500/14 text-amber-600 dark:text-amber-300 border-amber-500/30"
                      }`}
                    >
                      {unlocked ? (
                        <Crown className="w-2.5 h-2.5" />
                      ) : (
                        <Lock className="w-2.5 h-2.5" />
                      )}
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

      {/* Subtle QA Plan Simulator Footer when viewing locked pens */}
      {onQuickSimulatePlan && (
        <div className="px-3 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-input)]/70 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10px] font-bold text-[var(--text-muted)] truncate">
            {t.editor.canvas.qaPlanLabel}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {(["FREE", "VIP", "VIP_UNLIMITED"] as const).map((plan) => (
              <button
                key={plan}
                type="button"
                data-testid={`qa-plan-chip-${plan}`}
                onClick={() => onQuickSimulatePlan(plan)}
                className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold cursor-pointer transition-all ${
                  normalizedPlan === plan
                    ? plan === "FREE"
                      ? "bg-slate-600 text-white"
                      : "bg-amber-500 text-slate-950"
                    : "bg-black/5 dark:bg-white/10 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {plan === "VIP_UNLIMITED" ? "VIP+" : plan}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

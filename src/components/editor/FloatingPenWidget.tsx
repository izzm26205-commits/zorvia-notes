"use client";
import { createPortal } from "react-dom";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Eraser,
  GripHorizontal,
  Palette,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { BackOfHandEraseIcon } from "@/components/editor/BackOfHandEraseIcon";
import { RealisticPenIcon } from "@/components/editor/RealisticPenIcon";
import {
  canAccessBrush,
  clampWidthMm,
  PEN_CATALOG,
  type BrushDefinition,
} from "@/lib/brushes/penCatalog";
import { QUICK_TOOLBAR_COLORS } from "@/lib/brushes/colorUtils";
import { useTranslation } from "@/hooks/useTranslation";
import type { EditorTool, EraserMode } from "@/store/useAppStore";

interface FloatingPenWidgetProps {
  enabled: boolean;
  position: { x: number; y: number } | null;
  activeTool: EditorTool;
  activeBrush: BrushDefinition;
  activeColor: string;
  activeWidthMm: number;
  handEraseMode: boolean;
  handEraseThresholdPx: number;
  eraserMode: EraserMode;
  eraserSizeMm: number;
  hasStrokes: boolean;
  recentColors: string[];
  userPlan?: string | null;
  canUndo: boolean;
  onMove: (pos: { x: number; y: number }) => void;
  onSelectBrush: (brush: BrushDefinition) => void;
  onSelectColor: (hex: string) => void;
  onSelectWidthMm: (widthMm: number) => void;
  onSelectEraser: () => void;
  onEraserModeChange: (mode: EraserMode) => void;
  onEraserSizeChange: (sizeMm: number) => void;
  onToggleHandErase: () => void;
  onHandEraseThresholdChange: (px: number) => void;
  onClearPage: () => void;
  onUndo: () => void;
  onOpenFullPenPicker: () => void;
  onOpenFullColorPicker: () => void;
  onDisable: () => void;
}

const BUTTON_SIZE = 46;
const EDGE_MARGIN = 12;

const QUICK_PEN_IDS = [
  "gel-smooth",
  "ballpoint-classic",
  "calligraphy-arabic-basic",
  "highlighter-chisel",
  "pencil-hb",
  "fountain-gold",
  "brush-watercolor",
  "fx-neon-glow",
];

const THICKNESS_PRESETS = [0.8, 1.8, 4.0, 9.0];
const ERASER_SIZE_PRESETS = [8, 16, 28, 42];


const ZORVIA_PEN_POS_V2_KEY = "ZORVIA_PEN_POS_V2";
function clampViewportPos(pos: { x: number; y: number }, size = 50): { x: number; y: number } {
  if (typeof window === "undefined") return pos;
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;
  return {
    x: Math.round(Math.min(Math.max(10, vw - size - 10), Math.max(10, pos.x))),
    y: Math.round(Math.min(Math.max(56, vh - size - 16), Math.max(56, pos.y))),
  };
}

export function FloatingPenWidget({
  enabled,
  position,
  activeTool,
  activeBrush,
  activeColor,
  activeWidthMm,
  handEraseMode,
  handEraseThresholdPx,
  eraserMode,
  eraserSizeMm,
  hasStrokes,
  recentColors,
  userPlan,
  canUndo,
  onMove,
  onSelectBrush,
  onSelectColor,
  onSelectWidthMm,
  onSelectEraser,
  onEraserModeChange,
  onEraserSizeChange,
  onToggleHandErase,
  onHandEraseThresholdChange,
  onClearPage,
  onUndo,
  onOpenFullPenPicker,
  onOpenFullColorPicker,
  onDisable,
}: FloatingPenWidgetProps) {
  const { t, locale } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [activeSubPanel, setActiveSubPanel] = useState<
    "none" | "pens" | "colors" | "size" | "eraser"
  >("none");
  const [confirmClear, setConfirmClear] = useState(false);

  const widgetRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("ZORVIA_PEN_POS_V2");
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p?.x === "number" && typeof p?.y === "number") {
          const clamped = clampViewportPos(p);
          setLivePos?.(clamped);
        }
      }
    } catch {}
  }, []);
  const [livePos, setLivePos] = useState<{ x: number; y: number } | null>(null);

  // Instant write-through auto-dismiss: NEVER block canvas pointerdown with a backdrop!
  useEffect(() => {
    if (!expanded) return;
    const onPointerDownOutside = (e: PointerEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(e.target as Node)) {
        setExpanded(false);
        setActiveSubPanel("none");
        setConfirmClear(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExpanded(false);
        setActiveSubPanel("none");
        setConfirmClear(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDownOutside, {
      capture: true,
      passive: true,
    });
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDownOutside, {
        capture: true,
      });
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded]);

  const defaultPos = useMemo(() => {
    if (typeof window === "undefined") return { x: 24, y: 240 };
    return {
      x: Math.max(EDGE_MARGIN, window.innerWidth - BUTTON_SIZE - 28),
      y: Math.max(96, Math.round(window.innerHeight * 0.48)),
    };
  }, []);

  const currentPos = livePos ?? position ?? defaultPos;

  const clampPos = (x: number, y: number) => {
    if (typeof window === "undefined") return { x, y };
    const maxX = Math.max(EDGE_MARGIN, window.innerWidth - BUTTON_SIZE - EDGE_MARGIN);
    const maxY = Math.max(56, window.innerHeight - BUTTON_SIZE - EDGE_MARGIN);
    return {
      x: Math.max(EDGE_MARGIN, Math.min(maxX, Math.round(x))),
      y: Math.max(56, Math.min(maxY, Math.round(y))),
    };
  };

  const quickPens = useMemo(() => {
    const resolved = QUICK_PEN_IDS.map((id) =>
      PEN_CATALOG.find((b) => b.id === id)
    ).filter((b): b is BrushDefinition => Boolean(b));
    return resolved.filter((b) => canAccessBrush(b, userPlan)).slice(0, 6);
  }, [userPlan]);

  const colorChoices = useMemo(() => {
    const merged = [activeColor, ...recentColors, ...QUICK_TOOLBAR_COLORS];
    return Array.from(new Set(merged.map((c) => c.toUpperCase()))).slice(0, 7);
  }, [activeColor, recentColors]);

  if (!enabled) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const openLeft = currentPos.x > vw * 0.55;
  const openUp = currentPos.y > vh * 0.55;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: currentPos.x,
      originY: currentPos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
    }
    if (drag.moved) {
      setLivePos(clampPos(drag.originX + dx, drag.originY + dy));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;

    if (drag.moved) {
      const rawPos = clampPos(
        drag.originX + (e.clientX - drag.startX),
        drag.originY + (e.clientY - drag.startY)
      );
      const midX = typeof window !== "undefined" ? window.innerWidth * 0.5 : 600;
      const snapX = rawPos.x;
      setLivePos(clampViewportPos(rawPos)); try { localStorage.setItem(ZORVIA_PEN_POS_V2_KEY, JSON.stringify(clampViewportPos(rawPos))); } catch {}
      onMove({ x: Math.round(rawPos.x), y: Math.round(rawPos.y) });
    } else {
      setExpanded((prev) => {
        if (prev) {
          setActiveSubPanel("none");
          setConfirmClear(false);
        }
        return !prev;
      });
    }
  };

  // Compute radial arc buttons positioned around the Floating Pen
  const radialActions = [
    {
      id: "pens" as const,
      label: t.editor.canvas.radialPenType,
      angleDeg: openLeft ? 150 : 30,
      icon: (
        <RealisticPenIcon
          kind={activeBrush.iconKind}
            penId={activeBrush.id}
          color={activeColor}
          size={19}
        />
      ),
      active: activeSubPanel === "pens",
      onClick: () => {
        setConfirmClear(false);
        setActiveSubPanel((p) => (p === "pens" ? "none" : "pens"));
      },
    },
    {
      id: "colors" as const,
      label: t.editor.canvas.radialColors,
      angleDeg: openLeft ? 200 : -20,
      icon: (
        <span
          className="w-4 h-4 rounded-full border-2 border-white shadow-sm"
          style={{ backgroundColor: activeColor }}
        />
      ),
      active: activeSubPanel === "colors",
      onClick: () => {
        setConfirmClear(false);
        setActiveSubPanel((p) => (p === "colors" ? "none" : "colors"));
      },
    },
    {
      id: "size" as const,
      label: t.editor.canvas.radialSize,
      angleDeg: openLeft ? 250 : -70,
      icon: <span className="text-[9.5px] font-mono font-extrabold">{activeWidthMm.toFixed(1)}</span>,
      active: activeSubPanel === "size",
      onClick: () => {
        setConfirmClear(false);
        setActiveSubPanel((p) => (p === "size" ? "none" : "size"));
      },
    },
    {
      id: "eraser" as const,
      label: t.editor.canvas.eraserTitle,
      angleDeg: openLeft ? 110 : 75,
      icon: <Eraser className="w-[18px] h-[18px] text-rose-400" />,
      active: activeTool === "eraser" || activeSubPanel === "eraser",
      onClick: () => {
        onSelectEraser();
        setConfirmClear(false);
        setActiveSubPanel((p) => (p === "eraser" ? "none" : "eraser"));
      },
    },
    {
      id: "undo" as const,
      label: t.editor.canvasTools.undo,
      angleDeg: openLeft ? 290 : -115,
      icon: <Undo2 className={`w-[18px] h-[18px] ${canUndo ? "text-[var(--text-primary)]" : "opacity-35"}`} />,
      active: false,
      onClick: () => {
        if (canUndo) onUndo();
      },
    },
  ];

  const radialRadius = 60;

  const portalContent = (
    <div
      ref={widgetRef}
      data-testid="floating-pen-widget"
      className="fixed z-[60] select-none"
      style={{
        left: `${currentPos.x}px`,
        top: `${currentPos.y}px`,
        width: `${BUTTON_SIZE}px`,
        height: `${BUTTON_SIZE}px`,
      }}
    >
      {/* Expanded Radial Action Ring (no blocking backdrop — write-through straight to canvas!) */}
      {expanded && (
        <>
          {radialActions.map((act) => {
            const rad = (act.angleDeg * Math.PI) / 180;
            const ox = Math.cos(rad) * radialRadius;
            const oy = Math.sin(rad) * radialRadius;
            return (
              <button
                key={act.id}
                type="button"
                data-testid={`floating-radial-${act.id}`}
                title={act.label}
                aria-label={act.label}
                onClick={act.onClick}
                className={`absolute w-9 h-9 min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer shadow-xl border ${
                  act.active
                    ? "zorvia-btn-primary border-white/60 scale-105"
                    : "zorvia-dropdown text-[var(--text-primary)] hover:scale-110 hover:border-violet-400/60"
                }`}
                style={{
                  left: `${BUTTON_SIZE / 2 + ox - 18}px`,
                  top: `${BUTTON_SIZE / 2 + oy - 18}px`,
                }}
              >
                {act.icon}
              </button>
            );
          })}

          {/* Compact Quick-Action Sub-Panel */}
          {activeSubPanel !== "none" && (
            <div
              data-testid={`floating-subpanel-${activeSubPanel}`}
              className="absolute zorvia-dropdown rounded-2xl p-3 w-64 shadow-2xl border border-violet-400/40 space-y-2.5 max-h-[70vh] overflow-y-auto"
              style={{
                [openLeft ? "right" : "left"]: `${BUTTON_SIZE + 46}px`,
                [openUp ? "bottom" : "top"]: "-20px",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[var(--text-primary)] flex items-center gap-1.5">
                  {activeSubPanel === "eraser" && (
                    <Eraser className="w-3.5 h-3.5 text-rose-500" />
                  )}
                  {activeSubPanel === "pens"
                    ? t.editor.canvas.radialPenType
                    : activeSubPanel === "colors"
                      ? t.editor.canvas.radialColors
                      : activeSubPanel === "eraser"
                        ? t.editor.canvas.eraserTitle
                        : t.editor.canvas.radialSize}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    setActiveSubPanel("none");
                  }}
                  aria-label={t.common.close}
                  className="w-5 h-5 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeSubPanel === "pens" && (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    {quickPens.map((pen) => {
                      const isCurrent = pen.id === activeBrush.id && activeTool !== "eraser";
                      return (
                        <button
                          key={pen.id}
                          type="button"
                          onClick={() => onSelectBrush(pen)}
                          title={locale === "ar" ? pen.nameAr : pen.nameEn}
                          className={`p-1.5 rounded-xl border flex flex-col items-center gap-1 cursor-pointer transition-all ${
                            isCurrent
                              ? "border-violet-500 bg-violet-500/20"
                              : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-violet-400/50"
                          }`}
                        >
                          <RealisticPenIcon
                            kind={pen.iconKind}
                            color={isCurrent ? activeColor : pen.recommendedColor ?? activeColor}
                            size={24}
                          />
                          <span className="text-[9px] font-bold text-[var(--text-secondary)] truncate w-full text-center">
                            {(locale === "ar" ? pen.nameAr : pen.nameEn).split(" ")[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setExpanded(false);
                        setActiveSubPanel("none");
                        onOpenFullPenPicker();
                      }}
                      className="flex-1 h-8 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 text-violet-600 dark:text-violet-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      {t.editor.canvas.all36PensBtn}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleHandErase}
                      title={t.editor.canvas.handEraseTitle}
                      className={`h-8 px-2.5 rounded-xl border flex items-center justify-center cursor-pointer ${
                        handEraseMode
                          ? "bg-amber-500/25 border-amber-400 text-amber-500"
                          : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                      }`}
                    >
                      <BackOfHandEraseIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {activeSubPanel === "colors" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1 flex-wrap">
                    {colorChoices.map((hex) => {
                      const sel = hex === activeColor.toUpperCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onSelectColor(hex)}
                          className={`w-7 h-7 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                            sel
                              ? "border-white ring-2 ring-violet-500 scale-110"
                              : "border-black/20 dark:border-white/25"
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      setActiveSubPanel("none");
                      onOpenFullColorPicker();
                    }}
                    className="w-full h-8 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 text-violet-600 dark:text-violet-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Palette className="w-3 h-3" />
                    {t.editor.canvas.colorsTitle}
                  </button>
                </div>
              )}

              {activeSubPanel === "size" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    {THICKNESS_PRESETS.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onSelectWidthMm(sz)}
                        className={`flex-1 h-8 rounded-xl border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${
                          Math.abs(activeWidthMm - sz) < 0.25
                            ? "border-violet-500 bg-violet-500/20"
                            : "border-[var(--border-subtle)] bg-[var(--bg-input)]"
                        }`}
                      >
                        <span
                          className="rounded-full"
                          style={{
                            width: `${Math.max(4, Math.min(14, sz * 1.4))}px`,
                            height: `${Math.max(4, Math.min(14, sz * 1.4))}px`,
                            backgroundColor: activeColor,
                          }}
                        />
                        <span className="text-[8px] font-mono font-bold text-[var(--text-secondary)]">
                          {sz}mm
                        </span>
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-[10px]">
                    <input
                      type="range"
                      min={0.5}
                      max={30}
                      step={0.1}
                      value={activeWidthMm}
                      onChange={(e) =>
                        onSelectWidthMm(clampWidthMm(parseFloat(e.target.value)))
                      }
                      className="flex-1 accent-violet-500 cursor-pointer"
                    />
                    <span className="w-11 text-end font-mono font-bold text-[var(--text-primary)]">
                      {activeWidthMm.toFixed(1)}mm
                    </span>
                  </label>
                </div>
              )}

              {/* FULL ERASER OPTIONS INSIDE FLOATING PEN MENU */}
              {activeSubPanel === "eraser" && (
                <div className="space-y-2.5">
                  {/* Stroke vs Precision/Partial Mode */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="floating-eraser-precision"
                      onClick={() => onEraserModeChange("precision")}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-1 text-center cursor-pointer transition-all ${
                        eraserMode === "precision"
                          ? "border-rose-400 bg-rose-500/15 ring-1 ring-rose-400/35 text-rose-600 dark:text-rose-200"
                          : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-rose-400/40"
                      }`}
                    >
                      <Scissors className="w-3.5 h-3.5 text-rose-500" />
                      <span className="text-[9.5px] font-bold leading-tight">
                        {t.editor.canvas.eraserPrecision}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="floating-eraser-stroke"
                      onClick={() => onEraserModeChange("stroke")}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-1 text-center cursor-pointer transition-all ${
                        eraserMode === "stroke"
                          ? "border-rose-400 bg-rose-500/15 ring-1 ring-rose-400/35 text-rose-600 dark:text-rose-200"
                          : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-rose-400/40"
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5 text-rose-500" />
                      <span className="text-[9.5px] font-bold leading-tight">
                        {t.editor.canvas.eraserStroke}
                      </span>
                    </button>
                  </div>

                  {/* Size Presets + Slider */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-[var(--text-secondary)]">
                        {t.editor.canvas.eraserSizeLabel}
                      </span>
                      <span className="font-mono font-bold text-[var(--text-primary)]">
                        {eraserSizeMm}mm
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {ERASER_SIZE_PRESETS.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => onEraserSizeChange(sz)}
                          className={`h-7 rounded-lg border text-[9px] font-mono font-bold cursor-pointer ${
                            eraserSizeMm === sz
                              ? "border-rose-400 bg-rose-500/20 text-rose-600 dark:text-rose-200"
                              : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {sz}mm
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        data-testid="floating-eraser-size-slider"
                        min={4}
                        max={50}
                        step={1}
                        value={eraserSizeMm}
                        onChange={(e) =>
                          onEraserSizeChange(parseInt(e.target.value, 10))
                        }
                        className="flex-1 accent-rose-500 cursor-pointer"
                      />
                      <span
                        className="rounded-full border-2 border-rose-400 bg-rose-400/20 shrink-0"
                        style={{
                          width: `${Math.max(12, Math.min(28, eraserSizeMm * 0.62))}px`,
                          height: `${Math.max(12, Math.min(28, eraserSizeMm * 0.62))}px`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Back-of-Hand Erase Quick Toggle + Threshold */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/70 p-2 space-y-1.5">
                    <button
                      type="button"
                      onClick={onToggleHandErase}
                      className={`w-full h-8 px-2 rounded-lg border flex items-center justify-between gap-1.5 text-[10px] font-bold cursor-pointer ${
                        handEraseMode
                          ? "bg-amber-500/20 border-amber-400/60 text-amber-700 dark:text-amber-200"
                          : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <BackOfHandEraseIcon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="truncate">{t.editor.canvas.handEraseTitle}</span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[8.5px] font-extrabold shrink-0 ${
                          handEraseMode
                            ? "bg-amber-400 text-slate-950"
                            : "bg-black/10 dark:bg-white/10 text-[var(--text-muted)]"
                        }`}
                      >
                        {handEraseMode ? "ON" : "OFF"}
                      </span>
                    </button>
                    <input
                      type="range"
                      min={8}
                      max={40}
                      step={1}
                      value={handEraseThresholdPx}
                      onChange={(e) =>
                        onHandEraseThresholdChange(parseInt(e.target.value, 10))
                      }
                      aria-label={t.editor.canvas.handEraseThresholdLabel}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* Clear Canvas / Page Ink */}
                  <div className="pt-1.5 border-t border-[var(--border-subtle)]">
                    {!confirmClear ? (
                      <button
                        type="button"
                        data-testid="floating-eraser-clear-btn"
                        disabled={!hasStrokes}
                        onClick={() => setConfirmClear(true)}
                        className="w-full h-8 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 text-[10.5px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-35 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t.editor.canvas.clearPage}
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        <p className="text-[9.5px] text-[var(--text-secondary)] text-center">
                          {t.editor.canvas.clearPageConfirm}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmClear(false)}
                            className="flex-1 h-7 rounded-lg bg-[var(--bg-input)] text-[var(--text-secondary)] text-[10px] font-bold cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="button"
                            data-testid="floating-eraser-clear-confirm"
                            onClick={() => {
                              setConfirmClear(false);
                              onClearPage();
                            }}
                            className="flex-1 h-7 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            {t.common.confirm}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Close Floating Pen quick chip */}
          <button
            type="button"
            title={t.editor.canvas.hideFloatingPen}
            onClick={() => {
              setExpanded(false);
              setActiveSubPanel("none");
              setConfirmClear(false);
              onDisable();
            }}
            className="absolute -bottom-7 left-1/2 -translate-x-1/2 px-2 h-5 rounded-full zorvia-dropdown text-[9px] font-bold text-[var(--text-muted)] hover:text-rose-500 flex items-center gap-1 whitespace-nowrap cursor-pointer shadow"
          >
            <X className="w-2.5 h-2.5" />
            {t.common.close}
          </button>
        </>
      )}

      {/* Draggable Circular Floating Pen Button */}
      <button
        type="button"
        data-testid="floating-pen-button"
        title={t.editor.canvas.floatingPenTooltip}
        aria-label={t.editor.canvas.floatingPenTitle}
        aria-expanded={expanded}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-full rounded-full flex items-center justify-center relative cursor-grab active:cursor-grabbing touch-none transition-transform duration-150 hover:scale-105"
        style={{
          background: "var(--bg-surface)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          border: `2px solid ${activeColor}`,
          boxShadow: `0 0 18px -2px ${activeColor}88, 0 8px 22px -8px rgba(0,0,0,0.6), inset 0 0 10px ${activeColor}28`,
        }}
      >
        {/* Animated Ink Glow Halo */}
        <span
          aria-hidden="true"
          className="absolute inset-[-3px] rounded-full pointer-events-none opacity-60 animate-pulse"
          style={{
            border: `1.5px solid ${activeColor}`,
          }}
        />
        <RealisticPenIcon
          kind={activeBrush.iconKind}
            penId={activeBrush.id}
          color={activeColor}
          size={22}
        />
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 left-1/2 -translate-x-1/2 opacity-45"
        >
          <GripHorizontal className="w-2.5 h-2.5 text-[var(--text-primary)]" />
        </span>
      </button>
    </div>
  );
  if (typeof document === "undefined") return null;
  return createPortal(portalContent, document.body);
}

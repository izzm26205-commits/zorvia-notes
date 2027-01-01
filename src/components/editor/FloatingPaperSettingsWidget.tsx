"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GripHorizontal, SlidersHorizontal, X } from "lucide-react";
import type { PageOrientation } from "@/lib/db/zorviaDb";
import { useTranslation } from "@/hooks/useTranslation";
import { PaperSettingsPopover } from "@/components/editor/PaperSettingsPopover";

const STORAGE_POS_KEY = "zorvia_floating_paper_settings_pos_v1";
const BUTTON_SIZE = 46;
const EDGE_MARGIN = 10;
const TOP_SAFE_OFFSET = 58;
const PANEL_WIDTH = 340;
const DRAG_THRESHOLD_PX = 6;

export interface FloatingPaperSettingsWidgetProps {
  enabled: boolean;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  onDisable: () => void;
  pageCount: number;
  templateId: string;
  backgroundColor: string;
  spacingMm: number;
  lineOpacity: number;
  orientation: PageOrientation;
  paperEdgeToEdge: boolean;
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
}

function clamp(value: number, min: number, max: number): number {
  const safeMax = Math.max(min, max);
  if (!Number.isFinite(value)) return min;
  return Math.round(Math.min(safeMax, Math.max(min, value)));
}

function getDefaultPos(): { x: number; y: number } {
  if (typeof window === "undefined") return { x: 20, y: 120 };
  const vw = window.visualViewport?.width || window.innerWidth;
  return {
    x: clamp(vw - BUTTON_SIZE - 18, EDGE_MARGIN, vw - BUTTON_SIZE - EDGE_MARGIN),
    y: 124,
  };
}

function readStoredPos(): { x: number; y: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown };
    if (
      typeof parsed.x === "number" &&
      typeof parsed.y === "number" &&
      Number.isFinite(parsed.x) &&
      Number.isFinite(parsed.y)
    ) {
      return { x: parsed.x, y: parsed.y };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveStoredPos(pos: { x: number; y: number }): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_POS_KEY, JSON.stringify(pos));
  } catch {
    // ignore storage errors
  }
}

/**
 * Compact, freely draggable floating icon for Page Settings & Color.
 * - Clicking the toolbar button toggles this small floating icon on/off (instead of opening a fixed panel).
 * - Users can drag it freely anywhere on the screen, tap it to open/close the page settings & color menu,
 *   and optionally keep it floating or close it anytime.
 * - Strictly isolated from CanvasDrawingLayer (no backdrop overlay; stops pointer/touch/wheel propagation on self).
 */
export function FloatingPaperSettingsWidget({
  enabled,
  menuOpen,
  onMenuOpenChange,
  onDisable,
  pageCount,
  templateId,
  backgroundColor,
  spacingMm,
  lineOpacity,
  orientation,
  paperEdgeToEdge,
  onToggleEdgeToEdge,
  onLiveColorChange,
  onNotify,
  onApply,
  onOpenTemplateGallery,
}: FloatingPaperSettingsWidgetProps) {
  const { t, locale } = useTranslation();
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 20, y: 124 });
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 1024, h: 768 });

  const posRef = useRef(pos);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const clampPos = (candidate: { x: number; y: number }) => {
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    return {
      x: clamp(candidate.x, EDGE_MARGIN, vw - BUTTON_SIZE - EDGE_MARGIN),
      y: clamp(candidate.y, TOP_SAFE_OFFSET, vh - BUTTON_SIZE - EDGE_MARGIN),
    };
  };

  useEffect(() => {
    queueMicrotask(() => {
      setMounted(true);
      const vw = window.visualViewport?.width || window.innerWidth;
      const vh = window.visualViewport?.height || window.innerHeight;
      setViewport({ w: vw, h: vh });
      const stored = readStoredPos();
      const initial = stored ? clampPos(stored) : getDefaultPos();
      posRef.current = initial;
      setPos(initial);
    });
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const onResize = () => {
      const vw = window.visualViewport?.width || window.innerWidth;
      const vh = window.visualViewport?.height || window.innerHeight;
      setViewport({ w: vw, h: vh });
      const clamped = clampPos(posRef.current);
      if (clamped.x !== posRef.current.x || clamped.y !== posRef.current.y) {
        posRef.current = clamped;
        setPos(clamped);
        saveStoredPos(clamped);
      }
    };
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, [mounted]);

  if (!mounted || !enabled || typeof document === "undefined") return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore synthetic pointer capture errors
    }
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: posRef.current.x,
      origY: posRef.current.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      drag.moved = true;
    }
    if (drag.moved) {
      const next = clampPos({ x: drag.origX + dx, y: drag.origY + dy });
      posRef.current = next;
      setPos(next);
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragRef.current = null;
    if (drag.moved) {
      saveStoredPos(posRef.current);
    } else {
      onMenuOpenChange(!menuOpen);
    }
  };

  // Compute viewport-safe anchored position for the expanded menu beside the floating icon
  const effectivePanelW = Math.min(PANEL_WIDTH, Math.max(260, viewport.w - EDGE_MARGIN * 2));
  const openRightSide = pos.x + BUTTON_SIZE * 0.5 < viewport.w * 0.5;
  const preferredLeft = openRightSide
    ? pos.x + BUTTON_SIZE + 10
    : pos.x - effectivePanelW - 10;
  const panelLeft = clamp(preferredLeft, EDGE_MARGIN, viewport.w - effectivePanelW - EDGE_MARGIN);
  const openBelow = pos.y < viewport.h * 0.55;
  const panelMaxH = Math.max(240, Math.min(540, viewport.h - TOP_SAFE_OFFSET - EDGE_MARGIN * 2));
  const panelStyle: React.CSSProperties = {
    position: "fixed",
    left: `${panelLeft}px`,
    width: `${effectivePanelW}px`,
    maxHeight: `${panelMaxH}px`,
    ...(openBelow
      ? { top: `${clamp(pos.y, TOP_SAFE_OFFSET, viewport.h - 280)}px` }
      : { bottom: `${clamp(viewport.h - (pos.y + BUTTON_SIZE), EDGE_MARGIN, viewport.h - TOP_SAFE_OFFSET - 220)}px` }),
    zIndex: 66,
  };

  const swatchColor = (backgroundColor || "#FFFFFF").toUpperCase();

  return createPortal(
    <div
      data-testid="floating-paper-settings-widget"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Draggable Small Floating Icon */}
      <div
        className="fixed z-[65]"
        style={{
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          width: `${BUTTON_SIZE}px`,
          height: `${BUTTON_SIZE}px`,
          touchAction: "none",
        }}
      >
        <button
          type="button"
          data-testid="floating-paper-settings-button"
          aria-expanded={menuOpen}
          aria-label={t.editor.paper.settingsTitle}
          title={
            locale === "ar"
              ? "اسحب للتحريك · اضغط لإعدادات ولون الصفحة"
              : "Drag to move · Tap for page settings & color"
          }
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          className={`w-full h-full rounded-full flex items-center justify-center relative cursor-grab active:cursor-grabbing touch-none transition-transform duration-150 hover:scale-105 ${
            menuOpen ? "ring-2 ring-sky-400" : ""
          }`}
          style={{
            background: "var(--bg-surface)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: menuOpen
              ? "2px solid rgb(56, 189, 248)"
              : "1.5px solid rgba(56, 189, 248, 0.55)",
            boxShadow:
              "0 0 16px -2px rgba(56, 189, 248, 0.45), 0 8px 22px -8px rgba(0, 0, 0, 0.55)",
          }}
        >
          <SlidersHorizontal className="w-[19px] h-[19px] text-sky-500" />
          {/* Live paper color dot indicator */}
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-full border border-slate-500/50 dark:border-white/80 shadow-sm absolute top-1 start-1"
            style={{ backgroundColor: swatchColor }}
          />
          <span
            aria-hidden="true"
            className="absolute bottom-0.5 left-1/2 -translate-x-1/2 opacity-45 pointer-events-none"
          >
            <GripHorizontal className="w-2.5 h-2.5 text-[var(--text-primary)]" />
          </span>
        </button>

        {/* Optional close/dismiss button for the floating icon */}
        <button
          type="button"
          data-testid="floating-paper-settings-close"
          aria-label={t.common.close}
          title={locale === "ar" ? "إخفاء الأيقونة العائمة" : "Hide floating icon"}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onMenuOpenChange(false);
            onDisable();
          }}
          className="absolute -top-1.5 -end-1.5 w-4 h-4 rounded-full bg-slate-800/90 hover:bg-rose-500 text-white border border-white/40 flex items-center justify-center shadow cursor-pointer transition-colors"
        >
          <X className="w-2.5 h-2.5" />
        </button>
      </div>

      {/* Expanded Page Settings & Color Menu anchored beside the floating icon */}
      <PaperSettingsPopover
        open={menuOpen}
        pageCount={pageCount}
        templateId={templateId}
        backgroundColor={backgroundColor}
        spacingMm={spacingMm}
        lineOpacity={lineOpacity}
        orientation={orientation}
        paperEdgeToEdge={paperEdgeToEdge}
        style={panelStyle}
        classNameOverride="overflow-y-auto zorvia-dropdown rounded-3xl p-4 space-y-4 shadow-2xl border border-sky-400/45"
        onToggleEdgeToEdge={onToggleEdgeToEdge}
        onLiveColorChange={onLiveColorChange}
        onNotify={onNotify}
        onApply={onApply}
        onOpenTemplateGallery={onOpenTemplateGallery}
        onClose={() => onMenuOpenChange(false)}
      />
    </div>,
    document.body
  );
}

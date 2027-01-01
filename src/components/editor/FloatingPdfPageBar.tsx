"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Minus,
  Plus,
} from "lucide-react";

const STORAGE_POS_KEY = "zorvia_floating_pdf_bar_pos_v1";
const STORAGE_VISIBLE_KEY = "zorvia_floating_pdf_bar_open_v1";
const EDGE_MARGIN = 10;
const TOP_SAFE_OFFSET = 58;

export interface FloatingPdfPageBarProps {
  visible: boolean;
  currentPage: number;
  totalPages: number;
  isRTL?: boolean;
  zoom?: number;
  onZoomOut?: () => void;
  onZoomIn?: () => void;
  onFitWidth?: () => void;
  onPrev: () => void;
  onNext: () => void;
  onJumpToPage: (pageNumber: number) => void;
}

function clamp(value: number, min: number, max: number): number {
  const safeMax = Math.max(min, max);
  if (!Number.isFinite(value)) return min;
  return Math.round(Math.min(safeMax, Math.max(min, value)));
}

function getDefaultBarPos(barWidth = 360, barHeight = 46): { x: number; y: number } {
  if (typeof window === "undefined") return { x: 24, y: 112 };
  const vw = window.visualViewport?.width || window.innerWidth;
  const vh = window.visualViewport?.height || window.innerHeight;
  return {
    x: clamp((vw - barWidth) * 0.5, EDGE_MARGIN, vw - barWidth - EDGE_MARGIN),
    y: clamp(vh - barHeight - 66, TOP_SAFE_OFFSET, vh - barHeight - EDGE_MARGIN),
  };
}

function readStoredBarPos(): { x: number; y: number } | null {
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

function saveStoredBarPos(pos: { x: number; y: number }): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_POS_KEY, JSON.stringify(pos));
  } catch {
    // ignore storage errors
  }
}

function readStoredExpanded(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(STORAGE_VISIBLE_KEY);
    if (raw === "false") return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

function saveStoredExpanded(expanded: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_VISIBLE_KEY, expanded ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}

/**
 * Draggable, collapsible floating page navigator for PDF notebooks.
 * Strictly isolated from CanvasDrawingLayer: no backdrop or full-screen wrapper,
 * and stops all pointer/touch/wheel propagation on the compact bar itself only.
 */
export function FloatingPdfPageBar({
  visible,
  currentPage,
  totalPages,
  isRTL = true,
  zoom,
  onZoomOut,
  onZoomIn,
  onFitWidth,
  onPrev,
  onNext,
  onJumpToPage,
}: FloatingPdfPageBarProps) {
  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [pageDraft, setPageDraft] = useState(String(currentPage));
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 24, y: 112 });

  const barRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef<{ x: number; y: number }>(pos);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    nextX: number;
    nextY: number;
    moved: boolean;
    toggleOnTap: boolean;
  } | null>(null);

  const clampPosToViewport = (candidate: { x: number; y: number }) => {
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    const rect = barRef.current?.getBoundingClientRect();
    const w = rect?.width && rect.width > 20 ? rect.width : expanded ? 430 : 120;
    const h = rect?.height && rect.height > 20 ? rect.height : 46;
    return {
      x: clamp(candidate.x, EDGE_MARGIN, vw - w - EDGE_MARGIN),
      y: clamp(candidate.y, TOP_SAFE_OFFSET, vh - h - EDGE_MARGIN),
    };
  };

  useEffect(() => {
    queueMicrotask(() => {
      setMounted(true);
      setExpanded(readStoredExpanded());
      const stored = readStoredBarPos();
      const initial = stored ? clampPosToViewport(stored) : getDefaultBarPos();
      posRef.current = initial;
      setPos(initial);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      setPageDraft(String(currentPage));
    });
  }, [currentPage]);

  // Keep bar inside bounds when toggling expanded/collapsed, rotating tablet, or resizing WebView
  useEffect(() => {
    if (!mounted) return;
    const reclamp = () => {
      const clamped = clampPosToViewport(posRef.current);
      if (clamped.x !== posRef.current.x || clamped.y !== posRef.current.y) {
        posRef.current = clamped;
        setPos(clamped);
        saveStoredBarPos(clamped);
      }
    };
    const raf = requestAnimationFrame(reclamp);
    window.addEventListener("resize", reclamp);
    window.addEventListener("orientationchange", reclamp);
    window.visualViewport?.addEventListener("resize", reclamp);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", reclamp);
      window.removeEventListener("orientationchange", reclamp);
      window.visualViewport?.removeEventListener("resize", reclamp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, expanded, visible]);

  if (!mounted || !visible || totalPages < 1) return null;

  const setBarExpanded = (next: boolean) => {
    setExpanded(next);
    saveStoredExpanded(next);
  };

  const resetBarPosition = () => {
    const rect = barRef.current?.getBoundingClientRect();
    const w = rect?.width && rect.width > 20 ? rect.width : expanded ? 430 : 120;
    const h = rect?.height && rect.height > 20 ? rect.height : 46;
    const next = getDefaultBarPos(w, h);
    posRef.current = next;
    setPos(next);
    saveStoredBarPos(next);
  };

  const handleDragPointerDown = (
    e: React.PointerEvent<HTMLElement>,
    toggleOnTap = false
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic pointer capture errors
    }
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: posRef.current.x,
      origY: posRef.current.y,
      nextX: posRef.current.x,
      nextY: posRef.current.y,
      moved: false,
      toggleOnTap,
    };
    setIsDragging(true);
  };

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const target = e.target as HTMLElement | null;
    // Allow dragging from empty bar padding or counter pill without interfering with buttons/inputs
    if (target?.closest("button, input, form, a")) return;
    handleDragPointerDown(e, false);
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
    }
    if (drag.moved) {
      const clamped = clampPosToViewport({
        x: drag.origX + dx,
        y: drag.origY + dy,
      });
      drag.nextX = clamped.x;
      drag.nextY = clamped.y;
      posRef.current = clamped;
      setPos(clamped);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLElement>, allowTapToggle: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (drag.moved) {
      const finalPos = { x: drag.nextX, y: drag.nextY };
      posRef.current = finalPos;
      setPos(finalPos);
      saveStoredBarPos(finalPos);
    } else if (allowTapToggle && drag.toggleOnTap) {
      setBarExpanded(true);
    }
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageDraft, 10);
    if (!Number.isFinite(parsed)) {
      setPageDraft(String(currentPage));
      return;
    }
    const clamped = Math.max(1, Math.min(totalPages, parsed));
    setPageDraft(String(clamped));
    onJumpToPage(clamped);
  };

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const PrevIcon = isRTL ? ChevronRight : ChevronLeft;
  const NextIcon = isRTL ? ChevronLeft : ChevronRight;
  const inputWidthRem = Math.max(2.6, String(totalPages).length * 0.6 + 1.2);
  const showZoomControls =
    typeof zoom === "number" && Boolean(onZoomOut) && Boolean(onZoomIn);

  return createPortal(
    <div
      ref={barRef}
      data-testid="floating-pdf-page-bar"
      role="region"
      aria-label="شريط التنقل بين صفحات PDF"
      onPointerDown={handleSurfacePointerDown}
      onPointerMove={(e) => {
        if (dragRef.current) handleDragPointerMove(e);
        else stopBubble(e);
      }}
      onPointerUp={(e) => {
        if (dragRef.current) finishDrag(e, false);
        else stopBubble(e);
      }}
      onPointerCancel={(e) => {
        if (dragRef.current) finishDrag(e, false);
        else stopBubble(e);
      }}
      onLostPointerCapture={(e) => {
        if (dragRef.current) finishDrag(e, false);
      }}
      onMouseDown={stopBubble}
      onTouchStart={stopBubble}
      onTouchMove={stopBubble}
      onTouchEnd={stopBubble}
      onWheel={stopBubble}
      className="fixed left-0 top-0 z-[48] pointer-events-auto select-none max-w-[calc(100vw-20px)] will-change-transform"
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        touchAction: "none",
      }}
    >
      {expanded ? (
        <div
          className={`zorvia-glass rounded-full px-1.5 py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.45)] border flex items-center gap-1 sm:gap-1.5 backdrop-blur-xl transition-shadow ${
            isDragging
              ? "border-amber-400 ring-2 ring-amber-400/50 cursor-grabbing shadow-[0_20px_50px_rgba(0,0,0,0.58)]"
              : "border-amber-400/35"
          }`}
        >
          {/* Dedicated Drag Handle (double-click to re-center) */}
          <button
            type="button"
            data-testid="floating-pdf-bar-drag-handle"
            aria-label="اسحب لتحريك شريط صفحات PDF"
            title="اسحب لتحريك الشريط في أي مكان (نقر مزدوج لإعادة التمركز)"
            onDoubleClick={(e) => {
              e.stopPropagation();
              resetBarPosition();
            }}
            onPointerDown={(e) => handleDragPointerDown(e, false)}
            onPointerMove={handleDragPointerMove}
            onPointerUp={(e) => finishDrag(e, false)}
            onPointerCancel={(e) => finishDrag(e, false)}
            onLostPointerCapture={(e) => finishDrag(e, false)}
            style={{ touchAction: "none" }}
            className="w-7 h-8 rounded-full flex items-center justify-center text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 cursor-grab active:cursor-grabbing shrink-0"
          >
            <GripVertical className="w-4 h-4" />
          </button>

          {/* Previous Page */}
          <button
            type="button"
            data-testid="floating-pdf-bar-prev"
            disabled={currentPage <= 1}
            onClick={onPrev}
            aria-label="الصفحة السابقة"
            className="h-8 px-2 sm:px-2.5 rounded-full bg-white/8 hover:bg-amber-500/20 disabled:opacity-30 border border-white/10 text-[var(--text-primary)] text-[11px] font-extrabold flex items-center gap-0.5 cursor-pointer shrink-0 transition-colors"
          >
            <PrevIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">السابق</span>
          </button>

          {/* Current / Total Readout (also draggable!) */}
          <div
            dir="ltr"
            data-testid="floating-pdf-bar-counter"
            title="اسحب لتحريك الشريط"
            className="px-2 h-8 rounded-full bg-amber-500/15 border border-amber-400/30 flex items-center gap-1 text-[11px] font-mono font-black tabular-nums text-amber-600 dark:text-amber-200 shrink-0 cursor-grab active:cursor-grabbing"
          >
            <FileText className="w-3 h-3 shrink-0 opacity-85" />
            <span>{currentPage}</span>
            <span className="opacity-55">/</span>
            <span className="opacity-80">{totalPages}</span>
          </div>

          {/* Direct Jump Input + Go Button */}
          <form onSubmit={handleJumpSubmit} className="flex items-center gap-1 shrink-0">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={totalPages}
              value={pageDraft}
              onChange={(e) => setPageDraft(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="أدخل رقم الصفحة للانتقال"
              style={{ width: `${inputWidthRem}rem` }}
              className="h-8 px-1.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-amber-400 text-center text-[11px] font-mono font-bold tabular-nums text-[var(--text-primary)] outline-none"
            />
            <button
              type="submit"
              data-testid="floating-pdf-bar-go"
              className="h-8 px-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black cursor-pointer shrink-0 transition-colors"
            >
              انتقال
            </button>
          </form>

          {/* Next Page */}
          <button
            type="button"
            data-testid="floating-pdf-bar-next"
            disabled={currentPage >= totalPages}
            onClick={onNext}
            aria-label="الصفحة التالية"
            className="h-8 px-2 sm:px-2.5 rounded-full bg-white/8 hover:bg-amber-500/20 disabled:opacity-30 border border-white/10 text-[var(--text-primary)] text-[11px] font-extrabold flex items-center gap-0.5 cursor-pointer shrink-0 transition-colors"
          >
            <span className="hidden sm:inline">التالي</span>
            <NextIcon className="w-3.5 h-3.5 shrink-0" />
          </button>

          {/* Quick Zoom Controls (visible on tablets & wide screens) */}
          {showZoomControls && (
            <div className="hidden sm:flex items-center gap-0.5 ps-1 ms-0.5 border-s border-[var(--border-subtle)] shrink-0">
              <button
                type="button"
                data-testid="floating-pdf-bar-zoom-out"
                onClick={onZoomOut}
                aria-label="تصغير صفحة PDF"
                title="تصغير"
                className="w-7 h-7 rounded-full flex items-center justify-center bg-white/8 hover:bg-amber-500/20 text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="floating-pdf-bar-zoom-reset"
                onClick={onFitWidth}
                dir="ltr"
                title="ملاءمة عرض الصفحة"
                className="h-7 px-1.5 rounded-full text-[10px] font-mono font-black tabular-nums text-amber-600 dark:text-amber-200 hover:bg-amber-500/18 cursor-pointer transition-colors"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                data-testid="floating-pdf-bar-zoom-in"
                onClick={onZoomIn}
                aria-label="تكبير صفحة PDF"
                title="تكبير"
                className="w-7 h-7 rounded-full flex items-center justify-center bg-white/8 hover:bg-amber-500/20 text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Hide / Collapse Toggle */}
          <button
            type="button"
            data-testid="floating-pdf-bar-hide"
            onClick={() => setBarExpanded(false)}
            aria-label="إخفاء شريط صفحات PDF"
            title="إخفاء الشريط"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/12 cursor-pointer shrink-0 transition-colors"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          data-testid="floating-pdf-bar-show"
          aria-label="إظهار شريط صفحات PDF"
          title="اضغط لإظهار شريط الصفحات أو اسحب لتحريكه"
          onPointerDown={(e) => handleDragPointerDown(e, true)}
          onPointerMove={handleDragPointerMove}
          onPointerUp={(e) => finishDrag(e, true)}
          onPointerCancel={(e) => finishDrag(e, false)}
          onLostPointerCapture={(e) => finishDrag(e, false)}
          style={{ touchAction: "none" }}
          className={`zorvia-glass h-9 px-3 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.42)] border flex items-center gap-1.5 text-[11px] font-extrabold text-amber-600 dark:text-amber-200 cursor-grab active:cursor-grabbing hover:bg-amber-500/15 transition-colors ${
            isDragging ? "border-amber-400 ring-2 ring-amber-400/50" : "border-amber-400/45"
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span dir="ltr" className="font-mono tabular-nums">
            {currentPage} / {totalPages}
          </span>
          <Eye className="w-3.5 h-3.5 opacity-80 shrink-0" />
        </button>
      )}
    </div>,
    document.body
  );
}

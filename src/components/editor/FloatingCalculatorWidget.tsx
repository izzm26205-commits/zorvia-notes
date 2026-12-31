"use client";
import { createPortal } from "react-dom";

import React, { useEffect, useRef, useState } from "react";
import {
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  Delete,
  FilePlus2,
  GripHorizontal,
  Lock,
  Minus,
  PlayCircle,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { CalcHardwareLcd } from "@/components/editor/calculator/CalcHardwareLcd";
import { GraphingPanel } from "@/components/editor/calculator/GraphingPanel";
import { PercentagePanel } from "@/components/editor/calculator/PercentagePanel";
import { ProgrammerUnitPanel } from "@/components/editor/calculator/ProgrammerUnitPanel";
import { ScientificPanel } from "@/components/editor/calculator/ScientificPanel";
import { evaluateExpression, formatCalcNumber } from "@/lib/calculator/mathEngine";
import { useTranslation } from "@/hooks/useTranslation";

export type CalcModelTab =
  | "standard"
  | "scientific"
  | "percent"
  | "graphing"
  | "programmer";

export interface CalcStampInsertPayload {
  kind: "calc-result" | "calc-graph" | "calc-table" | "calc-converter";
  title: string;
  expression?: string;
  resultText: string;
  imageDataUrl?: string;
  width?: number;
  height?: number;
}

interface FloatingCalculatorWidgetProps {
  enabled: boolean;
  position: { x: number; y: number } | null;
  userPlan?: string | null;
  isDarkTheme: boolean;
  calcAdUnlockUntil: number | null;
  onMoveButton: (pos: { x: number; y: number }) => void;
  onInsertStamp: (payload: CalcStampInsertPayload) => void;
  onGrantAdUnlock: () => void;
  onSimulateVip: () => void;
  onDisable: () => void;
}

interface HistoryEntry {
  id: string;
  expr: string;
  result: string;
}

const BUTTON_SIZE = 46;
const ZORVIA_CALC_POS_V4_KEY = "ZORVIA_CALC_POS_V4";
const SAFE_TOP = 56;
const SAFE_SIDE = 10;
const SAFE_BOTTOM = 16;

function clampViewportPos(
  pos: { x: number; y: number },
  size = BUTTON_SIZE
): { x: number; y: number } {
  if (typeof window === "undefined") return pos;
  const vw = window.visualViewport?.width || window.innerWidth || 1024;
  const vh = window.visualViewport?.height || window.innerHeight || 768;
  const safeX = Number.isFinite(pos.x) ? pos.x : vw - size - 24;
  const safeY = Number.isFinite(pos.y) ? pos.y : Math.round(vh * 0.6);
  const maxX = Math.max(SAFE_SIDE, Math.round(vw - size - SAFE_SIDE));
  const maxY = Math.max(SAFE_TOP, Math.round(vh - size - SAFE_BOTTOM));
  return {
    x: Math.round(Math.min(maxX, Math.max(SAFE_SIDE, safeX))),
    y: Math.round(Math.min(maxY, Math.max(SAFE_TOP, safeY))),
  };
}

function getDefaultCalcBtnPos(): { x: number; y: number } {
  if (typeof window === "undefined") return { x: 24, y: 310 };
  const vw = window.visualViewport?.width || window.innerWidth || 1024;
  const vh = window.visualViewport?.height || window.innerHeight || 768;
  return clampViewportPos({
    x: vw - BUTTON_SIZE - 28,
    y: Math.round(vh * 0.62),
  });
}

function readStoredCalcPos(): { x: number; y: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ZORVIA_CALC_POS_V4_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (
      p &&
      typeof p.x === "number" &&
      typeof p.y === "number" &&
      Number.isFinite(p.x) &&
      Number.isFinite(p.y)
    ) {
      return clampViewportPos({ x: p.x, y: p.y });
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function saveStoredCalcPos(pos: { x: number; y: number }) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ZORVIA_CALC_POS_V4_KEY, JSON.stringify(pos));
  } catch {
    // Ignore storage write errors
  }
}

export function FloatingCalculatorWidget({
  enabled,
  position,
  userPlan,
  isDarkTheme,
  calcAdUnlockUntil,
  onMoveButton,
  onInsertStamp,
  onGrantAdUnlock,
  onSimulateVip,
  onDisable,
}: FloatingCalculatorWidgetProps) {
  const { t, locale } = useTranslation();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [activeTab, setActiveTab] = useState<CalcModelTab>("standard");
  const [adUnlocking, setAdUnlocking] = useState(false);
  const [adUnlockedNow, setAdUnlockedNow] = useState(false);
  const [lcdFontScale, setLcdFontScale] = useState(1);

  // Standard calculator state — 100% CLEAN EMPTY START on first open!
  const [stdExpr, setStdExpr] = useState("");
  const [stdCursorPos, setStdCursorPos] = useState(0);
  const [stdDisplay, setStdDisplay] = useState("");
  const [stdAns, setStdAns] = useState(0);
  const [memory, setMemory] = useState(0);
  const [showTape, setShowTape] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const stdInputRef = useRef<HTMLInputElement>(null);

  // Independent button position engine (no snap to edge, V4 localStorage)
  const [liveBtnPos, setLiveBtnPos] = useState<{ x: number; y: number } | null>(null);
  const btnWrapperRef = useRef<HTMLDivElement>(null);
  const btnPosRef = useRef<{ x: number; y: number }>({ x: 24, y: 310 });
  const btnDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);

  // Floating window drag
  const [winPos, setWinPos] = useState<{ x: number; y: number } | null>(null);
  const winDragRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const adTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mount flag for SSR-safe createPortal(..., document.body) + initial V4 restore
  useEffect(() => {
    setMounted(true);
    const stored = readStoredCalcPos();
    const initial =
      stored ??
      (position &&
      Number.isFinite(position.x) &&
      Number.isFinite(position.y) &&
      (position.x !== 0 || position.y !== 0)
        ? clampViewportPos(position)
        : getDefaultCalcBtnPos());
    btnPosRef.current = initial;
    setLiveBtnPos(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-clamp smoothly on tablet rotation / window resize without resetting to (0, 0)
  useEffect(() => {
    if (!mounted) return;
    const handleViewportResize = () => {
      const clamped = clampViewportPos(btnPosRef.current);
      btnPosRef.current = clamped;
      setLiveBtnPos(clamped);
      saveStoredCalcPos(clamped);
      setWinPos((prev) => {
        if (!prev) return prev;
        const vw = window.visualViewport?.width || window.innerWidth || 1200;
        const vh = window.visualViewport?.height || window.innerHeight || 800;
        return {
          x: Math.round(Math.max(8, Math.min(Math.max(8, vw - 260), prev.x))),
          y: Math.round(Math.max(48, Math.min(Math.max(48, vh - 64), prev.y))),
        };
      });
    };
    window.addEventListener("resize", handleViewportResize);
    window.addEventListener("orientationchange", handleViewportResize);
    window.visualViewport?.addEventListener("resize", handleViewportResize);
    return () => {
      window.removeEventListener("resize", handleViewportResize);
      window.removeEventListener("orientationchange", handleViewportResize);
      window.visualViewport?.removeEventListener("resize", handleViewportResize);
    };
  }, [mounted]);

  useEffect(() => {
    const syncAd = () => {
      setAdUnlockedNow(
        typeof calcAdUnlockUntil === "number" && calcAdUnlockUntil > Date.now()
      );
    };
    syncAd();
    if (!calcAdUnlockUntil) return;
    const remaining = calcAdUnlockUntil - Date.now();
    if (remaining <= 0) return;
    const timer = setTimeout(syncAd, Math.min(remaining + 100, 60 * 60 * 1000));
    return () => clearTimeout(timer);
  }, [calcAdUnlockUntil]);

  useEffect(() => {
    return () => {
      if (adTimerRef.current) clearTimeout(adTimerRef.current);
    };
  }, []);

  const isProUnlocked =
    userPlan === "VIP" || userPlan === "VIP_UNLIMITED" || adUnlockedNow;

  const currentBtnPos = liveBtnPos ?? btnPosRef.current;

  const getDefaultWinPos = () => {
    if (typeof window === "undefined") return { x: 24, y: 76 };
    const vw = window.visualViewport?.width || window.innerWidth || 1024;
    const vh = window.visualViewport?.height || window.innerHeight || 768;
    const w = Math.min(380, vw - 20);
    return {
      x: Math.max(10, Math.round((vw - w) * 0.5)),
      y: Math.max(54, Math.min(96, Math.round(vh * 0.1))),
    };
  };

  const resolvedWinPos = winPos ?? getDefaultWinPos();

  if (!enabled || !mounted) return null;

  const handleResetBtnPosition = () => {
    const next = getDefaultCalcBtnPos();
    btnPosRef.current = next;
    setLiveBtnPos(next);
    saveStoredCalcPos(next);
    onMoveButton(next);
  };

  // Free button drag handlers (no edge-snapping, exact pointer offset preserved)
  const handleBtnDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const rect = btnWrapperRef.current?.getBoundingClientRect();
    const originX = rect ? rect.left : btnPosRef.current.x;
    const originY = rect ? rect.top : btnPosRef.current.y;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
    btnDragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      offsetX: e.clientX - originX,
      offsetY: e.clientY - originY,
      moved: false,
    };
  };

  const handleBtnMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = btnDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) >= 6) drag.moved = true;
    if (drag.moved) {
      const next = clampViewportPos({
        x: e.clientX - drag.offsetX,
        y: e.clientY - drag.offsetY,
      });
      btnPosRef.current = next;
      setLiveBtnPos(next);
    }
  };

  const handleBtnUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = btnDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    btnDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if already released
    }
    if (drag.moved) {
      const next = clampViewportPos({
        x: e.clientX - drag.offsetX,
        y: e.clientY - drag.offsetY,
      });
      btnPosRef.current = next;
      setLiveBtnPos(next);
      saveStoredCalcPos(next);
      onMoveButton(next);
    } else if (e.type === "pointerup") {
      setOpen((prev) => !prev);
      setMinimized(false);
    }
  };

  // Floating Window drag handlers
  const handleWinDragDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
    winDragRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - resolvedWinPos.x,
      offsetY: e.clientY - resolvedWinPos.y,
    };
  };

  const handleWinDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = winDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const vw = window.visualViewport?.width || window.innerWidth || 1200;
    const vh = window.visualViewport?.height || window.innerHeight || 800;
    const nx = Math.max(8, Math.min(Math.max(8, vw - 260), e.clientX - drag.offsetX));
    const ny = Math.max(48, Math.min(Math.max(48, vh - 64), e.clientY - drag.offsetY));
    setWinPos({ x: Math.round(nx), y: Math.round(ny) });
  };

  const handleWinDragUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = winDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if already released
    }
    winDragRef.current = null;
  };

  // Standard calculator actions
  const stdInsertAtCursor = (tok: string) => {
    setStdExpr((prev) => {
      const clamped = Math.max(0, Math.min(prev.length, stdCursorPos));
      const next = prev.slice(0, clamped) + tok + prev.slice(clamped);
      setStdCursorPos(clamped + tok.length);
      return next;
    });
  };

  const stdEval = () => {
    const source = stdExpr.trim() || stdDisplay.trim();
    if (!source) return;
    try {
      const val = evaluateExpression(source, { angleMode: "DEG", ans: stdAns });
      const formatted = formatCalcNumber(val);
      setStdDisplay(formatted);
      if (Number.isFinite(val)) {
        setStdAns(val);
        setHistory((prev) =>
          [{ id: `${Date.now()}_${Math.random()}`, expr: source, result: formatted }, ...prev].slice(0, 30)
        );
        setHistoryIdx(-1);
      }
      setStdExpr("");
      setStdCursorPos(0);
    } catch {
      setStdDisplay("Syntax Error");
    }
  };

  const stdKey = (k: string) => {
    if (k === "CLR") {
      setStdExpr("");
      setStdCursorPos(0);
      setStdDisplay("");
      setHistoryIdx(-1);
      return;
    }
    if (k === "DEL") {
      setStdExpr((prev) => {
        if (stdCursorPos <= 0) return prev;
        const clamped = Math.max(0, Math.min(prev.length, stdCursorPos));
        setStdCursorPos(clamped - 1);
        return prev.slice(0, clamped - 1) + prev.slice(clamped);
      });
      return;
    }
    if (k === "±") {
      setStdExpr((s) => {
        const next = s.startsWith("-") ? s.slice(1) : s ? `-(${s})` : stdDisplay ? `-(${stdDisplay})` : "-";
        setStdCursorPos(next.length);
        return next;
      });
      return;
    }
    if (k === "=") {
      stdEval();
      return;
    }
    if (k === "M+") {
      const n = Number(stdDisplay || stdExpr);
      if (Number.isFinite(n)) setMemory((m) => m + n);
      return;
    }
    if (k === "MR") {
      stdInsertAtCursor(formatCalcNumber(memory));
      return;
    }
    if (k === "MC") {
      setMemory(0);
      return;
    }
    stdInsertAtCursor(k);
  };

  const cycleStdHistory = (delta: -1 | 1) => {
    if (history.length === 0) return;
    const nextIdx = Math.max(-1, Math.min(history.length - 1, historyIdx + delta));
    setHistoryIdx(nextIdx);
    if (nextIdx === -1) {
      setStdExpr("");
      setStdCursorPos(0);
      setStdDisplay("");
    } else {
      const item = history[nextIdx];
      setStdExpr(item.expr);
      setStdCursorPos(item.expr.length);
      setStdDisplay(item.result);
    }
  };

  const handleWatchRewardedAd = () => {
    if (adUnlocking) return;
    setAdUnlocking(true);
    adTimerRef.current = setTimeout(() => {
      setAdUnlocking(false);
      onGrantAdUnlock();
    }, 1200);
  };

  const tabs: { id: CalcModelTab; label: string; pro: boolean }[] = [
    { id: "standard", label: t.editor.calculator.models.standard, pro: false },
    { id: "scientific", label: t.editor.calculator.models.scientific, pro: false },
    { id: "percent", label: t.editor.calculator.models.percent, pro: false },
    { id: "graphing", label: t.editor.calculator.models.graphing, pro: true },
    { id: "programmer", label: t.editor.calculator.models.programmer, pro: true },
  ];

  const stdBefore = stdExpr.slice(0, stdCursorPos);
  const stdAfter = stdExpr.slice(stdCursorPos);

  const portalContent = (
    <>
      {/* Draggable Circular Free-Positioning Floating Calculator Button */}
      <div
        ref={btnWrapperRef}
        dir="ltr"
        data-floating-tool-id="zorvia-calc"
        data-testid="floating-calc-widget"
        className="fixed z-[59] select-none"
        style={{
          left: `${currentBtnPos.x}px`,
          top: `${currentBtnPos.y}px`,
          width: `${BUTTON_SIZE}px`,
          height: `${BUTTON_SIZE}px`,
          margin: 0,
          touchAction: "none",
        }}
      >
        <button
          type="button"
          data-testid="floating-calc-button"
          title={t.editor.calculator.toggleTooltip}
          aria-label={t.editor.calculator.title}
          aria-expanded={open}
          onPointerDown={handleBtnDown}
          onPointerMove={handleBtnMove}
          onPointerUp={handleBtnUp}
          onPointerCancel={handleBtnUp}
          className="w-full h-full rounded-full flex items-center justify-center relative cursor-grab active:cursor-grabbing touch-none transition-transform duration-150 hover:scale-105"
          style={{
            touchAction: "none",
            background: "var(--bg-surface)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: open ? "2px solid #10b981" : "2px solid rgba(14,165,233,0.65)",
            boxShadow: open
              ? "0 0 20px -2px rgba(16,185,129,0.75), 0 8px 22px -8px rgba(0,0,0,0.6)"
              : "0 0 16px -4px rgba(14,165,233,0.5), 0 8px 20px -8px rgba(0,0,0,0.55)",
          }}
        >
          <Calculator className="w-[19px] h-[19px] text-emerald-400" />
          <span
            aria-hidden="true"
            className="absolute bottom-0.5 left-1/2 -translate-x-1/2 opacity-45"
          >
            <GripHorizontal className="w-2.5 h-2.5 text-[var(--text-primary)]" />
          </span>
        </button>
        {open && (
          <button
            type="button"
            data-testid="floating-calc-reset-pos-chip"
            title={locale === "ar" ? "إعادة ضبط موضع الآلة الحاسبة" : "Reset calculator position"}
            aria-label={locale === "ar" ? "إعادة ضبط موضع الآلة الحاسبة" : "Reset calculator position"}
            onClick={handleResetBtnPosition}
            className="absolute -bottom-6 left-1/2 -translate-x-1/2 px-1.5 h-5 rounded-full zorvia-dropdown text-[9px] font-bold text-[var(--text-muted)] hover:text-emerald-400 flex items-center justify-center cursor-pointer shadow"
          >
            <RotateCcw className="w-2.5 h-2.5" />
          </button>
        )}
      </div>

      {/* Movable Hyper-Realistic Hardware Calculator Chassis (Casio / HP / TI Style) */}
      {open && (
        <div
          dir="ltr"
          data-testid="floating-calc-window"
          role="dialog"
          aria-label={t.editor.calculator.title}
          className="fixed z-[64] w-[364px] sm:w-[382px] max-w-[calc(100vw-16px)] max-h-[86vh] calc-chassis rounded-[22px] flex flex-col overflow-hidden text-slate-100"
          style={{
            left: `${resolvedWinPos.x}px`,
            top: `${resolvedWinPos.y}px`,
            margin: 0,
          }}
        >
          {/* Metallic Hardware Top Nameplate + Solar Panel + Drag Bar */}
          <div
            onPointerDown={handleWinDragDown}
            onPointerMove={handleWinDragMove}
            onPointerUp={handleWinDragUp}
            onPointerCancel={handleWinDragUp}
            className="px-3.5 pt-2.5 pb-2 border-b border-white/10 flex items-center justify-between gap-2 cursor-move select-none touch-none bg-gradient-to-b from-white/[0.06] to-transparent"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex flex-col leading-none min-w-0">
                <span className="text-[11px] font-black tracking-[0.18em] text-slate-100">
                  ZORVIA
                </span>
                <span className="text-[8px] font-mono font-bold tracking-[0.12em] text-amber-300/90 mt-0.5">
                  fx-PRO · Natural-V.P.A.M.
                </span>
              </div>
              {/* Authentic Solar Strip */}
              <div
                aria-hidden="true"
                className="calc-solar w-14 h-5 rounded-[4px] border border-white/15 shrink-0 hidden sm:block"
              />
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="floating-calc-reset-pos"
                onClick={() => {
                  handleResetBtnPosition();
                  setWinPos(null);
                }}
                title={locale === "ar" ? "إعادة ضبط الموضع" : "Reset position"}
                aria-label={locale === "ar" ? "إعادة ضبط الموضع" : "Reset position"}
                className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-emerald-300 hover:bg-white/10 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setMinimized((m) => !m)}
                title={minimized ? t.editor.calculator.expandBtn : t.editor.calculator.minimizeBtn}
                className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title={t.common.close}
                className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onDisable();
                }}
                className="px-1.5 h-5 rounded-full text-[9px] font-bold text-slate-400 hover:text-rose-400 cursor-pointer"
              >
                {t.editor.calculator.hideBtn}
              </button>
            </div>
          </div>

          {!minimized && (
            <div className="p-3 space-y-2.5 overflow-y-auto">
              {/* 5 Model Tabs */}
              <div className="grid grid-cols-5 gap-1 p-0.5 rounded-xl bg-black/45 border border-white/10">
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  const locked = tab.pro && !isProUnlocked;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-testid={`calc-tab-${tab.id}`}
                      onClick={() => setActiveTab(tab.id)}
                      className={`h-7 px-0.5 rounded-lg text-[8.5px] font-extrabold flex items-center justify-center gap-0.5 cursor-pointer transition-all truncate ${
                        active
                          ? "bg-gradient-to-b from-slate-200 to-slate-300 text-slate-950 shadow-sm"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      <span className="truncate">{tab.label}</span>
                      {locked && <Lock className="w-2.5 h-2.5 shrink-0 opacity-75" />}
                    </button>
                  );
                })}
              </div>

              {/* MODEL 1: Standard Hardware Calculator (FREE — 100% Empty Start) */}
              {activeTab === "standard" && (
                <div className="space-y-2">
                  <CalcHardwareLcd
                    angleMode="DEG"
                    indicators={["MATH", "NORM"]}
                    memoryActive={memory !== 0}
                    fontScale={lcdFontScale}
                    onChangeFontScale={setLcdFontScale}
                    copyText={stdDisplay || stdExpr}
                    onToggleHistory={() => setShowTape((v) => !v)}
                    historyCount={history.length}
                  >
                    <div
                      onClick={() => stdInputRef.current?.focus()}
                      className="relative min-h-[20px] text-[13px] font-bold flex items-center overflow-x-auto whitespace-nowrap cursor-text"
                    >
                      <span>{stdBefore}</span>
                      <span className="calc-lcd-cursor" aria-hidden="true" />
                      <span>{stdAfter}</span>
                      <input
                        ref={stdInputRef}
                        type="text"
                        value={stdExpr}
                        aria-label="Standard expression"
                        onChange={(e) => {
                          setStdExpr(e.target.value);
                          setStdCursorPos(e.target.selectionStart ?? e.target.value.length);
                        }}
                        onClick={(e) => {
                          setStdCursorPos((e.target as HTMLInputElement).selectionStart ?? stdExpr.length);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") stdEval();
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                      />
                    </div>
                    <div className="min-h-[30px] text-2xl font-extrabold text-end truncate">
                      {stdDisplay}
                    </div>
                  </CalcHardwareLcd>

                  {showTape && (
                    <div className="rounded-lg border border-white/10 bg-black/45 p-2 max-h-24 overflow-y-auto space-y-1">
                      <div className="flex items-center justify-between text-[9px] font-bold text-slate-400">
                        <span>{t.editor.calculator.historyTitle}</span>
                        {history.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setHistory([])}
                            className="inline-flex items-center gap-0.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                            {t.editor.calculator.clearHistory}
                          </button>
                        )}
                      </div>
                      {history.length === 0 ? (
                        <p className="text-[9.5px] text-slate-500 text-center py-1">
                          {t.editor.calculator.historyEmpty}
                        </p>
                      ) : (
                        history.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => {
                              setStdExpr(h.result);
                              setStdCursorPos(h.result.length);
                              setShowTape(false);
                            }}
                            className="w-full px-1.5 py-1 rounded hover:bg-white/10 flex items-center justify-between gap-2 text-[10px] font-mono cursor-pointer"
                          >
                            <span dir="ltr" className="text-slate-400 truncate">
                              {h.expr} =
                            </span>
                            <span dir="ltr" className="font-bold text-emerald-300 shrink-0">
                              {h.result}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {/* Hardware Control & Central D-Pad Strip */}
                  <div className="grid grid-cols-[1fr_1fr_76px_1fr_1fr] items-center gap-1.5">
                    <button type="button" onClick={() => stdKey("MC")} className="calc-key calc-key-dark h-8 text-[9.5px]">
                      MC
                    </button>
                    <button type="button" onClick={() => stdKey("MR")} className="calc-key calc-key-dark h-8 text-[9.5px]">
                      MR
                    </button>

                    <div className="calc-dpad w-[72px] h-[44px] mx-auto rounded-[18px] relative flex items-center justify-center">
                      <button
                        type="button"
                        aria-label="History previous"
                        onClick={() => cycleStdHistory(1)}
                        className="absolute top-0 left-1/2 -translate-x-1/2 w-5 h-3.5 flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="History next"
                        onClick={() => cycleStdHistory(-1)}
                        className="absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-3.5 flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Cursor left"
                        onClick={() => setStdCursorPos((p) => Math.max(0, p - 1))}
                        className="absolute left-0.5 top-1/2 -translate-y-1/2 w-4 h-5 flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Cursor right"
                        onClick={() => setStdCursorPos((p) => Math.min(stdExpr.length, p + 1))}
                        className="absolute right-0.5 top-1/2 -translate-y-1/2 w-4 h-5 flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>

                    <button type="button" onClick={() => stdKey("M+")} className="calc-key calc-key-dark h-8 text-[9.5px]">
                      M+
                    </button>
                    <button type="button" onClick={() => setActiveTab("percent")} className="calc-key calc-key-gold h-8 text-[10px]">
                      %
                    </button>
                  </div>

                  {/* 3D Tactile Color-Coded Standard Keypad */}
                  <div className="grid grid-cols-5 gap-1.5">
                    <button type="button" onClick={() => stdKey("(")} className="calc-key calc-key-dark h-9 text-xs">(</button>
                    <button type="button" onClick={() => stdKey(")")} className="calc-key calc-key-dark h-9 text-xs">)</button>
                    <button type="button" onClick={() => stdKey("±")} className="calc-key calc-key-dark h-9 text-xs">±</button>
                    <button type="button" onClick={() => stdKey("DEL")} className="calc-key calc-key-blue h-9 text-[10px] gap-0.5">
                      <Delete className="w-3.5 h-3.5" />
                      DEL
                    </button>
                    <button type="button" onClick={() => stdKey("CLR")} className="calc-key calc-key-blue h-9 text-[10px]">CLR</button>

                    <button type="button" onClick={() => stdKey("7")} className="calc-key calc-key-white h-10 text-sm">7</button>
                    <button type="button" onClick={() => stdKey("8")} className="calc-key calc-key-white h-10 text-sm">8</button>
                    <button type="button" onClick={() => stdKey("9")} className="calc-key calc-key-white h-10 text-sm">9</button>
                    <button type="button" onClick={() => stdKey("×")} className="calc-key calc-key-dark h-10 text-base">×</button>
                    <button type="button" onClick={() => stdKey("÷")} className="calc-key calc-key-dark h-10 text-base">÷</button>

                    <button type="button" onClick={() => stdKey("4")} className="calc-key calc-key-white h-10 text-sm">4</button>
                    <button type="button" onClick={() => stdKey("5")} className="calc-key calc-key-white h-10 text-sm">5</button>
                    <button type="button" onClick={() => stdKey("6")} className="calc-key calc-key-white h-10 text-sm">6</button>
                    <button type="button" onClick={() => stdKey("+")} className="calc-key calc-key-dark h-10 text-base">+</button>
                    <button type="button" onClick={() => stdKey("−")} className="calc-key calc-key-dark h-10 text-base">−</button>

                    <button type="button" onClick={() => stdKey("1")} className="calc-key calc-key-white h-10 text-sm">1</button>
                    <button type="button" onClick={() => stdKey("2")} className="calc-key calc-key-white h-10 text-sm">2</button>
                    <button type="button" onClick={() => stdKey("3")} className="calc-key calc-key-white h-10 text-sm">3</button>
                    <button type="button" onClick={() => stdKey("Ans")} className="calc-key calc-key-dark h-10 text-[10px]">Ans</button>
                    <button type="button" onClick={() => stdKey("=")} className="calc-key calc-key-eq row-span-2 text-lg">=</button>

                    <button type="button" onClick={() => stdKey("0")} className="calc-key calc-key-white col-span-2 h-10 text-sm">0</button>
                    <button type="button" onClick={() => stdKey(".")} className="calc-key calc-key-white h-10 text-base">.</button>
                    <button type="button" onClick={() => stdKey("%")} className="calc-key calc-key-dark h-10 text-xs">%</button>
                  </div>

                  <button
                    type="button"
                    data-testid="calc-insert-result-btn"
                    onClick={() => {
                      const resultText = stdDisplay || stdExpr;
                      if (!resultText) return;
                      onInsertStamp({
                        kind: "calc-result",
                        title: "Standard Calculator",
                        expression: stdExpr || history[0]?.expr || "",
                        resultText,
                      });
                    }}
                    className="w-full min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <FilePlus2 className="w-4 h-4" />
                    {t.editor.calculator.insertResultBtn}
                  </button>
                </div>
              )}

              {/* MODEL 2: Scientific Pro — Casio fx-991EX ClassWiz Hardware Style (FREE) */}
              {activeTab === "scientific" && (
                <ScientificPanel
                  fontScale={lcdFontScale}
                  onChangeFontScale={setLcdFontScale}
                  onInsertResult={(payload) =>
                    onInsertStamp({
                      kind: "calc-result",
                      ...payload,
                    })
                  }
                />
              )}

              {/* MODEL 3: Dedicated Percentage & Discount Utility (FREE) */}
              {activeTab === "percent" && (
                <PercentagePanel
                  fontScale={lcdFontScale}
                  onChangeFontScale={setLcdFontScale}
                  onInsertResult={(payload) =>
                    onInsertStamp({
                      kind: "calc-result",
                      ...payload,
                    })
                  }
                />
              )}

              {/* MODEL 4: Graphing Calculator — TI-84 Plus CE Style (VIP / Rewarded Ad) */}
              {activeTab === "graphing" &&
                (isProUnlocked ? (
                  <GraphingPanel
                    isDarkTheme={isDarkTheme}
                    onInsertGraph={(payload) =>
                      onInsertStamp({
                        kind: "calc-graph",
                        ...payload,
                      })
                    }
                  />
                ) : (
                  <ProCalcLockGate
                    modelName="TI-84 Plus CE Graphing"
                    adUnlocking={adUnlocking}
                    onWatchAd={handleWatchRewardedAd}
                    onSimulateVip={onSimulateVip}
                  />
                ))}

              {/* MODEL 5: Programmer (BIN/OCT/DEC/HEX) & Unit Converter (VIP / Rewarded Ad) */}
              {activeTab === "programmer" &&
                (isProUnlocked ? (
                  <ProgrammerUnitPanel onInsertResult={(payload) => onInsertStamp(payload)} />
                ) : (
                  <ProCalcLockGate
                    modelName="Programmer & Unit Converter"
                    adUnlocking={adUnlocking}
                    onWatchAd={handleWatchRewardedAd}
                    onSimulateVip={onSimulateVip}
                  />
                ))}
            </div>
          )}
        </div>
      )}
    </>
  );

  if (typeof document === "undefined") return null;
  return createPortal(portalContent, document.body);
}

function ProCalcLockGate({
  modelName,
  adUnlocking,
  onWatchAd,
  onSimulateVip,
}: {
  modelName: string;
  adUnlocking: boolean;
  onWatchAd: () => void;
  onSimulateVip: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-b from-amber-500/12 to-black/40 p-4 text-center space-y-3">
      <div className="w-11 h-11 mx-auto rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-400">
        <Crown className="w-5 h-5" />
      </div>
      <div className="space-y-1">
        <div className="text-xs font-extrabold text-slate-100">
          {modelName}
        </div>
        <div className="text-[11px] font-bold text-amber-300">
          {t.editor.calculator.vipUnlockTitle}
        </div>
        <p className="text-[10px] text-slate-400 leading-relaxed">
          {t.editor.calculator.vipUnlockDesc}
        </p>
      </div>
      <div className="space-y-1.5">
        <button
          type="button"
          data-testid="calc-watch-ad-btn"
          disabled={adUnlocking}
          onClick={onWatchAd}
          className="calc-key calc-key-gold w-full min-h-[36px] text-xs gap-1.5"
        >
          <PlayCircle className="w-4 h-4" />
          {adUnlocking ? t.editor.calculator.watchingAdBtn : t.editor.calculator.watchAdBtn}
        </button>
        <button
          type="button"
          data-testid="calc-simulate-vip-btn"
          onClick={onSimulateVip}
          className="calc-key calc-key-dark w-full min-h-[36px] text-xs text-violet-300 gap-1.5"
        >
          <Crown className="w-3.5 h-3.5" />
          {t.editor.calculator.simulateVipBtn}
        </button>
      </div>
    </div>
  );
}

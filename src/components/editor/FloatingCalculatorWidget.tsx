"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  Crown,
  Delete,
  FilePlus2,
  GripHorizontal,
  History,
  Lock,
  Minus,
  PlayCircle,
  Trash2,
  X,
} from "lucide-react";
import { GraphingPanel } from "@/components/editor/calculator/GraphingPanel";
import { ProgrammerUnitPanel } from "@/components/editor/calculator/ProgrammerUnitPanel";
import { ScientificPanel } from "@/components/editor/calculator/ScientificPanel";
import { evaluateExpression, formatCalcNumber } from "@/lib/calculator/mathEngine";
import { useTranslation } from "@/hooks/useTranslation";

export type CalcModelTab = "standard" | "scientific" | "graphing" | "programmer";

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
const EDGE_MARGIN = 12;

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
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [activeTab, setActiveTab] = useState<CalcModelTab>("standard");
  const [adUnlocking, setAdUnlocking] = useState(false);
  const [adUnlockedNow, setAdUnlockedNow] = useState(false);

  // Standard calculator state
  const [stdExpr, setStdExpr] = useState("");
  const [stdDisplay, setStdDisplay] = useState("0");
  const [stdAns, setStdAns] = useState(0);
  const [memory, setMemory] = useState(0);
  const [showTape, setShowTape] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  // Button drag & edge-snap
  const [liveBtnPos, setLiveBtnPos] = useState<{ x: number; y: number } | null>(null);
  const btnDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  // Floating window drag
  const [winPos, setWinPos] = useState<{ x: number; y: number } | null>(null);
  const winDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const adTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const defaultBtnPos = useMemo(() => {
    if (typeof window === "undefined") return { x: 12, y: 310 };
    return {
      x: Math.max(EDGE_MARGIN, window.innerWidth - BUTTON_SIZE - EDGE_MARGIN),
      y: Math.max(120, Math.round(window.innerHeight * 0.6)),
    };
  }, []);

  const currentBtnPos = liveBtnPos ?? position ?? defaultBtnPos;

  const clampBtnPos = (x: number, y: number) => {
    if (typeof window === "undefined") return { x, y };
    const maxX = Math.max(EDGE_MARGIN, window.innerWidth - BUTTON_SIZE - EDGE_MARGIN);
    const maxY = Math.max(EDGE_MARGIN, window.innerHeight - BUTTON_SIZE - EDGE_MARGIN);
    return {
      x: Math.max(EDGE_MARGIN, Math.min(maxX, Math.round(x))),
      y: Math.max(EDGE_MARGIN, Math.min(maxY, Math.round(y))),
    };
  };

  const getDefaultWinPos = () => {
    if (typeof window === "undefined") return { x: 24, y: 76 };
    const w = Math.min(364, window.innerWidth - 24);
    return {
      x: Math.max(12, Math.round((window.innerWidth - w) * 0.5)),
      y: Math.max(58, Math.min(110, Math.round(window.innerHeight * 0.12))),
    };
  };

  const resolvedWinPos = winPos ?? getDefaultWinPos();

  if (!enabled) return null;

  // Button drag handlers (edge-snapping)
  const handleBtnDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    btnDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: currentBtnPos.x,
      originY: currentBtnPos.y,
      moved: false,
    };
  };

  const handleBtnMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = btnDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
    if (drag.moved) {
      setLiveBtnPos(clampBtnPos(drag.originX + dx, drag.originY + dy));
    }
  };

  const handleBtnUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = btnDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    btnDragRef.current = null;
    if (drag.moved) {
      const raw = clampBtnPos(
        drag.originX + (e.clientX - drag.startX),
        drag.originY + (e.clientY - drag.startY)
      );
      const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
      const snapX =
        raw.x + BUTTON_SIZE * 0.5 < vw * 0.5
          ? EDGE_MARGIN
          : Math.max(EDGE_MARGIN, vw - BUTTON_SIZE - EDGE_MARGIN);
      setLiveBtnPos(null);
      onMoveButton({ x: Math.round(snapX), y: raw.y });
    } else {
      setOpen((prev) => !prev);
      setMinimized(false);
    }
  };

  // Floating Window drag handlers
  const handleWinDragDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    winDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: resolvedWinPos.x,
      originY: resolvedWinPos.y,
    };
  };

  const handleWinDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = winDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const nx = Math.max(8, Math.min(vw - 260, drag.originX + (e.clientX - drag.startX)));
    const ny = Math.max(48, Math.min(vh - 64, drag.originY + (e.clientY - drag.startY)));
    setWinPos({ x: Math.round(nx), y: Math.round(ny) });
  };

  const handleWinDragUp = () => {
    winDragRef.current = null;
  };

  // Standard calculator actions
  const stdEval = () => {
    const source = stdExpr.trim() || stdDisplay;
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
      }
      setStdExpr("");
    } catch {
      setStdDisplay("Error");
    }
  };

  const stdKey = (k: string) => {
    if (k === "AC") {
      setStdExpr("");
      setStdDisplay("0");
      return;
    }
    if (k === "C") {
      setStdExpr("");
      return;
    }
    if (k === "⌫") {
      setStdExpr((s) => s.slice(0, -1));
      return;
    }
    if (k === "±") {
      setStdExpr((s) => (s.startsWith("-") ? s.slice(1) : s ? `-(${s})` : `-(${stdDisplay})`));
      return;
    }
    if (k === "=") {
      stdEval();
      return;
    }
    if (k === "M+") {
      const n = Number(stdDisplay);
      if (Number.isFinite(n)) setMemory((m) => m + n);
      return;
    }
    if (k === "MR") {
      setStdExpr((s) => s + formatCalcNumber(memory));
      return;
    }
    if (k === "MC") {
      setMemory(0);
      return;
    }
    setStdExpr((s) => s + k);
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
    { id: "graphing", label: t.editor.calculator.models.graphing, pro: true },
    { id: "programmer", label: t.editor.calculator.models.programmer, pro: true },
  ];

  const stdKeys = [
    "MC", "MR", "M+", "⌫", "AC",
    "(", ")", "%", "÷", "C",
    "7", "8", "9", "×", "±",
    "4", "5", "6", "−", "Ans",
    "1", "2", "3", "+", "=",
    "0", ".",
  ];

  return (
    <>
      {/* Draggable Circular Edge-Snapping Floating Calculator Button (46px sleek) */}
      <div
        data-testid="floating-calc-widget"
        className="fixed z-[59] select-none"
        style={{
          left: `${currentBtnPos.x}px`,
          top: `${currentBtnPos.y}px`,
          width: `${BUTTON_SIZE}px`,
          height: `${BUTTON_SIZE}px`,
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
            background: "var(--bg-surface)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: open ? "2px solid #0ea5e9" : "2px solid rgba(14,165,233,0.65)",
            boxShadow: open
              ? "0 0 20px -2px rgba(14,165,233,0.75), 0 8px 22px -8px rgba(0,0,0,0.6)"
              : "0 0 16px -4px rgba(14,165,233,0.5), 0 8px 20px -8px rgba(0,0,0,0.55)",
          }}
        >
          <Calculator className="w-[19px] h-[19px] text-sky-500" />
          <span
            aria-hidden="true"
            className="absolute bottom-0.5 left-1/2 -translate-x-1/2 opacity-45"
          >
            <GripHorizontal className="w-2.5 h-2.5 text-[var(--text-primary)]" />
          </span>
        </button>
      </div>

      {/* Movable Floating Multi-Model Calculator Window */}
      {open && (
        <div
          data-testid="floating-calc-window"
          role="dialog"
          aria-label={t.editor.calculator.title}
          className="fixed z-[64] w-[348px] sm:w-[368px] max-w-[calc(100vw-20px)] max-h-[82vh] zorvia-dropdown rounded-2xl shadow-2xl border border-sky-400/40 flex flex-col overflow-hidden"
          style={{
            left: `${resolvedWinPos.x}px`,
            top: `${resolvedWinPos.y}px`,
          }}
        >
          {/* Draggable Title Bar */}
          <div
            onPointerDown={handleWinDragDown}
            onPointerMove={handleWinDragMove}
            onPointerUp={handleWinDragUp}
            onPointerCancel={handleWinDragUp}
            className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 cursor-move select-none touch-none bg-sky-500/10"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Calculator className="w-4 h-4 text-sky-500 shrink-0" />
              <span className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                {t.editor.calculator.title}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMinimized((m) => !m)}
                title={minimized ? t.editor.calculator.expandBtn : t.editor.calculator.minimizeBtn}
                className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title={t.common.close}
                className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onDisable();
                }}
                className="px-1.5 h-5 rounded-full text-[9px] font-bold text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
              >
                {t.editor.calculator.hideBtn}
              </button>
            </div>
          </div>

          {!minimized && (
            <div className="p-2.5 space-y-2.5 overflow-y-auto">
              {/* 4 Model Tabs */}
              <div className="grid grid-cols-4 gap-1 p-0.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  const locked = tab.pro && !isProUnlocked;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-testid={`calc-tab-${tab.id}`}
                      onClick={() => setActiveTab(tab.id)}
                      className={`h-7 px-1 rounded-lg text-[9.5px] font-extrabold flex items-center justify-center gap-0.5 cursor-pointer transition-all truncate ${
                        active
                          ? "zorvia-btn-primary shadow-sm"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span className="truncate">{tab.label}</span>
                      {locked && <Lock className="w-2.5 h-2.5 shrink-0 opacity-80" />}
                    </button>
                  );
                })}
              </div>

              {/* MODEL 1: Standard & History Tape (FREE) */}
              {activeTab === "standard" && (
                <div className="space-y-2">
                  <div
                    dir="ltr"
                    className="rounded-xl p-2.5 border border-[var(--border-subtle)] bg-[var(--bg-input)] space-y-1 font-mono"
                  >
                    <div className="flex items-center justify-between text-[9px] text-[var(--text-muted)]">
                      <span>{memory !== 0 ? `M=${formatCalcNumber(memory)}` : "STD"}</span>
                      <button
                        type="button"
                        onClick={() => setShowTape((v) => !v)}
                        className="inline-flex items-center gap-1 hover:text-sky-500 cursor-pointer font-bold"
                      >
                        <History className="w-3 h-3" />
                        {t.editor.calculator.historyTitle} ({history.length})
                      </button>
                    </div>
                    <input
                      type="text"
                      value={stdExpr}
                      onChange={(e) => setStdExpr(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") stdEval();
                      }}
                      placeholder="0"
                      className="w-full bg-transparent outline-none text-xs text-[var(--text-secondary)] text-end"
                    />
                    <div className="text-2xl font-extrabold text-[var(--text-primary)] text-end truncate">
                      {stdDisplay}
                    </div>
                  </div>

                  {showTape && (
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/70 p-2 max-h-28 overflow-y-auto space-y-1">
                      <div className="flex items-center justify-between text-[9.5px] font-bold text-[var(--text-muted)]">
                        <span>{t.editor.calculator.historyTitle}</span>
                        {history.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setHistory([])}
                            className="inline-flex items-center gap-0.5 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            {t.editor.calculator.clearHistory}
                          </button>
                        )}
                      </div>
                      {history.length === 0 ? (
                        <p className="text-[10px] text-[var(--text-muted)] text-center py-2">
                          {t.editor.calculator.historyEmpty}
                        </p>
                      ) : (
                        history.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => {
                              setStdExpr(h.result);
                              setShowTape(false);
                            }}
                            className="w-full px-2 py-1 rounded-lg hover:bg-violet-500/15 flex items-center justify-between gap-2 text-[10px] font-mono cursor-pointer"
                          >
                            <span dir="ltr" className="text-[var(--text-muted)] truncate">
                              {h.expr} =
                            </span>
                            <span dir="ltr" className="font-bold text-[var(--text-primary)] shrink-0">
                              {h.result}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-5 gap-1">
                    {stdKeys.map((k) => {
                      const isEq = k === "=";
                      const isZero = k === "0";
                      const isClear = k === "AC" || k === "C";
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => stdKey(k)}
                          className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center border border-[var(--border-subtle)] cursor-pointer active:scale-95 transition-all ${
                            isZero ? "col-span-3" : ""
                          } ${
                            isEq
                              ? "row-span-2 h-auto zorvia-btn-primary border-transparent text-sm"
                              : isClear
                                ? "bg-rose-500/18 text-rose-600 dark:text-rose-300"
                                : "bg-[var(--bg-input)] text-[var(--text-primary)] hover:border-sky-400/60"
                          }`}
                        >
                          {k === "⌫" ? <Delete className="w-4 h-4" /> : k}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    data-testid="calc-insert-result-btn"
                    onClick={() =>
                      onInsertStamp({
                        kind: "calc-result",
                        title: "Standard Calculator",
                        expression: stdExpr || history[0]?.expr || "",
                        resultText: stdDisplay,
                      })
                    }
                    className="w-full min-h-[36px] rounded-xl zorvia-btn-primary text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FilePlus2 className="w-4 h-4" />
                    {t.editor.calculator.insertResultBtn}
                  </button>
                </div>
              )}

              {/* MODEL 2: Scientific Pro — Casio fx-991EX ClassWiz Style (FREE) */}
              {activeTab === "scientific" && (
                <ScientificPanel
                  onInsertResult={(payload) =>
                    onInsertStamp({
                      kind: "calc-result",
                      ...payload,
                    })
                  }
                />
              )}

              {/* MODEL 3: Graphing Calculator — TI-84 Plus CE Style (VIP / Rewarded Ad) */}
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

              {/* MODEL 4: Programmer (BIN/OCT/DEC/HEX) & Unit Converter (VIP / Rewarded Ad) */}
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
    <div className="rounded-2xl border border-amber-400/40 bg-gradient-to-b from-amber-500/12 to-violet-500/10 p-4 text-center space-y-3">
      <div className="w-11 h-11 mx-auto rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-500">
        <Crown className="w-5 h-5" />
      </div>
      <div className="space-y-1">
        <div className="text-xs font-extrabold text-[var(--text-primary)]">
          {modelName}
        </div>
        <div className="text-[11px] font-bold text-amber-600 dark:text-amber-300">
          {t.editor.calculator.vipUnlockTitle}
        </div>
        <p className="text-[10px] text-[var(--text-muted)] leading-relaxed">
          {t.editor.calculator.vipUnlockDesc}
        </p>
      </div>
      <div className="space-y-1.5">
        <button
          type="button"
          data-testid="calc-watch-ad-btn"
          disabled={adUnlocking}
          onClick={onWatchAd}
          className="w-full min-h-[36px] rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <PlayCircle className="w-4 h-4" />
          {adUnlocking ? t.editor.calculator.watchingAdBtn : t.editor.calculator.watchAdBtn}
        </button>
        <button
          type="button"
          data-testid="calc-simulate-vip-btn"
          onClick={onSimulateVip}
          className="w-full min-h-[36px] rounded-xl border border-violet-500/45 bg-violet-500/15 hover:bg-violet-500/25 text-violet-700 dark:text-violet-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Crown className="w-3.5 h-3.5" />
          {t.editor.calculator.simulateVipBtn}
        </button>
      </div>
    </div>
  );
}

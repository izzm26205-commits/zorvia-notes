"use client";

import React, { useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Delete,
  FilePlus2,
  Trash2,
} from "lucide-react";
import { CalcHardwareLcd } from "@/components/editor/calculator/CalcHardwareLcd";
import {
  decimalToFraction,
  evaluateExpression,
  formatCalcNumber,
  matrixAdd2x2,
  matrixDet2x2,
  matrixMul2x2,
  matrixTranspose2x2,
  SCIENTIFIC_CONSTANTS,
  solveLinear2x2,
  solveQuadratic,
  type AngleMode,
  type Matrix2x2,
} from "@/lib/calculator/mathEngine";
import { useTranslation } from "@/hooks/useTranslation";

interface ScientificPanelProps {
  fontScale: number;
  onChangeFontScale: (next: number) => void;
  onInsertResult: (payload: {
    title: string;
    expression: string;
    resultText: string;
  }) => void;
}

type SciMode = "calc" | "eqn" | "matrix" | "const";

interface SciHistoryEntry {
  id: string;
  expr: string;
  result: string;
}

interface SciKeyDef {
  id: string;
  label: string;
  shiftLabel?: string;
  alphaLabel?: string;
  tok?: string;
  shiftTok?: string;
  alphaTok?: string;
  variant?: "dark" | "white" | "blue" | "eq";
  action?: () => void;
  shiftAction?: () => void;
}

export function ScientificPanel({
  fontScale,
  onChangeFontScale,
  onInsertResult,
}: ScientificPanelProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<SciMode>("calc");
  const [angleMode, setAngleMode] = useState<AngleMode>("DEG");
  const [shiftActive, setShiftActive] = useState(false);
  const [alphaActive, setAlphaActive] = useState(false);

  // 100% Empty Clean Start on First Open
  const [expr, setExpr] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [resultNum, setResultNum] = useState<number | null>(null);
  const [resultStr, setResultStr] = useState("");
  const [showFraction, setShowFraction] = useState(true);
  const [ans, setAns] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<SciHistoryEntry[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  const inputRef = useRef<HTMLInputElement>(null);

  // Equation solver state (100% empty start)
  const [eqnKind, setEqnKind] = useState<"quad" | "lin2">("quad");
  const [qA, setQA] = useState("");
  const [qB, setQB] = useState("");
  const [qC, setQC] = useState("");
  const [lin, setLin] = useState(["", "", "", "", "", ""]);
  const [eqnOutput, setEqnOutput] = useState("");

  // Matrix 2x2 state (100% empty start)
  const [matA, setMatA] = useState<[string, string, string, string]>(["", "", "", ""]);
  const [matB, setMatB] = useState<[string, string, string, string]>(["", "", "", ""]);
  const [matOut, setMatOut] = useState("");

  const frac = resultNum !== null ? decimalToFraction(resultNum) : null;

  const insertAtCursor = (tok: string) => {
    setExpr((prev) => {
      const clamped = Math.max(0, Math.min(prev.length, cursorPos));
      const next = prev.slice(0, clamped) + tok + prev.slice(clamped);
      setCursorPos(clamped + tok.length);
      return next;
    });
    setShiftActive(false);
    setAlphaActive(false);
  };

  const deleteAtCursor = () => {
    setExpr((prev) => {
      if (cursorPos <= 0) return prev;
      const clamped = Math.max(0, Math.min(prev.length, cursorPos));
      const next = prev.slice(0, clamped - 1) + prev.slice(clamped);
      setCursorPos(clamped - 1);
      return next;
    });
    setShiftActive(false);
    setAlphaActive(false);
  };

  const clearAll = () => {
    setExpr("");
    setCursorPos(0);
    setResultNum(null);
    setResultStr("");
    setShiftActive(false);
    setAlphaActive(false);
    setHistoryIdx(-1);
  };

  const evaluate = () => {
    if (!expr.trim()) return;
    try {
      const val = evaluateExpression(expr, { angleMode, ans });
      const formatted = formatCalcNumber(val);
      setResultNum(Number.isFinite(val) ? val : null);
      setResultStr(formatted);
      if (Number.isFinite(val)) {
        setAns(val);
        setHistory((prev) =>
          [{ id: `${Date.now()}_${Math.random()}`, expr, result: formatted }, ...prev].slice(0, 30)
        );
        setHistoryIdx(-1);
      }
    } catch {
      setResultNum(null);
      setResultStr("Syntax Error");
    }
    setShiftActive(false);
    setAlphaActive(false);
  };

  const moveCursor = (delta: -1 | 1) => {
    setCursorPos((p) => Math.max(0, Math.min(expr.length, p + delta)));
  };

  const cycleHistory = (delta: -1 | 1) => {
    if (history.length === 0) return;
    const nextIdx = Math.max(-1, Math.min(history.length - 1, historyIdx + delta));
    setHistoryIdx(nextIdx);
    if (nextIdx === -1) {
      setExpr("");
      setCursorPos(0);
      setResultStr("");
      setResultNum(null);
    } else {
      const item = history[nextIdx];
      setExpr(item.expr);
      setCursorPos(item.expr.length);
      setResultStr(item.result);
    }
  };

  const handleSolveEqn = () => {
    if (eqnKind === "quad") {
      if (qA === "" && qB === "" && qC === "") return;
      setEqnOutput(solveQuadratic(Number(qA) || 0, Number(qB) || 0, Number(qC) || 0));
    } else {
      if (lin.every((v) => v.trim() === "")) return;
      const v = lin.map((n) => Number(n) || 0);
      setEqnOutput(solveLinear2x2(v[0], v[1], v[2], v[3], v[4], v[5]));
    }
  };

  const parseMat = (m: [string, string, string, string]): Matrix2x2 => [
    Number(m[0]) || 0,
    Number(m[1]) || 0,
    Number(m[2]) || 0,
    Number(m[3]) || 0,
  ];

  const fmtMat = (m: Matrix2x2) =>
    `[[${formatCalcNumber(m[0])}, ${formatCalcNumber(m[1])}], [${formatCalcNumber(m[2])}, ${formatCalcNumber(m[3])}]]`;

  const handleInsert = () => {
    if (mode === "eqn") {
      if (!eqnOutput) return;
      onInsertResult({
        title: "fx-991EX Equation",
        expression:
          eqnKind === "quad"
            ? `${qA || 0}x² + (${qB || 0})x + (${qC || 0}) = 0`
            : `${lin[0] || 0}x+${lin[1] || 0}y=${lin[2] || 0} | ${lin[3] || 0}x+${lin[4] || 0}y=${lin[5] || 0}`,
        resultText: eqnOutput,
      });
    } else if (mode === "matrix") {
      if (!matOut) return;
      onInsertResult({
        title: "fx-991EX Matrix",
        expression: `A=${fmtMat(parseMat(matA))}`,
        resultText: matOut,
      });
    } else {
      if (!resultStr && !expr) return;
      const fracText = frac ? ` = ${frac.num}/${frac.den}` : "";
      onInsertResult({
        title: "fx-991EX ClassWiz",
        expression: expr || "0",
        resultText: `${resultStr || expr}${showFraction ? fracText : ""}`,
      });
    }
  };

  const sciFnKeys: SciKeyDef[] = [
    { id: "sin", label: "sin", shiftLabel: "sin⁻¹", alphaLabel: "D", tok: "sin(", shiftTok: "asin(", alphaTok: "D" },
    { id: "cos", label: "cos", shiftLabel: "cos⁻¹", alphaLabel: "E", tok: "cos(", shiftTok: "acos(", alphaTok: "E" },
    { id: "tan", label: "tan", shiftLabel: "tan⁻¹", alphaLabel: "F", tok: "tan(", shiftTok: "atan(", alphaTok: "F" },
    { id: "ln", label: "ln", shiftLabel: "eˣ", alphaLabel: "e", tok: "ln(", shiftTok: "exp(", alphaTok: "e" },
    { id: "log", label: "log", shiftLabel: "10ˣ", tok: "log(", shiftTok: "10^(" },
    { id: "sqrt", label: "√", shiftLabel: "∛", tok: "sqrt(", shiftTok: "cbrt(" },
    { id: "sq", label: "x²", shiftLabel: "x³", tok: "^2", shiftTok: "^3" },
    { id: "pow", label: "xʸ", shiftLabel: "1/x", tok: "^", shiftTok: "^(-1)" },
    { id: "lparen", label: "(", shiftLabel: "n!", alphaLabel: "x", tok: "(", shiftTok: "!", alphaTok: "x" },
    { id: "rparen", label: ")", shiftLabel: "nCr", alphaLabel: "y", tok: ")", shiftTok: "nCr(", alphaTok: "y" },
    { id: "frac", label: "a/b", shiftLabel: "S⇔D", tok: "/", shiftAction: () => setShowFraction((v) => !v) },
    { id: "sd", label: "S⇔D", shiftLabel: "DRG", action: () => setShowFraction((v) => !v), shiftAction: () => setAngleMode((a) => (a === "DEG" ? "RAD" : "DEG")) },
  ];

  const mainKeys: SciKeyDef[] = [
    { id: "7", label: "7", shiftLabel: "π", tok: "7", shiftTok: "π", variant: "white" },
    { id: "8", label: "8", shiftLabel: "e", tok: "8", shiftTok: "e", variant: "white" },
    { id: "9", label: "9", shiftLabel: ",", tok: "9", shiftTok: ",", variant: "white" },
    { id: "del", label: "DEL", variant: "blue", action: deleteAtCursor },
    { id: "clr", label: "CLR", shiftLabel: "AC", variant: "blue", action: clearAll, shiftAction: clearAll },

    { id: "4", label: "4", shiftLabel: "n!", tok: "4", shiftTok: "!", variant: "white" },
    { id: "5", label: "5", shiftLabel: "%", tok: "5", shiftTok: "/100", variant: "white" },
    { id: "6", label: "6", shiftLabel: "abs", tok: "6", shiftTok: "abs(", variant: "white" },
    { id: "mul", label: "×", shiftLabel: "nPr", tok: "×", shiftTok: "nPr(", variant: "dark" },
    { id: "div", label: "÷", shiftLabel: "nCr", tok: "÷", shiftTok: "nCr(", variant: "dark" },

    { id: "1", label: "1", tok: "1", variant: "white" },
    { id: "2", label: "2", tok: "2", variant: "white" },
    { id: "3", label: "3", tok: "3", variant: "white" },
    { id: "add", label: "+", tok: "+", variant: "dark" },
    { id: "sub", label: "−", tok: "−", variant: "dark" },

    { id: "0", label: "0", tok: "0", variant: "white" },
    { id: "dot", label: ".", tok: ".", variant: "white" },
    { id: "exp", label: "×10ˣ", shiftLabel: "π", tok: "*10^", shiftTok: "π", variant: "white" },
    { id: "ans", label: "Ans", tok: "Ans", variant: "white" },
    { id: "eq", label: "=", variant: "eq", action: evaluate },
  ];

  const handleKeyPress = (k: SciKeyDef) => {
    if (shiftActive) {
      if (k.shiftAction) {
        k.shiftAction();
        setShiftActive(false);
        return;
      }
      if (k.shiftTok) {
        insertAtCursor(k.shiftTok);
        return;
      }
    }
    if (alphaActive && k.alphaTok) {
      insertAtCursor(k.alphaTok);
      return;
    }
    if (k.action) {
      k.action();
      return;
    }
    insertAtCursor(k.tok ?? k.label);
  };

  const renderKeyCell = (k: SciKeyDef, heightClass = "h-[30px]") => {
    const variantClass =
      k.variant === "white"
        ? "calc-key-white text-[12px]"
        : k.variant === "blue"
          ? "calc-key-blue text-[9.5px] tracking-wider"
          : k.variant === "eq"
            ? "calc-key-eq text-sm"
            : "calc-key-dark text-[10.5px]";
    return (
      <div key={k.id} className="flex flex-col items-stretch">
        <div className="flex items-center justify-between px-0.5 h-[11px] leading-none text-[7.5px] font-extrabold tracking-tight select-none">
          <span className={shiftActive && (k.shiftLabel || k.shiftTok) ? "text-amber-300" : "text-amber-400/85"}>
            {k.shiftLabel ?? ""}
          </span>
          <span className={alphaActive && (k.alphaLabel || k.alphaTok) ? "text-rose-300" : "text-rose-400/85"}>
            {k.alphaLabel ?? ""}
          </span>
        </div>
        <button
          type="button"
          onClick={() => handleKeyPress(k)}
          className={`calc-key ${variantClass} ${heightClass}`}
        >
          {k.id === "del" ? (
            <span className="inline-flex items-center gap-0.5">
              <Delete className="w-3 h-3" />
              DEL
            </span>
          ) : (
            k.label
          )}
        </button>
      </div>
    );
  };

  const beforeCursor = expr.slice(0, cursorPos);
  const afterCursor = expr.slice(cursorPos);

  return (
    <div className="space-y-2">
      {/* Mode bar */}
      <div className="flex items-center justify-between gap-1">
        <div className="inline-flex rounded-lg bg-black/40 border border-white/10 p-0.5">
          {(["calc", "eqn", "matrix", "const"] as SciMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-2 h-6 rounded-md text-[9px] font-extrabold uppercase cursor-pointer transition-all ${
                mode === m
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAngleMode((a) => (a === "DEG" ? "RAD" : "DEG"))}
          className="calc-key calc-key-dark px-2 h-6 text-[9px] font-mono text-emerald-300"
        >
          {angleMode}
        </button>
      </div>

      {/* Casio fx-991EX Green LCD */}
      {mode === "calc" && (
        <>
          <CalcHardwareLcd
            angleMode={angleMode}
            indicators={["MATH", "NORM"]}
            shiftActive={shiftActive}
            alphaActive={alphaActive}
            fracActive={Boolean(showFraction && frac)}
            fontScale={fontScale}
            onChangeFontScale={onChangeFontScale}
            copyText={resultStr || expr}
            onToggleHistory={() => setShowHistory((v) => !v)}
            historyCount={history.length}
          >
            {/* Textbook-style editable expression with blinking hardware cursor */}
            <div
              onClick={() => inputRef.current?.focus()}
              className="relative min-h-[22px] text-[13px] font-bold tracking-tight flex items-center overflow-x-auto whitespace-nowrap cursor-text"
            >
              <span>{beforeCursor}</span>
              <span className="calc-lcd-cursor" aria-hidden="true" />
              <span>{afterCursor}</span>
              <input
                ref={inputRef}
                type="text"
                value={expr}
                aria-label="Scientific expression"
                onChange={(e) => {
                  setExpr(e.target.value);
                  setCursorPos(e.target.selectionStart ?? e.target.value.length);
                }}
                onClick={(e) => {
                  setCursorPos((e.target as HTMLInputElement).selectionStart ?? expr.length);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") evaluate();
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-text"
              />
            </div>

            {/* Result row with stacked textbook fraction rendering */}
            <div className="min-h-[30px] flex items-center justify-end text-lg font-extrabold tracking-tight">
              {showFraction && frac ? (
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex flex-col items-center leading-none text-xs font-extrabold">
                    <span className="border-b-[1.5px] border-[#162114] px-1.5 pb-0.5">
                      {frac.num}
                    </span>
                    <span className="pt-0.5">{frac.den}</span>
                  </span>
                  <span className="text-[11px] opacity-75">= {resultStr}</span>
                </span>
              ) : (
                <span>{resultStr}</span>
              )}
            </div>
          </CalcHardwareLcd>

          {/* History Tape */}
          {showHistory && (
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
                      setExpr(h.expr);
                      setCursorPos(h.expr.length);
                      setResultStr(h.result);
                      setShowHistory(false);
                    }}
                    className="w-full px-1.5 py-1 rounded hover:bg-white/10 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-200 cursor-pointer"
                  >
                    <span className="truncate opacity-75">{h.expr}</span>
                    <span className="font-bold text-emerald-300 shrink-0">= {h.result}</span>
                  </button>
                ))
              )}
            </div>
          )}

          {/* Hardware Modifier Row: Gold SHIFT, Rose ALPHA, Central 4-Way D-Pad, MODE, DRG */}
          <div className="grid grid-cols-[1fr_1fr_82px_1fr_1fr] items-center gap-1.5 pt-0.5">
            <div className="flex flex-col gap-1">
              <button
                type="button"
                data-testid="calc-shift-key"
                aria-pressed={shiftActive}
                onClick={() => {
                  setShiftActive((v) => !v);
                  setAlphaActive(false);
                }}
                className={`calc-key calc-key-gold h-[28px] text-[9px] tracking-wider ${
                  shiftActive ? "ring-2 ring-amber-200 brightness-110" : ""
                }`}
              >
                SHIFT
              </button>
              <button
                type="button"
                onClick={() => setMode("eqn")}
                className="calc-key calc-key-dark h-[24px] text-[8.5px]"
              >
                EQN
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <button
                type="button"
                data-testid="calc-alpha-key"
                aria-pressed={alphaActive}
                onClick={() => {
                  setAlphaActive((v) => !v);
                  setShiftActive(false);
                }}
                className={`calc-key calc-key-rose h-[28px] text-[9px] tracking-wider ${
                  alphaActive ? "ring-2 ring-rose-200 brightness-110" : ""
                }`}
              >
                ALPHA
              </button>
              <button
                type="button"
                onClick={() => setMode("const")}
                className="calc-key calc-key-dark h-[24px] text-[8.5px]"
              >
                CONST
              </button>
            </div>

            {/* Central 4-Way Navigation D-Pad */}
            <div className="calc-dpad w-[78px] h-[56px] mx-auto rounded-[22px] relative flex items-center justify-center">
              <span className="text-[6.5px] font-extrabold tracking-widest text-slate-400/80 select-none pointer-events-none">
                REPLAY
              </span>
              <button
                type="button"
                aria-label="History previous"
                onClick={() => cycleHistory(1)}
                className="absolute top-0.5 left-1/2 -translate-x-1/2 w-6 h-4 flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="History next"
                onClick={() => cycleHistory(-1)}
                className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-6 h-4 flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Cursor left"
                onClick={() => moveCursor(-1)}
                className="absolute left-0.5 top-1/2 -translate-y-1/2 w-5 h-6 flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Cursor right"
                onClick={() => moveCursor(1)}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-5 h-6 flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => setAngleMode((a) => (a === "DEG" ? "RAD" : "DEG"))}
                className="calc-key calc-key-dark h-[28px] text-[8.5px]"
              >
                {angleMode}
              </button>
              <button
                type="button"
                onClick={() => setMode("matrix")}
                className="calc-key calc-key-dark h-[24px] text-[8.5px]"
              >
                MAT
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => insertAtCursor("π")}
                className="calc-key calc-key-dark h-[28px] text-[10px]"
              >
                π
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor("e")}
                className="calc-key calc-key-dark h-[24px] text-[9.5px]"
              >
                e
              </button>
            </div>
          </div>

          {/* Dark Scientific Function Keys (6 columns x 2 rows) */}
          <div className="grid grid-cols-6 gap-x-1 gap-y-0.5">
            {sciFnKeys.map((k) => renderKeyCell(k, "h-[26px]"))}
          </div>

          {/* Main White Number Keys + Royal Blue DEL/CLR + Emerald = (5 columns x 4 rows) */}
          <div className="grid grid-cols-5 gap-x-1.5 gap-y-1 pt-0.5">
            {mainKeys.map((k) => renderKeyCell(k, "h-[32px]"))}
          </div>
        </>
      )}

      {/* Equation Solver (100% empty start) */}
      {mode === "eqn" && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setEqnKind("quad")}
              className={`h-7 rounded-lg text-[10px] font-bold border cursor-pointer ${
                eqnKind === "quad"
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : "bg-black/40 border-white/10 text-slate-300"
              }`}
            >
              ax² + bx + c = 0
            </button>
            <button
              type="button"
              onClick={() => setEqnKind("lin2")}
              className={`h-7 rounded-lg text-[10px] font-bold border cursor-pointer ${
                eqnKind === "lin2"
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : "bg-black/40 border-white/10 text-slate-300"
              }`}
            >
              2×2 Linear
            </button>
          </div>

          {eqnKind === "quad" ? (
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: "a", val: qA, set: setQA },
                { label: "b", val: qB, set: setQB },
                { label: "c", val: qC, set: setQC },
              ].map((f) => (
                <label key={f.label} className="space-y-0.5 text-[10px]">
                  <span className="font-mono font-bold text-amber-300">{f.label}</span>
                  <input
                    type="number"
                    value={f.val}
                    onChange={(e) => f.set(e.target.value)}
                    placeholder=""
                    className="h-8 w-full rounded-lg px-2 bg-[#0f1216] border border-white/15 text-slate-100 font-mono text-xs outline-none focus:border-emerald-400"
                  />
                </label>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              {["a₁", "b₁", "c₁", "a₂", "b₂", "c₂"].map((lbl, idx) => (
                <label key={lbl} className="space-y-0.5">
                  <span className="font-mono font-bold text-amber-300">{lbl}</span>
                  <input
                    type="number"
                    value={lin[idx]}
                    onChange={(e) =>
                      setLin((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder=""
                    className="h-7 w-full rounded-lg px-2 bg-[#0f1216] border border-white/15 text-slate-100 font-mono text-[11px] outline-none focus:border-emerald-400"
                  />
                </label>
              ))}
            </div>
          )}

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={handleSolveEqn}
              className="calc-key calc-key-eq flex-1 h-8 text-xs"
            >
              Solve
            </button>
            <button
              type="button"
              onClick={() => {
                setQA("");
                setQB("");
                setQC("");
                setLin(["", "", "", "", "", ""]);
                setEqnOutput("");
              }}
              className="calc-key calc-key-blue px-3 h-8 text-[10px]"
            >
              CLR
            </button>
          </div>

          <CalcHardwareLcd
            indicators={["EQN", eqnKind.toUpperCase()]}
            angleMode={angleMode}
            fontScale={fontScale}
            onChangeFontScale={onChangeFontScale}
            copyText={eqnOutput}
          >
            <div className="min-h-[30px] flex items-center justify-center text-sm font-extrabold">
              {eqnOutput ? eqnOutput : <span className="calc-lcd-cursor" />}
            </div>
          </CalcHardwareLcd>
        </div>
      )}

      {/* 2x2 Matrix Workbench (100% empty start) */}
      {mode === "matrix" && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="text-[10px] font-mono font-bold text-amber-300">Matrix A</div>
              <div className="grid grid-cols-2 gap-1">
                {matA.map((val, i) => (
                  <input
                    key={i}
                    type="number"
                    value={val}
                    onChange={(e) =>
                      setMatA((prev) => {
                        const n = [...prev] as [string, string, string, string];
                        n[i] = e.target.value;
                        return n;
                      })
                    }
                    className="h-7 rounded px-1.5 bg-[#0f1216] border border-white/15 text-slate-100 font-mono text-[11px] text-center outline-none focus:border-emerald-400"
                  />
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] font-mono font-bold text-amber-300">Matrix B</div>
              <div className="grid grid-cols-2 gap-1">
                {matB.map((val, i) => (
                  <input
                    key={i}
                    type="number"
                    value={val}
                    onChange={(e) =>
                      setMatB((prev) => {
                        const n = [...prev] as [string, string, string, string];
                        n[i] = e.target.value;
                        return n;
                      })
                    }
                    className="h-7 rounded px-1.5 bg-[#0f1216] border border-white/15 text-slate-100 font-mono text-[11px] text-center outline-none focus:border-emerald-400"
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1">
            <button
              type="button"
              onClick={() => setMatOut(`det(A) = ${formatCalcNumber(matrixDet2x2(parseMat(matA)))}`)}
              className="calc-key calc-key-dark h-7 text-[9.5px]"
            >
              det(A)
            </button>
            <button
              type="button"
              onClick={() => setMatOut(`Aᵀ = ${fmtMat(matrixTranspose2x2(parseMat(matA)))}`)}
              className="calc-key calc-key-dark h-7 text-[9.5px]"
            >
              Aᵀ
            </button>
            <button
              type="button"
              onClick={() => setMatOut(`A+B = ${fmtMat(matrixAdd2x2(parseMat(matA), parseMat(matB)))}`)}
              className="calc-key calc-key-dark h-7 text-[9.5px]"
            >
              A+B
            </button>
            <button
              type="button"
              onClick={() => setMatOut(`A×B = ${fmtMat(matrixMul2x2(parseMat(matA), parseMat(matB)))}`)}
              className="calc-key calc-key-dark h-7 text-[9.5px]"
            >
              A×B
            </button>
            <button
              type="button"
              onClick={() => {
                setMatA(["", "", "", ""]);
                setMatB(["", "", "", ""]);
                setMatOut("");
              }}
              className="calc-key calc-key-blue h-7 text-[9px]"
            >
              CLR
            </button>
          </div>

          <CalcHardwareLcd
            indicators={["MAT", "2×2"]}
            angleMode={angleMode}
            fontScale={fontScale}
            onChangeFontScale={onChangeFontScale}
            copyText={matOut}
          >
            <div className="min-h-[28px] flex items-center justify-center text-xs font-extrabold break-all">
              {matOut ? matOut : <span className="calc-lcd-cursor" />}
            </div>
          </CalcHardwareLcd>
        </div>
      )}

      {/* Scientific Constants */}
      {mode === "const" && (
        <div className="grid grid-cols-2 gap-1.5 max-h-[220px] overflow-y-auto">
          {SCIENTIFIC_CONSTANTS.map((c) => (
            <button
              key={c.symbol}
              type="button"
              onClick={() => {
                insertAtCursor(c.symbol);
                setMode("calc");
              }}
              className="p-2 rounded-xl border border-white/10 bg-black/35 hover:border-emerald-400/60 text-start cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono font-extrabold text-sm text-emerald-300">
                  {c.symbol}
                </span>
                <span className="text-[9px] text-slate-400">{c.unit}</span>
              </div>
              <div className="text-[9.5px] font-semibold text-slate-100 truncate">
                {c.name}
              </div>
              <div className="text-[9px] font-mono text-slate-400 truncate">
                {c.value}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Insert Result Button */}
      <button
        type="button"
        data-testid="calc-insert-result-btn"
        onClick={handleInsert}
        className="w-full min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md"
      >
        <FilePlus2 className="w-4 h-4" />
        {t.editor.calculator.insertResultBtn}
      </button>
    </div>
  );
}

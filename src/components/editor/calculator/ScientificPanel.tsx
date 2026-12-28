"use client";

import React, { useState } from "react";
import { Delete, FilePlus2 } from "lucide-react";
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
  onInsertResult: (payload: {
    title: string;
    expression: string;
    resultText: string;
  }) => void;
}

type SciMode = "calc" | "eqn" | "matrix" | "const";

export function ScientificPanel({ onInsertResult }: ScientificPanelProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<SciMode>("calc");
  const [angleMode, setAngleMode] = useState<AngleMode>("DEG");
  const [expr, setExpr] = useState("sin(30)+1/4");
  const [resultNum, setResultNum] = useState<number | null>(0.75);
  const [resultStr, setResultStr] = useState("0.75");
  const [showFraction, setShowFraction] = useState(true);
  const [ans, setAns] = useState(0.75);

  // Equation solver state
  const [eqnKind, setEqnKind] = useState<"quad" | "lin2">("quad");
  const [qA, setQA] = useState("1");
  const [qB, setQB] = useState("-5");
  const [qC, setQC] = useState("6");
  const [lin, setLin] = useState(["2", "1", "5", "1", "-1", "1"]);
  const [eqnOutput, setEqnOutput] = useState("x₁ = 3, x₂ = 2");

  // Matrix 2x2 state
  const [matA, setMatA] = useState<Matrix2x2>([1, 2, 3, 4]);
  const [matB, setMatB] = useState<Matrix2x2>([5, 6, 7, 8]);
  const [matOut, setMatOut] = useState("det(A) = -2");

  const frac = resultNum !== null ? decimalToFraction(resultNum) : null;

  const append = (tok: string) => setExpr((e) => e + tok);

  const evaluate = () => {
    try {
      const val = evaluateExpression(expr, { angleMode, ans });
      const formatted = formatCalcNumber(val);
      setResultNum(Number.isFinite(val) ? val : null);
      setResultStr(formatted);
      if (Number.isFinite(val)) setAns(val);
    } catch {
      setResultNum(null);
      setResultStr("Syntax Error");
    }
  };

  const handleSolveEqn = () => {
    if (eqnKind === "quad") {
      setEqnOutput(solveQuadratic(Number(qA) || 0, Number(qB) || 0, Number(qC) || 0));
    } else {
      const v = lin.map((n) => Number(n) || 0);
      setEqnOutput(solveLinear2x2(v[0], v[1], v[2], v[3], v[4], v[5]));
    }
  };

  const fmtMat = (m: Matrix2x2) =>
    `[[${formatCalcNumber(m[0])}, ${formatCalcNumber(m[1])}], [${formatCalcNumber(m[2])}, ${formatCalcNumber(m[3])}]]`;

  const handleInsert = () => {
    if (mode === "eqn") {
      onInsertResult({
        title: "fx-991EX Equation",
        expression:
          eqnKind === "quad"
            ? `${qA}x² + (${qB})x + (${qC}) = 0`
            : `${lin[0]}x+${lin[1]}y=${lin[2]} | ${lin[3]}x+${lin[4]}y=${lin[5]}`,
        resultText: eqnOutput,
      });
    } else if (mode === "matrix") {
      onInsertResult({
        title: "fx-991EX Matrix",
        expression: `A=${fmtMat(matA)}`,
        resultText: matOut,
      });
    } else {
      const fracText = frac ? ` = ${frac.num}/${frac.den}` : "";
      onInsertResult({
        title: "fx-991EX ClassWiz",
        expression: expr || "0",
        resultText: `${resultStr}${showFraction ? fracText : ""}`,
      });
    }
  };

  const sciKeys: { label: string; tok?: string; action?: () => void; accent?: string }[] = [
    { label: "sin(", tok: "sin(" },
    { label: "cos(", tok: "cos(" },
    { label: "tan(", tok: "tan(" },
    { label: "ln(", tok: "ln(" },
    { label: "log(", tok: "log(" },
    { label: "sin⁻¹", tok: "asin(" },
    { label: "cos⁻¹", tok: "acos(" },
    { label: "tan⁻¹", tok: "atan(" },
    { label: "√", tok: "sqrt(" },
    { label: "∛", tok: "cbrt(" },
    { label: "x²", tok: "^2" },
    { label: "x^y", tok: "^" },
    { label: "n!", tok: "!" },
    { label: "(", tok: "(" },
    { label: ")", tok: ")" },
    { label: "π", tok: "π" },
    { label: "e", tok: "e" },
    { label: "1/x", tok: "^(-1)" },
    { label: "nCr", tok: "nCr(" },
    { label: "Ans", tok: "Ans" },
    { label: "7", tok: "7" },
    { label: "8", tok: "8" },
    { label: "9", tok: "9" },
    { label: "DEL", action: () => setExpr((s) => s.slice(0, -1)), accent: "bg-amber-500/20 text-amber-600 dark:text-amber-300" },
    { label: "AC", action: () => { setExpr(""); setResultNum(null); setResultStr("0"); }, accent: "bg-rose-500/25 text-rose-600 dark:text-rose-300" },
    { label: "4", tok: "4" },
    { label: "5", tok: "5" },
    { label: "6", tok: "6" },
    { label: "×", tok: "×" },
    { label: "÷", tok: "÷" },
    { label: "1", tok: "1" },
    { label: "2", tok: "2" },
    { label: "3", tok: "3" },
    { label: "+", tok: "+" },
    { label: "−", tok: "−" },
    { label: "0", tok: "0" },
    { label: ".", tok: "." },
    { label: ",", tok: "," },
    { label: "S⇔D", action: () => setShowFraction((v) => !v), accent: "bg-teal-500/20 text-teal-600 dark:text-teal-300" },
    { label: "=", action: evaluate, accent: "bg-emerald-600 text-white" },
  ];

  return (
    <div className="space-y-2">
      {/* ClassWiz Status Header */}
      <div className="flex items-center justify-between gap-1">
        <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
          {(["calc", "eqn", "matrix", "const"] as SciMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-2 h-6 rounded-md text-[9.5px] font-extrabold uppercase cursor-pointer ${
                mode === m
                  ? "bg-emerald-600 text-white"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAngleMode((a) => (a === "DEG" ? "RAD" : "DEG"))}
          className="px-2 h-6 rounded-md border border-emerald-500/40 bg-emerald-500/15 text-[9.5px] font-mono font-extrabold text-emerald-700 dark:text-emerald-300 cursor-pointer"
        >
          {angleMode}
        </button>
      </div>

      {/* Casio fx-991EX High-Contrast Natural LCD */}
      {mode === "calc" && (
        <>
          <div
            dir="ltr"
            className="rounded-xl p-2.5 border border-emerald-500/35 bg-[#dce8db] dark:bg-[#0d1f1b] text-slate-900 dark:text-emerald-100 shadow-inner space-y-1 font-mono"
          >
            <div className="flex items-center justify-between text-[8.5px] opacity-70 font-bold tracking-wider">
              <span>{angleMode} · MATH · fx-991EX</span>
              <span>{showFraction && frac ? "S⇔D FRAC" : "DEC"}</span>
            </div>
            <input
              type="text"
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") evaluate();
              }}
              placeholder="0"
              className="w-full bg-transparent outline-none text-xs font-semibold text-start"
            />
            <div className="flex items-center justify-end min-h-[28px] text-lg font-extrabold tracking-tight">
              {showFraction && frac ? (
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex flex-col items-center leading-none text-xs">
                    <span className="border-b border-current px-1 pb-0.5">{frac.num}</span>
                    <span className="pt-0.5">{frac.den}</span>
                  </span>
                  <span className="text-[11px] opacity-70">= {resultStr}</span>
                </span>
              ) : (
                <span>{resultStr}</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1">
            {sciKeys.map((k) => (
              <button
                key={k.label}
                type="button"
                onClick={() => (k.action ? k.action() : append(k.tok ?? k.label))}
                className={`h-8 rounded-lg text-[10.5px] font-bold flex items-center justify-center border border-[var(--border-subtle)] cursor-pointer active:scale-95 transition-all ${
                  k.accent ??
                  "bg-[var(--bg-input)] text-[var(--text-primary)] hover:border-emerald-400/60"
                }`}
              >
                {k.label === "DEL" ? <Delete className="w-3.5 h-3.5" /> : k.label}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Equation Solver */}
      {mode === "eqn" && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setEqnKind("quad")}
              className={`h-7 rounded-lg text-[10px] font-bold border cursor-pointer ${
                eqnKind === "quad"
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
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
                  : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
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
                  <span className="font-mono font-bold text-[var(--text-muted)]">{f.label}</span>
                  <input
                    type="number"
                    value={f.val}
                    onChange={(e) => f.set(e.target.value)}
                    className="zorvia-input h-8 w-full rounded-lg px-2 font-mono text-xs"
                  />
                </label>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              {["a₁", "b₁", "c₁", "a₂", "b₂", "c₂"].map((lbl, idx) => (
                <label key={lbl} className="space-y-0.5">
                  <span className="font-mono font-bold text-[var(--text-muted)]">{lbl}</span>
                  <input
                    type="number"
                    value={lin[idx]}
                    onChange={(e) =>
                      setLin((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    className="zorvia-input h-7 w-full rounded-lg px-2 font-mono text-[11px]"
                  />
                </label>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleSolveEqn}
            className="w-full h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            Solve
          </button>

          <div
            dir="ltr"
            className="rounded-xl p-2.5 border border-emerald-500/35 bg-[#dce8db] dark:bg-[#0d1f1b] text-slate-900 dark:text-emerald-100 font-mono text-xs font-bold text-center"
          >
            {eqnOutput}
          </div>
        </div>
      )}

      {/* 2x2 Matrix Workbench */}
      {mode === "matrix" && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="text-[10px] font-mono font-bold text-[var(--text-muted)]">Matrix A</div>
              <div className="grid grid-cols-2 gap-1">
                {matA.map((val, i) => (
                  <input
                    key={i}
                    type="number"
                    value={val}
                    onChange={(e) =>
                      setMatA((prev) => {
                        const n = [...prev] as Matrix2x2;
                        n[i] = Number(e.target.value) || 0;
                        return n;
                      })
                    }
                    className="zorvia-input h-7 rounded px-1.5 font-mono text-[11px] text-center"
                  />
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] font-mono font-bold text-[var(--text-muted)]">Matrix B</div>
              <div className="grid grid-cols-2 gap-1">
                {matB.map((val, i) => (
                  <input
                    key={i}
                    type="number"
                    value={val}
                    onChange={(e) =>
                      setMatB((prev) => {
                        const n = [...prev] as Matrix2x2;
                        n[i] = Number(e.target.value) || 0;
                        return n;
                      })
                    }
                    className="zorvia-input h-7 rounded px-1.5 font-mono text-[11px] text-center"
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => setMatOut(`det(A) = ${formatCalcNumber(matrixDet2x2(matA))}`)}
              className="h-7 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[10px] font-bold cursor-pointer hover:border-emerald-400"
            >
              det(A)
            </button>
            <button
              type="button"
              onClick={() => setMatOut(`Aᵀ = ${fmtMat(matrixTranspose2x2(matA))}`)}
              className="h-7 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[10px] font-bold cursor-pointer hover:border-emerald-400"
            >
              Aᵀ
            </button>
            <button
              type="button"
              onClick={() => setMatOut(`A+B = ${fmtMat(matrixAdd2x2(matA, matB))}`)}
              className="h-7 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[10px] font-bold cursor-pointer hover:border-emerald-400"
            >
              A + B
            </button>
            <button
              type="button"
              onClick={() => setMatOut(`A×B = ${fmtMat(matrixMul2x2(matA, matB))}`)}
              className="h-7 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[10px] font-bold cursor-pointer hover:border-emerald-400"
            >
              A × B
            </button>
          </div>

          <div
            dir="ltr"
            className="rounded-xl p-2 border border-emerald-500/35 bg-[#dce8db] dark:bg-[#0d1f1b] text-slate-900 dark:text-emerald-100 font-mono text-[11px] font-bold text-center break-all"
          >
            {matOut}
          </div>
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
                append(c.symbol);
                setMode("calc");
              }}
              className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-emerald-400/60 text-start cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono font-extrabold text-sm text-emerald-600 dark:text-emerald-300">
                  {c.symbol}
                </span>
                <span className="text-[9px] text-[var(--text-muted)]">{c.unit}</span>
              </div>
              <div className="text-[9.5px] font-semibold text-[var(--text-primary)] truncate">
                {c.name}
              </div>
              <div className="text-[9px] font-mono text-[var(--text-muted)] truncate">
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
        className="w-full min-h-[36px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md"
      >
        <FilePlus2 className="w-4 h-4" />
        {t.editor.calculator.insertResultBtn}
      </button>
    </div>
  );
}

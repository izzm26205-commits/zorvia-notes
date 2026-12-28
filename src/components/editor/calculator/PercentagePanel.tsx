"use client";

import React, { useMemo, useState } from "react";
import { FilePlus2, Percent } from "lucide-react";
import { CalcHardwareLcd } from "@/components/editor/calculator/CalcHardwareLcd";
import { formatCalcNumber } from "@/lib/calculator/mathEngine";
import { useTranslation } from "@/hooks/useTranslation";

type PercentMode = "of" | "what" | "change" | "discount";

interface PercentagePanelProps {
  fontScale: number;
  onChangeFontScale: (next: number) => void;
  onInsertResult: (payload: {
    title: string;
    expression: string;
    resultText: string;
  }) => void;
}

export function PercentagePanel({
  fontScale,
  onChangeFontScale,
  onInsertResult,
}: PercentagePanelProps) {
  const { t, locale } = useTranslation();
  const isAr = locale === "ar";
  const [mode, setMode] = useState<PercentMode>("of");
  const [valA, setValA] = useState("");
  const [valB, setValB] = useState("");

  const computed = useMemo(() => {
    const aRaw = valA.trim();
    const bRaw = valB.trim();
    if (aRaw === "" || bRaw === "") {
      return { ready: false, expr: "", main: "", sub: "" };
    }
    const a = Number(aRaw);
    const b = Number(bRaw);
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      return { ready: false, expr: "", main: "Syntax Error", sub: "" };
    }

    switch (mode) {
      case "of": {
        const res = (a / 100) * b;
        return {
          ready: true,
          expr: `${a}% × ${b}`,
          main: formatCalcNumber(res),
          sub: `${a}% of ${b}`,
        };
      }
      case "what": {
        if (b === 0) {
          return { ready: false, expr: `${a} ÷ ${b}`, main: "Math Error", sub: "" };
        }
        const pct = (a / b) * 100;
        return {
          ready: true,
          expr: `(${a} / ${b}) × 100`,
          main: `${formatCalcNumber(pct)}%`,
          sub: `${a} is ${formatCalcNumber(pct)}% of ${b}`,
        };
      }
      case "change": {
        if (a === 0) {
          return { ready: false, expr: `${a} → ${b}`, main: "Math Error", sub: "" };
        }
        const diff = b - a;
        const pct = (diff / Math.abs(a)) * 100;
        const sign = pct > 0 ? "+" : "";
        return {
          ready: true,
          expr: `${a} → ${b} (Δ ${sign}${formatCalcNumber(diff)})`,
          main: `${sign}${formatCalcNumber(pct)}%`,
          sub: pct >= 0 ? (isAr ? "زيادة" : "Increase") : (isAr ? "نقصان" : "Decrease"),
        };
      }
      case "discount": {
        const saved = (a * b) / 100;
        const finalPrice = a - saved;
        return {
          ready: true,
          expr: `${formatCalcNumber(a)} − ${formatCalcNumber(b)}%`,
          main: formatCalcNumber(finalPrice),
          sub: isAr
            ? `التوفير: ${formatCalcNumber(saved)}`
            : `You save: ${formatCalcNumber(saved)}`,
        };
      }
    }
  }, [isAr, mode, valA, valB]);

  const modes: { id: PercentMode; label: string }[] = [
    { id: "of", label: isAr ? "% من" : "% of" },
    { id: "what", label: isAr ? "كم %" : "what %" },
    { id: "change", label: isAr ? "تغيّر %" : "% change" },
    { id: "discount", label: isAr ? "خصم" : "discount" },
  ];

  const fieldLabels = {
    of: [isAr ? "النسبة (%)" : "Percent (%)", isAr ? "من القيمة" : "Of Value"],
    what: [isAr ? "القيمة (X)" : "Part (X)", isAr ? "من الكل (Y)" : "Total (Y)"],
    change: [isAr ? "القيمة الأولى" : "From Value", isAr ? "القيمة الجديدة" : "To Value"],
    discount: [isAr ? "السعر الأصلي" : "Original Price", isAr ? "الخصم (%)" : "Discount (%)"],
  }[mode];

  return (
    <div className="space-y-2.5">
      {/* Sub-mode selector */}
      <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-black/40 border border-white/10">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            data-testid={`calc-pct-mode-${m.id}`}
            onClick={() => setMode(m.id)}
            className={`h-7 px-1 rounded-md text-[9.5px] font-extrabold cursor-pointer transition-all truncate ${
              mode === m.id
                ? "bg-amber-500 text-slate-950 shadow-sm"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Classic Olive-Green LCD Display (100% Empty Start) */}
      <CalcHardwareLcd
        indicators={["PCT", mode.toUpperCase()]}
        fontScale={fontScale}
        onChangeFontScale={onChangeFontScale}
        copyText={computed.main}
      >
        <div className="min-h-[18px] text-[11px] opacity-75 truncate">
          {computed.expr}
        </div>
        <div className="min-h-[30px] flex items-center justify-end gap-1.5 text-xl font-extrabold tracking-tight">
          {computed.main ? (
            <span>{computed.main}</span>
          ) : (
            <span className="calc-lcd-cursor" aria-hidden="true" />
          )}
        </div>
        {computed.sub && (
          <div className="text-[9.5px] font-bold opacity-80 text-end truncate">
            {computed.sub}
          </div>
        )}
      </CalcHardwareLcd>

      {/* Clean Input Boxes (Start 100% Empty) */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="block text-[9.5px] font-bold text-slate-300 tracking-wide">
            {fieldLabels[0]}
          </span>
          <input
            type="number"
            inputMode="decimal"
            dir="ltr"
            value={valA}
            onChange={(e) => setValA(e.target.value)}
            placeholder=""
            className="w-full h-10 rounded-lg px-2.5 bg-[#0f1216] border border-white/15 text-slate-100 font-mono text-sm font-bold outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[9.5px] font-bold text-slate-300 tracking-wide">
            {fieldLabels[1]}
          </span>
          <input
            type="number"
            inputMode="decimal"
            dir="ltr"
            value={valB}
            onChange={(e) => setValB(e.target.value)}
            placeholder=""
            className="w-full h-10 rounded-lg px-2.5 bg-[#0f1216] border border-white/15 text-slate-100 font-mono text-sm font-bold outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25"
          />
        </label>
      </div>

      {/* Clear & Quick Percent Presets */}
      <div className="flex items-center gap-1.5">
        {(mode === "discount" || mode === "of" ? [5, 10, 15, 20, 25, 50] : [10, 25, 50, 100]).map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => (mode === "discount" ? setValB(String(preset)) : setValA(String(preset)))}
            className="calc-key calc-key-dark flex-1 h-7 text-[10px]"
          >
            {preset}{mode === "discount" || mode === "of" ? "%" : ""}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setValA("");
            setValB("");
          }}
          className="calc-key calc-key-blue px-2.5 h-7 text-[10px]"
        >
          CLR
        </button>
      </div>

      {/* Insert Result Button */}
      <button
        type="button"
        data-testid="calc-insert-result-btn"
        disabled={!computed.ready}
        onClick={() =>
          computed.ready &&
          onInsertResult({
            title: mode === "discount" ? "Discount Calculator" : "Percentage Calculator",
            expression: computed.expr,
            resultText: computed.sub ? `${computed.main} (${computed.sub})` : computed.main,
          })
        }
        className="w-full min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md"
      >
        <Percent className="w-3.5 h-3.5" />
        <FilePlus2 className="w-3.5 h-3.5" />
        {t.editor.calculator.insertResultBtn}
      </button>
    </div>
  );
}

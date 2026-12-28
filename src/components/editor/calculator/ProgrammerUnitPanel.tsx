"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeftRight, FilePlus2 } from "lucide-react";
import {
  convertUnitValue,
  formatBigIntInBase,
  formatCalcNumber,
  parseBigIntInBase,
  UNIT_CATEGORIES,
  type BaseRadix,
} from "@/lib/calculator/mathEngine";
import { useTranslation } from "@/hooks/useTranslation";

interface ProgrammerUnitPanelProps {
  onInsertResult: (payload: {
    title: string;
    expression: string;
    resultText: string;
    kind: "calc-result" | "calc-converter";
  }) => void;
}

const BASES: { radix: BaseRadix; label: string }[] = [
  { radix: 16, label: "HEX" },
  { radix: 10, label: "DEC" },
  { radix: 8, label: "OCT" },
  { radix: 2, label: "BIN" },
];

const HEX_KEYS = [
  "A", "B", "7", "8", "9",
  "C", "D", "4", "5", "6",
  "E", "F", "1", "2", "3",
  "AC", "⌫", "0", "NOT", "<<1",
];

export function ProgrammerUnitPanel({ onInsertResult }: ProgrammerUnitPanelProps) {
  const { t, locale } = useTranslation();
  const [subTab, setSubTab] = useState<"prog" | "unit">("prog");

  // Programmer state (100% empty clean start)
  const [activeBase, setActiveBase] = useState<BaseRadix>(10);
  const [progInput, setProgInput] = useState("");
  const [bitOpPending, setBitOpPending] = useState<{ val: bigint; op: "AND" | "OR" | "XOR" } | null>(null);

  const progHasValue = progInput.trim().length > 0;
  const progValue = useMemo(
    () => (progHasValue ? parseBigIntInBase(progInput, activeBase) : BigInt(0)),
    [progHasValue, progInput, activeBase]
  );

  // Unit Converter state (100% empty clean start)
  const [catId, setCatId] = useState("length");
  const category = UNIT_CATEGORIES.find((c) => c.id === catId) ?? UNIT_CATEGORIES[0];
  const [fromId, setFromId] = useState(category.units[0].id);
  const [toId, setToId] = useState(category.units[1]?.id ?? category.units[0].id);
  const [unitInput, setUnitInput] = useState("");

  const convertedValue = useMemo(() => {
    if (!unitInput.trim()) return NaN;
    const n = Number(unitInput);
    if (!Number.isFinite(n)) return NaN;
    return convertUnitValue(catId, fromId, toId, n);
  }, [catId, fromId, toId, unitInput]);

  const isKeyValid = (k: string): boolean => {
    if (["AC", "⌫", "NOT", "<<1"].includes(k)) return true;
    const val = parseInt(k, 16);
    if (Number.isNaN(val)) return false;
    return val < activeBase;
  };

  const handleProgKey = (k: string) => {
    if (k === "AC") {
      setProgInput("");
      setBitOpPending(null);
      return;
    }
    if (k === "⌫") {
      setProgInput((s) => (s.length <= 1 ? "" : s.slice(0, -1)));
      return;
    }
    if (k === "NOT") {
      const next = ~progValue & BigInt("0xffffffff");
      setProgInput(formatBigIntInBase(next, activeBase).replace(/\s+/g, ""));
      return;
    }
    if (k === "<<1") {
      const next = progValue << BigInt(1);
      setProgInput(formatBigIntInBase(next, activeBase).replace(/\s+/g, ""));
      return;
    }
    setProgInput((s) => (s === "" || s === "0" ? k : s + k));
  };

  const applyBitwise = (op: "AND" | "OR" | "XOR" | "=") => {
    if (op === "=") {
      if (!bitOpPending) return;
      const res =
        bitOpPending.op === "AND"
          ? bitOpPending.val & progValue
          : bitOpPending.op === "OR"
            ? bitOpPending.val | progValue
            : bitOpPending.val ^ progValue;
      setProgInput(formatBigIntInBase(res, activeBase).replace(/\s+/g, ""));
      setBitOpPending(null);
    } else {
      setBitOpPending({ val: progValue, op });
      setProgInput("0");
    }
  };

  const handleCatChange = (nextId: string) => {
    const nextCat = UNIT_CATEGORIES.find((c) => c.id === nextId) ?? UNIT_CATEGORIES[0];
    setCatId(nextCat.id);
    setFromId(nextCat.units[0].id);
    setToId(nextCat.units[1]?.id ?? nextCat.units[0].id);
  };

  const handleInsert = () => {
    if (subTab === "prog") {
      onInsertResult({
        kind: "calc-result",
        title: "Programmer Base Conversion",
        expression: `DEC ${formatBigIntInBase(progValue, 10)}`,
        resultText: `HEX ${formatBigIntInBase(progValue, 16)} · OCT ${formatBigIntInBase(progValue, 8)} · BIN ${formatBigIntInBase(progValue, 2)}`,
      });
    } else {
      const fromUnit = category.units.find((u) => u.id === fromId) ?? category.units[0];
      const toUnit = category.units.find((u) => u.id === toId) ?? category.units[0];
      onInsertResult({
        kind: "calc-converter",
        title: `Unit Converter (${locale === "ar" ? category.labelAr : category.label})`,
        expression: `${unitInput} ${fromUnit.symbol}`,
        resultText: `${formatCalcNumber(convertedValue)} ${toUnit.symbol}`,
      });
    }
  };

  return (
    <div className="space-y-2">
      {/* Sub-tabs */}
      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setSubTab("prog")}
          className={`h-6 rounded-md text-[10.5px] font-bold cursor-pointer ${
            subTab === "prog" ? "bg-violet-600 text-white" : "text-[var(--text-secondary)]"
          }`}
        >
          {t.editor.calculator.progTab}
        </button>
        <button
          type="button"
          onClick={() => setSubTab("unit")}
          className={`h-6 rounded-md text-[10.5px] font-bold cursor-pointer ${
            subTab === "unit" ? "bg-violet-600 text-white" : "text-[var(--text-secondary)]"
          }`}
        >
          {t.editor.calculator.unitTab}
        </button>
      </div>

      {subTab === "prog" ? (
        <>
          <div className="space-y-1 rounded-xl p-2 bg-[var(--bg-input)] border border-[var(--border-subtle)]">
            {BASES.map((b) => {
              const selected = activeBase === b.radix;
              return (
                <button
                  key={b.radix}
                  type="button"
                  onClick={() => {
                    setActiveBase(b.radix);
                    setProgInput(
                      formatBigIntInBase(progValue, b.radix).replace(/\s+/g, "")
                    );
                  }}
                  className={`w-full px-2 py-1 rounded-lg flex items-center justify-between gap-2 text-start font-mono text-[10.5px] cursor-pointer transition-all ${
                    selected
                      ? "bg-violet-500/20 border border-violet-400/60 text-violet-700 dark:text-violet-200 font-extrabold"
                      : "hover:bg-white/5 text-[var(--text-secondary)]"
                  }`}
                >
                  <span className="text-[9.5px] font-extrabold opacity-80 w-7 shrink-0">
                    {b.label}
                  </span>
                  <span dir="ltr" className="truncate text-end">
                    {formatBigIntInBase(progValue, b.radix)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Bitwise quick bar */}
          <div className="grid grid-cols-4 gap-1">
            {(["AND", "OR", "XOR", "="] as const).map((op) => (
              <button
                key={op}
                type="button"
                onClick={() => applyBitwise(op)}
                className={`h-7 rounded-lg text-[10px] font-bold border cursor-pointer ${
                  bitOpPending?.op === op
                    ? "bg-violet-600 text-white border-violet-500"
                    : op === "="
                      ? "bg-violet-500/25 border-violet-400/60 text-violet-700 dark:text-violet-200"
                      : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-primary)]"
                }`}
              >
                {op}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-5 gap-1">
            {HEX_KEYS.map((k) => {
              const valid = isKeyValid(k);
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!valid}
                  onClick={() => handleProgKey(k)}
                  className={`h-8 rounded-lg text-[10.5px] font-mono font-bold border border-[var(--border-subtle)] cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed ${
                    k === "AC"
                      ? "bg-rose-500/20 text-rose-500"
                      : "bg-[var(--bg-input)] text-[var(--text-primary)] hover:border-violet-400/60"
                  }`}
                >
                  {k}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1">
            {UNIT_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleCatChange(c.id)}
                className={`px-2 h-6 rounded-full text-[9.5px] font-bold border cursor-pointer ${
                  catId === c.id
                    ? "bg-violet-600 text-white border-violet-500"
                    : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {locale === "ar" ? c.labelAr : c.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5 rounded-xl p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)]">
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                dir="ltr"
                value={unitInput}
                onChange={(e) => setUnitInput(e.target.value)}
                className="zorvia-input h-9 flex-1 rounded-lg px-2.5 font-mono text-sm font-bold"
              />
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="zorvia-input h-9 rounded-lg px-2 text-xs font-semibold"
              >
                {category.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.symbol} ({u.label})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-center">
              <button
                type="button"
                title={t.editor.calculator.swapUnits}
                onClick={() => {
                  const tmp = fromId;
                  setFromId(toId);
                  setToId(tmp);
                }}
                className="w-7 h-7 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-violet-500 hover:bg-violet-500/15 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <div
                dir="ltr"
                className="calc-lcd h-9 flex-1 rounded-lg px-2.5 font-mono text-sm font-extrabold flex items-center truncate"
              >
                {unitInput.trim() && Number.isFinite(convertedValue)
                  ? formatCalcNumber(convertedValue)
                  : ""}
              </div>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="zorvia-input h-9 rounded-lg px-2 text-xs font-semibold"
              >
                {category.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.symbol} ({u.label})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        data-testid="calc-insert-result-btn"
        onClick={handleInsert}
        className="w-full min-h-[36px] rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md"
      >
        <FilePlus2 className="w-4 h-4" />
        {t.editor.calculator.insertResultBtn}
      </button>
    </div>
  );
}

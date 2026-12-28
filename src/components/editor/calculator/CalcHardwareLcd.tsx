"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, History, MoreVertical } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

interface CalcHardwareLcdProps {
  indicators?: string[];
  shiftActive?: boolean;
  alphaActive?: boolean;
  memoryActive?: boolean;
  angleMode?: "DEG" | "RAD";
  fracActive?: boolean;
  fontScale: number;
  onChangeFontScale: (next: number) => void;
  copyText?: string;
  onToggleHistory?: () => void;
  historyCount?: number;
  children: React.ReactNode;
}

export function CalcHardwareLcd({
  indicators = ["MATH", "NORM"],
  shiftActive = false,
  alphaActive = false,
  memoryActive = false,
  angleMode = "DEG",
  fracActive = false,
  fontScale,
  onChangeFontScale,
  copyText = "",
  onToggleHistory,
  historyCount = 0,
  children,
}: CalcHardwareLcdProps) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onOutside, true);
    return () => document.removeEventListener("pointerdown", onOutside, true);
  }, [menuOpen]);

  const handleCopy = async () => {
    const val = copyText.trim();
    if (!val) {
      setMenuOpen(false);
      return;
    }
    try {
      await navigator.clipboard.writeText(val);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      setMenuOpen(false);
    }, 650);
  };

  return (
    <div className="calc-lcd-bezel rounded-xl p-1.5">
      <div
        dir="ltr"
        className="calc-lcd rounded-lg px-2.5 pt-1.5 pb-2 relative min-h-[76px] flex flex-col justify-between font-mono"
      >
        {/* Status Indicator Strip + 3-Dot Quick Menu */}
        <div className="flex items-center justify-between gap-1 text-[8.5px] font-extrabold tracking-wider text-[#1c2a19]/85 border-b border-[#1c2a19]/15 pb-0.5 mb-1">
          <div className="flex items-center gap-1 flex-wrap min-w-0">
            <span className="px-1 rounded-[2px] bg-[#162114] text-[#c5d6b7]">
              {angleMode}
            </span>
            {indicators.map((ind) => (
              <span key={ind} className="px-0.5 opacity-85">
                {ind}
              </span>
            ))}
            {fracActive && (
              <span className="px-1 rounded-[2px] border border-[#162114]/60 text-[7.5px]">
                FRAC
              </span>
            )}
            {shiftActive && (
              <span className="px-1 rounded-[2px] bg-[#b45309] text-amber-50">
                S
              </span>
            )}
            {alphaActive && (
              <span className="px-1 rounded-[2px] bg-[#be123c] text-rose-50">
                A
              </span>
            )}
            {memoryActive && (
              <span className="px-1 rounded-[2px] border border-[#162114]/70">
                M
              </span>
            )}
          </div>

          <div ref={menuRef} className="relative shrink-0">
            <button
              type="button"
              data-testid="calc-lcd-menu-btn"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="LCD quick menu"
              className="w-5 h-4 rounded flex items-center justify-center hover:bg-[#162114]/15 cursor-pointer"
            >
              <MoreVertical className="w-3 h-3" />
            </button>

            {menuOpen && (
              <div
                data-testid="calc-lcd-menu"
                className="absolute right-0 top-full mt-1 z-30 w-36 rounded-lg bg-[#1c2026] border border-white/15 shadow-xl p-1 text-slate-100 text-[10px] font-sans font-semibold space-y-0.5"
              >
                <button
                  type="button"
                  onClick={handleCopy}
                  className="w-full px-2 py-1.5 rounded flex items-center gap-1.5 hover:bg-white/10 cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3 text-sky-400" />
                  )}
                  <span>{copied ? t.editor.calculator.copiedToast : t.editor.calculator.copyBtn}</span>
                </button>
                {onToggleHistory && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleHistory();
                      setMenuOpen(false);
                    }}
                    className="w-full px-2 py-1.5 rounded flex items-center justify-between gap-1.5 hover:bg-white/10 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <History className="w-3 h-3 text-amber-400" />
                      {t.editor.calculator.historyTitle}
                    </span>
                    <span className="text-[9px] font-mono opacity-70">{historyCount}</span>
                  </button>
                )}
                <div className="flex items-center justify-between px-2 py-1 border-t border-white/10 mt-0.5 pt-1">
                  <span className="opacity-70 text-[9px]">{t.editor.calculator.fontSizeLabel}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onChangeFontScale(Math.max(0.8, Number((fontScale - 0.1).toFixed(2))))}
                      className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 font-mono font-bold text-[9.5px] cursor-pointer"
                    >
                      A−
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeFontScale(Math.min(1.35, Number((fontScale + 0.1).toFixed(2))))}
                      className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 font-mono font-bold text-[9.5px] cursor-pointer"
                    >
                      A+
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* LCD Content Area */}
        <div
          className="flex-1 flex flex-col justify-between"
          style={{ fontSize: `${fontScale}em` }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { Columns2, Expand, FileText } from "lucide-react";
import type { PdfWorkspaceMode } from "@/lib/pdf/pdfMarginConfig";

export interface PdfModeSwitcherProps {
  mode: PdfWorkspaceMode;
  surroundColor: string;
  vertical?: boolean;
  onChangeMode: (mode: PdfWorkspaceMode) => void;
  onOpenBackgroundPicker: () => void;
}

const MODE_ITEMS: Array<{
  id: PdfWorkspaceMode;
  label: string;
  title: string;
  Icon: typeof FileText;
}> = [
  {
    id: "pdf-only",
    label: "PDF فقط",
    title: "وضع PDF فقط: عرض الصفحة والكتابة عليها مباشرة",
    Icon: FileText,
  },
  {
    id: "surround",
    label: "PDF + سبورة",
    title: "وضع PDF + السبورة المحيطة: مساحة لا نهائية من جميع الجهات",
    Icon: Expand,
  },
  {
    id: "split",
    label: "صفحة جانبية",
    title: "وضع صفحة جانبية (Side Page): ملف PDF في نصف والسبورة الحرة في النصف الآخر",
    Icon: Columns2,
  },
];

/**
 * Compact segmented 3-mode switcher for the Unified PDF & Infinite Canvas Workspace.
 * Switches instantaneously between PDF Only, PDF + Infinite Surround, and Split Side-by-Side
 * without closing the document, resetting zoom, or losing any ink.
 */
export function PdfModeSwitcher({
  mode,
  surroundColor,
  vertical = false,
  onChangeMode,
  onOpenBackgroundPicker,
}: PdfModeSwitcherProps) {
  return (
    <div
      data-testid="pdf-workspace-mode-switcher"
      role="radiogroup"
      aria-label="أوضاع عرض PDF والسبورة"
      className={`inline-flex items-center shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5 gap-0.5 ${
        vertical ? "flex-col rounded-2xl w-9" : "h-8"
      }`}
    >
      {MODE_ITEMS.map(({ id, label, title, Icon }) => {
        const active = mode === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            data-testid={`pdf-mode-${id}`}
            title={title}
            onClick={() => onChangeMode(id)}
            className={`flex items-center justify-center gap-1 font-extrabold cursor-pointer transition-all shrink-0 ${
              vertical
                ? "w-8 h-7 rounded-xl"
                : "h-full px-2 rounded-full text-[10px] whitespace-nowrap"
            } ${
              active
                ? id === "pdf-only"
                  ? "bg-amber-500 text-slate-950 shadow-sm"
                  : id === "surround"
                    ? "bg-emerald-500 text-slate-950 shadow-sm"
                    : "bg-sky-500 text-white shadow-sm"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10"
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            {!vertical && <span className="hidden sm:inline">{label}</span>}
          </button>
        );
      })}

      {/* Background Color & Pattern Picker Trigger for Surround / Split Whiteboard */}
      <button
        type="button"
        data-testid="pdf-margin-picker-trigger"
        onClick={onOpenBackgroundPicker}
        title="تغيير لون ونمط خلفية السبورة المحيطة / الجانبية"
        aria-label="لون خلفية السبورة المحيطة"
        className={`flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
          vertical
            ? "w-8 h-6 rounded-xl border-t border-[var(--border-subtle)] mt-0.5"
            : "h-full px-1.5 rounded-full hover:bg-emerald-500/15 border-s border-[var(--border-subtle)]"
        }`}
      >
        <span
          className="w-3.5 h-3.5 rounded-full border border-black/25 dark:border-white/70 shadow-sm shrink-0"
          style={{ backgroundColor: surroundColor }}
        />
      </button>
    </div>
  );
}

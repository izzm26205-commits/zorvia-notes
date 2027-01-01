"use client";

import React, { useState } from "react";
import { Check, Palette, Plus, X } from "lucide-react";
import { getScopedStorageKey } from "@/lib/db/zorviaDb";
import { isDarkPaperColor } from "@/lib/templates/paperTemplates";

export interface SidePageColorPreset {
  id: string;
  hex: string;
  labelAr: string;
  defaultTemplateId: string;
}

export const SIDE_PAGE_COLOR_PRESETS: SidePageColorPreset[] = [
  { id: "white", hex: "#FFFFFF", labelAr: "أبيض ناصع", defaultTemplateId: "blank" },
  { id: "cream", hex: "#FDF6E3", labelAr: "كريمي مريح", defaultTemplateId: "lined" },
  { id: "yellow-lined", hex: "#FEF9C3", labelAr: "أصفر مسطر", defaultTemplateId: "lined" },
  { id: "night-dark", hex: "#0F172A", labelAr: "داكن ليلي", defaultTemplateId: "lined" },
  { id: "light-blue", hex: "#EFF6FF", labelAr: "أزرق فاتح", defaultTemplateId: "lined" },
  { id: "calm-green", hex: "#F0FDF4", labelAr: "أخضر هادئ", defaultTemplateId: "lined" },
];

const SIDE_PAGE_TEMPLATES = [
  { id: "blank", labelAr: "فارغة" },
  { id: "lined", labelAr: "مسطرة" },
  { id: "dot-grid", labelAr: "منقطة" },
  { id: "grid", labelAr: "مربعات" },
];

export const LAST_SIDE_PAGE_COLOR_KEY = "zorvia_last_side_page_color";
export const LAST_SIDE_PAGE_TEMPLATE_KEY = "zorvia_last_side_page_template";

export function readLastSidePagePrefs(): { color: string; templateId: string } {
  if (typeof window === "undefined") {
    return { color: "#FDF6E3", templateId: "lined" };
  }
  try {
    const savedColor = window.localStorage.getItem(
      getScopedStorageKey(LAST_SIDE_PAGE_COLOR_KEY)
    );
    const savedTpl = window.localStorage.getItem(
      getScopedStorageKey(LAST_SIDE_PAGE_TEMPLATE_KEY)
    );
    return {
      color:
        savedColor && /^#[0-9a-fA-F]{6}$/.test(savedColor)
          ? savedColor.toUpperCase()
          : "#FDF6E3",
      templateId:
        savedTpl && ["blank", "lined", "dot-grid", "grid"].includes(savedTpl)
          ? savedTpl
          : "lined",
    };
  } catch {
    return { color: "#FDF6E3", templateId: "lined" };
  }
}

export function saveLastSidePagePrefs(color: string, templateId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getScopedStorageKey(LAST_SIDE_PAGE_COLOR_KEY),
      color.toUpperCase()
    );
    window.localStorage.setItem(
      getScopedStorageKey(LAST_SIDE_PAGE_TEMPLATE_KEY),
      templateId
    );
  } catch {
    // ignore storage errors
  }
}

export interface SidePageColorPickerModalProps {
  open: boolean;
  mode: "insert" | "edit";
  side?: "before" | "after";
  referencePageNumber?: number;
  initialColor: string;
  initialTemplateId?: string;
  onConfirm: (payload: { backgroundColor: string; templateId: string }) => void;
  onLivePreviewColor?: (hex: string) => void;
  onClose: () => void;
}

export function SidePageColorPickerModal({
  open,
  mode,
  side = "after",
  referencePageNumber,
  initialColor,
  initialTemplateId = "lined",
  onConfirm,
  onLivePreviewColor,
  onClose,
}: SidePageColorPickerModalProps) {
  if (!open) return null;
  return (
    <SidePageColorPickerInner
      key={`${mode}-${side}-${referencePageNumber ?? 0}-${initialColor}-${initialTemplateId}`}
      mode={mode}
      side={side}
      referencePageNumber={referencePageNumber}
      initialColor={initialColor}
      initialTemplateId={initialTemplateId}
      onConfirm={onConfirm}
      onLivePreviewColor={onLivePreviewColor}
      onClose={onClose}
    />
  );
}

function SidePageColorPickerInner({
  mode,
  side = "after",
  referencePageNumber,
  initialColor,
  initialTemplateId = "lined",
  onConfirm,
  onLivePreviewColor,
  onClose,
}: Omit<SidePageColorPickerModalProps, "open">) {
  const safeInitColor = /^#[0-9a-fA-F]{6}$/.test(initialColor)
    ? initialColor.toUpperCase()
    : "#FDF6E3";
  const safeInitTpl = SIDE_PAGE_TEMPLATES.some((t) => t.id === initialTemplateId)
    ? initialTemplateId
    : "lined";

  const [color, setColor] = useState(safeInitColor);
  const [hexDraft, setHexDraft] = useState(safeInitColor);
  const [templateId, setTemplateId] = useState(safeInitTpl);

  const isPresetSelected = (hex: string) =>
    color.toUpperCase() === hex.toUpperCase();
  const isCustomColor = !SIDE_PAGE_COLOR_PRESETS.some(
    (p) => p.hex.toUpperCase() === color.toUpperCase()
  );
  const dark = isDarkPaperColor(color);

  const selectColor = (hex: string, suggestedTemplateId?: string) => {
    const upper = hex.toUpperCase();
    setColor(upper);
    setHexDraft(upper);
    if (mode === "insert" && suggestedTemplateId) {
      setTemplateId(suggestedTemplateId);
    }
    if (mode === "edit") {
      onLivePreviewColor?.(upper);
    }
  };

  const handleHexChange = (val: string) => {
    setHexDraft(val);
    const clean = val.trim();
    const withHash = clean.startsWith("#") ? clean : `#${clean}`;
    if (/^#[0-9a-fA-F]{6}$/.test(withHash)) {
      selectColor(withHash);
    }
  };

  const title =
    mode === "edit"
      ? `تغيير لون الصفحة الجانبية${referencePageNumber ? ` (${referencePageNumber})` : ""}`
      : side === "before"
        ? `إضافة صفحة جانبية يساراً${referencePageNumber ? ` (قبل ص ${referencePageNumber})` : ""}`
        : `إضافة صفحة جانبية يميناً${referencePageNumber ? ` (بعد ص ${referencePageNumber})` : ""}`;

  return (
    <div
      data-testid="side-page-color-modal"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[115] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[#0e1220] border border-white/14 text-white p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-violet-500/20 border border-violet-400/35 flex items-center justify-center text-violet-300 shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-white truncate">{title}</h3>
              <p className="text-[10.5px] text-slate-400">
                اختر لون خلفية صفحة الشرح الجانبية — يُحفظ تلقائياً في IndexedDB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full bg-white/8 hover:bg-white/18 flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Miniature Sheet Preview */}
        <div
          className="h-20 rounded-2xl border border-white/15 overflow-hidden relative shadow-inner flex items-center justify-center transition-colors duration-200"
          style={{ backgroundColor: color }}
        >
          {templateId === "lined" && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent 15px, ${
                  dark ? "rgba(196,181,253,0.22)" : "rgba(51,65,85,0.18)"
                } 15px, ${
                  dark ? "rgba(196,181,253,0.22)" : "rgba(51,65,85,0.18)"
                } 16px)`,
              }}
            />
          )}
          {templateId === "grid" && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: `linear-gradient(to right, ${
                  dark ? "rgba(196,181,253,0.18)" : "rgba(51,65,85,0.14)"
                } 1px, transparent 1px), linear-gradient(to bottom, ${
                  dark ? "rgba(196,181,253,0.18)" : "rgba(51,65,85,0.14)"
                } 1px, transparent 1px)`,
                backgroundSize: "18px 18px",
              }}
            />
          )}
          {templateId === "dot-grid" && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: `radial-gradient(${
                  dark ? "rgba(216,180,254,0.34)" : "rgba(51,65,85,0.28)"
                } 1.25px, transparent 1.25px)`,
                backgroundSize: "16px 16px",
              }}
            />
          )}
          <span
            className={`relative z-10 px-3 py-1 rounded-full text-[11px] font-extrabold font-mono shadow-sm ${
              dark
                ? "bg-white/12 text-white border border-white/20"
                : "bg-slate-900/8 text-slate-800 border border-slate-900/12"
            }`}
          >
            {color} · {SIDE_PAGE_TEMPLATES.find((t) => t.id === templateId)?.labelAr}
          </span>
        </div>

        {/* 6 Curated Color Presets */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-slate-300">ألوان جاهزة ومريحة للعين</div>
          <div className="grid grid-cols-3 gap-2">
            {SIDE_PAGE_COLOR_PRESETS.map((preset) => {
              const selected = isPresetSelected(preset.hex);
              const presetDark = isDarkPaperColor(preset.hex);
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`side-page-color-${preset.id}`}
                  onClick={() => selectColor(preset.hex, preset.defaultTemplateId)}
                  className={`rounded-2xl p-2 border flex items-center gap-2 transition-all cursor-pointer text-start ${
                    selected
                      ? "border-violet-400 bg-violet-500/18 ring-2 ring-violet-500/35"
                      : "border-white/10 bg-white/[0.03] hover:border-white/25"
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-xl border border-black/15 shadow-sm flex items-center justify-center shrink-0"
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && (
                      <Check
                        className={`w-3.5 h-3.5 ${
                          presetDark ? "text-white" : "text-slate-900"
                        }`}
                      />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-extrabold text-white truncate">
                      {preset.labelAr}
                    </div>
                    <div className="text-[9px] font-mono text-slate-400 uppercase">
                      {preset.hex}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Color Picker + Hex Input */}
        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <label
              title="اختر أي لون مخصص"
              className={`w-9 h-9 rounded-full p-[2.5px] cursor-pointer shrink-0 flex items-center justify-center transition-transform hover:scale-105 ${
                isCustomColor ? "ring-2 ring-violet-400" : ""
              }`}
              style={{
                background:
                  "conic-gradient(#f43f5e, #f59e0b, #eab308, #22c55e, #06b6d4, #6366f1, #a855f7, #f43f5e)",
              }}
            >
              <span
                className="w-full h-full rounded-full border border-white/80 block"
                style={{ backgroundColor: color }}
              />
              <input
                type="color"
                data-testid="side-page-custom-color-input"
                value={color}
                onChange={(e) => selectColor(e.target.value)}
                className="sr-only"
              />
            </label>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white">لون مخصص</div>
              <div className="text-[10px] text-slate-400">اضغط الدائرة أو اكتب كود Hex</div>
            </div>
          </div>

          <input
            type="text"
            dir="ltr"
            value={hexDraft}
            onChange={(e) => handleHexChange(e.target.value)}
            maxLength={7}
            aria-label="كود اللون Hex"
            className="w-24 h-9 px-2.5 rounded-xl bg-black/50 border border-white/15 focus:border-violet-400 text-xs font-mono font-bold text-center text-white uppercase outline-none"
          />
        </div>

        {/* Paper Pattern Selector */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-300">نمط التسطير</div>
          <div className="grid grid-cols-4 gap-1.5">
            {SIDE_PAGE_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                data-testid={`side-page-tpl-${tpl.id}`}
                onClick={() => setTemplateId(tpl.id)}
                className={`h-9 rounded-xl border text-[11px] font-extrabold transition-all cursor-pointer ${
                  templateId === tpl.id
                    ? "bg-violet-500/25 border-violet-400 text-violet-200"
                    : "bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25"
                }`}
              >
                {tpl.labelAr}
              </button>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-4 rounded-2xl bg-white/8 hover:bg-white/14 text-xs font-bold text-slate-300 cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            data-testid="side-page-confirm-btn"
            onClick={() => {
              saveLastSidePagePrefs(color, templateId);
              onConfirm({ backgroundColor: color, templateId });
              onClose();
            }}
            className="flex-1 h-11 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            {mode === "edit" ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>
              {mode === "edit"
                ? "حفظ اللون والنمط"
                : side === "before"
                  ? "إضافة الصفحة يساراً"
                  : "إضافة الصفحة يميناً"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

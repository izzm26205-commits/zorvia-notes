"use client";

import React, { useMemo, useState } from "react";
import { Minus, Search, Shapes, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { ToolbarDockPosition } from "@/store/useAppStore";
import {
  SHAPE_CATALOG,
  SHAPE_CATEGORIES,
  ShapeIconPreview,
  type ShapeCategory,
  type ShapeKind,
} from "@/lib/shapes/shapeCatalog";

interface ShapesPopoverProps {
  open: boolean;
  dockPosition?: ToolbarDockPosition;
  activeColor: string;
  activeWidthMm: number;
  filled: boolean;
  straightLineMode: boolean;
  onToggleFill: (filled: boolean) => void;
  onToggleStraightLineMode: (enabled: boolean) => void;
  onInsertShape: (kind: ShapeKind) => void;
  onClose: () => void;
}

export function ShapesPopover({
  open,
  dockPosition = "top",
  activeColor,
  activeWidthMm,
  filled,
  straightLineMode,
  onToggleFill,
  onToggleStraightLineMode,
  onInsertShape,
  onClose,
}: ShapesPopoverProps) {
  const { locale } = useTranslation();
  const isAr = locale === "ar";
  const [category, setCategory] = useState<"all" | ShapeCategory>("all");
  const [search, setSearch] = useState("");

  const filteredShapes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SHAPE_CATALOG.filter((shape) => {
      if (category !== "all" && shape.category !== category) return false;
      if (!q) return true;
      return (
        shape.nameAr.toLowerCase().includes(q) ||
        shape.nameEn.toLowerCase().includes(q) ||
        shape.kind.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  if (!open) return null;

  const anchorClass =
    dockPosition === "left"
      ? "fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-full sm:top-16 sm:ml-2.5 sm:w-[348px]"
      : "fixed inset-x-3 top-32 sm:absolute sm:inset-x-auto sm:start-1/2 sm:-translate-x-1/2 sm:top-full sm:mt-2 sm:w-[368px]";

  return (
    <div
      data-testid="shapes-popover"
      className={`${anchorClass} z-[56] zorvia-dropdown rounded-3xl p-4 space-y-3 max-h-[82dvh] flex flex-col`}
      role="dialog"
      aria-label={isAr ? "الأشكال الهندسية" : "Geometric Shapes"}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-500 dark:text-violet-300 shrink-0">
            <Shapes className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                {isAr ? "الأشكال الهندسية" : "Geometric Shapes"}
              </h3>
              <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
                {isAr ? "مجاني 100%" : "100% FREE"}
              </span>
            </div>
            <p className="text-[10px] text-[var(--text-muted)] truncate">
              {isAr
                ? `${SHAPE_CATALOG.length} شكلاً هندسياً ومجسماً متاحاً للجميع`
                : `${SHAPE_CATALOG.length} shapes & 3D solids for everyone`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={isAr ? "إغلاق" : "Close"}
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Prominent Straight Line Mode Option */}
      <button
        type="button"
        data-testid="straight-line-mode-button"
        aria-pressed={straightLineMode}
        onClick={() => {
          onToggleStraightLineMode(!straightLineMode);
          if (!straightLineMode) onClose();
        }}
        className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl border text-start transition-all cursor-pointer shrink-0 ${
          straightLineMode
            ? "bg-violet-600 text-white border-violet-400 shadow-[0_6px_18px_rgba(124,58,237,0.38)]"
            : "bg-violet-500/10 border-violet-500/30 text-[var(--text-primary)] hover:bg-violet-500/20"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              straightLineMode
                ? "bg-white/20 text-white"
                : "bg-violet-500/15 text-violet-500 dark:text-violet-300"
            }`}
          >
            <Minus className="w-5 h-5 -rotate-45 stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold truncate">
              {isAr ? "خط طولي مستقيم" : "Straight Line Mode"}
            </div>
            <div
              className={`text-[10px] truncate ${
                straightLineMode ? "text-white/85" : "text-[var(--text-muted)]"
              }`}
            >
              {isAr
                ? "اسحب لرسم خطوط مستقيمة حرة بنفس لون وسمك القلم"
                : "Drag to draw crisp straight lines with current pen settings"}
            </div>
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold shrink-0 ${
            straightLineMode
              ? "bg-white text-violet-700"
              : "bg-violet-500/15 text-violet-600 dark:text-violet-300"
          }`}
        >
          {straightLineMode
            ? isAr
              ? "مفعّل"
              : "ON"
            : isAr
              ? "تفعيل"
              : "USE"}
        </span>
      </button>

      {/* Fill Mode + Current Pen Indicator */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onToggleFill(false)}
            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer ${
              !filled
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {isAr ? "مفرغ" : "Outlined"}
          </button>
          <button
            type="button"
            onClick={() => onToggleFill(true)}
            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer ${
              filled
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {isAr ? "معبأ" : "Filled"}
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[var(--text-secondary)]">
          <span
            className="w-3.5 h-3.5 rounded-full border border-black/20 dark:border-white/30"
            style={{ backgroundColor: activeColor }}
          />
          <span>{activeWidthMm.toFixed(1)}mm</span>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
        <button
          type="button"
          onClick={() => setCategory("all")}
          className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold whitespace-nowrap border cursor-pointer transition-colors ${
            category === "all"
              ? "bg-violet-600 text-white border-violet-500"
              : "bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-violet-400/50"
          }`}
        >
          {isAr ? `الكل (${SHAPE_CATALOG.length})` : `All (${SHAPE_CATALOG.length})`}
        </button>
        {SHAPE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold whitespace-nowrap border cursor-pointer transition-colors ${
              category === cat.id
                ? "bg-violet-600 text-white border-violet-500"
                : "bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-violet-400/50"
            }`}
          >
            {isAr ? cat.nameAr : cat.nameEn}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative shrink-0">
        <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isAr ? "ابحث عن شكل هندسي..." : "Search shapes..."}
          className="w-full h-8 ps-8 pe-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-violet-400"
        />
      </div>

      {/* Shapes Grid */}
      <div className="overflow-y-auto pr-0.5 flex-1 min-h-[160px] max-h-[340px]">
        {filteredShapes.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">
            {isAr ? "لا توجد أشكال مطابقة للبحث" : "No matching shapes"}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            {filteredShapes.map((shape) => (
              <button
                key={shape.kind}
                type="button"
                data-testid={`shape-item-${shape.kind}`}
                title={isAr ? shape.nameAr : shape.nameEn}
                onClick={() => {
                  onInsertShape(shape.kind);
                  onClose();
                }}
                className="flex flex-col items-center justify-center gap-1 p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/70 hover:bg-violet-500/15 hover:border-violet-400/60 transition-all cursor-pointer group active:scale-95"
              >
                <div className="text-[var(--text-primary)] group-hover:scale-110 transition-transform">
                  <ShapeIconPreview
                    kind={shape.kind}
                    size={28}
                    color={activeColor}
                    filled={filled && shape.supportsFill}
                  />
                </div>
                <span className="text-[9px] font-bold leading-tight text-center text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] line-clamp-1 w-full">
                  {isAr ? shape.nameAr : shape.nameEn}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Heart,
  Palette,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  COLOR_CATEGORY_ORDER,
  COLOR_PRESETS,
  isLightColor,
  TOTAL_PRESET_COLORS,
  type ColorPresetCategory,
} from "@/lib/brushes/colorUtils";
import {
  addColorToPalette,
  createColorPalette,
  deleteColorPalette,
  removeColorFromPalette,
  renameColorPalette,
  toggleFavoriteColor,
} from "@/lib/db/canvasService";
import { getZorviaDb } from "@/lib/db/zorviaDb";
import { useTranslation } from "@/hooks/useTranslation";
import type { ToolbarDockPosition } from "@/store/useAppStore";
import { ProColorStudio } from "@/components/editor/ProColorStudio";

interface ColorPickerPopoverProps {
  open: boolean;
  dockPosition?: ToolbarDockPosition;
  target: "pen" | "highlighter";
  penColor: string;
  highlighterColor: string;
  recentColors: string[];
  onTargetChange: (target: "pen" | "highlighter") => void;
  onSelectColor: (hex: string, target: "pen" | "highlighter") => void;
  onNotify?: (msg: string) => void;
  onClose: () => void;
}

type PickerTab = "presets" | "studio" | "palettes";

export function ColorPickerPopover({
  open,
  dockPosition = "top",
  target,
  penColor,
  highlighterColor,
  recentColors,
  onTargetChange,
  onSelectColor,
  onNotify,
  onClose,
}: ColorPickerPopoverProps) {
  const { t, locale } = useTranslation();
  const currentColor =
    (target === "highlighter" ? highlighterColor : penColor).toUpperCase();

  const [tab, setTab] = useState<PickerTab>("presets");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedCats, setExpandedCats] = useState<
    Record<ColorPresetCategory, boolean>
  >({
    classic: false,
    neon: false,
    pastel: true,
    academic: false,
    warm: false,
    cool: false,
    monochrome: false,
  });

  const [newPaletteName, setNewPaletteName] = useState("");
  const [editingPaletteId, setEditingPaletteId] = useState<string | null>(null);
  const [editingPaletteName, setEditingPaletteName] = useState("");

  const palettesData = useLiveQuery(async () => {
    const db = getZorviaDb();
    const [favorites, palettes] = await Promise.all([
      db.favoriteColors.orderBy("createdAt").reverse().toArray(),
      db.colorPalettes.orderBy("createdAt").reverse().toArray(),
    ]);
    return { favorites, palettes };
  }, []);

  const favorites = palettesData?.favorites ?? [];
  const palettes = palettesData?.palettes ?? [];
  const isFavorited = favorites.some(
    (f) => f.hex.toUpperCase() === currentColor
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    return COLOR_CATEGORY_ORDER.map((cat) => {
      const swatches = COLOR_PRESETS[cat].filter((s) => {
        if (!normalizedQuery) return true;
        return (
          s.nameEn.toLowerCase().includes(normalizedQuery) ||
          s.nameAr.toLowerCase().includes(normalizedQuery) ||
          s.hex.toLowerCase().includes(normalizedQuery)
        );
      });
      return { cat, swatches };
    }).filter((entry) => entry.swatches.length > 0);
  }, [normalizedQuery]);

  const allExpanded = COLOR_CATEGORY_ORDER.every((c) => expandedCats[c]);

  const toggleCategory = (cat: ColorPresetCategory) => {
    setExpandedCats((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const toggleAllCategories = () => {
    const nextVal = !allExpanded;
    const next = {} as Record<ColorPresetCategory, boolean>;
    for (const c of COLOR_CATEGORY_ORDER) {
      next[c] = nextVal;
    }
    setExpandedCats(next);
  };

  const handleCreatePalette = async () => {
    const name = newPaletteName.trim();
    if (!name) return;
    await createColorPalette(name, [currentColor]);
    setNewPaletteName("");
    onNotify?.(t.editor.canvas.paletteCreated);
  };

  if (!open) return null;

  const anchorClass =
    dockPosition === "left"
      ? "fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-full sm:top-20 sm:ml-2.5 sm:w-[368px]"
      : "fixed inset-x-3 top-24 sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-[368px]";

  return (
    <div
      data-testid="color-picker-popover"
      className={`${anchorClass} z-[55] max-h-[82vh] zorvia-dropdown rounded-3xl flex flex-col overflow-hidden`}
      role="dialog"
      aria-label={t.editor.canvas.colorsTitle}
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Palette className="w-4 h-4 text-violet-500 shrink-0" />
          <h3 className="text-sm font-extrabold text-[var(--text-primary)] truncate">
            {t.editor.canvas.colorsTitle}
          </h3>
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap shrink-0">
            {t.editor.canvas.colorsFreeBadge}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Pen vs Highlighter target + Favorite heart + Pro Color Studio Wheel Button */}
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center gap-2 shrink-0">
        <div className="flex-1 flex p-0.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] min-w-0">
          <button
            type="button"
            onClick={() => onTargetChange("pen")}
            className={`flex-1 h-7 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all truncate px-2 ${
              target === "pen"
                ? "zorvia-btn-primary"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/70 shrink-0"
              style={{ backgroundColor: penColor }}
            />
            <span className="truncate">{t.editor.canvas.penTarget}</span>
          </button>
          <button
            type="button"
            onClick={() => onTargetChange("highlighter")}
            className={`flex-1 h-7 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all truncate px-2 ${
              target === "highlighter"
                ? "zorvia-btn-primary"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/70 shrink-0"
              style={{ backgroundColor: highlighterColor }}
            />
            <span className="truncate">{t.editor.canvas.highlighterTarget}</span>
          </button>
        </div>

        {/* Favorite Heart */}
        <button
          type="button"
          onClick={async () => {
            const added = await toggleFavoriteColor(currentColor);
            if (added) onNotify?.(t.editor.canvas.colorAdded);
          }}
          title={
            isFavorited
              ? t.editor.canvas.removeFavorite
              : t.editor.canvas.saveFavorite
          }
          aria-label={
            isFavorited
              ? t.editor.canvas.removeFavorite
              : t.editor.canvas.saveFavorite
          }
          className={`w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-all shrink-0 ${
            isFavorited
              ? "bg-rose-500/20 border-rose-400/50 text-rose-500"
              : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500"
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${isFavorited ? "fill-rose-500" : ""}`} />
        </button>

        {/* Dedicated Pro Color Studio Wheel Button */}
        <button
          type="button"
          data-testid="pro-color-studio-btn"
          onClick={() => setTab((cur) => (cur === "studio" ? "presets" : "studio"))}
          title={t.editor.canvas.proStudioBtn}
          aria-label={t.editor.canvas.proStudioBtn}
          aria-pressed={tab === "studio"}
          className={`w-8 h-8 rounded-full p-[2px] cursor-pointer transition-transform hover:scale-105 shrink-0 shadow-sm ${
            tab === "studio" ? "ring-2 ring-violet-500 scale-105" : ""
          }`}
          style={{
            background:
              "conic-gradient(#f43f5e, #f59e0b, #eab308, #22c55e, #06b6d4, #6366f1, #a855f7, #f43f5e)",
          }}
        >
          <span
            className="block w-full h-full rounded-full border border-white/85"
            style={{ backgroundColor: currentColor }}
          />
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="px-4 pt-2.5 flex items-center gap-1 shrink-0">
        {(
          [
            {
              id: "presets",
              label: `${t.editor.canvas.tabPresets} (${TOTAL_PRESET_COLORS})`,
            },
            { id: "studio", label: t.editor.canvas.tabSpectrum },
            {
              id: "palettes",
              label: `${t.editor.canvas.tabPalettes} (${favorites.length + palettes.length})`,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`color-tab-${item.id}`}
            onClick={() => setTab(item.id)}
            className={`flex-1 h-8 px-1.5 rounded-xl text-[10.5px] font-bold transition-all cursor-pointer truncate ${
              tab === item.id
                ? "bg-violet-500/20 text-violet-700 dark:text-violet-200 border border-violet-500/40"
                : "text-[var(--text-secondary)] hover:bg-violet-500/10 border border-transparent"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {tab === "presets" && (
          <>
            {/* Search & Expand/Collapse All */}
            <div className="flex items-center gap-1.5">
              <label className="flex-1 zorvia-input h-8 rounded-xl px-2.5 flex items-center gap-1.5 min-w-0">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <input
                  type="text"
                  data-testid="color-library-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.editor.canvas.searchColorsPlaceholder}
                  className="flex-1 bg-transparent outline-none text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] min-w-0"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label={t.workspace.search.clearSearch}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </label>
              <button
                type="button"
                onClick={toggleAllCategories}
                className="h-8 px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-violet-400/45 text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap cursor-pointer shrink-0"
              >
                {allExpanded
                  ? t.editor.canvas.collapseAll
                  : t.editor.canvas.expandAll}
              </button>
            </div>

            {/* Recent Colors Strip */}
            {recentColors.length > 0 && !normalizedQuery && (
              <div className="space-y-1">
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {t.editor.canvas.recentColorsTitle}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentColors.slice(0, 10).map((hex) => {
                    const selected = hex.toUpperCase() === currentColor;
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onSelectColor(hex, target)}
                        title={hex}
                        className={`w-6 h-6 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                          selected
                            ? "border-violet-500 ring-2 ring-violet-500/45 scale-105"
                            : "border-black/15 dark:border-white/25"
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* 7 Collapsible Curated Categories (160 unique colors) */}
            {filteredCategories.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-6">
                {t.editor.canvas.noColorMatches}
              </p>
            ) : (
              <div className="space-y-2">
                {filteredCategories.map(({ cat, swatches }) => {
                  const isOpen = normalizedQuery ? true : expandedCats[cat];
                  return (
                    <section
                      key={cat}
                      data-testid={`color-category-${cat}`}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/55 overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggleCategory(cat)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-violet-500/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 rtl:rotate-180" />
                          )}
                          <span className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                            {t.editor.canvas.presetCategories[cat]}
                          </span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-violet-500/12 text-violet-600 dark:text-violet-300 shrink-0">
                          {swatches.length}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-2.5 pb-2.5 pt-0.5 grid grid-cols-8 gap-1.5">
                          {swatches.map((swatch) => {
                            const selected =
                              swatch.hex.toUpperCase() === currentColor;
                            const light = isLightColor(swatch.hex);
                            return (
                              <button
                                key={swatch.hex}
                                type="button"
                                title={`${
                                  locale === "ar"
                                    ? swatch.nameAr
                                    : swatch.nameEn
                                } (${swatch.hex})`}
                                onClick={() => onSelectColor(swatch.hex, target)}
                                className={`aspect-square rounded-lg border relative flex items-center justify-center transition-transform hover:scale-110 cursor-pointer shadow-xs ${
                                  selected
                                    ? "border-violet-500 ring-2 ring-violet-500/60 scale-110 z-10"
                                    : "border-black/15 dark:border-white/20"
                                }`}
                                style={{ backgroundColor: swatch.hex }}
                              >
                                {selected && (
                                  <Check
                                    className={`w-3 h-3 ${
                                      light ? "text-slate-900" : "text-white"
                                    }`}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}

            {/* Saved Favorites Quick Strip inside Library */}
            {favorites.length > 0 && !normalizedQuery && (
              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-[var(--text-secondary)] flex items-center gap-1">
                    <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
                    {t.editor.canvas.favoritesTitle}
                  </span>
                  <span className="font-mono text-[var(--text-muted)]">
                    {favorites.length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {favorites.map((fav) => (
                    <button
                      key={fav.hex}
                      type="button"
                      title={fav.hex}
                      onClick={() => onSelectColor(fav.hex, target)}
                      className={`w-6 h-6 rounded-lg border cursor-pointer transition-transform hover:scale-110 ${
                        fav.hex.toUpperCase() === currentColor
                          ? "border-violet-500 ring-2 ring-violet-500/50"
                          : "border-black/15 dark:border-white/25"
                      }`}
                      style={{ backgroundColor: fav.hex }}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {tab === "studio" && (
          <ProColorStudio
            color={currentColor}
            onChange={(hex) => onSelectColor(hex, target)}
            onNotify={onNotify}
            showFavorites
            testId="pen-pro-color-studio"
          />
        )}

        {tab === "palettes" && (
          <div className="space-y-3">
            {/* Unlimited Favorites */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
                  {t.editor.canvas.favoritesTitle}
                </span>
                <span className="text-[10px] font-mono text-[var(--text-muted)]">
                  {favorites.length}
                </span>
              </div>
              {favorites.length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  {t.editor.canvas.noFavoritesYet}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {favorites.map((fav) => (
                    <div key={fav.hex} className="group relative">
                      <button
                        type="button"
                        title={fav.hex}
                        onClick={() => onSelectColor(fav.hex, target)}
                        className={`w-7 h-7 rounded-xl border cursor-pointer transition-transform hover:scale-105 ${
                          fav.hex.toUpperCase() === currentColor
                            ? "border-violet-500 ring-2 ring-violet-500/45"
                            : "border-black/15 dark:border-white/20"
                        }`}
                        style={{ backgroundColor: fav.hex }}
                      />
                      <button
                        type="button"
                        onClick={() => toggleFavoriteColor(fav.hex)}
                        aria-label={t.editor.canvas.removeFavorite}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1.5 -end-1.5 w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Create Unlimited Custom Palette */}
            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center gap-1.5">
              <input
                type="text"
                value={newPaletteName}
                onChange={(e) => setNewPaletteName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreatePalette();
                }}
                placeholder={t.editor.canvas.createPalettePlaceholder}
                className="zorvia-input flex-1 h-8 rounded-xl px-2.5 text-xs font-medium min-w-0"
              />
              <button
                type="button"
                onClick={handleCreatePalette}
                disabled={!newPaletteName.trim()}
                className="zorvia-btn-primary h-8 px-3 rounded-xl text-[11px] font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.editor.canvas.createPaletteBtn}
              </button>
            </div>

            {/* Saved Personal Palettes */}
            {palettes.length === 0 ? (
              <p className="text-[11px] text-[var(--text-muted)] text-center py-2">
                {t.editor.canvas.noPalettesYet}
              </p>
            ) : (
              <div className="space-y-2">
                {palettes.map((pal) => (
                  <div
                    key={pal.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      {editingPaletteId === pal.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingPaletteName}
                          onChange={(e) => setEditingPaletteName(e.target.value)}
                          onBlur={async () => {
                            if (editingPaletteName.trim()) {
                              await renameColorPalette(pal.id, editingPaletteName);
                            }
                            setEditingPaletteId(null);
                          }}
                          onKeyDown={async (e) => {
                            if (e.key === "Enter") {
                              if (editingPaletteName.trim()) {
                                await renameColorPalette(pal.id, editingPaletteName);
                              }
                              setEditingPaletteId(null);
                            }
                            if (e.key === "Escape") setEditingPaletteId(null);
                          }}
                          className="zorvia-input flex-1 h-6 rounded-lg px-2 text-xs font-bold min-w-0"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPaletteId(pal.id);
                            setEditingPaletteName(pal.name);
                          }}
                          title={t.editor.canvas.renamePalette}
                          className="text-xs font-bold text-[var(--text-primary)] truncate hover:text-violet-500 cursor-pointer text-start"
                        >
                          {pal.name}
                        </button>
                      )}

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await addColorToPalette(pal.id, currentColor);
                            onNotify?.(t.editor.canvas.colorAdded);
                          }}
                          title={t.editor.canvas.addCurrentToPalette}
                          className="h-6 px-2 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 text-violet-600 dark:text-violet-300 text-[10px] font-bold flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          {t.editor.canvas.addCurrentToPalette}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteColorPalette(pal.id);
                            onNotify?.(t.editor.canvas.paletteDeleted);
                          }}
                          title={t.editor.canvas.deletePalette}
                          className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {pal.colors.map((hex) => (
                        <div key={hex} className="group relative">
                          <button
                            type="button"
                            title={hex}
                            onClick={() => onSelectColor(hex, target)}
                            className={`w-7 h-7 rounded-xl border cursor-pointer transition-transform hover:scale-105 ${
                              hex.toUpperCase() === currentColor
                                ? "border-violet-500 ring-2 ring-violet-500/45"
                                : "border-black/15 dark:border-white/20"
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                          <button
                            type="button"
                            onClick={() => removeColorFromPalette(pal.id, hex)}
                            aria-label="Remove color"
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1.5 -end-1.5 w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

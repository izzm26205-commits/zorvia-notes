"use client";

import React, { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Check,
  Heart,
  Palette,
  Pipette,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  COLOR_PRESETS,
  hexToHsv,
  hexToRgb,
  hsvToHex,
  isLightColor,
  normalizeHex,
  rgbToHex,
  type ColorPresetCategory,
  type HsvColor,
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

type PickerTab = "spectrum" | "presets" | "palettes";

interface EyeDropperResult {
  sRGBHex: string;
}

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
  const [presetCat, setPresetCat] = useState<ColorPresetCategory>("primary");
  const [hsvOverride, setHsvOverride] = useState<{
    source: string;
    hsv: HsvColor;
  } | null>(null);
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const [newPaletteName, setNewPaletteName] = useState("");
  const [editingPaletteId, setEditingPaletteId] = useState<string | null>(null);
  const [editingPaletteName, setEditingPaletteName] = useState("");

  const svBoxRef = useRef<HTMLDivElement>(null);
  const draggingSvRef = useRef(false);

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

  // Derived color values (no setState-in-effect needed)
  const hsv =
    hsvOverride && hsvOverride.source === currentColor
      ? hsvOverride.hsv
      : hexToHsv(currentColor);
  const hexInput = hexDraft ?? currentColor;
  const rgbInput = hexToRgb(currentColor);

  const applyHsv = (next: HsvColor) => {
    const hex = hsvToHex(next);
    setHsvOverride({ source: hex.toUpperCase(), hsv: next });
    setHexDraft(null);
    onSelectColor(hex, target);
  };

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const rect = svBoxRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    applyHsv({ h: hsv.h, s, v });
  };

  const handleHexChange = (val: string) => {
    const norm = normalizeHex(val);
    if (norm) {
      setHexDraft(null);
      setHsvOverride(null);
      onSelectColor(norm, target);
    } else {
      setHexDraft(val);
    }
  };

  const handleRgbChange = (channel: "r" | "g" | "b", raw: string) => {
    const num = Math.max(0, Math.min(255, parseInt(raw || "0", 10) || 0));
    const nextRgb = { ...rgbInput, [channel]: num };
    const hex = rgbToHex(nextRgb);
    setHexDraft(null);
    setHsvOverride(null);
    onSelectColor(hex, target);
  };

  const handleEyeDropper = async () => {
    const win = window as unknown as {
      EyeDropper?: new () => { open: () => Promise<EyeDropperResult> };
    };
    if (!win.EyeDropper) return;
    try {
      const dropper = new win.EyeDropper();
      const result = await dropper.open();
      const norm = normalizeHex(result.sRGBHex);
      if (norm) onSelectColor(norm, target);
    } catch {
      // User dismissed eyedropper
    }
  };

  const handleCreatePalette = async () => {
    const name = newPaletteName.trim();
    if (!name) return;
    await createColorPalette(name, [currentColor]);
    setNewPaletteName("");
    onNotify?.(t.editor.canvas.paletteCreated);
  };

  const supportsEyeDropper =
    typeof window !== "undefined" &&
    "EyeDropper" in window;

  if (!open) return null;

  const hueColor = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const presetCategories: ColorPresetCategory[] = [
    "primary",
    "secondary",
    "pastel",
    "neon",
    "metallic",
  ];

  const anchorClass =
    dockPosition === "left"
      ? "fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-full sm:top-24 sm:ml-2.5 sm:w-[348px]"
      : "fixed inset-x-3 top-32 sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-2 sm:w-[348px]";

  return (
    <div
      className={`${anchorClass} z-[55] max-h-[78vh] zorvia-dropdown rounded-3xl flex flex-col overflow-hidden`}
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
          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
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

      {/* Pen vs Highlighter color target + current swatch & Favorite heart */}
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center gap-2 shrink-0">
        <div className="flex-1 flex p-0.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onTargetChange("pen")}
            className={`flex-1 h-7 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              target === "pen"
                ? "zorvia-btn-primary"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/70"
              style={{ backgroundColor: penColor }}
            />
            {t.editor.canvas.penTarget}
          </button>
          <button
            type="button"
            onClick={() => onTargetChange("highlighter")}
            className={`flex-1 h-7 rounded-full text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              target === "highlighter"
                ? "zorvia-btn-primary"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/70"
              style={{ backgroundColor: highlighterColor }}
            />
            {t.editor.canvas.highlighterTarget}
          </button>
        </div>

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
          className={`w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-all shrink-0 ${
            isFavorited
              ? "bg-rose-500/20 border-rose-400/50 text-rose-500"
              : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500"
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${isFavorited ? "fill-rose-500" : ""}`} />
        </button>

        {supportsEyeDropper && (
          <button
            type="button"
            onClick={handleEyeDropper}
            title={t.editor.canvas.eyedropper}
            className="w-8 h-8 rounded-full border bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-violet-500 flex items-center justify-center cursor-pointer shrink-0"
          >
            <Pipette className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="px-4 pt-2.5 flex items-center gap-1 shrink-0">
        {(
          [
            { id: "presets", label: t.editor.canvas.tabPresets },
            { id: "spectrum", label: t.editor.canvas.tabSpectrum },
            { id: "palettes", label: t.editor.canvas.tabPalettes },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex-1 h-8 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
              tab === item.id
                ? "bg-violet-500/20 text-violet-700 dark:text-violet-200 border border-violet-500/40"
                : "text-[var(--text-secondary)] hover:bg-violet-500/10 border border-transparent"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {tab === "presets" && (
          <>
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {presetCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPresetCat(cat)}
                  className={`px-2.5 h-6 rounded-full text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0 ${
                    presetCat === cat
                      ? "zorvia-btn-primary"
                      : "bg-[var(--bg-input)] text-[var(--text-secondary)] hover:bg-violet-500/12"
                  }`}
                >
                  {t.editor.canvas.presetCategories[cat]}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-2">
              {COLOR_PRESETS[presetCat].map((swatch) => {
                const selected = swatch.hex.toUpperCase() === currentColor;
                const light = isLightColor(swatch.hex);
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={`${locale === "ar" ? swatch.nameAr : swatch.nameEn} (${swatch.hex})`}
                    onClick={() => onSelectColor(swatch.hex, target)}
                    className={`h-11 rounded-2xl border relative flex items-center justify-center transition-transform hover:scale-105 cursor-pointer shadow-sm ${
                      selected
                        ? "border-violet-500 ring-2 ring-violet-500/50 scale-105"
                        : "border-black/15 dark:border-white/15"
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  >
                    {selected && (
                      <Check
                        className={`w-4 h-4 ${light ? "text-slate-900" : "text-white"}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {recentColors.length > 0 && (
              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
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
                            ? "border-violet-500 ring-2 ring-violet-500/45"
                            : "border-black/15 dark:border-white/20"
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {tab === "spectrum" && (
          <div className="space-y-3">
            {/* Saturation / Brightness 2D Square */}
            <div
              ref={svBoxRef}
              onPointerDown={(e) => {
                draggingSvRef.current = true;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                updateSvFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!draggingSvRef.current) return;
                updateSvFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                draggingSvRef.current = false;
              }}
              onPointerCancel={() => {
                draggingSvRef.current = false;
              }}
              className="relative w-full h-40 rounded-2xl overflow-hidden cursor-crosshair select-none border border-[var(--border-subtle)]"
              style={{
                backgroundColor: hueColor,
                backgroundImage:
                  "linear-gradient(to top, #000000, rgba(0,0,0,0)), linear-gradient(to right, #ffffff, rgba(255,255,255,0))",
                touchAction: "none",
              }}
            >
              <span
                aria-hidden="true"
                className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.65)] pointer-events-none"
                style={{
                  left: `${hsv.s * 100}%`,
                  top: `${(1 - hsv.v) * 100}%`,
                  backgroundColor: currentColor,
                }}
              />
            </div>

            {/* Hue Slider */}
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={Math.round(hsv.h)}
              onChange={(e) =>
                applyHsv({ h: parseFloat(e.target.value), s: hsv.s, v: hsv.v })
              }
              aria-label="Hue"
              className="w-full h-3.5 rounded-full appearance-none cursor-pointer border border-[var(--border-subtle)]"
              style={{
                background:
                  "linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
              }}
            />

            {/* HEX & RGB Inputs */}
            <div className="grid grid-cols-1 gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-9 h-9 rounded-xl border border-black/15 dark:border-white/20 shrink-0 shadow-sm"
                  style={{ backgroundColor: currentColor }}
                />
                <label className="flex-1 flex items-center gap-1.5 zorvia-input h-9 rounded-xl px-2.5 text-xs font-mono">
                  <span className="text-[10px] font-sans font-bold text-[var(--text-muted)]">
                    {t.editor.canvas.hexLabel}
                  </span>
                  <input
                    type="text"
                    value={hexInput}
                    onChange={(e) => handleHexChange(e.target.value)}
                    className="flex-1 bg-transparent outline-none text-[var(--text-primary)] font-bold uppercase min-w-0"
                    maxLength={7}
                    dir="ltr"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-1.5" dir="ltr">
                {(["r", "g", "b"] as const).map((ch) => (
                  <label
                    key={ch}
                    className="zorvia-input h-8 rounded-xl px-2 flex items-center gap-1 text-[11px] font-mono"
                  >
                    <span className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                      {ch}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={255}
                      value={rgbInput[ch]}
                      onChange={(e) => handleRgbChange(ch, e.target.value)}
                      className="w-full bg-transparent outline-none text-[var(--text-primary)] font-bold text-center"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "palettes" && (
          <div className="space-y-3">
            {/* Favorites */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
                  {t.editor.canvas.favoritesTitle}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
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
                        className="opacity-0 group-hover:opacity-100 absolute -top-1.5 -end-1.5 w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center cursor-pointer"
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
                            className="opacity-0 group-hover:opacity-100 absolute -top-1.5 -end-1.5 w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center cursor-pointer"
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

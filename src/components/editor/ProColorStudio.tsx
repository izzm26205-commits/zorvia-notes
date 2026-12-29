"use client";

import React, { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Heart, Pipette, Plus, X } from "lucide-react";
import {
  hexToHsl,
  hexToHsv,
  hexToRgb,
  hslToHex,
  hsvToHex,
  normalizeHex,
  rgbToHex,
  type HslColor,
  type HsvColor,
} from "@/lib/brushes/colorUtils";
import { toggleFavoriteColor } from "@/lib/db/canvasService";
import { getZorviaDb } from "@/lib/db/zorviaDb";
import { useTranslation } from "@/hooks/useTranslation";

interface EyeDropperResult {
  sRGBHex: string;
}

interface ProColorStudioProps {
  color: string;
  onChange: (hex: string) => void;
  compact?: boolean;
  showFavorites?: boolean;
  onNotify?: (msg: string) => void;
  testId?: string;
}

export function ProColorStudio({
  color,
  onChange,
  compact = false,
  showFavorites = true,
  onNotify,
  testId = "pro-color-studio",
}: ProColorStudioProps) {
  const { t } = useTranslation();
  const currentHex = (normalizeHex(color) ?? "#7C3AED").toUpperCase();

  // Keep HSV/HSL overrides pinned to the current hex so Hue/Saturation don't jump at black/white/gray
  const [hsvOverride, setHsvOverride] = useState<{
    source: string;
    hsv: HsvColor;
  } | null>(null);
  const [hslOverride, setHslOverride] = useState<{
    source: string;
    hsl: HslColor;
  } | null>(null);
  const [hexDraft, setHexDraft] = useState<string | null>(null);

  const svBoxRef = useRef<HTMLDivElement>(null);
  const draggingSvRef = useRef(false);

  const favoritesData = useLiveQuery(async () => {
    if (!showFavorites) return [];
    const db = getZorviaDb();
    return db.favoriteColors.orderBy("createdAt").reverse().toArray();
  }, [showFavorites]);

  const favorites = favoritesData ?? [];
  const isFavorited = favorites.some(
    (f) => f.hex.toUpperCase() === currentHex
  );

  const hsv =
    hsvOverride && hsvOverride.source === currentHex
      ? hsvOverride.hsv
      : hexToHsv(currentHex);
  const hsl =
    hslOverride && hslOverride.source === currentHex
      ? hslOverride.hsl
      : hexToHsl(currentHex);
  const rgb = hexToRgb(currentHex);
  const hexInput = hexDraft ?? currentHex;

  const applyHsv = (next: HsvColor) => {
    const hex = hsvToHex(next);
    setHsvOverride({ source: hex, hsv: next });
    setHslOverride(null);
    setHexDraft(null);
    onChange(hex);
  };

  const applyHsl = (next: HslColor) => {
    const hex = hslToHex(next);
    setHslOverride({ source: hex, hsl: next });
    setHsvOverride({ source: hex, hsv: { ...hexToHsv(hex), h: next.h } });
    setHexDraft(null);
    onChange(hex);
  };

  const applyRgb = (channel: "r" | "g" | "b", raw: string) => {
    const parsed = parseInt(raw || "0", 10);
    const val = Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(255, parsed));
    const hex = rgbToHex({ ...rgb, [channel]: val });
    setHsvOverride(null);
    setHslOverride(null);
    setHexDraft(null);
    onChange(hex);
  };

  const handleHexChange = (val: string) => {
    const norm = normalizeHex(val);
    if (norm) {
      setHexDraft(null);
      setHsvOverride(null);
      setHslOverride(null);
      onChange(norm);
    } else {
      setHexDraft(val);
    }
  };

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const rect = svBoxRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    applyHsv({ h: hsv.h, s, v });
  };

  const handleEyeDropper = async () => {
    const win = window as unknown as {
      EyeDropper?: new () => { open: () => Promise<EyeDropperResult> };
    };
    if (!win.EyeDropper) {
      onNotify?.(t.editor.canvas.eyedropperUnsupported);
      return;
    }
    try {
      const dropper = new win.EyeDropper();
      const result = await dropper.open();
      const norm = normalizeHex(result.sRGBHex);
      if (norm) {
        setHexDraft(null);
        setHsvOverride(null);
        setHslOverride(null);
        onChange(norm);
      }
    } catch {
      // User cancelled eyedropper
    }
  };

  const handleToggleFavorite = async () => {
    const added = await toggleFavoriteColor(currentHex);
    if (added) onNotify?.(t.editor.canvas.colorAdded);
  };

  const hueColor = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const rTrack = `linear-gradient(to right, rgb(0,${rgb.g},${rgb.b}), rgb(255,${rgb.g},${rgb.b}))`;
  const gTrack = `linear-gradient(to right, rgb(${rgb.r},0,${rgb.b}), rgb(${rgb.r},255,${rgb.b}))`;
  const bTrack = `linear-gradient(to right, rgb(${rgb.r},${rgb.g},0), rgb(${rgb.r},${rgb.g},255))`;
  const hTrack =
    "linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)";
  const sTrack = `linear-gradient(to right, hsl(${hsl.h}, 0%, ${hsl.l}%), hsl(${hsl.h}, 100%, ${hsl.l}%))`;
  const lTrack = `linear-gradient(to right, #000000, hsl(${hsl.h}, ${hsl.s}%, 50%), #ffffff)`;

  return (
    <div data-testid={testId} className={compact ? "space-y-2.5" : "space-y-3"}>
      {/* Interactive 2D Saturation / Brightness Gradient Square */}
      <div
        ref={svBoxRef}
        data-testid={`${testId}-sv-box`}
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
        className={`relative w-full ${
          compact ? "h-32" : "h-40"
        } rounded-2xl overflow-hidden cursor-crosshair select-none border border-[var(--border-subtle)] shadow-inner`}
        style={{
          backgroundColor: hueColor,
          backgroundImage:
            "linear-gradient(to top, #000000, rgba(0,0,0,0)), linear-gradient(to right, #ffffff, rgba(255,255,255,0))",
          touchAction: "none",
        }}
      >
        <span
          aria-hidden="true"
          className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.75)] pointer-events-none"
          style={{
            left: `${hsv.s * 100}%`,
            top: `${(1 - hsv.v) * 100}%`,
            backgroundColor: currentHex,
          }}
        />
      </div>

      {/* Full-Spectrum Hue Slider */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-bold text-[var(--text-secondary)]">
            {t.editor.canvas.hueLabel}
          </span>
          <span className="font-mono font-bold text-[var(--text-muted)]">
            {Math.round(hsv.h)}°
          </span>
        </div>
        <input
          type="range"
          data-testid={`${testId}-hue-slider`}
          min={0}
          max={360}
          step={1}
          value={Math.round(hsv.h)}
          onChange={(e) =>
            applyHsv({ h: parseFloat(e.target.value), s: hsv.s, v: hsv.v })
          }
          aria-label={t.editor.canvas.hueLabel}
          className="zorvia-color-slider"
          style={{ background: hTrack }}
        />
      </div>

      {/* Live Preview Swatch + HEX Input + Eyedropper + Save Favorite */}
      <div className="flex items-center gap-1.5" dir="ltr">
        <span
          className="w-8 h-8 rounded-xl border border-black/15 dark:border-white/25 shrink-0 shadow-sm"
          style={{ backgroundColor: currentHex }}
        />
        <label className="flex-1 flex items-center gap-1.5 zorvia-input h-8 rounded-xl px-2.5 text-xs font-mono min-w-0">
          <span className="text-[9.5px] font-sans font-bold text-[var(--text-muted)] shrink-0">
            {t.editor.canvas.hexLabel}
          </span>
          <input
            type="text"
            data-testid={`${testId}-hex-input`}
            value={hexInput}
            onChange={(e) => handleHexChange(e.target.value)}
            className="flex-1 bg-transparent outline-none text-[var(--text-primary)] font-bold uppercase min-w-0"
            maxLength={7}
            spellCheck={false}
            dir="ltr"
          />
        </label>
        <button
          type="button"
          data-testid={`${testId}-eyedropper-btn`}
          onClick={handleEyeDropper}
          title={t.editor.canvas.eyedropper}
          aria-label={t.editor.canvas.eyedropper}
          className="w-8 h-8 rounded-xl border bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-violet-500 hover:border-violet-400/50 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
        >
          <Pipette className="w-3.5 h-3.5" />
        </button>
        {showFavorites && (
          <button
            type="button"
            data-testid={`${testId}-save-fav-btn`}
            onClick={handleToggleFavorite}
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
            className={`w-8 h-8 rounded-xl border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
              isFavorited
                ? "bg-rose-500/20 border-rose-400/55 text-rose-500"
                : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500"
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 ${isFavorited ? "fill-rose-500" : ""}`}
            />
          </button>
        )}
      </div>

      {/* Fine R/G/B Sliders */}
      <div
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/70 p-2.5 space-y-1.5"
        dir="ltr"
      >
        <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
          {t.editor.canvas.rgbLabel}
        </div>
        {(
          [
            { ch: "r" as const, label: "R", val: rgb.r, track: rTrack },
            { ch: "g" as const, label: "G", val: rgb.g, track: gTrack },
            { ch: "b" as const, label: "B", val: rgb.b, track: bTrack },
          ]
        ).map((item) => (
          <div key={item.ch} className="flex items-center gap-2">
            <span className="w-3 text-[10px] font-mono font-bold text-[var(--text-secondary)]">
              {item.label}
            </span>
            <input
              type="range"
              data-testid={`${testId}-rgb-${item.ch}`}
              aria-label={`RGB ${item.label}`}
              min={0}
              max={255}
              step={1}
              value={item.val}
              onChange={(e) => applyRgb(item.ch, e.target.value)}
              className="zorvia-color-slider flex-1 min-w-0"
              style={{ background: item.track }}
            />
            <input
              type="number"
              aria-label={`RGB ${item.label} value`}
              min={0}
              max={255}
              value={item.val}
              onChange={(e) => applyRgb(item.ch, e.target.value)}
              className="w-10 h-6 rounded-md bg-[var(--bg-canvas-secondary)] border border-[var(--border-subtle)] text-[10px] font-mono font-bold text-center text-[var(--text-primary)] outline-none shrink-0"
            />
          </div>
        ))}
      </div>

      {/* Fine H/S/L Sliders */}
      <div
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/70 p-2.5 space-y-1.5"
        dir="ltr"
      >
        <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
          {t.editor.canvas.hslLabel}
        </div>
        {(
          [
            {
              ch: "h" as const,
              label: "H",
              max: 360,
              val: hsl.h,
              track: hTrack,
              suffix: "°",
            },
            {
              ch: "s" as const,
              label: "S",
              max: 100,
              val: hsl.s,
              track: sTrack,
              suffix: "%",
            },
            {
              ch: "l" as const,
              label: "L",
              max: 100,
              val: hsl.l,
              track: lTrack,
              suffix: "%",
            },
          ]
        ).map((item) => (
          <div key={item.ch} className="flex items-center gap-2">
            <span className="w-3 text-[10px] font-mono font-bold text-[var(--text-secondary)]">
              {item.label}
            </span>
            <input
              type="range"
              data-testid={`${testId}-hsl-${item.ch}`}
              aria-label={`HSL ${item.label}`}
              min={0}
              max={item.max}
              step={1}
              value={item.val}
              onChange={(e) => {
                const n = Math.max(
                  0,
                  Math.min(item.max, parseInt(e.target.value || "0", 10) || 0)
                );
                applyHsl({ ...hsl, [item.ch]: n });
              }}
              className="zorvia-color-slider flex-1 min-w-0"
              style={{ background: item.track }}
            />
            <span className="w-10 h-6 rounded-md bg-[var(--bg-canvas-secondary)] border border-[var(--border-subtle)] text-[10px] font-mono font-bold flex items-center justify-center text-[var(--text-primary)] shrink-0">
              {item.val}
              {item.suffix}
            </span>
          </div>
        ))}
      </div>

      {/* Unlimited Locally Persisted Custom Favorite Swatches */}
      {showFavorites && (
        <div className="pt-1 border-t border-[var(--border-subtle)] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold text-[var(--text-secondary)] flex items-center gap-1">
              <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
              {t.editor.canvas.favoritesTitle}
              <span className="font-mono text-[var(--text-muted)]">
                ({favorites.length})
              </span>
            </span>
            <button
              type="button"
              onClick={handleToggleFavorite}
              className="h-5 px-2 rounded-full bg-violet-500/15 hover:bg-violet-500/25 text-violet-600 dark:text-violet-300 text-[9.5px] font-bold flex items-center gap-0.5 cursor-pointer"
            >
              <Plus className="w-2.5 h-2.5" />
              {isFavorited
                ? t.editor.canvas.removeFavorite
                : t.editor.canvas.saveFavorite}
            </button>
          </div>
          {favorites.length === 0 ? (
            <p className="text-[10px] text-[var(--text-muted)]">
              {t.editor.canvas.noFavoritesYet}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto py-0.5">
              {favorites.map((fav) => {
                const active = fav.hex.toUpperCase() === currentHex;
                return (
                  <div key={fav.hex} className="group relative">
                    <button
                      type="button"
                      title={fav.hex}
                      onClick={() => {
                        setHexDraft(null);
                        setHsvOverride(null);
                        setHslOverride(null);
                        onChange(fav.hex);
                      }}
                      className={`w-6 h-6 rounded-lg border cursor-pointer transition-transform hover:scale-110 ${
                        active
                          ? "border-violet-500 ring-2 ring-violet-500/50 scale-105"
                          : "border-black/15 dark:border-white/25"
                      }`}
                      style={{ backgroundColor: fav.hex }}
                    />
                    <button
                      type="button"
                      onClick={() => toggleFavoriteColor(fav.hex)}
                      aria-label={t.editor.canvas.removeFavorite}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1.5 -end-1.5 w-3.5 h-3.5 rounded-full bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-2 h-2" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

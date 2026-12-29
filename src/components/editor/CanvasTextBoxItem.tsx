"use client";

import React, { useEffect, useRef, useState } from "react";
import { GripHorizontal, Minus, Plus, Trash2 } from "lucide-react";
import type { PageTextBoxRecord } from "@/lib/db/zorviaDb";
import { useTranslation } from "@/hooks/useTranslation";

interface CanvasTextBoxItemProps {
  box: PageTextBoxRecord;
  isSelected: boolean;
  isDarkPaper: boolean;
  zoom: number;
  interactive?: boolean;
  onSelect: (id: string) => void;
  onChange: (
    id: string,
    patch: Partial<Pick<PageTextBoxRecord, "text" | "x" | "y" | "width" | "fontSize" | "color">>
  ) => void;
  onDelete: (id: string) => void;
}

const TEXT_COLOR_SWATCHES = [
  "#0F172A",
  "#FFFFFF",
  "#7C3AED",
  "#2563EB",
  "#DC2626",
  "#16A34A",
  "#D97706",
];

export function CanvasTextBoxItem({
  box,
  isSelected,
  isDarkPaper,
  zoom,
  interactive = true,
  onSelect,
  onChange,
  onDelete,
}: CanvasTextBoxItemProps) {
  const { t } = useTranslation();
  const [livePos, setLivePos] = useState<{ x: number; y: number } | null>(null);
  const [textDraft, setTextDraft] = useState(box.text);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync external updates without fighting active typing
  useEffect(() => {
    setTextDraft(box.text);
  }, [box.id, box.text]);

  // Auto-focus newly created / selected text boxes
  useEffect(() => {
    if (isSelected && textareaRef.current) {
      textareaRef.current.focus({ preventScroll: true });
    }
  }, [isSelected]);

  // Auto-grow textarea height smoothly to fit all text
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(36, el.scrollHeight)}px`;
  }, [textDraft, box.fontSize, box.width]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const x = livePos?.x ?? box.x;
  const y = livePos?.y ?? box.y;

  const handleTextInput = (val: string) => {
    setTextDraft(val);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      onChange(box.id, { text: val });
    }, 180);
  };

  const handleBlur = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (textDraft !== box.text) {
      onChange(box.id, { text: textDraft });
    }
  };

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button,input")) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onSelect(box.id);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: x,
      originY: y,
    };
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const safeZoom = Math.max(0.15, zoom);
    const dx = (e.clientX - drag.startClientX) / safeZoom;
    const dy = (e.clientY - drag.startClientY) / safeZoom;
    setLivePos({
      x: Math.round(drag.originX + dx),
      y: Math.round(drag.originY + dy),
    });
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragRef.current = null;
    if (livePos) {
      onChange(box.id, { x: livePos.x, y: livePos.y });
      setLivePos(null);
    }
  };

  const adjustFontSize = (delta: number) => {
    const next = Math.max(12, Math.min(72, box.fontSize + delta));
    onChange(box.id, { fontSize: next });
  };

  return (
    <div
      data-testid={`canvas-textbox-${box.id}`}
      data-canvas-textbox="true"
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect(box.id);
      }}
      onClick={(e) => e.stopPropagation()}
      className={`absolute pointer-events-auto rounded-xl transition-shadow ${
        isSelected
          ? "ring-2 ring-violet-500/80 bg-violet-500/[0.04] shadow-lg"
          : "hover:ring-1 hover:ring-violet-400/50"
      }`}
      style={{
        left: `${x}px`,
        top: `${y}px`,
        width: `${Math.max(140, box.width)}px`,
        zIndex: isSelected ? 28 : 22,
      }}
    >
      {/* Floating Formatting & Drag Bar (visible when selected) */}
      {isSelected && (
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          data-testid="textbox-toolbar"
          className={`absolute -top-9 left-0 flex items-center gap-1 px-2 h-8 rounded-full border shadow-xl cursor-grab active:cursor-grabbing whitespace-nowrap select-none touch-none ${
            isDarkPaper
              ? "bg-slate-900/95 border-violet-400/45 text-slate-100"
              : "bg-white/95 border-violet-400/45 text-slate-900"
          }`}
        >
          <GripHorizontal className="w-3.5 h-3.5 opacity-60 shrink-0" />

          {/* Font Size Controls */}
          <button
            type="button"
            onClick={() => adjustFontSize(-2)}
            aria-label="Decrease font size"
            className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-violet-500/20 cursor-pointer"
          >
            <Minus className="w-3 h-3" />
          </button>
          <span className="text-[10px] font-mono font-bold w-7 text-center">
            {box.fontSize}
          </span>
          <button
            type="button"
            onClick={() => adjustFontSize(2)}
            aria-label="Increase font size"
            className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-violet-500/20 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>

          <span className="w-px h-3.5 bg-current opacity-20 mx-0.5" />

          {/* Quick Color Swatches + Custom Color Picker */}
          <div className="flex items-center gap-1">
            {TEXT_COLOR_SWATCHES.map((hex) => {
              const active = box.color.toUpperCase() === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  onClick={() => onChange(box.id, { color: hex })}
                  className={`w-3.5 h-3.5 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                    active
                      ? "ring-2 ring-violet-500 border-white scale-110"
                      : "border-black/25 dark:border-white/30"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <label
              title="Custom text color"
              className="w-3.5 h-3.5 rounded-full border border-white/70 cursor-pointer relative overflow-hidden shrink-0"
              style={{
                background:
                  "conic-gradient(#f43f5e, #f59e0b, #eab308, #22c55e, #06b6d4, #6366f1, #a855f7, #f43f5e)",
              }}
            >
              <input
                type="color"
                value={box.color.length === 7 ? box.color : "#0F172A"}
                onChange={(e) =>
                  onChange(box.id, { color: e.target.value.toUpperCase() })
                }
                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
              />
            </label>
          </div>

          <span className="w-px h-3.5 bg-current opacity-20 mx-0.5" />

          {/* Delete Box */}
          <button
            type="button"
            data-testid="textbox-delete-btn"
            onClick={() => onDelete(box.id)}
            aria-label="Delete text box"
            className="w-5 h-5 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-500 hover:text-white cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Editable Auto-Sizing Textarea */}
      <textarea
        ref={textareaRef}
        data-testid={`canvas-textbox-input-${box.id}`}
        value={textDraft}
        onChange={(e) => handleTextInput(e.target.value)}
        onFocus={() => onSelect(box.id)}
        onBlur={handleBlur}
        placeholder={t.editor.canvas.textBoxPlaceholder}
        rows={1}
        dir="auto"
        className="w-full min-h-[36px] px-2.5 py-1.5 bg-transparent border-none outline-none resize-none leading-snug font-semibold placeholder:opacity-40"
        style={{
          fontSize: `${box.fontSize}px`,
          color: box.color,
        }}
      />
    </div>
  );
}

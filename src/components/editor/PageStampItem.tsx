"use client";

import React, { useRef, useState } from "react";
import { Calculator, GripHorizontal, X } from "lucide-react";
import type { PageStampRecord } from "@/lib/db/zorviaDb";

interface PageStampItemProps {
  stamp: PageStampRecord;
  logicalWidth: number;
  logicalHeight: number;
  isDarkPaper: boolean;
  onMove: (id: string, x: number, y: number) => void;
  onDelete: (id: string) => void;
}

export function PageStampItem({
  stamp,
  logicalWidth,
  logicalHeight,
  isDarkPaper,
  onMove,
  onDelete,
}: PageStampItemProps) {
  const [livePos, setLivePos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    parentW: number;
    parentH: number;
  } | null>(null);

  const x = livePos?.x ?? stamp.x;
  const y = livePos?.y ?? stamp.y;

  const leftPct = (x / logicalWidth) * 100;
  const topPct = (y / logicalHeight) * 100;
  const widthPct = (stamp.width / logicalWidth) * 100;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.stopPropagation();
    const parent = e.currentTarget.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: x,
      originY: y,
      parentW: Math.max(1, rect.width),
      parentH: Math.max(1, rect.height),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = ((e.clientX - drag.startClientX) / drag.parentW) * logicalWidth;
    const dy = ((e.clientY - drag.startClientY) / drag.parentH) * logicalHeight;
    setLivePos({
      x: Math.max(0, Math.min(logicalWidth - stamp.width, Math.round(drag.originX + dx))),
      y: Math.max(0, Math.min(logicalHeight - 60, Math.round(drag.originY + dy))),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragRef.current = null;
    if (livePos) {
      onMove(stamp.id, livePos.x, livePos.y);
      setLivePos(null);
    }
  };

  return (
    <div
      data-testid={`page-stamp-${stamp.id}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{
        left: `${leftPct}%`,
        top: `${topPct}%`,
        width: `${Math.min(92, Math.max(18, widthPct))}%`,
      }}
      className={`group absolute z-[18] rounded-xl border shadow-lg cursor-grab active:cursor-grabbing select-none touch-none overflow-hidden transition-shadow hover:shadow-xl ${
        isDarkPaper
          ? "bg-slate-900/90 border-sky-400/45 text-slate-100"
          : "bg-white/95 border-violet-400/45 text-slate-900"
      }`}
    >
      {/* Compact Header */}
      <div
        className={`px-2 py-1 flex items-center justify-between gap-1 text-[9.5px] font-bold border-b ${
          isDarkPaper
            ? "bg-sky-500/15 border-white/10 text-sky-200"
            : "bg-violet-500/10 border-slate-200 text-violet-700"
        }`}
      >
        <span className="flex items-center gap-1 min-w-0 truncate">
          <GripHorizontal className="w-3 h-3 opacity-60 shrink-0" />
          <Calculator className="w-3 h-3 shrink-0" />
          <span className="truncate">{stamp.title}</span>
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(stamp.id);
          }}
          aria-label="Remove stamp"
          className="w-4 h-4 rounded-full flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-rose-500 hover:text-white cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {stamp.imageDataUrl ? (
        <div className="p-1.5 space-y-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={stamp.imageDataUrl}
            alt={stamp.title}
            draggable={false}
            className="w-full h-auto rounded-lg block"
          />
          {stamp.expression && (
            <div dir="ltr" className="text-[9.5px] font-mono opacity-80 truncate px-1">
              {stamp.expression}
            </div>
          )}
        </div>
      ) : (
        <div className="px-2.5 py-2 space-y-0.5 font-mono" dir="ltr">
          {stamp.expression && (
            <div className="text-[10.5px] opacity-75 break-all">{stamp.expression}</div>
          )}
          <div className="text-sm font-extrabold break-all">= {stamp.resultText}</div>
        </div>
      )}
    </div>
  );
}

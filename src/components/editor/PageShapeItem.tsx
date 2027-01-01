"use client";

import React, { useRef, useState } from "react";
import {
  Copy,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import type { PageShapeRecord } from "@/lib/db/zorviaDb";
import {
  getShapeDefinition,
  renderShapeSvgElements,
  type ShapeKind,
} from "@/lib/shapes/shapeCatalog";

const QUICK_SHAPE_COLORS = [
  "#0F172A",
  "#2563EB",
  "#EF4444",
  "#10B981",
  "#F59E0B",
  "#7C3AED",
  "#EC4899",
];

interface PageShapeItemProps {
  shape: PageShapeRecord;
  zoom: number;
  interactive: boolean;
  isSelected: boolean;
  eraserActive: boolean;
  locale: "ar" | "en";
  onSelect: (id: string) => void;
  onUpdate: (
    id: string,
    patch: Partial<Omit<PageShapeRecord, "id" | "createdAt">>
  ) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

export function PageShapeItem({
  shape,
  zoom,
  interactive,
  isSelected,
  eraserActive,
  locale,
  onSelect,
  onUpdate,
  onDuplicate,
  onDelete,
}: PageShapeItemProps) {
  const isAr = locale === "ar";
  const safeZoom = Math.max(0.1, zoom || 1);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [livePos, setLivePos] = useState<{ x: number; y: number } | null>(null);
  const [liveSize, setLiveSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [liveRot, setLiveRot] = useState<number | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const resizeRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const rotateRef = useRef<{
    pointerId: number;
    centerX: number;
    centerY: number;
    startAngle: number;
    origRot: number;
  } | null>(null);

  const livePosRef = useRef<{ x: number; y: number } | null>(null);
  const liveSizeRef = useRef<{ width: number; height: number } | null>(null);
  const liveRotRef = useRef<number | null>(null);

  const x = livePos?.x ?? shape.x;
  const y = livePos?.y ?? shape.y;
  const width = liveSize?.width ?? shape.width;
  const height = liveSize?.height ?? shape.height;
  const rotation = liveRot ?? shape.rotation ?? 0;

  const def = getShapeDefinition(shape.kind as ShapeKind);

  // Eraser hit handling — click OR drag-over erases immediately
  const handleEraserPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!eraserActive) return;
    e.preventDefault();
    e.stopPropagation();
    onDelete(shape.id);
  };

  const handleEraserPointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!eraserActive) return;
    if (e.buttons > 0 || e.pointerType === "touch") {
      e.preventDefault();
      e.stopPropagation();
      onDelete(shape.id);
    }
  };

  // Drag / Move
  const handleMoveDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (eraserActive) {
      handleEraserPointerDown(e);
      return;
    }
    if (!interactive) return;
    if ((e.target as HTMLElement).closest("[data-shape-control='true']")) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    onSelect(shape.id);

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }

    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: x,
      origY: y,
      moved: false,
    };
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const dx = (e.clientX - d.startClientX) / safeZoom;
    const dy = (e.clientY - d.startClientY) / safeZoom;
    if (!d.moved && Math.hypot(dx, dy) < 2) return;
    d.moved = true;
    const next = { x: Math.round(d.origX + dx), y: Math.round(d.origY + dy) };
    livePosRef.current = next;
    setLivePos(next);
  };

  const handleMoveUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
    const finalPos = livePosRef.current;
    dragRef.current = null;
    livePosRef.current = null;
    setLivePos(null);
    if (d.moved && finalPos) {
      onUpdate(shape.id, { x: finalPos.x, y: finalPos.y });
    }
  };

  // Resize (bottom-right handle)
  const handleResizeDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
    resizeRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origW: width,
      origH: height,
    };
  };

  const handleResizeMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rs = resizeRef.current;
    if (!rs || rs.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const dx = (e.clientX - rs.startClientX) / safeZoom;
    const dy = (e.clientY - rs.startClientY) / safeZoom;
    const next = {
      width: Math.max(28, Math.round(rs.origW + dx)),
      height: Math.max(28, Math.round(rs.origH + dy)),
    };
    liveSizeRef.current = next;
    setLiveSize(next);
  };

  const handleResizeUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rs = resizeRef.current;
    if (!rs || rs.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
    const finalSize = liveSizeRef.current;
    resizeRef.current = null;
    liveSizeRef.current = null;
    setLiveSize(null);
    if (finalSize) {
      onUpdate(shape.id, { width: finalSize.width, height: finalSize.height });
    }
  };

  // Rotate (top-center handle)
  const handleRotateDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const startAngle =
      (Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180) / Math.PI;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
    rotateRef.current = {
      pointerId: e.pointerId,
      centerX,
      centerY,
      startAngle,
      origRot: rotation,
    };
  };

  const handleRotateMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rt = rotateRef.current;
    if (!rt || rt.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const angle =
      (Math.atan2(e.clientY - rt.centerY, e.clientX - rt.centerX) * 180) /
      Math.PI;
    let nextRot = Math.round(rt.origRot + (angle - rt.startAngle));
    if (e.shiftKey) {
      nextRot = Math.round(nextRot / 15) * 15;
    }
    liveRotRef.current = nextRot;
    setLiveRot(nextRot);
  };

  const handleRotateUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rt = rotateRef.current;
    if (!rt || rt.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
    const finalRot = liveRotRef.current;
    rotateRef.current = null;
    liveRotRef.current = null;
    setLiveRot(null);
    if (finalRot !== null) {
      onUpdate(shape.id, { rotation: ((finalRot % 360) + 360) % 360 });
    }
  };

  const canInteract = interactive || isSelected || eraserActive;

  return (
    <div
      ref={rootRef}
      data-testid={`page-shape-${shape.id}`}
      onPointerDown={handleMoveDown}
      onPointerEnter={handleEraserPointerEnter}
      onPointerMove={handleMove}
      onPointerUp={handleMoveUp}
      onPointerCancel={handleMoveUp}
      style={{
        left: x,
        top: y,
        width,
        height,
        transform: `rotate(${rotation}deg)`,
        transformOrigin: "center center",
        opacity: shape.opacity ?? 1,
        touchAction: canInteract ? "none" : "auto",
      }}
      className={`absolute select-none group ${
        canInteract ? "pointer-events-auto" : "pointer-events-none"
      } ${
        eraserActive
          ? "cursor-cell hover:opacity-50 transition-opacity"
          : isSelected
            ? "cursor-move z-[28]"
            : interactive
              ? "cursor-grab active:cursor-grabbing z-[22]"
              : "z-[18]"
      }`}
    >
      {/* Pure SVG shape */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible pointer-events-none"
      >
        {renderShapeSvgElements(shape.kind as ShapeKind, {
          stroke: shape.color,
          strokeWidth: shape.strokeWidth || 2.5,
          filled: shape.filled && def.supportsFill,
          fillOpacity: 0.22,
        })}
      </svg>

      {/* Selection frame & handles */}
      {isSelected && !eraserActive && (
        <>
          <div className="absolute -inset-1 rounded-lg border-2 border-dashed border-violet-500/80 pointer-events-none" />

          {/* Top-center Rotation Handle */}
          <div
            data-shape-control="true"
            className="absolute left-1/2 -translate-x-1/2 -top-8 flex flex-col items-center pointer-events-auto"
          >
            <button
              type="button"
              data-shape-control="true"
              title={isAr ? "تدوير الشكل" : "Rotate shape"}
              aria-label={isAr ? "تدوير الشكل" : "Rotate shape"}
              onPointerDown={handleRotateDown}
              onPointerMove={handleRotateMove}
              onPointerUp={handleRotateUp}
              onPointerCancel={handleRotateUp}
              className="w-5 h-5 rounded-full bg-violet-600 text-white border border-white shadow-md flex items-center justify-center cursor-grab active:cursor-grabbing"
            >
              <RotateCw className="w-3 h-3" />
            </button>
            <div className="w-px h-2.5 bg-violet-500/80" />
          </div>

          {/* Bottom-right Resize Handle */}
          <button
            type="button"
            data-shape-control="true"
            data-testid={`page-shape-resize-${shape.id}`}
            title={isAr ? "تغيير الحجم" : "Resize shape"}
            aria-label={isAr ? "تغيير الحجم" : "Resize shape"}
            onPointerDown={handleResizeDown}
            onPointerMove={handleResizeMove}
            onPointerUp={handleResizeUp}
            onPointerCancel={handleResizeUp}
            className="absolute -right-2 -bottom-2 w-4.5 h-4.5 rounded-full bg-violet-600 border-2 border-white shadow-md cursor-nwse-resize pointer-events-auto"
          />

          {/* Floating Edit Toolbar (counter-rotated so controls stay upright) */}
          <div
            data-shape-control="true"
            style={{
              transform: `translate(-50%, 0) rotate(${-rotation}deg)`,
              transformOrigin: "center top",
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute left-1/2 -bottom-12 z-[60] flex items-center gap-1 px-2 py-1 rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-xl whitespace-nowrap pointer-events-auto"
          >
            {/* Color swatches */}
            <div className="flex items-center gap-0.5 pe-1 border-e border-[var(--border-subtle)]">
              {QUICK_SHAPE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  data-shape-control="true"
                  title={hex}
                  onClick={() => onUpdate(shape.id, { color: hex })}
                  className={`w-3.5 h-3.5 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                    shape.color.toUpperCase() === hex
                      ? "border-white ring-2 ring-violet-500 scale-110"
                      : "border-black/20 dark:border-white/25"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                data-shape-control="true"
                value={shape.color}
                onChange={(e) =>
                  onUpdate(shape.id, { color: e.target.value.toUpperCase() })
                }
                title={isAr ? "لون مخصص" : "Custom color"}
                className="w-4 h-4 rounded-full cursor-pointer border-0 bg-transparent p-0"
              />
            </div>

            {/* Stroke width */}
            <div className="flex items-center gap-0.5 px-1 border-e border-[var(--border-subtle)]">
              <button
                type="button"
                data-shape-control="true"
                onClick={() =>
                  onUpdate(shape.id, {
                    strokeWidth: Math.max(1, (shape.strokeWidth || 2.5) - 0.5),
                  })
                }
                className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-violet-500/15 text-[var(--text-primary)] cursor-pointer"
                title={isAr ? "تقليل السمك" : "Thinner"}
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="text-[10px] font-mono font-bold text-[var(--text-primary)] min-w-[20px] text-center">
                {(shape.strokeWidth || 2.5).toFixed(1)}
              </span>
              <button
                type="button"
                data-shape-control="true"
                onClick={() =>
                  onUpdate(shape.id, {
                    strokeWidth: Math.min(12, (shape.strokeWidth || 2.5) + 0.5),
                  })
                }
                className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-violet-500/15 text-[var(--text-primary)] cursor-pointer"
                title={isAr ? "زيادة السمك" : "Thicker"}
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {/* Fill toggle */}
            {def.supportsFill && (
              <button
                type="button"
                data-shape-control="true"
                onClick={() => onUpdate(shape.id, { filled: !shape.filled })}
                className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                  shape.filled
                    ? "bg-violet-600 text-white"
                    : "bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {shape.filled
                  ? isAr
                    ? "معبأ"
                    : "Fill"
                  : isAr
                    ? "مفرغ"
                    : "Line"}
              </button>
            )}

            {/* Quick Rotate 45° */}
            <button
              type="button"
              data-shape-control="true"
              onClick={() =>
                onUpdate(shape.id, {
                  rotation: ((rotation - 45) % 360 + 360) % 360,
                })
              }
              title={isAr ? "تدوير -45°" : "Rotate -45°"}
              className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-violet-500/15 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <button
              type="button"
              data-shape-control="true"
              onClick={() =>
                onUpdate(shape.id, { rotation: (rotation + 45) % 360 })
              }
              title={isAr ? "تدوير +45°" : "Rotate +45°"}
              className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-violet-500/15 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCw className="w-3 h-3" />
            </button>

            {/* Duplicate */}
            <button
              type="button"
              data-shape-control="true"
              onClick={() => onDuplicate(shape.id)}
              title={isAr ? "تكرار" : "Duplicate"}
              className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-violet-500/15 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Copy className="w-3 h-3" />
            </button>

            {/* Delete */}
            <button
              type="button"
              data-shape-control="true"
              onClick={() => onDelete(shape.id)}
              title={isAr ? "حذف الشكل" : "Delete shape"}
              className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-rose-500/20 text-rose-500 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

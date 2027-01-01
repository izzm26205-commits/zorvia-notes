"use client";

import React, { useRef, useState } from "react";
import type { BrushDefinition } from "@/lib/brushes/penCatalog";
import { mmToLogicalPx } from "@/lib/brushes/penCatalog";
import type {
  StrokeCoordSpace,
  StrokePoint,
  StrokeRecord,
} from "@/lib/db/zorviaDb";

interface StraightLineDrawingOverlayProps {
  active: boolean;
  pageId: string;
  notebookId: string;
  panX: number;
  panY: number;
  zoom: number;
  activeBrush: BrushDefinition;
  activeColor: string;
  brushWidthMm: number;
  brushOpacity: number;
  brushStabilization?: number;
  brushPressureCurve?: "linear" | "soft" | "firm" | "flat";
  brushPressureSensitivity?: number;
  brushNibAngleDeg?: number;
  brushGrainStrength?: number;
  brushGlowBlur?: number;
  angleSnap?: boolean;
  canvasLocked?: boolean;
  spacePressed?: boolean;
  resolveStrokeCoordSpace?: (firstPoint: StrokePoint) => StrokeCoordSpace;
  workspacePageNumber?: number;
  onStrokeStart?: () => void;
  onStrokeComplete: (pageId: string, stroke: StrokeRecord) => void;
}

interface PreviewLine {
  pointerId: number;
  startScreenX: number;
  startScreenY: number;
  endScreenX: number;
  endScreenY: number;
  pressure: number;
}

function snapScreenPoint(
  sx: number,
  sy: number,
  ex: number,
  ey: number
): { x: number; y: number } {
  const dx = ex - sx;
  const dy = ey - sy;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: ex, y: ey };
  const angle = Math.atan2(dy, dx);
  const snapStep = Math.PI / 4; // 45° increments (0, 45, 90, 135, ...)
  const snappedAngle = Math.round(angle / snapStep) * snapStep;
  return {
    x: sx + Math.cos(snappedAngle) * dist,
    y: sy + Math.sin(snappedAngle) * dist,
  };
}

/**
 * Overlay that lets the user freely drag perfectly straight lines on the canvas.
 * Commits real `StrokeRecord` entries so color, width, opacity, undo/redo, PDF export,
 * and eraser all work identically to normal pen strokes without touching CanvasDrawingLayer.
 */
export function StraightLineDrawingOverlay({
  active,
  pageId,
  notebookId,
  panX,
  panY,
  zoom,
  activeBrush,
  activeColor,
  brushWidthMm,
  brushOpacity,
  brushStabilization,
  brushPressureCurve,
  brushPressureSensitivity,
  brushNibAngleDeg,
  brushGrainStrength,
  brushGlowBlur,
  angleSnap = false,
  canvasLocked = false,
  spacePressed = false,
  resolveStrokeCoordSpace,
  workspacePageNumber,
  onStrokeStart,
  onStrokeComplete,
}: StraightLineDrawingOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<PreviewLine | null>(null);
  const [preview, setPreview] = useState<PreviewLine | null>(null);

  if (!active || canvasLocked || spacePressed) return null;

  const safeZoom = Math.max(0.05, zoom || 1);
  const strokeLogicalWidth = mmToLogicalPx(brushWidthMm);
  const strokeScreenWidth = Math.max(1, strokeLogicalWidth * safeZoom);

  const getLocalCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    return {
      x: e.clientX - (rect?.left ?? 0),
      y: e.clientY - (rect?.top ?? 0),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.stopPropagation();
    onStrokeStart?.();

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }

    const pt = getLocalCoords(e);
    const line: PreviewLine = {
      pointerId: e.pointerId,
      startScreenX: pt.x,
      startScreenY: pt.y,
      endScreenX: pt.x,
      endScreenY: pt.y,
      pressure: e.pressure && e.pressure > 0 ? e.pressure : 0.65,
    };
    activeLineRef.current = line;
    setPreview(line);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const curr = activeLineRef.current;
    if (!curr || curr.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();

    const pt = getLocalCoords(e);
    const end =
      angleSnap || e.shiftKey
        ? snapScreenPoint(curr.startScreenX, curr.startScreenY, pt.x, pt.y)
        : pt;

    const updated: PreviewLine = {
      ...curr,
      endScreenX: end.x,
      endScreenY: end.y,
      pressure: e.pressure && e.pressure > 0 ? e.pressure : curr.pressure,
    };
    activeLineRef.current = updated;
    setPreview(updated);
  };

  const commitOrCancel = (
    e: React.PointerEvent<HTMLDivElement>,
    cancel: boolean
  ) => {
    const curr = activeLineRef.current;
    if (!curr || curr.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }

    activeLineRef.current = null;
    setPreview(null);

    if (cancel) return;

    const x0 = (curr.startScreenX - panX) / safeZoom;
    const y0 = (curr.startScreenY - panY) / safeZoom;
    const x1 = (curr.endScreenX - panX) / safeZoom;
    const y1 = (curr.endScreenY - panY) / safeZoom;

    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < 1.5) return;

    // Sample points along the straight segment so partial eraser & stroke hit-testing feel super smooth
    const steps = Math.max(8, Math.min(200, Math.ceil(dist / 6)));
    const now = Date.now();
    const pressure = 0.65;
    const points: StrokePoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      points.push({
        x: x0 + (x1 - x0) * t,
        y: y0 + (y1 - y0) * t,
        pressure,
        timestamp: now + i,
      });
    }

    const firstPoint = points[0];
    const stroke: StrokeRecord = {
      id: `stk_line_${now}_${Math.random().toString(36).slice(2, 8)}`,
      pageId,
      notebookId,
      ...(resolveStrokeCoordSpace
        ? { coordSpace: resolveStrokeCoordSpace(firstPoint) }
        : {}),
      ...(typeof workspacePageNumber === "number"
        ? { workspacePageNumber }
        : {}),
      brushId: activeBrush.id,
      color: activeColor,
      width: strokeLogicalWidth,
      opacity: brushOpacity,
      points,
      blendMode: activeBrush.blendMode,
      layer: activeBrush.layer,
      stabilization: 0,
      dashPattern: activeBrush.dashPattern,
      nibAngleDeg: brushNibAngleDeg ?? activeBrush.nibAngleDeg,
      nibRatio: activeBrush.nibRatio,
      grainStrength: brushGrainStrength ?? activeBrush.grainStrength,
      glowBlur: brushGlowBlur ?? activeBrush.glowBlur,
      pressureCurve: brushPressureCurve ?? activeBrush.pressureCurve,
      pressureSensitivity:
        brushPressureSensitivity ?? activeBrush.pressureSensitivity,
      renderStyle: activeBrush.renderStyle,
      createdAt: now,
    };

    onStrokeComplete(pageId, stroke);
  };

  const dashAttr =
    activeBrush.dashPattern && activeBrush.dashPattern.length > 0
      ? activeBrush.dashPattern.map((d) => Math.max(1, d * safeZoom)).join(" ")
      : undefined;

  return (
    <div
      ref={containerRef}
      data-testid="straight-line-overlay"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => commitOrCancel(e, false)}
      onPointerCancel={(e) => commitOrCancel(e, true)}
      className="absolute inset-0 z-[24] cursor-crosshair touch-none select-none"
      style={{ touchAction: "none" }}
    >
      {preview && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
          <line
            x1={preview.startScreenX}
            y1={preview.startScreenY}
            x2={preview.endScreenX}
            y2={preview.endScreenY}
            stroke={activeColor}
            strokeWidth={strokeScreenWidth}
            strokeOpacity={brushOpacity}
            strokeLinecap="round"
            strokeDasharray={dashAttr}
          />
          <circle
            cx={preview.startScreenX}
            cy={preview.startScreenY}
            r={Math.max(3, Math.min(6, strokeScreenWidth * 0.55))}
            fill={activeColor}
            fillOpacity={0.85}
          />
          <circle
            cx={preview.endScreenX}
            cy={preview.endScreenY}
            r={Math.max(3, Math.min(6, strokeScreenWidth * 0.55))}
            fill={activeColor}
            fillOpacity={0.85}
          />
        </svg>
      )}
    </div>
  );
}

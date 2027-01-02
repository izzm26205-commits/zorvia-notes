"use client";

import React, { useCallback, useEffect, useRef } from "react";
import {
  getBrushById,
  mmToLogicalPx,
  type BrushDefinition,
  type BrushPressureCurve,
} from "@/lib/brushes/penCatalog";
import {
  computeSmoothInkRadius,
  doesCircleHitStroke,
  renderLiveDot,
  renderLiveSegment,
  renderStroke,
  renderStrokesToCanvas,
  smoothNextPoint,
  splitStrokeByEraserCircle,
} from "@/lib/brushes/strokeRenderer";
import { genId } from "@/lib/db/workspaceService";
import type { StrokeCoordSpace, StrokePoint, StrokeRecord } from "@/lib/db/zorviaDb";
import type { EditorTool, EraserMode } from "@/store/useAppStore";
import { isInkDiagEnabled, logInkDiag } from "@/lib/brushes/inkDiagnostics";

export type ActiveEraseKind = "none" | "standard" | "palm" | "hand";

export interface CanvasDrawingLayerProps {
  pageId: string;
  notebookId: string;
  logicalWidth: number
  logicalHeight: number;
  /** When true, allows writing at any finite world coordinate including negative x/y (infinite surround / split whiteboard) */
  unbounded?: boolean;
  /** Optional classifier tagging newly created strokes as "page" (PDF page-relative) or "workspace" (infinite surround/split) */
  resolveStrokeCoordSpace?: (firstPoint: StrokePoint) => StrokeCoordSpace;
  /** Linked logical page number stored on strokes for workspace coordinate tracking */
  workspacePageNumber?: number;
  panX?: number;
  panY?: number;
  zoom?: number;
  isDarkPaper: boolean;
  strokes: StrokeRecord[];
  activeTool: EditorTool;
  activeBrush: BrushDefinition;
  activeColor: string;
  brushWidthMm: number;
  brushOpacity: number;
  brushStabilization: number;
  brushPressureCurve?: BrushPressureCurve;
  brushPressureSensitivity?: number;
  brushNibAngleDeg?: number;
  brushGrainStrength?: number;
  brushGlowBlur?: number;
  eraserMode: EraserMode;
  eraserSizeMm: number;
  handEraseMode: boolean;
  handEraseThresholdPx?: number;
  canvasLocked: boolean; // Zoom Lock ONLY — panning & scrolling stay unlocked!
  spacePressed: boolean;
  palmLabel: string;
  handLabel: string;
  onFocusPage?: (pageId: string) => void;
  onStrokeStart?: () => void;
  onEraseActiveChange?: (active: boolean) => void;
  onStrokeComplete: (pageId: string, stroke: StrokeRecord) => void;
  onStrokesMutated: (
    pageId: string,
    nextStrokes: StrokeRecord[],
    deletedIds: string[],
    upsertedStrokes: StrokeRecord[],
    recordHistory: boolean,
    historySnapshot?: StrokeRecord[]
  ) => void;
  onDrawingStateChange?: (isDrawing: boolean) => void;
  onPinchTransform?: (delta: {
    scaleFactor?: number;
    dx?: number;
    dy?: number;
    anchorX?: number;
    anchorY?: number;
  }) => void;
}

const DEFAULT_PALM_THRESHOLD_PX = 12;
const SIDE_OF_HAND_MIN_DIM_PX = 10;
const HAND_BLADE_MIN_SEP_PX = 35;
const HAND_BLADE_MAX_SEP_PX = 180;
const PINCH_ZOOM_DELTA_THRESHOLD_PX = 18;
const STYLUS_RECENCY_MS = 15000;
const TWO_FINGER_MIN_SEP_PX = 16;
const HAND_CLUSTER_MIN_CONTACTS = 3;
const PALM_REJECTION_WINDOW_MS = 850;
const PEN_HOVER_PALM_WINDOW_MS = 600;
const FINE_FINGER_MAX_CONTACT_PX = 28;
const STALE_DRAW_LOCK_MS = 1200;
const MAX_STEP_DISTANCE_PX = 80;
const SPIKE_FRAME_WINDOW_MS = 120;
const MAX_CONSECUTIVE_JUMPS = 4;

interface TrackedTouchContact {
  x: number;
  y: number;
  contactSize: number;
}

interface TouchContactSample { contactSize: number; w?: number; h?: number; rx?: number; ry?: number;
  x: number;
  y: number;
  
  
  
  
}

interface PointerWithRadius {
  pointerType?: string;
  width?: number;
  height?: number;
  buttons?: number;
  radiusX?: number;
  radiusY?: number;
}

interface PointerEventWithPredictions extends Omit<PointerEvent, "getPredictedEvents"> {
  getPredictedEvents?: () => PointerEvent[];
}

function getPointerRadiusX(e: { nativeEvent?: unknown; radiusX?: number }): number {
  if (typeof e.radiusX === "number" && Number.isFinite(e.radiusX)) {
    return e.radiusX;
  }
  const native = e.nativeEvent as { radiusX?: unknown } | undefined;
  if (native && typeof native.radiusX === "number" && Number.isFinite(native.radiusX)) {
    return native.radiusX;
  }
  return 0;
}

function getPointerRadiusY(e: { nativeEvent?: unknown; radiusY?: number }): number {
  if (typeof e.radiusY === "number" && Number.isFinite(e.radiusY)) {
    return e.radiusY;
  }
  const native = e.nativeEvent as { radiusY?: unknown } | undefined;
  if (native && typeof native.radiusY === "number" && Number.isFinite(native.radiusY)) {
    return native.radiusY;
  }
  return 0;
}

function getContactSize(e: PointerWithRadius & { nativeEvent?: unknown }): number {
  return Math.max(
    e.width || 0,
    e.height || 0,
    getPointerRadiusX(e) * 2,
    getPointerRadiusY(e) * 2
  );
}

function computeTouchCentroid(map: Map<number, TrackedTouchContact>): {
  cx: number;
  cy: number;
  spread: number;
  maxContactSize: number;
} {
  let sumX = 0;
  let sumY = 0;
  let maxContactSize = 0;
  const count = map.size;
  if (count === 0) return { cx: 0, cy: 0, spread: 0, maxContactSize: 0 };

  for (const pt of map.values()) {
    sumX += pt.x;
    sumY += pt.y;
    if (pt.contactSize > maxContactSize) maxContactSize = pt.contactSize;
  }
  const cx = sumX / count;
  const cy = sumY / count;

  let maxDist = 0;
  for (const pt of map.values()) {
    const d = Math.hypot(pt.x - cx, pt.y - cy);
    if (d > maxDist) maxDist = d;
  }
  return { cx, cy, spread: maxDist, maxContactSize };
}

export const CanvasDrawingLayer = React.memo(function CanvasDrawingLayer({
  pageId,
  notebookId,
  logicalWidth,
  logicalHeight,
  unbounded = false,
  resolveStrokeCoordSpace,
  workspacePageNumber,
  panX = 0,
  panY = 0,
  zoom = 1,
  isDarkPaper,
  strokes,
  activeTool,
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
  eraserMode,
  eraserSizeMm,
  handEraseMode,
  handEraseThresholdPx = DEFAULT_PALM_THRESHOLD_PX,
  canvasLocked,
  spacePressed,
  palmLabel,
  handLabel,
  onFocusPage,
  onStrokeStart,
  onEraseActiveChange,
  onStrokeComplete,
  onStrokesMutated,
  onPinchTransform,
}: CanvasDrawingLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const highlightCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);
  const predictedCanvasRef = useRef<HTMLCanvasElement>(null);

  // Direct DOM refs for zero-React-re-render circular eraser cursor feedback
  const cursorRingRef = useRef<HTMLDivElement>(null);
  const cursorBadgeRef = useRef<HTMLSpanElement>(null);

  // Cached GPU 2D contexts & viewport geometry (zero layout thrash during hot pointer loops)
  const hlCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const inkCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const liveCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const predCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const cachedDprRef = useRef<number>(1);
  const cachedRectRef = useRef<{
    left: number;
    top: number;
    width: number
    height: number;
  }>({ left: 0, top: 0, width: Math.max(1, logicalWidth), height: Math.max(1, logicalHeight) });

  // Mutable stroke buffers — zero React state updates during pointerdown / pointermove
  const strokesRef = useRef<StrokeRecord[]>(strokes);
  const workingStrokesRef = useRef<StrokeRecord[]>(strokes);
  const committedStrokesRef = useRef<StrokeRecord[]>([]);
  const committedStrokeIdsRef = useRef<Set<string>>(new Set());
  const activeStrokeRef = useRef<StrokeRecord | null>(null);
  // Tracks the last midpoint endpoint, radius, and EMA velocity on the dedicated active stroke canvas
  const liveMidRef = useRef<StrokePoint | null>(null);
  const liveLastRadiusRef = useRef<number>(1.5);
  const liveSpeedRef = useRef<number>(0);
  const predDirtyRef = useRef<boolean>(false);
  const lastBackingKeyRef = useRef<string>("");

  // Independent multi-pointer tracking & strict gesture disambiguation
  const isDrawingRef = useRef<boolean>(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activeDrawPointerIdRef = useRef<number | null>(null);
  const activeDrawPointerTypeRef = useRef<string | null>(null);
  const lastRawScreenPtRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const activeErasePointerIdRef = useRef<number | null>(null);
  const activePanPointerIdRef = useRef<number | null>(null);
  const currentPointsRef = useRef<StrokePoint[]>([]);
  const consecutiveJumpCountRef = useRef<number>(0);
  const activeEraseKindRef = useRef<ActiveEraseKind>("none");
  const handClusterEraseActiveRef = useRef<boolean>(false);
  const eraseSnapshotRef = useRef<StrokeRecord[] | null>(null);
  const eraseDirtyRef = useRef(false);
  const eraseDeletedIdsRef = useRef<Set<string>>(new Set());
  const eraseUpsertedMapRef = useRef<Map<string, StrokeRecord>>(new Map());
  const lastStylusTimeRef = useRef<number>(0);
  const lastPenTimestampRef = useRef<number>(0);
  const lastPenHoverTimestampRef = useRef<number>(0);
  const lastDrawEventTimeRef = useRef<number>(0);
  const lastLayoutSigRef = useRef<string>("");
  const onEraseActiveChangeRef = useRef(onEraseActiveChange);
  const stylusDownRef = useRef<boolean>(false);
  const activePenPointerIdRef = useRef<number | null>(null);
  const rafCommittedRef = useRef<number | null>(null);
  const rafLiveRef = useRef<number | null>(null);
  const rafClearLive1Ref = useRef<number | null>(null);
  const rafClearLive2Ref = useRef<number | null>(null);

  // Strict gesture disambiguation: 3+ touches or side-of-hand blade wipe vs 2-finger pinch-zoom/pan
  const touchPointersRef = useRef<Map<number, TouchContactSample>>(
    new Map()
  );
  const twoFingerGestureActiveRef = useRef<boolean>(false);
  const handBladeStateRef = useRef<{
    initialSep: number;
    initialCx: number;
    initialCy: number;
    startedAt: number;
  } | null>(null);
  const lastPinchRef = useRef<{
    dist: number;
    cx: number;
    cy: number;
  } | null>(null);
  const lastPanPointRef = useRef<{ x: number; y: number } | null>(null);

  // Keep latest props in refs so hot pointer handlers always read fresh values cleanly
  const propsRef = useRef({
    pageId,
    notebookId,
    logicalWidth,
    logicalHeight,
    unbounded,
    resolveStrokeCoordSpace,
    workspacePageNumber,
    panX,
    panY,
    zoom,
    isDarkPaper,
    activeTool,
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
    eraserMode,
    eraserSizeMm,
    handEraseMode,
    handEraseThresholdPx,
    canvasLocked,
    spacePressed,
    palmLabel,
    handLabel,
  });

  useEffect(() => {
    onEraseActiveChangeRef.current = onEraseActiveChange;
    propsRef.current = {
      pageId,
      notebookId,
      logicalWidth,
      logicalHeight,
      unbounded,
      resolveStrokeCoordSpace,
      workspacePageNumber,
      panX,
      panY,
      zoom,
      isDarkPaper,
      activeTool,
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
      eraserMode,
      eraserSizeMm,
      handEraseMode,
      handEraseThresholdPx,
      canvasLocked,
      spacePressed,
      palmLabel,
      handLabel,
    };
  });

  useEffect(() => {
    strokesRef.current = strokes;
    if (activeEraseKindRef.current === "none") {
      workingStrokesRef.current = strokes;
    }
  }, [strokes]);

  const computeDpr = useCallback(() => {
    if (typeof window === "undefined") return 1;
    return Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  }, []);

  const refreshCachedRect = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      cachedRectRef.current = {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    }
  }, []);

  const getOrInitContexts = useCallback(() => {
    const hlCanvas = highlightCanvasRef.current;
    const inkCanvas = inkCanvasRef.current;
    const liveCanvas = liveCanvasRef.current;
    const predCanvas = predictedCanvasRef.current;
    if (!hlCanvas || !inkCanvas || !liveCanvas || !predCanvas) return null;

    if (!hlCtxRef.current) {
      hlCtxRef.current = hlCanvas.getContext("2d");
    }
    if (!inkCtxRef.current) {
      inkCtxRef.current = inkCanvas.getContext("2d");
    }
    // Standard double-buffered GPU-composited 2D contexts prevent single-buffer
    // WebView/Chromium tearing and flashing while staying at full 120fps refresh rate.
    if (!liveCtxRef.current) {
      liveCtxRef.current = liveCanvas.getContext("2d");
    }
    if (!predCtxRef.current) {
      predCtxRef.current = predCanvas.getContext("2d");
    }
    return {
      hlCanvas,
      inkCanvas,
      liveCanvas,
      predCanvas,
      hlCtx: hlCtxRef.current,
      inkCtx: inkCtxRef.current,
      liveCtx: liveCtxRef.current,
      predCtx: predCtxRef.current,
    };
  }, []);

  const syncAllBackingSizes = useCallback(() => {
    const ctxs = getOrInitContexts();
    if (!ctxs) return 1;
    const dpr = computeDpr();
    cachedDprRef.current = dpr;
    const w = Math.max(1, Math.round(cachedRectRef.current.width || logicalWidth));
    const h = Math.max(1, Math.round(cachedRectRef.current.height || logicalHeight));
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    lastBackingKeyRef.current = `${targetW}x${targetH}@${dpr}`;

    if (ctxs.hlCanvas.width !== targetW || ctxs.hlCanvas.height !== targetH) {
      ctxs.hlCanvas.width = targetW;
      ctxs.hlCanvas.height = targetH;
    }
    if (ctxs.inkCanvas.width !== targetW || ctxs.inkCanvas.height !== targetH) {
      ctxs.inkCanvas.width = targetW;
      ctxs.inkCanvas.height = targetH;
    }
    if (ctxs.liveCanvas.width !== targetW || ctxs.liveCanvas.height !== targetH) {
      ctxs.liveCanvas.width = targetW;
      ctxs.liveCanvas.height = targetH;
    }
    if (ctxs.predCanvas.width !== targetW || ctxs.predCanvas.height !== targetH) {
      ctxs.predCanvas.width = targetW;
      ctxs.predCanvas.height = targetH;
    }
    return dpr;
  }, [computeDpr, getOrInitContexts, logicalHeight, logicalWidth]);

  const drawSingleStrokeToCommitted = useCallback((stroke: StrokeRecord) => {
    if (!stroke.points || stroke.points.length === 0) return;
    const ctxs = getOrInitContexts();
    if (!ctxs) return;
    const brush = getBrushById(stroke.brushId);
    const layer = stroke.layer ?? brush.layer;
    const targetCtx = layer === "highlight" ? ctxs.hlCtx : ctxs.inkCtx;
    if (!targetCtx) return;
    const dpr = cachedDprRef.current;
    const p = propsRef.current;
    const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;
    targetCtx.save();
    targetCtx.setTransform(
      dpr * safeZoom,
      0,
      0,
      dpr * safeZoom,
      dpr * p.panX,
      dpr * p.panY
    );
    renderStroke(targetCtx, stroke, p.isDarkPaper);
    targetCtx.restore();
    committedStrokeIdsRef.current.add(stroke.id);
  }, [getOrInitContexts]);

  const redrawCommittedLayers = useCallback(
    (list: StrokeRecord[]) => {
      const ctxs = getOrInitContexts();
      if (!ctxs || !ctxs.hlCtx || !ctxs.inkCtx) return;

      const dpr = syncAllBackingSizes();
      const vw = Math.max(1, Math.round(cachedRectRef.current.width || propsRef.current.logicalWidth));
      const vh = Math.max(1, Math.round(cachedRectRef.current.height || propsRef.current.logicalHeight));
      const cam = {
        panX: propsRef.current.panX,
        panY: propsRef.current.panY,
        zoom: propsRef.current.zoom,
      };

      const highlights: StrokeRecord[] = [];
      const inks: StrokeRecord[] = [];
      const nextIds = new Set<string>();
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        nextIds.add(s.id);
        const brush = getBrushById(s.brushId);
        const layer = s.layer ?? brush.layer;
        if (layer === "highlight") highlights.push(s);
        else inks.push(s);
      }

      renderStrokesToCanvas(
        ctxs.hlCtx,
        highlights,
        vw,
        vh,
        dpr,
        propsRef.current.isDarkPaper,
        cam
      );
      renderStrokesToCanvas(
        ctxs.inkCtx,
        inks,
        vw,
        vh,
        dpr,
        propsRef.current.isDarkPaper,
        cam
      );
      committedStrokesRef.current = list.slice();
      committedStrokeIdsRef.current = nextIds;
    },
    [getOrInitContexts, syncAllBackingSizes]
  );

  const scheduleCommittedRedraw = useCallback(
    (_list?: StrokeRecord[]) => {
      if (rafCommittedRef.current !== null) return;
      rafCommittedRef.current = requestAnimationFrame(() => {
        rafCommittedRef.current = null;
        redrawCommittedLayers(workingStrokesRef.current);
      });
    },
    [redrawCommittedLayers]
  );

  // Mirror GPU-composited opacity & blend mode onto both live & predicted canvases (zero React state!)
  const applyLiveLayerStyle = useCallback((stroke: StrokeRecord | null) => {
    const liveCanvas = liveCanvasRef.current;
    const predCanvas = predictedCanvasRef.current;
    const opacity = stroke ? String(stroke.opacity) : "1";
    const blend =
      stroke && stroke.layer === "highlight"
        ? propsRef.current.isDarkPaper
          ? "screen"
          : "multiply"
        : "normal";

    if (liveCanvas) {
      liveCanvas.style.opacity = opacity;
      liveCanvas.style.mixBlendMode = blend;
    }
    if (predCanvas) {
      predCanvas.style.opacity = opacity;
      predCanvas.style.mixBlendMode = blend;
    }
  }, []);

  const clearPredictedCanvasSync = useCallback(() => {
    if (!predDirtyRef.current) return;
    predDirtyRef.current = false;
    const predCanvas = predictedCanvasRef.current;
    const predCtx = predCtxRef.current;
    if (!predCanvas || !predCtx) return;
    predCtx.setTransform(1, 0, 0, 1, 0, 0);
    predCtx.clearRect(0, 0, predCanvas.width, predCanvas.height);
  }, []);

  const cancelScheduledLiveClear = useCallback(() => {
    if (rafClearLive1Ref.current !== null) {
      cancelAnimationFrame(rafClearLive1Ref.current);
      rafClearLive1Ref.current = null;
    }
    if (rafClearLive2Ref.current !== null) {
      cancelAnimationFrame(rafClearLive2Ref.current);
      rafClearLive2Ref.current = null;
    }
  }, []);

  const clearLiveCanvasImmediate = useCallback(() => {
    cancelScheduledLiveClear();
    const liveCanvas = liveCanvasRef.current;
    const liveCtx = liveCtxRef.current;
    liveMidRef.current = null;
    liveSpeedRef.current = 0;
    clearPredictedCanvasSync();
    if (liveCanvas && liveCtx) {
      liveCtx.save();
      liveCtx.setTransform(1, 0, 0, 1, 0, 0);
      liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
      liveCtx.restore();
    }
    applyLiveLayerStyle(null);
  }, [applyLiveLayerStyle, cancelScheduledLiveClear, clearPredictedCanvasSync]);

  // Prepare the dedicated active stroke canvas once on pointerdown and draw initial dot (0ms!)
  const initLiveLayerForStroke = useCallback(
    (stroke: StrokeRecord, firstPt: StrokePoint) => {
      cancelScheduledLiveClear();
      const liveCanvas = liveCanvasRef.current;
      const liveCtx = liveCtxRef.current ?? getOrInitContexts()?.liveCtx;
      if (!liveCanvas || !liveCtx) return;

      const dpr = cachedDprRef.current;
      const p = propsRef.current;
      const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;

      applyLiveLayerStyle(stroke);
      clearPredictedCanvasSync();
      liveCtx.setTransform(1, 0, 0, 1, 0, 0);
      liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
      liveCtx.setTransform(
        dpr * safeZoom,
        0,
        0,
        dpr * safeZoom,
        dpr * p.panX,
        dpr * p.panY
      );
      const r0 = renderLiveDot(liveCtx, stroke, firstPt);
      liveMidRef.current = firstPt;
      liveLastRadiusRef.current = r0;
      liveSpeedRef.current = 0;
    },
    [applyLiveLayerStyle, cancelScheduledLiveClear, clearPredictedCanvasSync, getOrInitContexts]
  );

  // Full live stroke replay ONLY on viewport resize/camera change mid-stroke (never during pointermove!)
  const drawLiveStrokeSync = useCallback(() => {
    const liveCanvas = liveCanvasRef.current;
    const liveCtx = liveCtxRef.current ?? getOrInitContexts()?.liveCtx;
    if (!liveCanvas || !liveCtx) return;

    const dpr = cachedDprRef.current;
    const p = propsRef.current;
    const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;
    liveCtx.setTransform(1, 0, 0, 1, 0, 0);
    liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
    clearPredictedCanvasSync();

    // Always leave liveCtx at the current camera transform (never restore a stale/identity matrix!)
    liveCtx.setTransform(
      dpr * safeZoom,
      0,
      0,
      dpr * safeZoom,
      dpr * p.panX,
      dpr * p.panY
    );

    const stroke = activeStrokeRef.current;
    if (stroke && stroke.points.length > 0) {
      applyLiveLayerStyle(stroke);
      const pts = stroke.points;
      const brush = getBrushById(stroke.brushId);
      let lastR = renderLiveDot(liveCtx, stroke, pts[0]);
      let emaSpeed = 0;
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const segDist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
        const segDt = Math.max(1, curr.timestamp - prev.timestamp);
        const instSpeed = segDist / segDt;
        emaSpeed = i === 1 ? instSpeed : emaSpeed * 0.72 + instSpeed * 0.28;
        const targetR = computeSmoothInkRadius(stroke.width, stroke, brush, curr, emaSpeed, 1);
        lastR = renderLiveSegment(liveCtx, stroke, prev, curr, curr, lastR, targetR);
      }
      liveMidRef.current = pts[pts.length - 1];
      liveLastRadiusRef.current = lastR;
      liveSpeedRef.current = emaSpeed;
    } else {
      applyLiveLayerStyle(null);
      liveMidRef.current = null;
      liveSpeedRef.current = 0;
    }
    if (isInkDiagEnabled()) {
      const m = liveCtx.getTransform();
      logInkDiag({
        kind: "live-replay",
        strokeId: stroke?.id ?? null,
        zoom: safeZoom,
        panX: p.panX,
        panY: p.panY,
        dpr,
        liveMatrix: `${m.a.toFixed(3)},${m.d.toFixed(3)},${m.e.toFixed(1)},${m.f.toFixed(1)}`,
        note: `expected a=${(dpr * safeZoom).toFixed(3)} e=${(dpr * p.panX).toFixed(1)} f=${(dpr * p.panY).toFixed(1)}`,
      });
    }
  }, [applyLiveLayerStyle, clearPredictedCanvasSync, getOrInitContexts]);

  const scheduleLiveRedraw = useCallback(() => {
    drawLiveStrokeSync();
  }, [drawLiveStrokeSync]);

  const clearLiveCanvasSync = useCallback(() => {
    clearLiveCanvasImmediate();
  }, [clearLiveCanvasImmediate]);

  // Reset any stale pointer/erase/gesture locks cleanly when switching pages
  useEffect(() => {
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activeDrawPointerIdRef.current = null;
    activeDrawPointerTypeRef.current = null;
    lastRawScreenPtRef.current = null;
    activeErasePointerIdRef.current = null;
    activePanPointerIdRef.current = null;
    activeStrokeRef.current = null;
    currentPointsRef.current = [];
    consecutiveJumpCountRef.current = 0;
    stylusDownRef.current = false;
    activePenPointerIdRef.current = null;
    activeEraseKindRef.current = "none";
    handClusterEraseActiveRef.current = false;
    eraseSnapshotRef.current = null;
    eraseDirtyRef.current = false;
    eraseDeletedIdsRef.current.clear();
    eraseUpsertedMapRef.current.clear();
    touchPointersRef.current.clear();
    twoFingerGestureActiveRef.current = false;
    lastPinchRef.current = null;
    lastPanPointRef.current = null;
    onEraseActiveChangeRef.current?.(false);
    clearLiveCanvasImmediate();
    const ring = cursorRingRef.current;
    if (ring) ring.style.display = "none";
  }, [pageId, clearLiveCanvasImmediate]);

  // Redraw crisp vector layers ONLY when truly needed (never wipe the screen during active drawing or after a local stroke commit!)
  useEffect(() => {
    const layoutSig = `${pageId}|${logicalWidth}|${logicalHeight}|${panX}|${panY}|${zoom}|${isDarkPaper ? 1 : 0}`;
    const layoutChanged = lastLayoutSigRef.current !== layoutSig;
    lastLayoutSigRef.current = layoutSig;

    getOrInitContexts();
    refreshCachedRect();

    if (!layoutChanged && (isDrawingRef.current || activeEraseKindRef.current !== "none")) {
      // Never block, clear, or redraw the committed layer while a stroke/erase is actively running!
      return;
    }

    const incoming = workingStrokesRef.current;
    if (!layoutChanged) {
      const committed = committedStrokesRef.current;
      if (incoming.length >= committed.length) {
        let prefixMatches = true;
        for (let i = 0; i < committed.length; i++) {
          const a = committed[i];
          const b = incoming[i];
          if (a !== b && (a.id !== b.id || a.points.length !== b.points.length)) {
            prefixMatches = false;
            break;
          }
        }
        if (prefixMatches) {
          if (incoming.length === committed.length) {
            return;
          }
          // Pure append (e.g., locally committed pen stroke or StraightLineDrawingOverlay):
          // draw ONLY any brand-new stroke IDs incrementally without clearing the whole canvas!
          for (let i = committed.length; i < incoming.length; i++) {
            const s = incoming[i];
            if (!committedStrokeIdsRef.current.has(s.id)) {
              drawSingleStrokeToCommitted(s);
            }
          }
          committedStrokesRef.current = incoming.slice();
          return;
        }
      }
    }

    redrawCommittedLayers(incoming);
    if (layoutChanged && activeStrokeRef.current) {
      drawLiveStrokeSync();
    }
  }, [
    strokes,
    isDarkPaper,
    logicalWidth,
    logicalHeight,
    panX,
    panY,
    zoom,
    pageId,
    getOrInitContexts,
    refreshCachedRect,
    drawSingleStrokeToCommitted,
    redrawCommittedLayers,
    drawLiveStrokeSync,
  ]);

  // Observe container resize / DPR changes — only reallocate & redraw when dimensions actually change
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      refreshCachedRect();
      const dpr = computeDpr();
      const w = Math.max(1, Math.round(cachedRectRef.current.width || propsRef.current.logicalWidth));
      const h = Math.max(1, Math.round(cachedRectRef.current.height || propsRef.current.logicalHeight));
      const nextKey = `${Math.round(w * dpr)}x${Math.round(h * dpr)}@${dpr}`;
      if (nextKey === lastBackingKeyRef.current) return;
      syncAllBackingSizes();
      if (!isDrawingRef.current && activeEraseKindRef.current === "none") {
        redrawCommittedLayers(workingStrokesRef.current);
      } else {
        scheduleCommittedRedraw(workingStrokesRef.current);
      }
      if (activeStrokeRef.current) {
        drawLiveStrokeSync();
      }
    });
    ro.observe(el);
    window.addEventListener("resize", refreshCachedRect, { passive: true });
    window.addEventListener("scroll", refreshCachedRect, { passive: true, capture: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", refreshCachedRect);
      window.removeEventListener("scroll", refreshCachedRect, true);
    };
  }, [
    computeDpr,
    drawLiveStrokeSync,
    redrawCommittedLayers,
    refreshCachedRect,
    scheduleCommittedRedraw,
    syncAllBackingSizes,
  ]);

  useEffect(() => {
    return () => {
      if (rafCommittedRef.current !== null)
        cancelAnimationFrame(rafCommittedRef.current);
      if (rafLiveRef.current !== null)
        cancelAnimationFrame(rafLiveRef.current);
      cancelScheduledLiveClear();
      onEraseActiveChangeRef.current?.(false);
    };
  }, [cancelScheduledLiveClear]);

  // Unbounded 360° world-space coordinate conversion with strict bounds & digitizer reset guard
  const isValidCanvasClientEvent = useCallback(
    (e: { clientX: number; clientY: number }): boolean => {
      if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) {
        return false;
      }
      if (e.clientX === 0 && e.clientY === 0) {
        return false;
      }
      const rect = cachedRectRef.current;
      // Reject hardware digitizer resets to exact 0 along an edge outside the canvas viewport
      if (e.clientY === 0 && rect.top > 2) {
        return false;
      }
      if (e.clientX === 0 && rect.left > 2) {
        return false;
      }
      return true;
    },
    []
  );

  const isInsideLogicalCanvas = useCallback((x: number, y: number): boolean => {
    const p = propsRef.current;
    if (p.unbounded) {
      return Number.isFinite(x) && Number.isFinite(y);
    }
    return (
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      x >= 0 &&
      y >= 0 &&
      x <= p.logicalWidth &&
      y <= p.logicalHeight
    );
  }, []);

  const toWorldPointFast = useCallback(
    (
      e: {
        clientX: number;
        clientY: number;
        pressure?: number;
        pointerType?: string;
        tiltX?: number;
        tiltY?: number;
      },
      ignoreBounds = false,
      clampToBounds = false
    ): StrokePoint | null => {
      if (!isValidCanvasClientEvent(e)) {
        return null;
      }
      const rect = cachedRectRef.current;
      const p = propsRef.current;
      const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      let x = (screenX - p.panX) / safeZoom;
      let y = (screenY - p.panY) / safeZoom;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return null;
      }
      if (!ignoreBounds && !p.unbounded) {
        if (clampToBounds) {
          x = Math.max(0, Math.min(p.logicalWidth, x));
          y = Math.max(0, Math.min(p.logicalHeight, y));
        } else if (!isInsideLogicalCanvas(x, y)) {
          return null;
        }
      }
      const isPen = e.pointerType === "pen";
      const prevPt = !ignoreBounds
        ? activeStrokeRef.current?.points[activeStrokeRef.current.points.length - 1]
        : undefined;
      if (prevPt) {
        const d = Math.hypot(x - prevPt.x, y - prevPt.y);
        const dupThreshold = Math.min(0.15, 0.12 / Math.max(0.25, safeZoom));
        if (d < dupThreshold && Math.abs(performance.now() - prevPt.timestamp) < 1.2) return null;
      }
      const rawPressure =
        isPen && typeof e.pressure === "number" && e.pressure > 0
          ? Math.pow(e.pressure, 0.92)
          : 0.52;
      return {
        x,
        y,
        pressure: Math.max(0.06, Math.min(1, rawPressure)),
        tiltX: isPen ? (e.tiltX ?? 0) : 0,
        tiltY: isPen ? (e.tiltY ?? 0) : 0,
        timestamp: performance.now(),
      };
    },
    [isInsideLogicalCanvas, isValidCanvasClientEvent]
  );

  // Render hardware-only predicted lookahead tail (never fakes flickering extrapolated segments)
  const renderPredictedTail = useCallback(
    (
      native: PointerEventWithPredictions,
      stroke: StrokeRecord,
      expectedPointerId: number | null,
      expectedPointerType: string | null
    ) => {
      const predCanvas = predictedCanvasRef.current;
      const predCtx = predCtxRef.current;
      if (!predCanvas || !predCtx) return;

      if (predDirtyRef.current) {
        predCtx.setTransform(1, 0, 0, 1, 0, 0);
        predCtx.clearRect(0, 0, predCanvas.width, predCanvas.height);
        predDirtyRef.current = false;
      }

      const predicted =
        typeof native.getPredictedEvents === "function"
          ? native.getPredictedEvents() || []
          : [];
      if (predicted.length === 0) return;

      const pts = stroke.points;
      if (pts.length === 0) return;

      const dpr = cachedDprRef.current;
      const p = propsRef.current;
      const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;
      const maxPredWorld = MAX_STEP_DISTANCE_PX / safeZoom;

      predCtx.setTransform(
        dpr * safeZoom,
        0,
        0,
        dpr * safeZoom,
        dpr * p.panX,
        dpr * p.panY
      );

      let prevPt = pts[pts.length - 1];
      let prevR = liveLastRadiusRef.current;
      let prevClientX = native.clientX;
      let prevClientY = native.clientY;
      let drewAny = false;
      const maxPred = Math.min(2, predicted.length);
      for (let i = 0; i < maxPred; i++) {
        const pev = predicted[i];
        if (!pev || !isValidCanvasClientEvent(pev)) continue;
        if (
          expectedPointerId !== null &&
          typeof pev.pointerId === "number" &&
          pev.pointerId !== expectedPointerId
        ) {
          continue;
        }
        if (expectedPointerType && pev.pointerType && pev.pointerType !== expectedPointerType) {
          continue;
        }
        if (
          expectedPointerType === "pen" &&
          typeof pev.buttons === "number" &&
          pev.buttons === 0 &&
          (!Number.isFinite(pev.pressure) || pev.pressure <= 0)
        ) {
          break;
        }
        if (Math.hypot(pev.clientX - prevClientX, pev.clientY - prevClientY) > MAX_STEP_DISTANCE_PX) {
          break;
        }
        const predPt = toWorldPointFast(pev, false, true);
        if (!predPt) continue;
        const predDist = Math.hypot(predPt.x - prevPt.x, predPt.y - prevPt.y);
        if (predDist > maxPredWorld || predDist < 0.3 / Math.max(0.25, safeZoom)) {
          continue;
        }
        prevR = renderLiveSegment(predCtx, stroke, prevPt, predPt, predPt, prevR, prevR);
        prevPt = predPt;
        prevClientX = pev.clientX;
        prevClientY = pev.clientY;
        drewAny = true;
      }
      if (drewAny) {
        predDirtyRef.current = true;
      }
    },
    [isValidCanvasClientEvent, toWorldPointFast]
  );

  // Direct DOM update for circular eraser cursor in screen pixels — ZERO React re-renders!

  const showCursorRingDirect = useCallback(
    (
      clientX: number,
      clientY: number,
      radiusScreenPx: number,
      kind: ActiveEraseKind
    ) => {
      const el = cursorRingRef.current;
      if (!el) return;
      const rect = cachedRectRef.current;
      if (rect.width <= 0 || rect.height <= 0) return;

      const xPx = clientX - rect.left;
      const yPx = clientY - rect.top;
      const diameterPx = Math.max(20, radiusScreenPx * 2);

      el.style.display = "block";
      el.style.left = `${xPx}px`;
      el.style.top = `${yPx}px`;
      el.style.width = `${diameterPx}px`;
      el.style.height = `${diameterPx}px`;
      el.style.transform = "translate3d(-50%, -50%, 0)";

      if (kind === "palm" || kind === "hand") {
        el.style.borderColor = "#fbbf24";
        el.style.backgroundColor = "rgba(251, 191, 36, 0.22)";
        el.style.boxShadow = "0 0 24px rgba(251, 191, 36, 0.5)";
      } else {
        el.style.borderColor = "#fb7185";
        el.style.backgroundColor = "rgba(244, 63, 94, 0.16)";
        el.style.boxShadow = "0 0 18px rgba(244, 63, 94, 0.35)";
      }

      const badge = cursorBadgeRef.current;
      if (badge) {
        if (kind === "palm" || kind === "hand") {
          badge.style.display = "inline-block";
          badge.textContent =
            kind === "hand"
              ? propsRef.current.handLabel
              : propsRef.current.palmLabel;
          badge.style.backgroundColor = "#f59e0b";
        } else {
          badge.style.display = "none";
        }
      }
    },
    []
  );

  const hideCursorRingDirect = useCallback(() => {
    const el = cursorRingRef.current;
    if (el) el.style.display = "none";
  }, []);

  const isBroadPalmContact = (
    e: PointerWithRadius & { nativeEvent?: unknown },
    thresholdPx = propsRef.current.handEraseThresholdPx
  ): boolean => {
    if (e.pointerType === "pen") return false;
    const maxDim = Math.max(e.width || 0, e.height || 0);
    const maxRadius = Math.max(getPointerRadiusX(e), getPointerRadiusY(e));
    const radiusThreshold = thresholdPx * 0.5;
    if (maxRadius > 0 && maxRadius > radiusThreshold) return true;
    return maxDim > thresholdPx;
  };

  const canTriggerHandErase = (): boolean => {
    const p = propsRef.current;
    const stylusRecentlyUsed =
      stylusDownRef.current ||
      (lastStylusTimeRef.current > 0 &&
        Date.now() - lastStylusTimeRef.current < STYLUS_RECENCY_MS);
    return p.handEraseMode || stylusRecentlyUsed || p.activeTool === "eraser";
  };

  const computeHandClusterRadiusPx = (spread: number, maxContactSize: number): number => {
    const p = propsRef.current;
    const basePx = mmToLogicalPx(p.eraserSizeMm) * 1.1;
    return Math.max(
      32,
      Math.min(92, Math.max(basePx, spread * 0.65, maxContactSize * 1.15))
    );
  };

  const beginEraseSession = useCallback(
    (pointerId: number, kind: ActiveEraseKind) => {
      activePanPointerIdRef.current = null;
      lastPanPointRef.current = null;
      twoFingerGestureActiveRef.current = false;
      lastPinchRef.current = null;
      onEraseActiveChange?.(true);

      if (activeEraseKindRef.current === "none") {
        eraseSnapshotRef.current = strokesRef.current;
        workingStrokesRef.current = strokesRef.current;
        eraseDirtyRef.current = false;
        eraseDeletedIdsRef.current.clear();
        eraseUpsertedMapRef.current.clear();
      }
      activeErasePointerIdRef.current = pointerId;
      activeEraseKindRef.current = kind;
    },
    [onEraseActiveChange]
  );

  const getEraseKindForEvent = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): {
      kind: ActiveEraseKind;
      radiusScreenPx: number;
    } => {
      // STRICT LOCKOUT: Never erase during any active 2-finger pinch/pan gesture!
      if (
        !handClusterEraseActiveRef.current &&
        (twoFingerGestureActiveRef.current ||
          (e.pointerType === "touch" && touchPointersRef.current.size === 2))
      ) {
        return { kind: "none", radiusScreenPx: 0 };
      }

      const p = propsRef.current;
      const thresholdPx = p.handEraseThresholdPx ?? DEFAULT_PALM_THRESHOLD_PX;
      const contactSize = getContactSize(e);
      const effectiveThreshold = p.handEraseMode
        ? Math.max(10, thresholdPx)
        : Math.max(16, thresholdPx);
      const isWideContact = isBroadPalmContact(e, effectiveThreshold);
      const stylusTailEraser = e.pointerType === "pen" && (e.buttons & 32) !== 0;

      // 1. Stylus tail eraser button always erases
      if (stylusTailEraser) {
        return {
          kind: "standard",
          radiusScreenPx: Math.max(10, mmToLogicalPx(p.eraserSizeMm) * 0.6),
        };
      }

      // 2. Single broad contact triggers Back-of-Hand / Palm / Pinky Erase
      if (e.pointerType === "touch" && touchPointersRef.current.size === 1 && isWideContact) {
        if (canTriggerHandErase()) {
          const palmRadius = Math.max(
            26,
            Math.min(
              84,
              Math.max(mmToLogicalPx(p.eraserSizeMm) * 0.95, contactSize * 1.15)
            )
          );
          return { kind: "palm", radiusScreenPx: palmRadius };
        }
      }

      // 3. Explicit Eraser Tool (pen, mouse, or any single touch when Eraser tool is selected)
      if (p.activeTool === "eraser") {
        if (e.pointerType !== "touch" || touchPointersRef.current.size <= 1) {
          return {
            kind: "standard",
            radiusScreenPx: Math.max(8, mmToLogicalPx(p.eraserSizeMm) * 0.55),
          };
        }
      }

      return { kind: "none", radiusScreenPx: 0 };
    },
    []
  );

  const applyEraseAt = useCallback(
    (pt: StrokePoint, radiusWorld: number, kind: ActiveEraseKind) => {
      const mode: EraserMode =
        kind === "palm" || kind === "hand" ? "precision" : propsRef.current.eraserMode;
      const currentList = workingStrokesRef.current;
      let changed = false;
      const nextList: StrokeRecord[] = [];

      for (let i = 0; i < currentList.length; i++) {
        const stroke = currentList[i];
        if (mode === "stroke") {
          if (doesCircleHitStroke(stroke, pt.x, pt.y, radiusWorld)) {
            eraseDeletedIdsRef.current.add(stroke.id);
            eraseUpsertedMapRef.current.delete(stroke.id);
            changed = true;
          } else {
            nextList.push(stroke);
          }
        } else {
          const splitResult = splitStrokeByEraserCircle(
            stroke,
            pt.x,
            pt.y,
            radiusWorld,
            () => genId("str")
          );
          if (splitResult === null) {
            nextList.push(stroke);
          } else {
            changed = true;
            if (splitResult.length === 0) {
              eraseDeletedIdsRef.current.add(stroke.id);
              eraseUpsertedMapRef.current.delete(stroke.id);
            } else {
              for (const piece of splitResult) {
                nextList.push(piece);
                eraseUpsertedMapRef.current.set(piece.id, piece);
              }
            }
          }
        }
      }

      if (changed) {
        eraseDirtyRef.current = true;
        workingStrokesRef.current = nextList;
        scheduleCommittedRedraw(nextList);
      }
    },
    [scheduleCommittedRedraw]
  );

  const commitActiveErase = useCallback(() => {
    const dirty = eraseDirtyRef.current;
    const snapshot = eraseSnapshotRef.current ?? strokesRef.current;
    const next = workingStrokesRef.current;
    const deletedIds = Array.from(eraseDeletedIdsRef.current);
    const upserted = Array.from(eraseUpsertedMapRef.current.values());

    activeErasePointerIdRef.current = null;
    activeEraseKindRef.current = "none";
    handClusterEraseActiveRef.current = false;
    eraseSnapshotRef.current = null;
    eraseDirtyRef.current = false;
    eraseDeletedIdsRef.current.clear();
    eraseUpsertedMapRef.current.clear();
    onEraseActiveChange?.(false);

    if (dirty) {
      strokesRef.current = next;
      redrawCommittedLayers(next);
      onStrokesMutated(
        propsRef.current.pageId,
        next,
        deletedIds,
        upserted,
        true,
        snapshot
      );
    }
  }, [onEraseActiveChange, onStrokesMutated, redrawCommittedLayers]);

  const cancelActiveEraseForPinch = useCallback(() => {
    // CRITICAL: Never cancel palm or back-of-hand erase to switch into pinch/pan!
    if (
      activeEraseKindRef.current === "none" ||
      activeEraseKindRef.current === "palm" ||
      activeEraseKindRef.current === "hand" ||
      handClusterEraseActiveRef.current
    ) {
      return;
    }
    const snapshot = eraseSnapshotRef.current;
    activeErasePointerIdRef.current = null;
    activeEraseKindRef.current = "none";
    eraseSnapshotRef.current = null;
    eraseDirtyRef.current = false;
    eraseDeletedIdsRef.current.clear();
    eraseUpsertedMapRef.current.clear();
    onEraseActiveChange?.(false);
    if (snapshot) {
      workingStrokesRef.current = snapshot;
      redrawCommittedLayers(snapshot);
    }
    hideCursorRingDirect();
  }, [hideCursorRingDirect, onEraseActiveChange, redrawCommittedLayers]);

  const cancelActiveDrawForGesture = useCallback(() => {
    if (
      !isDrawingRef.current &&
      activePointerIdRef.current === null &&
      activeDrawPointerIdRef.current === null &&
      !activeStrokeRef.current
    ) {
      return;
    }
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activeDrawPointerIdRef.current = null;
    activeDrawPointerTypeRef.current = null;
    lastRawScreenPtRef.current = null;
    consecutiveJumpCountRef.current = 0;
    currentPointsRef.current = [];
    activeStrokeRef.current = null;
    clearLiveCanvasImmediate();
  }, [clearLiveCanvasImmediate]);

  const finalizeActiveDrawStroke = useCallback(() => {
    const finished = activeStrokeRef.current;
    if (isInkDiagEnabled() && finished) {
      logInkDiag({
        kind: "finalize",
        strokeId: finished.id,
        pointerId: activeDrawPointerIdRef.current ?? undefined,
        pointerType: activeDrawPointerTypeRef.current ?? undefined,
        pointIndex: finished.points.length,
        note: `pts=${finished.points.length}`,
      });
    }
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activeDrawPointerIdRef.current = null;
    activeDrawPointerTypeRef.current = null;
    lastRawScreenPtRef.current = null;
    consecutiveJumpCountRef.current = 0;
    currentPointsRef.current = [];
    activeStrokeRef.current = null;
    if (rafLiveRef.current !== null) {
      cancelAnimationFrame(rafLiveRef.current);
      rafLiveRef.current = null;
    }

    if (finished && finished.points.length > 0) {
      const p = propsRef.current;
      const nextList = [...workingStrokesRef.current, finished];
      workingStrokesRef.current = nextList;
      strokesRef.current = nextList;
      // Draw finished stroke directly onto the committed layer AND clear active overlay
      // in the exact same synchronous turn -> ZERO flicker, ZERO double-alpha flash, ZERO full-screen redraw!
      drawSingleStrokeToCommitted(finished);
      committedStrokesRef.current = nextList.slice();
      clearLiveCanvasImmediate();
      onStrokeComplete(p.pageId, finished);
    } else {
      clearLiveCanvasImmediate();
    }
  }, [clearLiveCanvasImmediate, drawSingleStrokeToCommitted, onStrokeComplete]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const nowMs = Date.now();
    const p = propsRef.current;
    const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;

    // 1. STRICT PALM REJECTION: While stylus/pen is actively touching the glass,
    //    reject ALL non-pen events (touch & synthetic mouse) immediately!
    if (e.pointerType === "pen") {
      // A real pen pointerdown proves any prior active stroke already ended — even if OS reused the SAME pointerId!
      if (isDrawingRef.current && activeDrawPointerTypeRef.current === "pen") {
        finalizeActiveDrawStroke();
      } else if (isDrawingRef.current && activeDrawPointerTypeRef.current === "touch") {
        // Palm/finger started drawing milliseconds before pen landed -> discard stray touch stroke!
        cancelActiveDrawForGesture();
      }
      // Clear any stale touch contacts & cancel stray pan/pinch when pen takes exclusive ownership
      touchPointersRef.current.clear();
      if (activePanPointerIdRef.current !== null) {
        activePanPointerIdRef.current = null;
        lastPanPointRef.current = null;
      }
      twoFingerGestureActiveRef.current = false;
      lastPinchRef.current = null;
      if (activeEraseKindRef.current === "palm" || activeEraseKindRef.current === "hand" || handClusterEraseActiveRef.current) {
        commitActiveErase();
        hideCursorRingDirect();
      }
      lastPenTimestampRef.current = nowMs;
      lastStylusTimeRef.current = nowMs;
      stylusDownRef.current = true;
      activePenPointerIdRef.current = e.pointerId;
    } else if (stylusDownRef.current) {
      return;
    }

    // 2. Track multi-touch contacts BEFORE single-pointer draw lock so Pinch-to-Zoom & Two-Finger Pan
    //    and 3+ Back-of-Hand Erase ALWAYS work across ALL tools (Pen, Highlighter, Eraser, Select, Text)
    //    and ALL modes (Regular Paper, Notebooks, PDF, Surround, Split Whiteboard)!
    if (e.pointerType === "touch") {
      touchPointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        contactSize: getContactSize(e),
      });

      const count = touchPointersRef.current.size;

      // 3+ SIMULTANEOUS CONTACTS = BACK-OF-HAND / SIDE-OF-HAND ERASE (FREEZES PAN!)
      if (count >= HAND_CLUSTER_MIN_CONTACTS && canTriggerHandErase()) {
        e.preventDefault();
        cancelActiveDrawForGesture();
        refreshCachedRect();
        getOrInitContexts();
        handClusterEraseActiveRef.current = true;
        beginEraseSession(e.pointerId, "hand");

        const { cx, cy, spread, maxContactSize } = computeTouchCentroid(
          touchPointersRef.current
        );
        const radiusScreenPx = computeHandClusterRadiusPx(spread, maxContactSize);
        const pt = toWorldPointFast({ clientX: cx, clientY: cy, pointerType: "touch" }, true);
        if (pt) {
          showCursorRingDirect(cx, cy, radiusScreenPx, "hand");
          applyEraseAt(pt, radiusScreenPx / safeZoom, "hand");
        }
        return;
      }

      // If palm or hand-cluster erase is already active, keep erasing and STRICTLY freeze panning!
      if (
        handClusterEraseActiveRef.current ||
        activeEraseKindRef.current === "palm" ||
        activeEraseKindRef.current === "hand"
      ) {
        e.preventDefault();
        const { cx, cy, spread, maxContactSize } = computeTouchCentroid(
          touchPointersRef.current
        );
        const radiusScreenPx = handClusterEraseActiveRef.current
          ? computeHandClusterRadiusPx(spread, maxContactSize)
          : Math.max(
              26,
              Math.min(84, Math.max(mmToLogicalPx(p.eraserSizeMm) * 0.95, maxContactSize * 1.15))
            );
        const pt = toWorldPointFast({ clientX: cx, clientY: cy, pointerType: "touch" }, true);
        if (pt) {
          const kind = handClusterEraseActiveRef.current ? "hand" : "palm";
          showCursorRingDirect(cx, cy, radiusScreenPx, kind);
          applyEraseAt(pt, radiusScreenPx / safeZoom, kind);
        }
        return;
      }

      const penActiveOrRecent =
        stylusDownRef.current ||
        (lastPenTimestampRef.current > 0 &&
          nowMs - lastPenTimestampRef.current < PALM_REJECTION_WINDOW_MS) ||
        (lastPenHoverTimestampRef.current > 0 &&
          nowMs - lastPenHoverTimestampRef.current < PEN_HOVER_PALM_WINDOW_MS);

      // EXACTLY 2 FINGERS = PINCH-TO-ZOOM & TWO-FINGER PAN (only when NOT palm/hand erasing
      // AND NOT writing/hovering with the stylus, AND both touches are fine fingertips — never a resting palm!)
      if (count === 2 && !penActiveOrRecent) {
        const pts = Array.from(touchPointersRef.current.values());
        const sep = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const bothFineFingers =
          pts[0].contactSize <= FINE_FINGER_MAX_CONTACT_PX &&
          pts[1].contactSize <= FINE_FINGER_MAX_CONTACT_PX;
        if (bothFineFingers && (sep > TWO_FINGER_MIN_SEP_PX || twoFingerGestureActiveRef.current)) {
          e.preventDefault();
          twoFingerGestureActiveRef.current = true;
          cancelActiveDrawForGesture();
          cancelActiveEraseForPinch();
          refreshCachedRect();
          const rect = cachedRectRef.current;
          lastPinchRef.current = {
            dist: Math.max(10, sep),
            cx: (pts[0].x + pts[1].x) * 0.5 - rect.left,
            cy: (pts[0].y + pts[1].y) * 0.5 - rect.top,
          };
          hideCursorRingDirect();
          return;
        }
      }

      if (twoFingerGestureActiveRef.current) {
        return;
      }
    }

    // 3. Strict Single-Pointer Draw Lock with same-pointerId & stale-lock recovery
    if (isDrawingRef.current) {
      const samePointer =
        activePointerIdRef.current !== null &&
        e.pointerId === activePointerIdRef.current;
      const stale = nowMs - lastDrawEventTimeRef.current > STALE_DRAW_LOCK_MS;
      if (samePointer || stale) {
        finalizeActiveDrawStroke();
      } else {
        if (isInkDiagEnabled()) {
          logInkDiag({
            kind: "ignored-down",
            strokeId: activeStrokeRef.current?.id ?? null,
            pointerId: e.pointerId,
            pointerType: e.pointerType,
            buttons: e.buttons,
            clientX: e.clientX,
            clientY: e.clientY,
            pressure: e.pressure,
            note: `activeId=${activePointerIdRef.current} dt=${nowMs - lastDrawEventTimeRef.current}ms`,
          });
        }
        return;
      }
    }

    const recentlyUsedPen =
      (lastPenTimestampRef.current > 0 &&
        nowMs - lastPenTimestampRef.current < PALM_REJECTION_WINDOW_MS) ||
      (lastPenHoverTimestampRef.current > 0 &&
        nowMs - lastPenHoverTimestampRef.current < PEN_HOVER_PALM_WINDOW_MS);

    // Let clicks pass through to the interactive Text Box layer when Text tool is active
    if (p.activeTool === "text" && !p.spacePressed && e.pointerType !== "pen") {
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;

    // Auto-dismiss any open popovers/menus while keeping this very stroke alive!
    onStrokeStart?.();

    // Refresh bounding rect once on pointerdown (zero layout thrash during pointermove!)
    refreshCachedRect();
    getOrInitContexts();

    onFocusPage?.(p.pageId);

    // Evaluate erase intent (broad single palm/pinky or explicit eraser / stylus tail)
    const { kind, radiusScreenPx } = getEraseKindForEvent(e);

    if (kind !== "none") {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore synthetic pointer capture errors
      }
      beginEraseSession(e.pointerId, kind);
      const pt = toWorldPointFast(e, true);
      if (pt) {
        const radiusWorld = radiusScreenPx / safeZoom;
        showCursorRingDirect(e.clientX, e.clientY, radiusScreenPx, kind);
        applyEraseAt(pt, radiusWorld, kind);
      }
      return;
    }

    // Reject stray single fine finger touch right after lifting/hovering the pen (prevents accidental dots/lines)
    if (e.pointerType === "touch" && recentlyUsedPen) {
      return;
    }

    // Pan mode (Hand/Select tool or Space+drag) — STRICTLY frozen during erase!
    if (
      activeEraseKindRef.current === "none" &&
      !handClusterEraseActiveRef.current &&
      (p.spacePressed || (p.activeTool === "select" && e.pointerType !== "pen")) &&
      !(p.handEraseMode && e.pointerType === "pen")
    ) {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore synthetic pointer capture errors
      }
      activePanPointerIdRef.current = e.pointerId;
      lastPanPointRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    // Start zero-delay world-space stroke on dedicated Active Stroke Canvas Overlay
    const shouldDraw =
      p.activeTool === "pen" ||
      p.activeTool === "highlighter" ||
      (p.handEraseMode && e.pointerType === "pen");

    if (shouldDraw) {
      e.preventDefault();
      const firstPoint = toWorldPointFast(e);
      if (!firstPoint) {
        if (e.pointerType === "pen") {
          stylusDownRef.current = false;
          activePenPointerIdRef.current = null;
        }
        return;
      }
      cancelScheduledLiveClear();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore synthetic pointer capture errors
      }

      // Strict Clean Stroke Lifecycle & Single-Pointer + PointerType Lock
      isDrawingRef.current = true;
      activePointerIdRef.current = e.pointerId;
      activeDrawPointerIdRef.current = e.pointerId;
      activeDrawPointerTypeRef.current = e.pointerType;
      lastRawScreenPtRef.current = { x: e.clientX, y: e.clientY, t: nowMs };
      lastDrawEventTimeRef.current = nowMs;
      consecutiveJumpCountRef.current = 0;
      const freshPoints: StrokePoint[] = [firstPoint];
      currentPointsRef.current = freshPoints;

      const stroke: StrokeRecord = {
        id: genId("str"),
        pageId: p.pageId,
        notebookId: p.notebookId,
        ...(p.resolveStrokeCoordSpace
          ? { coordSpace: p.resolveStrokeCoordSpace(firstPoint) }
          : {}),
        ...(typeof p.workspacePageNumber === "number"
          ? { workspacePageNumber: p.workspacePageNumber }
          : {}),
        brushId: p.activeBrush.id,
        color: p.activeColor,
        width: mmToLogicalPx(p.brushWidthMm),
        opacity: p.brushOpacity,
        points: freshPoints,
        blendMode: p.activeBrush.blendMode,
        layer: p.activeBrush.layer,
        stabilization: p.brushStabilization,
        dashPattern: p.activeBrush.dashPattern,
        nibAngleDeg: p.brushNibAngleDeg ?? p.activeBrush.nibAngleDeg,
        nibRatio: p.activeBrush.nibRatio,
        grainStrength: p.brushGrainStrength ?? p.activeBrush.grainStrength,
        glowBlur: p.brushGlowBlur ?? p.activeBrush.glowBlur,
        pressureCurve: p.brushPressureCurve ?? p.activeBrush.pressureCurve,
        pressureSensitivity:
          p.brushPressureSensitivity ?? p.activeBrush.pressureSensitivity,
        renderStyle: p.activeBrush.renderStyle,
        createdAt: Date.now(),
      };
      activeStrokeRef.current = stroke;
      initLiveLayerForStroke(stroke, firstPoint);
      if (isInkDiagEnabled()) {
        let captured = false;
        try {
          captured = Boolean(e.currentTarget.hasPointerCapture?.(e.pointerId));
        } catch {
          captured = false;
        }
        const lm = liveCtxRef.current ? liveCtxRef.current.getTransform() : null;
        logInkDiag({
          kind: "down",
          strokeId: stroke.id,
          pointerId: e.pointerId,
          pointerType: e.pointerType,
          buttons: e.buttons,
          clientX: e.clientX,
          clientY: e.clientY,
          worldX: firstPoint.x,
          worldY: firstPoint.y,
          pressure: e.pressure,
          tiltX: e.tiltX,
          tiltY: e.tiltY,
          pointIndex: 0,
          captured,
          rectLeft: cachedRectRef.current.left,
          rectTop: cachedRectRef.current.top,
          rectW: cachedRectRef.current.width,
          rectH: cachedRectRef.current.height,
          zoom: safeZoom,
          panX: p.panX,
          panY: p.panY,
          dpr: cachedDprRef.current,
          liveMatrix: lm ? `${lm.a.toFixed(3)},${lm.d.toFixed(3)},${lm.e.toFixed(1)},${lm.f.toFixed(1)}` : "none",
        });
      }
    } else if (e.pointerType === "pen") {
      stylusDownRef.current = false;
      activePenPointerIdRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const nowMs = Date.now();
    // 0. Record pen hover timestamp so a palm landing right before pen tip down doesn't draw stray ink
    if (e.pointerType === "pen") {
      lastPenHoverTimestampRef.current = nowMs;
      lastStylusTimeRef.current = nowMs;
    }

    // 1. STRICT PALM REJECTION: while pen is actively down, ignore ALL non-pen events immediately!
    if (stylusDownRef.current && e.pointerType !== "pen") {
      return;
    }

    const p = propsRef.current;
    const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;
    const effectivePalmThreshold = p.handEraseMode
      ? Math.max(10, p.handEraseThresholdPx ?? DEFAULT_PALM_THRESHOLD_PX)
      : Math.max(16, p.handEraseThresholdPx ?? DEFAULT_PALM_THRESHOLD_PX);

    // 2. Track multi-touch contacts BEFORE single-pointer draw lock so Pinch-to-Zoom & Two-Finger Pan
    //    and 3+ Back-of-Hand Erase respond seamlessly even when Pen/Highlighter tool is selected!
    if (e.pointerType === "touch" && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        contactSize: getContactSize(e),
      });

      const count = touchPointersRef.current.size;

      // ACTIVE 3+ BACK-OF-HAND CLUSTER ERASE (Pan stays completely frozen!)
      if (handClusterEraseActiveRef.current || (count >= HAND_CLUSTER_MIN_CONTACTS && canTriggerHandErase())) {
        e.preventDefault();
        if (!handClusterEraseActiveRef.current) {
          cancelActiveDrawForGesture();
          handClusterEraseActiveRef.current = true;
          beginEraseSession(e.pointerId, "hand");
        }
        const { cx, cy, spread, maxContactSize } = computeTouchCentroid(
          touchPointersRef.current
        );
        const radiusScreenPx = computeHandClusterRadiusPx(spread, maxContactSize);
        const pt = toWorldPointFast({ clientX: cx, clientY: cy, pointerType: "touch" }, true);
        if (pt) {
          showCursorRingDirect(cx, cy, radiusScreenPx, "hand");
          applyEraseAt(pt, radiusScreenPx / safeZoom, "hand");
        }
        return;
      }

      // If palm or hand erase is already active, continue erasing centroid & STRICTLY freeze panning!
      if (activeEraseKindRef.current === "palm" || activeEraseKindRef.current === "hand") {
        e.preventDefault();
        const { cx, cy, spread, maxContactSize } = computeTouchCentroid(
          touchPointersRef.current
        );
        const radiusScreenPx = Math.max(
          26,
          Math.min(84, Math.max(mmToLogicalPx(p.eraserSizeMm) * 0.95, maxContactSize * 1.15))
        );
        const pt = toWorldPointFast({ clientX: cx, clientY: cy, pointerType: "touch" }, true);
        if (pt) {
          showCursorRingDirect(cx, cy, radiusScreenPx, activeEraseKindRef.current);
          applyEraseAt(pt, radiusScreenPx / safeZoom, activeEraseKindRef.current);
        }
        void spread;
        return;
      }

      const penActiveOrRecent =
        stylusDownRef.current ||
        (lastPenTimestampRef.current > 0 &&
          nowMs - lastPenTimestampRef.current < PALM_REJECTION_WINDOW_MS) ||
        (lastPenHoverTimestampRef.current > 0 &&
          nowMs - lastPenHoverTimestampRef.current < PEN_HOVER_PALM_WINDOW_MS);

      // 2-FINGER PINCH-TO-ZOOM & TWO-FINGER PAN (only when NOT erasing & NOT writing/hovering with pen!)
      if (count === 2 && activeEraseKindRef.current === "none" && !penActiveOrRecent) {
        const pts = Array.from(touchPointersRef.current.values());
        const sep = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const bothFineFingers =
          pts[0].contactSize <= FINE_FINGER_MAX_CONTACT_PX &&
          pts[1].contactSize <= FINE_FINGER_MAX_CONTACT_PX;

        if (bothFineFingers && (sep > TWO_FINGER_MIN_SEP_PX || twoFingerGestureActiveRef.current)) {
          e.preventDefault();
          if (!twoFingerGestureActiveRef.current) {
            twoFingerGestureActiveRef.current = true;
            cancelActiveDrawForGesture();
            cancelActiveEraseForPinch();
            refreshCachedRect();
            const rect = cachedRectRef.current;
            lastPinchRef.current = {
              dist: Math.max(10, sep),
              cx: (pts[0].x + pts[1].x) * 0.5 - rect.left,
              cy: (pts[0].y + pts[1].y) * 0.5 - rect.top,
            };
            hideCursorRingDirect();
            return;
          }

          if (lastPinchRef.current) {
            const rect = cachedRectRef.current;
            const dist = Math.max(10, sep);
            const cx = (pts[0].x + pts[1].x) * 0.5 - rect.left;
            const cy = (pts[0].y + pts[1].y) * 0.5 - rect.top;
            const scaleFactor = dist / lastPinchRef.current.dist;
            const dx = cx - lastPinchRef.current.cx;
            const dy = cy - lastPinchRef.current.cy;
            lastPinchRef.current = { dist, cx, cy };
            onPinchTransform?.({
              scaleFactor: p.canvasLocked ? undefined : scaleFactor,
              dx,
              dy,
              anchorX: cx,
              anchorY: cy,
            });
          }
          return;
        }
      }

      if (twoFingerGestureActiveRef.current) {
        return;
      }
    }

    // 3. Strict Single-Pointer + PointerType Lock during active stroke:
    //    immediately reject any mismatched pointerId or pointerType!
    if (
      isDrawingRef.current &&
      activePointerIdRef.current !== null &&
      (e.pointerId !== activePointerIdRef.current ||
        (activeDrawPointerTypeRef.current !== null &&
          e.pointerType !== activeDrawPointerTypeRef.current))
    ) {
      return;
    }

    // Dynamic mid-touch upgrade to broad single palm/pinky erase (pan frozen immediately!)
    if (
      !twoFingerGestureActiveRef.current &&
      !handClusterEraseActiveRef.current &&
      touchPointersRef.current.size === 1 &&
      activeDrawPointerIdRef.current === e.pointerId &&
      activeErasePointerIdRef.current === null &&
      e.pointerType === "touch" &&
      isBroadPalmContact(e, effectivePalmThreshold) &&
      canTriggerHandErase()
    ) {
      cancelActiveDrawForGesture();
      beginEraseSession(e.pointerId, "palm");
    }

    // Handle active single-pointer Pan (Hand/Select tool or Spacebar) — strictly frozen while erasing!
    if (
      activeEraseKindRef.current === "none" &&
      !handClusterEraseActiveRef.current &&
      activePanPointerIdRef.current === e.pointerId &&
      lastPanPointRef.current
    ) {
      e.preventDefault();
      const dx = e.clientX - lastPanPointRef.current.x;
      const dy = e.clientY - lastPanPointRef.current.y;
      lastPanPointRef.current = { x: e.clientX, y: e.clientY };
      onPinchTransform?.({ dx, dy });
      return;
    }

    const native = (e.nativeEvent ?? e) as PointerEventWithPredictions;
    const coalesced =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : [];
    const events = coalesced.length > 0 ? [...coalesced] : [native];
    if (coalesced.length > 0 && native) {
      const lastCoalesced = coalesced[coalesced.length - 1];
      if (
        !lastCoalesced ||
        lastCoalesced.clientX !== native.clientX ||
        lastCoalesced.clientY !== native.clientY
      ) {
        events.push(native);
      }
    }

    // Handle active standard / single-palm Erase pointer (panning X/Y stays locked!)
    if (
      !twoFingerGestureActiveRef.current &&
      !handClusterEraseActiveRef.current &&
      activeErasePointerIdRef.current === e.pointerId &&
      activeEraseKindRef.current !== "none"
    ) {
      e.preventDefault();
      const kind = activeEraseKindRef.current;
      const contactSize = getContactSize(e);
      const radiusScreenPx =
        kind === "palm"
          ? Math.max(
              26,
              Math.min(
                84,
                Math.max(mmToLogicalPx(p.eraserSizeMm) * 0.95, contactSize * 1.15)
              )
            )
          : Math.max(8, mmToLogicalPx(p.eraserSizeMm) * 0.55);

      const radiusWorld = radiusScreenPx / safeZoom;
      showCursorRingDirect(e.clientX, e.clientY, radiusScreenPx, kind);
      for (let i = 0; i < events.length; i++) {
        const pt = toWorldPointFast(events[i], true);
        if (pt) {
          applyEraseAt(pt, radiusWorld, kind);
        }
      }
      return;
    }

    // Handle active Draw pointer:
    // - Hover/lifted stylus guard (buttons === 0 && pressure <= 0) stops missed-pointerup upward trails
    // - Strict pointerId + pointerType validation on EVERY coalesced event
    // - Live canvas camera transform enforced once per frame (never stale/identity after resize)
    // - 80px single-frame Spike / Teleport Rejection (ignores glitches & skips predicted tail!)
    // - Append ONLY the newest smooth Bezier ribbon segment onto the Active Stroke Canvas Overlay
    if (
      isDrawingRef.current &&
      activePointerIdRef.current === e.pointerId &&
      activeDrawPointerIdRef.current === e.pointerId &&
      activeStrokeRef.current
    ) {
      e.preventDefault();
      const expectedId = activeDrawPointerIdRef.current;
      const expectedType = activeDrawPointerTypeRef.current;

      // Hover / lifted active stylus after a missed or delayed pointerup: finalize immediately!
      if (
        expectedType === "pen" &&
        e.pointerType === "pen" &&
        e.buttons === 0 &&
        (!Number.isFinite(e.pressure) || e.pressure <= 0)
      ) {
        stylusDownRef.current = false;
        activePenPointerIdRef.current = null;
        const liftNow = Date.now();
        lastPenTimestampRef.current = liftNow;
        lastStylusTimeRef.current = liftNow;
        finalizeActiveDrawStroke();
        return;
      }

      lastDrawEventTimeRef.current = nowMs;
      const stroke = activeStrokeRef.current;
      const liveCtx = liveCtxRef.current;
      if (liveCtx) {
        const dpr = cachedDprRef.current;
        liveCtx.setTransform(
          dpr * safeZoom,
          0,
          0,
          dpr * safeZoom,
          dpr * p.panX,
          dpr * p.panY
        );
      }
      const brush = getBrushById(stroke.brushId);
      const stab = p.brushStabilization;
      const minStepWorld = Math.max(0.08, 0.35 / Math.max(0.25, safeZoom));
      let hadRejectedSpike = false;

      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (!ev) continue;
        // Ignore any rogue event from a different pointerId or pointerType inside coalesced batch
        if (typeof ev.pointerId === "number" && ev.pointerId !== expectedId) continue;
        if (expectedType && ev.pointerType && ev.pointerType !== expectedType) continue;
        if (
          expectedType === "pen" &&
          typeof ev.buttons === "number" &&
          ev.buttons === 0 &&
          (!Number.isFinite(ev.pressure) || ev.pressure <= 0)
        ) {
          stylusDownRef.current = false;
          activePenPointerIdRef.current = null;
          const liftNow = Date.now();
          lastPenTimestampRef.current = liftNow;
          lastStylusTimeRef.current = liftNow;
          finalizeActiveDrawStroke();
          return;
        }
        if (!isValidCanvasClientEvent(ev)) {
          hadRejectedSpike = true;
          continue;
        }

        // SPIKE / TELEPORT REJECTION (80px in a single frame):
        // Immediately ignore unreasonable coordinate jumps (e.g., (0, y) or (x, 0) digitizer glitches)
        const lastRaw = lastRawScreenPtRef.current;
        if (lastRaw) {
          const screenDist = Math.hypot(ev.clientX - lastRaw.x, ev.clientY - lastRaw.y);
          const dtMs = Math.max(0, nowMs - lastRaw.t);
          if (screenDist > MAX_STEP_DISTANCE_PX) {
            hadRejectedSpike = true;
            if (isInkDiagEnabled()) {
              logInkDiag({
                kind: "spike-reject",
                strokeId: stroke.id,
                pointerId: ev.pointerId,
                pointerType: ev.pointerType,
                buttons: ev.buttons,
                clientX: ev.clientX,
                clientY: ev.clientY,
                screenJump: screenDist,
                note: `dtMs=${dtMs} count=${consecutiveJumpCountRef.current + 1}`,
              });
            }
            if (dtMs > SPIKE_FRAME_WINDOW_MS) {
              // Stylus clearly relocated after a dropped pointerup -> cleanly end old stroke without connecting!
              finalizeActiveDrawStroke();
              return;
            }
            consecutiveJumpCountRef.current += 1;
            if (consecutiveJumpCountRef.current >= MAX_CONSECUTIVE_JUMPS) {
              finalizeActiveDrawStroke();
              return;
            }
            continue;
          }
        }

        // Convert to world coordinates (clamp smoothly to edge when writing on bounded PDF page)
        const rawPt = toWorldPointFast(ev, false, true);
        if (!rawPt) continue;

        const pts = currentPointsRef.current;
        if (pts.length === 0) continue;
        const prev = pts[pts.length - 1];
        const dist = Math.hypot(rawPt.x - prev.x, rawPt.y - prev.y);

        if (isInkDiagEnabled()) {
          const lm = liveCtx ? liveCtx.getTransform() : null;
          logInkDiag({
            kind: events.length > 1 ? "coalesced" : "move",
            strokeId: stroke.id,
            pointerId: ev.pointerId,
            pointerType: ev.pointerType,
            buttons: ev.buttons,
            clientX: ev.clientX,
            clientY: ev.clientY,
            worldX: rawPt.x,
            worldY: rawPt.y,
            pressure: ev.pressure,
            tiltX: ev.tiltX,
            tiltY: ev.tiltY,
            pointIndex: pts.length,
            screenJump: lastRaw ? Math.hypot(ev.clientX - lastRaw.x, ev.clientY - lastRaw.y) : 0,
            worldJump: dist,
            zoom: safeZoom,
            panX: p.panX,
            panY: p.panY,
            dpr: cachedDprRef.current,
            liveMatrix: lm ? `${lm.a.toFixed(3)},${lm.d.toFixed(3)},${lm.e.toFixed(1)},${lm.f.toFixed(1)}` : "none",
          });
        }

        consecutiveJumpCountRef.current = 0;
        lastRawScreenPtRef.current = { x: ev.clientX, y: ev.clientY, t: nowMs };
        if (dist < minStepWorld) continue;

        const prevPrev = pts.length >= 2 ? pts[pts.length - 2] : undefined;
        const nextPt = smoothNextPoint(prev, rawPt, stab, prevPrev);
        pts.push(nextPt);

        if (liveCtx) {
          const segDist = Math.hypot(nextPt.x - prev.x, nextPt.y - prev.y);
          const segDt = Math.max(1, nextPt.timestamp - prev.timestamp);
          const instSpeed = segDist / segDt;
          const emaSpeed =
            pts.length <= 2 ? instSpeed : liveSpeedRef.current * 0.72 + instSpeed * 0.28;
          liveSpeedRef.current = emaSpeed;
          const fromR = liveLastRadiusRef.current;
          const targetR = computeSmoothInkRadius(
            stroke.width,
            stroke,
            brush,
            nextPt,
            emaSpeed,
            1
          );
          liveLastRadiusRef.current = renderLiveSegment(
            liveCtx,
            stroke,
            prev,
            nextPt,
            nextPt,
            fromR,
            targetR
          );
          liveMidRef.current = nextPt;
        }
      }

      // Draw hardware-only predicted tail — NEVER project from a rejected spike event!
      if (hadRejectedSpike) {
        clearPredictedCanvasSync();
      } else {
        renderPredictedTail(native, stroke, expectedId, expectedType);
      }
      return;
    }

    // Hover ring feedback when no pointer is pressed
    if (
      activeDrawPointerIdRef.current === null &&
      activeErasePointerIdRef.current === null &&
      !twoFingerGestureActiveRef.current &&
      !handClusterEraseActiveRef.current
    ) {
      if (p.activeTool === "eraser") {
        showCursorRingDirect(
          e.clientX,
          e.clientY,
          Math.max(8, mmToLogicalPx(p.eraserSizeMm) * 0.55),
          "standard"
        );
      } else if (p.handEraseMode && e.pointerType === "touch") {
        if (isBroadPalmContact(e)) {
          showCursorRingDirect(
            e.clientX,
            e.clientY,
            Math.max(26, Math.min(84, getContactSize(e) * 1.15)),
            "palm"
          );
        } else {
          hideCursorRingDirect();
        }
      } else {
        hideCursorRingDirect();
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "pen") {
      if (activePenPointerIdRef.current === null || e.pointerId === activePenPointerIdRef.current) {
        stylusDownRef.current = false;
        activePenPointerIdRef.current = null;
        const now = Date.now();
        lastPenTimestampRef.current = now;
        lastStylusTimeRef.current = now;
      }
    }

    if (e.pointerType === "touch") {
      touchPointersRef.current.delete(e.pointerId);
      const remaining = touchPointersRef.current.size;

      // Finish palm / back-of-hand erase cleanly once ALL hand contacts lift off the glass
      if (
        handClusterEraseActiveRef.current ||
        activeEraseKindRef.current === "palm" ||
        activeEraseKindRef.current === "hand"
      ) {
        if (remaining === 0) {
          commitActiveErase();
          hideCursorRingDirect();
        }
        return;
      }

      if (remaining < 2) {
        lastPinchRef.current = null;
      }
      if (remaining === 0) {
        twoFingerGestureActiveRef.current = false;
      }
    }

    if (activePanPointerIdRef.current === e.pointerId) {
      activePanPointerIdRef.current = null;
      lastPanPointRef.current = null;
      return;
    }

    if (activeErasePointerIdRef.current === e.pointerId) {
      commitActiveErase();
      if (propsRef.current.activeTool !== "eraser") {
        hideCursorRingDirect();
      }
      return;
    }

    // Strict Single-Pointer Lock: only finish active drawing stroke if pointerId matches
    if (
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }
    } catch {
      // ignore synthetic pointer capture errors
    }

    if (isDrawingRef.current || activeDrawPointerIdRef.current === e.pointerId) {
      finalizeActiveDrawStroke();
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    let stillCaptured = false;
    try {
      stillCaptured = Boolean(e.currentTarget.hasPointerCapture?.(e.pointerId));
    } catch {
      stillCaptured = false;
    }
    if (!stillCaptured) {
      if (e.pointerType === "pen" && activePenPointerIdRef.current === e.pointerId) {
        stylusDownRef.current = false;
        activePenPointerIdRef.current = null;
      }
      if (
        activePointerIdRef.current === e.pointerId &&
        (isDrawingRef.current || activeStrokeRef.current)
      ) {
        finalizeActiveDrawStroke();
      }
    }
    if (activeErasePointerIdRef.current === null && !handClusterEraseActiveRef.current) {
      hideCursorRingDirect();
    }
  };

  const handleLostPointerCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "pen" && activePenPointerIdRef.current === e.pointerId) {
      stylusDownRef.current = false;
      activePenPointerIdRef.current = null;
    }
    if (e.pointerType === "touch") {
      touchPointersRef.current.delete(e.pointerId);
      if (touchPointersRef.current.size === 0) {
        twoFingerGestureActiveRef.current = false;
        lastPinchRef.current = null;
      }
    }
    if (activePanPointerIdRef.current === e.pointerId) {
      activePanPointerIdRef.current = null;
      lastPanPointRef.current = null;
    }
    if (activeErasePointerIdRef.current === e.pointerId) {
      commitActiveErase();
      if (propsRef.current.activeTool !== "eraser") {
        hideCursorRingDirect();
      }
    }
    if (
      activePointerIdRef.current === e.pointerId &&
      (isDrawingRef.current || activeStrokeRef.current)
    ) {
      finalizeActiveDrawStroke();
    }
  };

  // When Text tool is active (and not Space-panning), let pointer taps hit the interactive Text Box layer
  const interactive = activeTool !== "text" || spacePressed;
  const cursorClass =
    spacePressed || activeTool === "select"
      ? "cursor-grab active:cursor-grabbing"
      : activeTool === "eraser"
        ? "cursor-none"
        : activeTool === "pen" || activeTool === "highlighter"
          ? "cursor-crosshair"
          : "cursor-text";

  useEffect(() => {
    const onWindowBlur = () => {
      stylusDownRef.current = false;
      activePenPointerIdRef.current = null;
      touchPointersRef.current.clear();
      twoFingerGestureActiveRef.current = false;
      lastPinchRef.current = null;
      activePanPointerIdRef.current = null;
      lastPanPointRef.current = null;
      if (activeEraseKindRef.current !== "none" || handClusterEraseActiveRef.current) {
        commitActiveErase();
        hideCursorRingDirect();
      }
      if (isDrawingRef.current || activeStrokeRef.current) {
        finalizeActiveDrawStroke();
      } else {
        activePointerIdRef.current = null;
        activeDrawPointerIdRef.current = null;
        activeDrawPointerTypeRef.current = null;
        lastRawScreenPtRef.current = null;
        isDrawingRef.current = false;
        consecutiveJumpCountRef.current = 0;
        currentPointsRef.current = [];
      }
    };
    window.addEventListener("blur", onWindowBlur);
    return () => {
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [commitActiveErase, finalizeActiveDrawStroke, hideCursorRingDirect]);

  useEffect(() => {
    const onContextRestored = () => {
      redrawCommittedLayers(workingStrokesRef.current);
    };
    const c1 = highlightCanvasRef.current;
    c1?.addEventListener("contextrestored", onContextRestored);
    return () => {
      c1?.removeEventListener("contextrestored", onContextRestored);
    };
  }, [redrawCommittedLayers]);

  return (
    <div
      ref={containerRef}
      data-testid="canvas-drawing-layer"
      data-page-id={pageId}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onPointerLeave={handlePointerLeave}
      onLostPointerCapture={handleLostPointerCapture}
      onContextMenu={(e) => e.preventDefault()}
      className={`absolute inset-0 z-[10] zorvia-ink-viewport overflow-hidden ${
        interactive ? `pointer-events-auto ${cursorClass}` : "pointer-events-none"
      }`}
      style={{
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
      }}
    >
      {/* Layer 1: Committed Highlighters (True Vector World-Space) */}
      <canvas
        ref={highlightCanvasRef}
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full pointer-events-none ${
          isDarkPaper ? "mix-blend-screen" : "mix-blend-multiply"
        }`}
      />

      {/* Layer 2: Committed Ink Strokes (True Vector World-Space + Viewport Culling) */}
      <canvas
        ref={inkCanvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Layer 3: Dedicated GPU-Composited Active Stroke Canvas Overlay (double-buffered, zero flicker!) */}
      <canvas
        ref={liveCanvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none will-change-transform"
        style={{ transform: "translateZ(0)" }}
      />

      {/* Layer 4: Hardware-Only Predicted Stroke Tail Overlay (cleared only when dirty!) */}
      <canvas
        ref={predictedCanvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none will-change-transform"
        style={{ transform: "translateZ(0)" }}
      />

      {/* Layer 5: Direct-DOM Zero-Latency Circular Eraser / Back-of-Hand Cursor */}
      <div
        ref={cursorRingRef}
        data-testid="eraser-cursor-ring"
        aria-hidden="true"
        className="absolute top-0 left-0 rounded-full border-2 pointer-events-none will-change-transform"
        style={{ display: "none" }}
      >
        <span
          ref={cursorBadgeRef}
          className="absolute -top-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[9px] font-extrabold text-slate-950 whitespace-nowrap shadow-md"
          style={{ display: "none" }}
        />
      </div>
    </div>
  );
});

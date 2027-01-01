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
const TWO_FINGER_MIN_SEP_PX = 24;
const HAND_CLUSTER_MIN_CONTACTS = 3;
const PALM_REJECTION_WINDOW_MS = 420;
const STALE_DRAW_LOCK_MS = 1200;
const MAX_STEP_DISTANCE_PX = 95;
const MAX_CONSECUTIVE_JUMPS = 2;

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

export function CanvasDrawingLayer({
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
  const activeStrokeRef = useRef<StrokeRecord | null>(null);
  // Tracks the last midpoint endpoint, radius, and EMA velocity on the unbuffered live canvas
  const liveMidRef = useRef<StrokePoint | null>(null);
  const liveLastRadiusRef = useRef<number>(1.5);
  const liveSpeedRef = useRef<number>(0);

  // Independent multi-pointer tracking & strict gesture disambiguation
  const isDrawingRef = useRef<boolean>(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activeDrawPointerIdRef = useRef<number | null>(null);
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
  const lastDrawEventTimeRef = useRef<number>(0);
  const lastLayoutSigRef = useRef<string>("");
  const onEraseActiveChangeRef = useRef(onEraseActiveChange);
  const stylusDownRef = useRef<boolean>(false);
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
    if (!liveCtxRef.current) {
      liveCtxRef.current =
        liveCanvas.getContext("2d", { desynchronized: true }) ??
        liveCanvas.getContext("2d");
    }
    if (!predCtxRef.current) {
      predCtxRef.current =
        predCanvas.getContext("2d", { desynchronized: true }) ??
        predCanvas.getContext("2d");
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
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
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

  // Prepare the unbuffered desynchronized live canvas once on pointerdown and draw initial dot (0ms!)
  const initLiveLayerForStroke = useCallback(
    (stroke: StrokeRecord, firstPt: StrokePoint) => {
      cancelScheduledLiveClear();
      const liveCanvas = liveCanvasRef.current;
      const liveCtx = liveCtxRef.current ?? getOrInitContexts()?.liveCtx;
      if (!liveCanvas || !liveCtx) return;

      const dpr = cachedDprRef.current;
      const p = propsRef.current;

      applyLiveLayerStyle(stroke);
      clearPredictedCanvasSync();
      liveCtx.setTransform(1, 0, 0, 1, 0, 0);
      liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
      liveCtx.setTransform(
        dpr * p.zoom,
        0,
        0,
        dpr * p.zoom,
        dpr * p.panX,
        dpr * p.panY
      );
      liveCtx.beginPath();
      liveCtx.moveTo(firstPt.x, firstPt.y);
      renderLiveDot(liveCtx, stroke, firstPt);
      liveMidRef.current = firstPt;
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
    liveCtx.save();
    liveCtx.setTransform(1, 0, 0, 1, 0, 0);
    liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
    clearPredictedCanvasSync();

    const stroke = activeStrokeRef.current;
    if (stroke && stroke.points.length > 0) {
      applyLiveLayerStyle(stroke);
      liveCtx.setTransform(
        dpr * p.zoom,
        0,
        0,
        dpr * p.zoom,
        dpr * p.panX,
        dpr * p.panY
      );
      const pts = stroke.points;
      renderLiveDot(liveCtx, stroke, pts[0]);
      let lastMid = pts[0];
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const midCurr: StrokePoint = {
          ...curr,
          x: (prev.x + curr.x) * 0.5,
          y: (prev.y + curr.y) * 0.5,
        };
        renderLiveSegment(liveCtx, stroke, lastMid, prev, midCurr);
        lastMid = midCurr;
      }
      liveMidRef.current = lastMid;
    } else {
      applyLiveLayerStyle(null);
      liveMidRef.current = null;
    }
    liveCtx.restore();
  }, [applyLiveLayerStyle, clearPredictedCanvasSync, getOrInitContexts]);

  const scheduleLiveRedraw = useCallback(() => {
    drawLiveStrokeSync();
  }, [drawLiveStrokeSync]);

  const clearLiveCanvasSync = useCallback(() => {
    cancelScheduledLiveClear();
    const liveCanvas = liveCanvasRef.current;
    const liveCtx = liveCtxRef.current;
    liveMidRef.current = null;
    clearPredictedCanvasSync();
    if (!liveCanvas || !liveCtx) return;
    rafClearLive1Ref.current = requestAnimationFrame(() => {
      rafClearLive1Ref.current = null;
      rafClearLive2Ref.current = requestAnimationFrame(() => {
        rafClearLive2Ref.current = null;
        if (activeStrokeRef.current) return;
        const c = liveCanvasRef.current;
        const ctx = liveCtxRef.current;
        if (!c || !ctx) return;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.restore();
        applyLiveLayerStyle(null);
      });
    });
  }, [applyLiveLayerStyle, cancelScheduledLiveClear, clearPredictedCanvasSync]);

  // Reset any stale pointer/erase/gesture locks cleanly when switching pages
  useEffect(() => {
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activeDrawPointerIdRef.current = null;
    activeErasePointerIdRef.current = null;
    activePanPointerIdRef.current = null;
    activeStrokeRef.current = null;
    currentPointsRef.current = [];
    consecutiveJumpCountRef.current = 0;
    stylusDownRef.current = false;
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
    clearLiveCanvasSync();
    const ring = cursorRingRef.current;
    if (ring) ring.style.display = "none";
  }, [pageId, clearLiveCanvasSync]);

  // Redraw crisp vector layers whenever strokes, camera, polarity, or viewport size change
  useEffect(() => {
    const layoutSig = `${pageId}|${logicalWidth}|${logicalHeight}|${panX}|${panY}|${zoom}`;
    const layoutChanged = lastLayoutSigRef.current !== layoutSig;
    lastLayoutSigRef.current = layoutSig;

    getOrInitContexts();
    refreshCachedRect();

    if (!layoutChanged && (isDrawingRef.current || activeEraseKindRef.current !== "none")) {
      // Never block an active stroke/erase with a synchronous full redraw or live-canvas wipe!
      scheduleCommittedRedraw(workingStrokesRef.current);
      return;
    }

    redrawCommittedLayers(workingStrokesRef.current);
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
    redrawCommittedLayers,
    scheduleCommittedRedraw,
    drawLiveStrokeSync,
  ]);

  // Observe container resize / DPR changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      refreshCachedRect();
      syncAllBackingSizes();
      scheduleCommittedRedraw(workingStrokesRef.current);
      if (activeStrokeRef.current) {
        scheduleLiveRedraw();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    refreshCachedRect,
    scheduleCommittedRedraw,
    scheduleLiveRedraw,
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

  // Unbounded 360° world-space coordinate conversion with strict bounds & zero-coord guard
  const isValidCanvasClientEvent = useCallback(
    (e: { clientX: number; clientY: number }): boolean => {
      return (
        Number.isFinite(e.clientX) &&
        Number.isFinite(e.clientY) &&
        !(e.clientX === 0 && e.clientY === 0)
      );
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
      ignoreBounds = false
    ): StrokePoint | null => {
      if (!isValidCanvasClientEvent(e)) {
        return null;
      }
      const rect = cachedRectRef.current;
      const p = propsRef.current;
      const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      const x = (screenX - p.panX) / safeZoom;
      const y = (screenY - p.panY) / safeZoom;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return null;
      }
      if (!ignoreBounds && !isInsideLogicalCanvas(x, y)) {
        return null;
      }
      const isPen = e.pointerType === "pen";
      const prevPt = !ignoreBounds
        ? activeStrokeRef.current?.points[activeStrokeRef.current.points.length - 1]
        : undefined;
      let sx = x;
      let sy = y;
      if (prevPt) {
        const d = Math.hypot(x - prevPt.x, y - prevPt.y);
        if (d < 0.08 && Math.abs(performance.now() - prevPt.timestamp) < 1.5) return null;
        if (d < 0.85) {
          sx = prevPt.x + (x - prevPt.x) * 0.72;
          sy = prevPt.y + (y - prevPt.y) * 0.72;
        }
      }
      const rawPressure =
        isPen && typeof e.pressure === "number" && e.pressure > 0
          ? Math.pow(e.pressure, 0.92)
          : 0.52;
      return {
        x: sx,
        y: sy,
        pressure: Math.max(0.06, Math.min(1, rawPressure)),
        tiltX: isPen ? (e.tiltX ?? 0) : 0,
        tiltY: isPen ? (e.tiltY ?? 0) : 0,
        timestamp: performance.now(),
      };
    },
    [isInsideLogicalCanvas, isValidCanvasClientEvent]
  );

  // Render ultra-low-latency predicted lookahead tail using quadratic midpoint curves
  const renderPredictedTail = useCallback(
    (native: PointerEventWithPredictions, stroke: StrokeRecord) => {
      const predCanvas = predictedCanvasRef.current;
      const predCtx = predCtxRef.current;
      if (!predCanvas || !predCtx) return;

      predCtx.setTransform(1, 0, 0, 1, 0, 0);
      predCtx.clearRect(0, 0, predCanvas.width, predCanvas.height);

      const predicted =
        typeof native.getPredictedEvents === "function"
          ? native.getPredictedEvents() || []
          : [];

      const pts = stroke.points;
      if (pts.length === 0) return;

      const dpr = cachedDprRef.current;
      const p = propsRef.current;
      predCtx.setTransform(
        dpr * p.zoom,
        0,
        0,
        dpr * p.zoom,
        dpr * p.panX,
        dpr * p.panY
      );

      let prevPt = pts[pts.length - 1];
      let lastMid = liveMidRef.current ?? prevPt;
      const maxPred = Math.min(4, predicted.length);
      for (let i = 0; i < maxPred; i++) {
        const predPt = toWorldPointFast(predicted[i]);
        if (!predPt) continue;
        const predDist = Math.hypot(predPt.x - prevPt.x, predPt.y - prevPt.y);
        if (
          predDist > MAX_STEP_DISTANCE_PX ||
          predDist < 0.4 / Math.max(0.5, p.zoom)
        ) {
          continue;
        }
        const mid: StrokePoint = {
          ...predPt,
          x: (prevPt.x + predPt.x) * 0.5,
          y: (prevPt.y + predPt.y) * 0.5,
        };
        renderLiveSegment(predCtx, stroke, lastMid, prevPt, mid);
        lastMid = mid;
        prevPt = predPt;
      }
      if (predicted.length === 0 && stroke.points.length >= 3) {
        const p0 = stroke.points[stroke.points.length - 3];
        const p1 = stroke.points[stroke.points.length - 2];
        const p2 = stroke.points[stroke.points.length - 1];
        const v1x = p1.x - p0.x, v1y = p1.y - p0.y;
        const v2x = p2.x - p1.x, v2y = p2.y - p1.y;
        const m1 = Math.hypot(v1x, v1y), m2 = Math.hypot(v2x, v2y);
        if (m1 > 0.4 && m2 > 0.4) {
          const cosTurn = (v1x * v2x + v1y * v2y) / (m1 * m2);
          const lead = cosTurn > 0.75 ? 0.5 : cosTurn > 0.25 ? 0.25 : 0;
          if (lead > 0) {
            const extX = p2.x + v2x * lead;
            const extY = p2.y + v2y * lead;
            if (
              Math.hypot(extX - prevPt.x, extY - prevPt.y) <= MAX_STEP_DISTANCE_PX &&
              isInsideLogicalCanvas(extX, extY)
            ) {
              const extPt = { ...p2, x: extX, y: extY };
              const midExt = { ...extPt, x: (prevPt.x + extPt.x) * 0.5, y: (prevPt.y + extPt.y) * 0.5 };
              renderLiveSegment(predCtx, stroke, lastMid, prevPt, midExt);
              lastMid = midExt;
              prevPt = extPt;
            }
          }
        }
      }
      // Cap off to final predicted tip
      renderLiveSegment(predCtx, stroke, lastMid, prevPt, prevPt);
    },
    [isInsideLogicalCanvas, toWorldPointFast]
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
    if (activeEraseKindRef.current === "none" || handClusterEraseActiveRef.current) return;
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
    consecutiveJumpCountRef.current = 0;
    currentPointsRef.current = [];
    activeStrokeRef.current = null;
    clearLiveCanvasSync();
  }, [clearLiveCanvasSync]);

  const finalizeActiveDrawStroke = useCallback(() => {
    const finished = activeStrokeRef.current;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    activeDrawPointerIdRef.current = null;
    consecutiveJumpCountRef.current = 0;
    currentPointsRef.current = [];
    activeStrokeRef.current = null;
    if (rafLiveRef.current !== null) {
      cancelAnimationFrame(rafLiveRef.current);
      rafLiveRef.current = null;
    }
    clearPredictedCanvasSync();

    if (finished && finished.points.length > 0) {
      const p = propsRef.current;
      const nextList = [...workingStrokesRef.current, finished];
      workingStrokesRef.current = nextList;
      strokesRef.current = nextList;
      const targetCtx =
        finished.layer === "highlight" ? hlCtxRef.current : inkCtxRef.current;
      if (targetCtx) {
        const dpr = cachedDprRef.current;
        targetCtx.save();
        targetCtx.setTransform(
          dpr * p.zoom,
          0,
          0,
          dpr * p.zoom,
          dpr * p.panX,
          dpr * p.panY
        );
        renderStroke(targetCtx, finished, p.isDarkPaper);
        targetCtx.restore();
      }
      clearLiveCanvasSync();
      onStrokeComplete(p.pageId, finished);
    } else {
      clearLiveCanvasSync();
    }
  }, [clearLiveCanvasSync, clearPredictedCanvasSync, onStrokeComplete]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const nowMs = Date.now();
    // 1. Strict Single-Pointer Lock with stale-lock recovery (if previous pointerup was dropped by WebView/OS)
    if (isDrawingRef.current) {
      const stale = nowMs - lastDrawEventTimeRef.current > STALE_DRAW_LOCK_MS;
      const replacedPen =
        e.pointerType === "pen" &&
        activePointerIdRef.current !== null &&
        e.pointerId !== activePointerIdRef.current;
      if (stale || replacedPen) {
        finalizeActiveDrawStroke();
      } else {
        return;
      }
    }

    const p = propsRef.current;
    const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;
    const recentlyUsedPen =
      lastPenTimestampRef.current > 0 &&
      nowMs - lastPenTimestampRef.current < PALM_REJECTION_WINDOW_MS;

    // 2. Palm Rejection: while pen is actively down, strictly reject all touch events.
    //    After pen lifts, allow touch events for eraser tool, palm/pinky/back-of-hand erase, and multi-touch gestures.
    if (e.pointerType === "pen") {
      lastPenTimestampRef.current = nowMs;
      lastStylusTimeRef.current = nowMs;
      stylusDownRef.current = true;
    } else if (e.pointerType === "touch" && stylusDownRef.current) {
      return;
    }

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

    // Track touch pointers for exact 1-tip vs 2-finger pinch/pan vs 3+ back-of-hand erase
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

      // Continue active hand cluster wipe if additional contacts land
      if (handClusterEraseActiveRef.current) {
        e.preventDefault();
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

      // EXACTLY 2 FINGERS = PINCH-TO-ZOOM & TWO-FINGER PAN (erasing disabled!)
      if (count === 2) {
        const pts = Array.from(touchPointersRef.current.values());
        const sep = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (sep > TWO_FINGER_MIN_SEP_PX || twoFingerGestureActiveRef.current) {
          twoFingerGestureActiveRef.current = true;
          cancelActiveDrawForGesture();
          cancelActiveEraseForPinch();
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

    // Reject stray single fine finger touch right after lifting the pen (prevents accidental dots)
    if (e.pointerType === "touch" && recentlyUsedPen) {
      return;
    }

    // Pan mode (Select tool or Space+drag) — frozen strictly during erase!
    if (
      activeEraseKindRef.current === "none" &&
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

    // Start zero-delay world-space stroke on desynchronized live canvas
    // (1 fine tip / stylus ALWAYS writes immediately!)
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
        }
        return;
      }
      cancelScheduledLiveClear();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // ignore synthetic pointer capture errors
      }

      // Strict Clean Stroke Lifecycle & Single-Pointer Lock
      isDrawingRef.current = true;
      activePointerIdRef.current = e.pointerId;
      activeDrawPointerIdRef.current = e.pointerId;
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
    } else if (e.pointerType === "pen") {
      stylusDownRef.current = false;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    // 1. Palm Rejection: strictly ignore touch events while pen is actively down
    if (e.pointerType === "touch" && stylusDownRef.current) {
      return;
    }

    // 2. Strict Single-Pointer Lock during active stroke: immediately reject any non-matching pointerId
    if (
      isDrawingRef.current &&
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }

    const p = propsRef.current;
    const safeZoom = Number.isFinite(p.zoom) && p.zoom > 0 ? p.zoom : 1;
    const effectivePalmThreshold = p.handEraseMode
      ? Math.max(10, p.handEraseThresholdPx ?? DEFAULT_PALM_THRESHOLD_PX)
      : Math.max(16, p.handEraseThresholdPx ?? DEFAULT_PALM_THRESHOLD_PX);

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

      // 2-FINGER PINCH-TO-ZOOM & PAN (only when NOT in back-of-hand cluster erase!)
      if (count === 2) {
        const pts = Array.from(touchPointersRef.current.values());
        const sep = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);

        if (sep > TWO_FINGER_MIN_SEP_PX || twoFingerGestureActiveRef.current) {
          e.preventDefault();
          if (!twoFingerGestureActiveRef.current) {
            twoFingerGestureActiveRef.current = true;
            cancelActiveDrawForGesture();
            cancelActiveEraseForPinch();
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

    // 1. Handle active Pan pointer (strictly frozen while erasing!)
    if (
      activeEraseKindRef.current === "none" &&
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

    // 2. Handle active standard / single-palm Erase pointer (panning X/Y stays locked!)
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

    // 3. Handle active Draw pointer: strict single-pointer match + outlier/spike filter + O(1) quadratic midpoint smoothing
    if (
      isDrawingRef.current &&
      activePointerIdRef.current === e.pointerId &&
      activeDrawPointerIdRef.current === e.pointerId &&
      activeStrokeRef.current
    ) {
      e.preventDefault();
      lastDrawEventTimeRef.current = Date.now();
      const stroke = activeStrokeRef.current;
      const liveCtx = liveCtxRef.current;
      const stab = p.brushStabilization;
      const minStepWorld = 0.55 / Math.max(0.5, safeZoom);
      const maxStepWorld = MAX_STEP_DISTANCE_PX / Math.min(1, safeZoom);

      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        // Reject zero / invalid client coords and out-of-bounds logical canvas coords
        const rawPt = toWorldPointFast(ev);
        if (!rawPt) continue;

        const pts = currentPointsRef.current;
        if (pts.length === 0) continue;
        const prev = pts[pts.length - 1];
        const dist = Math.hypot(rawPt.x - prev.x, rawPt.y - prev.y);

        // Max Step Distance Guard (scaled with zoom): drop single spike; finish stroke on 2 consecutive spikes
        if (dist > maxStepWorld) {
          consecutiveJumpCountRef.current += 1;
          if (consecutiveJumpCountRef.current >= MAX_CONSECUTIVE_JUMPS) {
            finalizeActiveDrawStroke();
            return;
          }
          continue;
        }

        consecutiveJumpCountRef.current = 0;
        if (dist < minStepWorld) continue;

        const nextPt = smoothNextPoint(prev, rawPt, stab);
        pts.push(nextPt);

        if (liveCtx) {
          const fromPt = liveMidRef.current ?? prev;
          const midCurr: StrokePoint = {
            ...nextPt,
            x: (prev.x + nextPt.x) * 0.5,
            y: (prev.y + nextPt.y) * 0.5,
          };
          renderLiveSegment(liveCtx, stroke, fromPt, prev, midCurr);
          liveMidRef.current = midCurr;
        }
      }

      // Draw ultra-responsive predicted tail cleared cleanly every frame
      renderPredictedTail(native, stroke);
      return;
    }

    // 4. Hover ring feedback when no pointer is pressed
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
      stylusDownRef.current = false;
      const now = Date.now();
      lastPenTimestampRef.current = now;
      lastStylusTimeRef.current = now;
    }

    if (e.pointerType === "touch") {
      touchPointersRef.current.delete(e.pointerId);
      const remaining = touchPointersRef.current.size;

      // Finish back-of-hand cluster erase cleanly once ALL hand contacts lift off the glass
      if (handClusterEraseActiveRef.current) {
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

    if (isDrawingRef.current || activeDrawPointerIdRef.current === e.pointerId) {
      finalizeActiveDrawStroke();
    }
  };

  const handlePointerLeave = () => {
    if (isDrawingRef.current || activeStrokeRef.current) {
      stylusDownRef.current = false;
      finalizeActiveDrawStroke();
    }
    if (activeErasePointerIdRef.current === null && !handClusterEraseActiveRef.current) {
      hideCursorRingDirect();
    }
  };

  const handleLostPointerCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "pen") {
      stylusDownRef.current = false;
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

      {/* Layer 3: Dedicated GPU-Accelerated Desynchronized Live Drawing Canvas (append-only!) */}
      <canvas
        ref={liveCanvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none will-change-transform"
        style={{ transform: "translateZ(0)" }}
      />

      {/* Layer 4: Zero-Lag Predicted Stroke Tail Overlay (cleared every frame!) */}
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
}

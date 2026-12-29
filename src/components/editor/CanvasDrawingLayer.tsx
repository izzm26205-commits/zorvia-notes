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
import type { StrokePoint, StrokeRecord } from "@/lib/db/zorviaDb";
import type { EditorTool, EraserMode } from "@/store/useAppStore";

export type ActiveEraseKind = "none" | "standard" | "palm" | "hand";

export interface CanvasDrawingLayerProps {
  pageId: string;
  notebookId: string;
  logicalWidth: number
  logicalHeight: number;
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

interface TouchContactSample { w?: number; h?: number; rx?: number; ry?: number;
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

export function CanvasDrawingLayer({
  pageId,
  notebookId,
  logicalWidth,
  logicalHeight,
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

  // Direct DOM refs for zero-React-re-render circular eraser cursor feedback
  const cursorRingRef = useRef<HTMLDivElement>(null);
  const cursorBadgeRef = useRef<HTMLSpanElement>(null);

  // Cached GPU 2D contexts & viewport geometry (zero layout thrash during hot pointer loops)
  const hlCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const inkCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const liveCtxRef = useRef<CanvasRenderingContext2D | null>(null);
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
  const activeDrawPointerIdRef = useRef<number | null>(null);
  const activeErasePointerIdRef = useRef<number | null>(null);
  const activePanPointerIdRef = useRef<number | null>(null);
  const activeEraseKindRef = useRef<ActiveEraseKind>("none");
  const eraseSnapshotRef = useRef<StrokeRecord[] | null>(null);
  const eraseDirtyRef = useRef(false);
  const eraseDeletedIdsRef = useRef<Set<string>>(new Set());
  const eraseUpsertedMapRef = useRef<Map<string, StrokeRecord>>(new Map());
  const lastStylusTimeRef = useRef<number>(0);
  const stylusDownRef = useRef<boolean>(false);
  const rafCommittedRef = useRef<number | null>(null);
  const rafLiveRef = useRef<number | null>(null);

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
    propsRef.current = {
      pageId,
      notebookId,
      logicalWidth,
      logicalHeight,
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
    return Math.min(3, Math.max(1, window.devicePixelRatio || 1));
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
    if (!hlCanvas || !inkCanvas || !liveCanvas) return null;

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
    return {
      hlCanvas,
      inkCanvas,
      liveCanvas,
      hlCtx: hlCtxRef.current,
      inkCtx: inkCtxRef.current,
      liveCtx: liveCtxRef.current,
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
    if (
      ctxs.liveCanvas.width !== targetW ||
      ctxs.liveCanvas.height !== targetH
    ) {
      ctxs.liveCanvas.width = targetW;
      ctxs.liveCanvas.height = targetH;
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
    (list: StrokeRecord[]) => {
      if (rafCommittedRef.current !== null) return;
      rafCommittedRef.current = requestAnimationFrame(() => {
        rafCommittedRef.current = null;
        redrawCommittedLayers(list);
      });
    },
    [redrawCommittedLayers]
  );

  // Apply GPU-composited opacity & blend mode directly on the live canvas DOM node (zero React state!)
  const applyLiveLayerStyle = useCallback((stroke: StrokeRecord | null) => {
    const liveCanvas = liveCanvasRef.current;
    if (!liveCanvas) return;
    if (!stroke) {
      liveCanvas.style.opacity = "1";
      liveCanvas.style.mixBlendMode = "normal";
      return;
    }
    liveCanvas.style.opacity = String(stroke.opacity);
    liveCanvas.style.mixBlendMode =
      stroke.layer === "highlight"
        ? propsRef.current.isDarkPaper
          ? "screen"
          : "multiply"
        : "normal";
  }, []);

  // Prepare the unbuffered desynchronized live canvas once on pointerdown and draw initial dot (0ms!)
  const initLiveLayerForStroke = useCallback(
    (stroke: StrokeRecord, firstPt: StrokePoint) => {
      const liveCanvas = liveCanvasRef.current;
      const liveCtx = liveCtxRef.current ?? getOrInitContexts()?.liveCtx;
      if (!liveCanvas || !liveCtx) return;

      const dpr = cachedDprRef.current;
      const p = propsRef.current;

      applyLiveLayerStyle(stroke);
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
      renderLiveDot(liveCtx, stroke, firstPt);
      liveMidRef.current = firstPt;
    },
    [applyLiveLayerStyle, getOrInitContexts]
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
  }, [applyLiveLayerStyle, getOrInitContexts]);

  const scheduleLiveRedraw = useCallback(() => {
    if (rafLiveRef.current !== null) return;
    rafLiveRef.current = requestAnimationFrame(() => {
      rafLiveRef.current = null;
      drawLiveStrokeSync();
    });
  }, [drawLiveStrokeSync]);

  const clearLiveCanvasSync = useCallback(() => {
    const liveCanvas = liveCanvasRef.current;
    const liveCtx = liveCtxRef.current;
    liveMidRef.current = null;
    if (!liveCanvas || !liveCtx) return;
    liveCtx.save();
    liveCtx.setTransform(1, 0, 0, 1, 0, 0);
    liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
    liveCtx.restore();
    applyLiveLayerStyle(null);
  }, [applyLiveLayerStyle]);

  // Redraw crisp vector layers whenever strokes, camera, polarity, or viewport size change
  useEffect(() => {
    getOrInitContexts();
    refreshCachedRect();
    redrawCommittedLayers(workingStrokesRef.current);
    if (activeStrokeRef.current) {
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
      onEraseActiveChange?.(false);
    };
  }, [onEraseActiveChange]);

  // Unbounded 360° world-space coordinate conversion (supports negative & arbitrarily large X/Y!)
  const toWorldPointFast = useCallback(
    (e: {
      clientX: number;
      clientY: number;
      pressure?: number;
      pointerType?: string;
      tiltX?: number;
      tiltY?: number;
    }): StrokePoint => {
      const rect = cachedRectRef.current;
      const p = propsRef.current;
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      const x = (screenX - p.panX) / p.zoom;
      const y = (screenY - p.panY) / p.zoom;
      const isPen = e.pointerType === "pen";
      const rawPressure =
        isPen && typeof e.pressure === "number" && e.pressure > 0
          ? e.pressure
          : 0.52;
      return {
        x,
        y,
        pressure: Math.max(0.05, Math.min(1, rawPressure)),
        tiltX: isPen ? (e.tiltX ?? 0) : 0,
        tiltY: isPen ? (e.tiltY ?? 0) : 0,
        timestamp: performance.now(),
      };
    },
    []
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

      if (kind === "palm") {
        el.style.borderColor = "#fbbf24";
        el.style.backgroundColor = "rgba(251, 191, 36, 0.22)";
        el.style.boxShadow = "0 0 22px rgba(251, 191, 36, 0.48)";
      } else if (kind === "hand") {
        el.style.borderColor = "#22d3ee";
        el.style.backgroundColor = "rgba(34, 211, 238, 0.22)";
        el.style.boxShadow = "0 0 22px rgba(34, 211, 238, 0.46)";
      } else {
        el.style.borderColor = "#fb7185";
        el.style.backgroundColor = "rgba(244, 63, 94, 0.16)";
        el.style.boxShadow = "0 0 18px rgba(244, 63, 94, 0.35)";
      }

      const badge = cursorBadgeRef.current;
      if (badge) {
        if (kind === "palm") {
          badge.style.display = "inline-block";
          badge.textContent = propsRef.current.palmLabel;
          badge.style.backgroundColor = "#f59e0b";
        } else if (kind === "hand") {
          badge.style.display = "inline-block";
          badge.textContent = propsRef.current.handLabel;
          badge.style.backgroundColor = "#06b6d4";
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

  const getEraseKindForEvent = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): {
      kind: ActiveEraseKind;
      radiusScreenPx: number;
    } => {
      // STRICT LOCKOUT: Never erase during any active 2-finger gesture!
      if (
        twoFingerGestureActiveRef.current ||
        (e.pointerType === "touch" && touchPointersRef.current.size >= 2)
      ) {
        return { kind: "none", radiusScreenPx: 0 };
      }

      const p = propsRef.current;
      const thresholdPx = p.handEraseThresholdPx;
      const contactSize = Math.max(
        e.width || 0,
        e.height || 0,
        getPointerRadiusX(e) * 2,
        getPointerRadiusY(e) * 2
      );
      const isWideContact = isBroadPalmContact(e, thresholdPx);
      const stylusTailEraser = e.pointerType === "pen" && (e.buttons & 32) !== 0;
      const stylusRecentlyUsed =
        stylusDownRef.current ||
        (lastStylusTimeRef.current > 0 &&
          performance.now() - lastStylusTimeRef.current < STYLUS_RECENCY_MS);

      // 1. Stylus tail eraser button always erases
      if (stylusTailEraser) {
        return {
          kind: "standard",
          radiusScreenPx: Math.max(10, mmToLogicalPx(p.eraserSizeMm) * 0.6),
        };
      }

      // 2. Single broad palm contact triggers Hand/Palm Erase (ONLY when 1 contact & NOT 2-finger gesture!)
      if (e.pointerType === "touch" && touchPointersRef.current.size === 1 && isWideContact) {
        if (p.handEraseMode || stylusRecentlyUsed || p.activeTool === "eraser") {
          const palmRadius = Math.max(
            26,
            Math.min(
              78,
              Math.max(mmToLogicalPx(p.eraserSizeMm) * 0.92, contactSize * 1.15)
            )
          );
          return { kind: "palm", radiusScreenPx: palmRadius };
        }
      }

      // 3. Explicit Eraser Tool
      if (p.activeTool === "eraser") {
        // Active stylus ALWAYS writes when Hand-Erase Mode is ON? Wait: explicit eraser tool erases for pen/mouse/fine touch
        if (e.pointerType !== "touch" || !isWideContact) {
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
        kind === "palm" ? "precision" : propsRef.current.eraserMode;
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
    if (activeEraseKindRef.current === "none") return;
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

  const cancelActiveDrawForPinch = useCallback(() => {
    if (activeDrawPointerIdRef.current === null && !activeStrokeRef.current) return;
    activeStrokeRef.current = null;
    activeDrawPointerIdRef.current = null;
    clearLiveCanvasSync();
  }, [clearLiveCanvasSync]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = propsRef.current;
    if (p.activeTool === "text" && !p.spacePressed && e.pointerType !== "pen") {
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;

    // Immediately auto-dismiss any open popovers/menus while keeping this very stroke alive!
    onStrokeStart?.();

    // Refresh bounding rect once on pointerdown (zero layout thrash during pointermove!)
    refreshCachedRect();
    getOrInitContexts();

    onFocusPage?.(p.pageId);

    if (e.pointerType === "pen") {
      lastStylusTimeRef.current = performance.now();
      stylusDownRef.current = true;
    }

    // Track touch pointers for STRICT two-finger pinch/pan vs single-contact palm erase
    if (e.pointerType === "touch") {
      touchPointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });

      if (touchPointersRef.current.size >= 2) {
        const pts = Array.from(touchPointersRef.current.values());
        const sep = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);

        // STRICT RULE: 2 distinct fingers with separation > 24px ALWAYS pinch/pan & LOCK OUT erasing!
        if (sep > TWO_FINGER_MIN_SEP_PX || twoFingerGestureActiveRef.current) {
          twoFingerGestureActiveRef.current = true;
          cancelActiveDrawForPinch();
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

      // If locked inside a 2-finger gesture, ignore all extra touches until all fingers lift
      if (twoFingerGestureActiveRef.current) {
        return;
      }

      // Passive palm rejection when Hand-Erase Mode is OFF and contact is NOT broad palm
      if (!p.handEraseMode && stylusDownRef.current && !isBroadPalmContact(e)) {
        return;
      }
    }

    // Evaluate erase intent ONLY if NOT in a 2-finger gesture
    const { kind, radiusScreenPx } = getEraseKindForEvent(e);

    if (kind !== "none") {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const pt = toWorldPointFast(e);
      const radiusWorld = radiusScreenPx / p.zoom;

      // Immediately cancel any active panning and FREEZE X/Y canvas panning while erasing!
      activePanPointerIdRef.current = null;
      lastPanPointRef.current = null;
      onEraseActiveChange?.(true);

      activeErasePointerIdRef.current = e.pointerId;
      activeEraseKindRef.current = kind;
      eraseSnapshotRef.current = strokesRef.current;
      workingStrokesRef.current = strokesRef.current;
      eraseDirtyRef.current = false;
      eraseDeletedIdsRef.current.clear();
      eraseUpsertedMapRef.current.clear();

      showCursorRingDirect(e.clientX, e.clientY, radiusScreenPx, kind);
      applyEraseAt(pt, radiusWorld, kind);
      return;
    }

    // Pan mode (Select tool or Space+drag) — ALWAYS unlocked even when Zoom Lock is ON, frozen during erase!
    if (
      activeEraseKindRef.current === "none" &&
      (p.spacePressed || (p.activeTool === "select" && e.pointerType !== "pen")) &&
      !(p.handEraseMode && e.pointerType === "pen")
    ) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      activePanPointerIdRef.current = e.pointerId;
      lastPanPointRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    // Start ultra-instant world-space stroke on unbuffered desynchronized live canvas
    // Note: Stylus (pointerType === 'pen') & fine tips (width <= threshold) ALWAYS draw!
    const shouldDraw =
      p.activeTool === "pen" ||
      p.activeTool === "highlighter" ||
      (p.handEraseMode && e.pointerType === "pen");

    if (shouldDraw) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const pt = toWorldPointFast(e);
      activeDrawPointerIdRef.current = e.pointerId;
      const stroke: StrokeRecord = {
        id: genId("str"),
        pageId: p.pageId,
        notebookId: p.notebookId,
        brushId: p.activeBrush.id,
        color: p.activeColor,
        width: mmToLogicalPx(p.brushWidthMm),
        opacity: p.brushOpacity,
        points: [pt],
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
      // Initialize live canvas transform/opacity once and draw initial dot immediately (0ms!)
      initLiveLayerForStroke(stroke, pt);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = propsRef.current;

    // Update two-finger pinch/pan (ALWAYS takes strict priority over palm erase & drawing!)
    if (e.pointerType === "touch" && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });

      if (touchPointersRef.current.size >= 2) {
        const pts = Array.from(touchPointersRef.current.values());
        const sep = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);

        if (sep > TWO_FINGER_MIN_SEP_PX || twoFingerGestureActiveRef.current) {
          e.preventDefault();
          if (!twoFingerGestureActiveRef.current) {
            twoFingerGestureActiveRef.current = true;
            cancelActiveDrawForPinch();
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

    // Dynamic mid-touch transition to palm eraser ONLY for single broad contact outside 2-finger gestures
    if (
      !twoFingerGestureActiveRef.current &&
      touchPointersRef.current.size === 1 &&
      activeDrawPointerIdRef.current === e.pointerId &&
      activeErasePointerIdRef.current === null &&
      e.pointerType === "touch" &&
      isBroadPalmContact(e) &&
      (p.handEraseMode || stylusDownRef.current)
    ) {
      cancelActiveDrawForPinch();
      // Immediately freeze canvas X/Y panning when palm erase activates mid-touch!
      activePanPointerIdRef.current = null;
      lastPanPointRef.current = null;
      onEraseActiveChange?.(true);

      activeErasePointerIdRef.current = e.pointerId;
      activeEraseKindRef.current = "palm";
      eraseSnapshotRef.current = strokesRef.current;
      workingStrokesRef.current = strokesRef.current;
      eraseDirtyRef.current = false;
      eraseDeletedIdsRef.current.clear();
      eraseUpsertedMapRef.current.clear();
    }

    // 1. Handle active Pan pointer (strictly frozen while any palm/hand/standard erase is active!)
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

    const native = e.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : [native];
    const events = coalesced.length > 0 ? coalesced : [native];

    // 2. Handle active Erase pointer (panning X/Y stays completely locked!)
    if (
      !twoFingerGestureActiveRef.current &&
      activeErasePointerIdRef.current === e.pointerId &&
      activeEraseKindRef.current !== "none"
    ) {
      e.preventDefault();
      const kind = activeEraseKindRef.current;
      const contactSize = Math.max(
        e.width || 0,
        e.height || 0,
        getPointerRadiusX(e) * 2,
        getPointerRadiusY(e) * 2
      );
      const radiusScreenPx =
        kind === "palm"
          ? Math.max(
              26,
              Math.min(
                78,
                Math.max(mmToLogicalPx(p.eraserSizeMm) * 0.92, contactSize * 1.15)
              )
            )
          : kind === "hand"
            ? Math.max(14, Math.min(54, mmToLogicalPx(p.eraserSizeMm) * 0.78))
            : Math.max(8, mmToLogicalPx(p.eraserSizeMm) * 0.55);

      const radiusWorld = radiusScreenPx / p.zoom;
      showCursorRingDirect(e.clientX, e.clientY, radiusScreenPx, kind);
      for (let i = 0; i < events.length; i++) {
        applyEraseAt(toWorldPointFast(events[i]), radiusWorld, kind);
      }
      return;
    }

    // 3. Handle active Draw pointer: O(1) incremental latest-segment draw directly onto desynchronized live canvas
    if (
      activeDrawPointerIdRef.current === e.pointerId &&
      activeStrokeRef.current
    ) {
      e.preventDefault();
      const stroke = activeStrokeRef.current;
      const liveCtx = liveCtxRef.current;
      const stab = p.brushStabilization;
      const minStepWorld = 0.65 / Math.max(0.5, p.zoom);

      for (let i = 0; i < events.length; i++) {
        const rawPt = toWorldPointFast(events[i]);
        const prev = stroke.points[stroke.points.length - 1];
        const dist = Math.hypot(rawPt.x - prev.x, rawPt.y - prev.y);
        if (dist < minStepWorld) continue;

        const nextPt = smoothNextPoint(prev, rawPt, stab);
        stroke.points.push(nextPt);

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
      return;
    }

    // 4. Hover ring feedback when no pointer is pressed
    if (
      activeDrawPointerIdRef.current === null &&
      activeErasePointerIdRef.current === null &&
      !twoFingerGestureActiveRef.current
    ) {
      if (p.activeTool === "eraser") {
        showCursorRingDirect(
          e.clientX,
          e.clientY,
          Math.max(8, mmToLogicalPx(p.eraserSizeMm) * 0.55),
          "standard"
        );
      } else if (p.handEraseMode && e.pointerType === "touch") {
        const wide = isBroadPalmContact(e);
        if (wide) {
          const contactSize = Math.max(
            e.width || 0,
            e.height || 0,
            getPointerRadiusX(e) * 2,
            getPointerRadiusY(e) * 2
          );
          showCursorRingDirect(
            e.clientX,
            e.clientY,
            Math.max(26, Math.min(78, contactSize * 1.15)),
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
      lastStylusTimeRef.current = performance.now();
    }

    if (e.pointerType === "touch") {
      touchPointersRef.current.delete(e.pointerId);
      if (touchPointersRef.current.size < 2) {
        lastPinchRef.current = null;
      }
      // Only unlock 2-finger gesture lockout once ALL fingers lift off the glass
      if (touchPointersRef.current.size === 0) {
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

    if (activeDrawPointerIdRef.current === e.pointerId) {
      activeDrawPointerIdRef.current = null;
      const finished = activeStrokeRef.current;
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
    }
  };

  const handlePointerLeave = () => {
    if (activeErasePointerIdRef.current === null) {
      hideCursorRingDirect();
    }
  };

  const interactive = activeTool !== "text" || spacePressed || handEraseMode;
  const cursorClass =
    spacePressed || activeTool === "select"
      ? "cursor-grab active:cursor-grabbing"
      : activeTool === "eraser"
        ? "cursor-none"
        : activeTool === "pen" || activeTool === "highlighter"
          ? "cursor-crosshair"
          : "cursor-text";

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
      className={`absolute inset-0 select-none overflow-hidden ${
        interactive ? `pointer-events-auto ${cursorClass}` : "pointer-events-none"
      }`}
      style={{
        touchAction: "none",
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

      {/* Layer 3: Dedicated GPU-Accelerated Desynchronized Live Drawing Canvas */}
      <canvas
        ref={liveCanvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none will-change-transform"
        style={{ transform: "translateZ(0)" }}
      />

      {/* Layer 4: Direct-DOM Zero-Latency Circular Eraser / Palm / Hand Cursor */}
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

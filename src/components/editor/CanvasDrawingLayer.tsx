"use client";

import React, { useCallback, useEffect, useRef } from "react";
import {
  getBrushById,
  mmToLogicalPx,
  type BrushDefinition,
  type BrushPressureCurve,
} from "@/lib/brushes/penCatalog";
import {
  doesCircleHitStroke,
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
  logicalWidth: number;
  logicalHeight: number;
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
  }) => void;
}

const DEFAULT_PALM_THRESHOLD_PX = 18;
const STYLUS_RECENCY_MS = 15000;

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

export function CanvasDrawingLayer({
  pageId,
  notebookId,
  logicalWidth,
  logicalHeight,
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

  // Cached GPU 2D contexts & geometry (eliminates getContext/getBoundingClientRect in hot loop)
  const hlCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const inkCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const liveCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const cachedDprRef = useRef<number>(1);
  const cachedRectRef = useRef<{
    left: number;
    top: number;
    width: number;
    height: number;
  }>({ left: 0, top: 0, width: logicalWidth, height: logicalHeight });

  // Mutable stroke buffers — zero React state updates during pointerdown / pointermove
  const strokesRef = useRef<StrokeRecord[]>(strokes);
  const workingStrokesRef = useRef<StrokeRecord[]>(strokes);
  const activeStrokeRef = useRef<StrokeRecord | null>(null);
  const predictedPointsRef = useRef<StrokePoint[]>([]);

  // Independent multi-pointer tracking: stylus draw & touch/palm erase NEVER clobber each other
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

  // Multi-touch pinch (zoom locked when canvasLocked=true) & two-finger pan (always unlocked)
  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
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
      // Request desynchronized front-buffer low-latency GPU context (graceful fallback)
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
    const targetW = Math.round(logicalWidth * dpr);
    const targetH = Math.round(logicalHeight * dpr);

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
        logicalWidth,
        logicalHeight,
        dpr,
        isDarkPaper
      );
      renderStrokesToCanvas(
        ctxs.inkCtx,
        inks,
        logicalWidth,
        logicalHeight,
        dpr,
        isDarkPaper
      );
    },
    [
      getOrInitContexts,
      isDarkPaper,
      logicalHeight,
      logicalWidth,
      syncAllBackingSizes,
    ]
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

  // Synchronous zero-delay live canvas draw (bypasses rAF waiting completely!)
  const drawLiveStrokeSync = useCallback(() => {
    const liveCanvas = liveCanvasRef.current;
    const liveCtx = liveCtxRef.current ?? getOrInitContexts()?.liveCtx;
    if (!liveCanvas || !liveCtx) return;

    const dpr = cachedDprRef.current;
    liveCtx.save();
    liveCtx.setTransform(1, 0, 0, 1, 0, 0);
    liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);

    const stroke = activeStrokeRef.current;
    if (stroke && stroke.points.length > 0) {
      liveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const predicted = predictedPointsRef.current;
      const renderRecord: StrokeRecord =
        predicted.length > 0
          ? { ...stroke, points: [...stroke.points, ...predicted] }
          : stroke;
      renderStroke(liveCtx, renderRecord, propsRef.current.isDarkPaper);
    }
    liveCtx.restore();
  }, [getOrInitContexts]);

  // Clear live canvas synchronously
  const clearLiveCanvasSync = useCallback(() => {
    const liveCanvas = liveCanvasRef.current;
    const liveCtx = liveCtxRef.current;
    if (!liveCanvas || !liveCtx) return;
    liveCtx.save();
    liveCtx.setTransform(1, 0, 0, 1, 0, 0);
    liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
    liveCtx.restore();
  }, []);

  // Re-initialize contexts and redraw whenever strokes, polarity, pageId, or dims change
  useEffect(() => {
    getOrInitContexts();
    refreshCachedRect();
    redrawCommittedLayers(strokes);
    drawLiveStrokeSync();
  }, [
    strokes,
    isDarkPaper,
    logicalWidth,
    logicalHeight,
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
      drawLiveStrokeSync();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    drawLiveStrokeSync,
    refreshCachedRect,
    scheduleCommittedRedraw,
    syncAllBackingSizes,
  ]);

  useEffect(() => {
    return () => {
      if (rafCommittedRef.current !== null)
        cancelAnimationFrame(rafCommittedRef.current);
    };
  }, []);

  const toLogicalPointFast = useCallback(
    (e: {
      clientX: number;
      clientY: number;
      pressure?: number;
      pointerType?: string;
      tiltX?: number;
      tiltY?: number;
    }): StrokePoint => {
      const rect = cachedRectRef.current;
      const { logicalWidth: lw, logicalHeight: lh } = propsRef.current;
      if (rect.width <= 0 || rect.height <= 0) {
        return { x: 0, y: 0, pressure: 0.5, timestamp: performance.now() };
      }
      const x = ((e.clientX - rect.left) / rect.width) * lw;
      const y = ((e.clientY - rect.top) / rect.height) * lh;
      const isPen = e.pointerType === "pen";
      const rawPressure =
        isPen && typeof e.pressure === "number" && e.pressure > 0
          ? e.pressure
          : 0.52;
      return {
        x: Math.max(0, Math.min(lw, x)),
        y: Math.max(0, Math.min(lh, y)),
        pressure: Math.max(0.05, Math.min(1, rawPressure)),
        tiltX: isPen ? (e.tiltX ?? 0) : 0,
        tiltY: isPen ? (e.tiltY ?? 0) : 0,
        timestamp: performance.now(),
      };
    },
    []
  );

  // Direct DOM update for circular eraser cursor — ZERO React re-renders!
  const showCursorRingDirect = useCallback(
    (
      clientX: number,
      clientY: number,
      radiusLogical: number,
      kind: ActiveEraseKind
    ) => {
      const el = cursorRingRef.current;
      if (!el) return;
      const rect = cachedRectRef.current;
      if (rect.width <= 0 || rect.height <= 0) return;

      const xPct = ((clientX - rect.left) / rect.width) * 100;
      const yPct = ((clientY - rect.top) / rect.height) * 100;
      const lw = propsRef.current.logicalWidth;
      const lh = propsRef.current.logicalHeight;
      const diameterLogical = Math.max(20, radiusLogical * 2);
      const widthPct = (diameterLogical / lw) * 100;
      const heightPct = (diameterLogical / lh) * 100;

      el.style.display = "block";
      el.style.left = `${xPct}%`;
      el.style.top = `${yPct}%`;
      el.style.width = `${widthPct}%`;
      el.style.height = `${heightPct}%`;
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
    const radiusX = getPointerRadiusX(e);
    const radiusThreshold = thresholdPx * 0.5;
    if (radiusX > 0 && radiusX > radiusThreshold) return true;
    return maxDim > thresholdPx;
  };

  const getEraseKindForEvent = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): {
      kind: ActiveEraseKind;
      radiusLogical: number;
    } => {
      const p = propsRef.current;
      const thresholdPx = p.handEraseThresholdPx;
      const contactSize = Math.max(
        e.width || 0,
        e.height || 0,
        getPointerRadiusX(e) * 2
      );
      const isWideContact = isBroadPalmContact(e, thresholdPx);
      const isMultiTouchPalm =
        p.handEraseMode &&
        e.pointerType === "touch" &&
        touchPointersRef.current.size >= 2;
      const stylusTailEraser = e.pointerType === "pen" && (e.buttons & 32) !== 0;
      const stylusRecentlyUsed =
        stylusDownRef.current ||
        (lastStylusTimeRef.current > 0 &&
          performance.now() - lastStylusTimeRef.current < STYLUS_RECENCY_MS);

      // 1. Stylus tail eraser button always erases
      if (stylusTailEraser) {
        return {
          kind: "standard",
          radiusLogical: Math.max(8, mmToLogicalPx(p.eraserSizeMm) * 0.6),
        };
      }

      // 2. Hand-Erase Mode ON:
      //    - Active stylus (pointerType === 'pen') ALWAYS writes normally
      //    - Fine capacitive stylus tips (width/height <= threshold AND radiusX <= threshold/2) DRAW normally
      //    - Broad palm/hand contacts (> threshold OR radiusX > threshold/2 OR multi-touch palm) ERASE immediately
      if (p.handEraseMode) {
        if (e.pointerType === "pen") {
          return { kind: "none", radiusLogical: 0 };
        }
        if (e.pointerType === "touch") {
          if (isWideContact || isMultiTouchPalm) {
            const palmRadius = Math.max(
              26,
              Math.min(
                78,
                Math.max(mmToLogicalPx(p.eraserSizeMm) * 0.92, contactSize * 1.15)
              )
            );
            return { kind: "palm", radiusLogical: palmRadius };
          }
          // Fine capacitive tip -> allow normal drawing / explicit eraser tool below
          if (p.activeTool === "eraser") {
            return {
              kind: "standard",
              radiusLogical: Math.max(6, mmToLogicalPx(p.eraserSizeMm) * 0.55),
            };
          }
          return { kind: "none", radiusLogical: 0 };
        }
      }

      // 3. Even when Hand-Erase Mode is OFF, broad palm contact (> threshold)
      //    during mixed input or recent stylus erases seamlessly
      if (
        e.pointerType === "touch" &&
        isWideContact &&
        (stylusRecentlyUsed || p.activeTool === "eraser")
      ) {
        const palmRadius = Math.max(
          26,
          Math.min(
            78,
            Math.max(mmToLogicalPx(p.eraserSizeMm) * 0.92, contactSize * 1.15)
          )
        );
        return { kind: "palm", radiusLogical: palmRadius };
      }

      // 4. Explicit Eraser Tool
      if (p.activeTool === "eraser") {
        return {
          kind: "standard",
          radiusLogical: Math.max(6, mmToLogicalPx(p.eraserSizeMm) * 0.55),
        };
      }

      return { kind: "none", radiusLogical: 0 };
    },
    []
  );

  const applyEraseAt = useCallback(
    (pt: StrokePoint, radiusLogical: number, kind: ActiveEraseKind) => {
      const mode: EraserMode =
        kind === "palm" ? "precision" : propsRef.current.eraserMode;
      const currentList = workingStrokesRef.current;
      let changed = false;
      const nextList: StrokeRecord[] = [];

      for (let i = 0; i < currentList.length; i++) {
        const stroke = currentList[i];
        if (mode === "stroke") {
          if (doesCircleHitStroke(stroke, pt.x, pt.y, radiusLogical)) {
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
            radiusLogical,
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
        // Immediate visual update on committed layers for instant erase feel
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
  }, [onStrokesMutated, redrawCommittedLayers]);

  const cancelActiveEraseForPinch = useCallback(() => {
    if (activeEraseKindRef.current === "none") return;
    const snapshot = eraseSnapshotRef.current;
    activeErasePointerIdRef.current = null;
    activeEraseKindRef.current = "none";
    eraseSnapshotRef.current = null;
    eraseDirtyRef.current = false;
    eraseDeletedIdsRef.current.clear();
    eraseUpsertedMapRef.current.clear();
    if (snapshot) {
      workingStrokesRef.current = snapshot;
      redrawCommittedLayers(snapshot);
    }
  }, [redrawCommittedLayers]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = propsRef.current;
    if (p.activeTool === "text" && !p.spacePressed && e.pointerType !== "pen") {
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;

    // Refresh bounding rect once on pointerdown (zero layout thrash during pointermove!)
    refreshCachedRect();
    getOrInitContexts();

    onFocusPage?.(p.pageId);

    if (e.pointerType === "pen") {
      lastStylusTimeRef.current = performance.now();
      stylusDownRef.current = true;
    }

    // Track touch pointers for pinch-zoom / two-finger pan when Hand-Erase Mode is OFF
    if (e.pointerType === "touch") {
      touchPointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });

      // When Hand-Erase Mode is OFF, two-finger touch handles pinch-to-zoom & pan
      if (!p.handEraseMode && touchPointersRef.current.size === 2) {
        if (activeStrokeRef.current) {
          activeStrokeRef.current = null;
          activeDrawPointerIdRef.current = null;
          predictedPointsRef.current = [];
          clearLiveCanvasSync();
        }
        cancelActiveEraseForPinch();
        const pts = Array.from(touchPointersRef.current.values());
        lastPinchRef.current = {
          dist: Math.max(
            10,
            Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
          ),
          cx: (pts[0].x + pts[1].x) * 0.5,
          cy: (pts[0].y + pts[1].y) * 0.5,
        };
        hideCursorRingDirect();
        return;
      }

      // When Hand-Erase Mode is ON, multi-touch palm cancels any pending draw stroke and switches to palm erase
      if (p.handEraseMode && touchPointersRef.current.size >= 2) {
        if (activeStrokeRef.current) {
          activeStrokeRef.current = null;
          activeDrawPointerIdRef.current = null;
          predictedPointsRef.current = [];
          clearLiveCanvasSync();
        }
      }

      // Passive palm rejection ONLY when Hand-Erase Mode is OFF and contact is NOT broad palm
      if (!p.handEraseMode && stylusDownRef.current && !isBroadPalmContact(e)) {
        return;
      }
    }

    // Evaluate erase intent BEFORE pan/select so Hand-Erase touch always erases immediately
    const { kind, radiusLogical } = getEraseKindForEvent(e);

    if (kind !== "none") {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const pt = toLogicalPointFast(e);

      activeErasePointerIdRef.current = e.pointerId;
      activeEraseKindRef.current = kind;
      eraseSnapshotRef.current = strokesRef.current;
      workingStrokesRef.current = strokesRef.current;
      eraseDirtyRef.current = false;
      eraseDeletedIdsRef.current.clear();
      eraseUpsertedMapRef.current.clear();

      showCursorRingDirect(e.clientX, e.clientY, radiusLogical, kind);
      applyEraseAt(pt, radiusLogical, kind);
      return;
    }

    // Pan mode (Select tool or Space+drag) — ALWAYS UNLOCKED even when Zoom Lock is ON!
    if (
      (p.spacePressed || (p.activeTool === "select" && e.pointerType !== "pen")) &&
      !(p.handEraseMode && e.pointerType === "pen")
    ) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      activePanPointerIdRef.current = e.pointerId;
      lastPanPointRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    // Start ultra-instant zero-latency stroke on top desynchronized live canvas
    // Note: Stylus (pointerType==='pen') ALWAYS writes when Hand-Erase Mode is ON
    const shouldDraw =
      p.activeTool === "pen" ||
      p.activeTool === "highlighter" ||
      (p.handEraseMode && e.pointerType === "pen");

    if (shouldDraw) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const pt = toLogicalPointFast(e);
      activeDrawPointerIdRef.current = e.pointerId;
      predictedPointsRef.current = [];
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
      // Draw immediately on pointerdown (0ms delay!)
      drawLiveStrokeSync();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = propsRef.current;

    // Update two-finger pinch/pan when Hand-Erase Mode is OFF
    if (e.pointerType === "touch" && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });
      if (
        !p.handEraseMode &&
        touchPointersRef.current.size === 2 &&
        lastPinchRef.current
      ) {
        e.preventDefault();
        const pts = Array.from(touchPointersRef.current.values());
        const dist = Math.max(
          10,
          Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
        );
        const cx = (pts[0].x + pts[1].x) * 0.5;
        const cy = (pts[0].y + pts[1].y) * 0.5;
        const scaleFactor = dist / lastPinchRef.current.dist;
        const dx = cx - lastPinchRef.current.cx;
        const dy = cy - lastPinchRef.current.cy;
        lastPinchRef.current = { dist, cx, cy };
        // Respect Zoom Lock ONLY for scaleFactor; panning (dx, dy) stays 100% free!
        onPinchTransform?.({
          scaleFactor: p.canvasLocked ? undefined : scaleFactor,
          dx,
          dy,
        });
        return;
      }
    }

    // Dynamic mid-touch transition to palm eraser if contact widens (w >= 20 || h >= 20)
    if (
      activeDrawPointerIdRef.current === e.pointerId &&
      activeErasePointerIdRef.current === null &&
      e.pointerType === "touch" &&
      isBroadPalmContact(e) &&
      (p.handEraseMode || stylusDownRef.current)
    ) {
      activeStrokeRef.current = null;
      activeDrawPointerIdRef.current = null;
      predictedPointsRef.current = [];
      clearLiveCanvasSync();

      activeErasePointerIdRef.current = e.pointerId;
      activeEraseKindRef.current = "palm";
      eraseSnapshotRef.current = strokesRef.current;
      workingStrokesRef.current = strokesRef.current;
      eraseDirtyRef.current = false;
      eraseDeletedIdsRef.current.clear();
      eraseUpsertedMapRef.current.clear();
    }

    // 1. Handle active Pan pointer (ALWAYS unlocked)
    if (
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

    // 2. Handle active Erase pointer (independent from active Draw pointer!)
    if (
      activeErasePointerIdRef.current === e.pointerId &&
      activeEraseKindRef.current !== "none"
    ) {
      e.preventDefault();
      const kind = activeEraseKindRef.current;
      const contactSize = Math.max(e.width || 0, e.height || 0);
      const radiusLogical =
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
            : Math.max(6, mmToLogicalPx(p.eraserSizeMm) * 0.55);

      showCursorRingDirect(e.clientX, e.clientY, radiusLogical, kind);
      for (let i = 0; i < events.length; i++) {
        applyEraseAt(toLogicalPointFast(events[i]), radiusLogical, kind);
      }
      return;
    }

    // 3. Handle active Draw pointer (synchronous direct canvas rendering!)
    if (
      activeDrawPointerIdRef.current === e.pointerId &&
      activeStrokeRef.current
    ) {
      e.preventDefault();
      const stroke = activeStrokeRef.current;
      const stab = p.brushStabilization;
      let added = false;

      for (let i = 0; i < events.length; i++) {
        const rawPt = toLogicalPointFast(events[i]);
        const prev = stroke.points[stroke.points.length - 1];
        const dist = Math.hypot(rawPt.x - prev.x, rawPt.y - prev.y);
        if (dist < 0.65) continue;
        stroke.points.push(smoothNextPoint(prev, rawPt, stab));
        added = true;
      }

      if (typeof native.getPredictedEvents === "function") {
        const predictedRaw = native.getPredictedEvents();
        if (predictedRaw && predictedRaw.length > 0) {
          let anchor = stroke.points[stroke.points.length - 1];
          const pOut: StrokePoint[] = [];
          for (let i = 0; i < Math.min(3, predictedRaw.length); i++) {
            const pPt = smoothNextPoint(
              anchor,
              toLogicalPointFast(predictedRaw[i]),
              stab
            );
            pOut.push(pPt);
            anchor = pPt;
          }
          predictedPointsRef.current = pOut;
        } else {
          predictedPointsRef.current = [];
        }
      } else {
        predictedPointsRef.current = [];
      }

      if (added || predictedPointsRef.current.length > 0) {
        drawLiveStrokeSync();
      }
      return;
    }

    // 4. Hover ring feedback when no pointer is pressed
    if (
      activeDrawPointerIdRef.current === null &&
      activeErasePointerIdRef.current === null
    ) {
      if (p.activeTool === "eraser") {
        showCursorRingDirect(
          e.clientX,
          e.clientY,
          Math.max(6, mmToLogicalPx(p.eraserSizeMm) * 0.55),
          "standard"
        );
      } else if (p.handEraseMode && e.pointerType === "touch") {
        const wide = isBroadPalmContact(e);
        if (wide) {
          const contactSize = Math.max(
            e.width || 0,
            e.height || 0,
            getPointerRadiusX(e) * 2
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
      predictedPointsRef.current = [];

      if (finished && finished.points.length > 0) {
        // Stamp synchronously onto static committed canvas layer (zero blink!)
        const nextList = [...workingStrokesRef.current, finished];
        workingStrokesRef.current = nextList;
        strokesRef.current = nextList;
        const targetCtx =
          finished.layer === "highlight" ? hlCtxRef.current : inkCtxRef.current;
        if (targetCtx) {
          const dpr = cachedDprRef.current;
          targetCtx.save();
          targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderStroke(targetCtx, finished, propsRef.current.isDarkPaper);
          targetCtx.restore();
        }
        clearLiveCanvasSync();
        // Sync asynchronously to Dexie.js after the ink is already on glass!
        onStrokeComplete(propsRef.current.pageId, finished);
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
      className={`absolute inset-0 select-none ${
        interactive ? `pointer-events-auto ${cursorClass}` : "pointer-events-none"
      }`}
      style={{
        touchAction: "none",
      }}
    >
      {/* Layer 1: Committed Highlighters */}
      <canvas
        ref={highlightCanvasRef}
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full pointer-events-none ${
          isDarkPaper ? "mix-blend-screen" : "mix-blend-multiply"
        }`}
      />

      {/* Layer 2: Committed Ink Strokes */}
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

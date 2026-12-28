"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
  canvasLocked: boolean;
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

const PALM_CONTACT_THRESHOLD_PX = 22;
const STYLUS_RECENCY_MS = 15000;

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
  canvasLocked,
  spacePressed,
  palmLabel,
  handLabel,
  onFocusPage,
  onStrokeComplete,
  onStrokesMutated,
  onDrawingStateChange,
  onPinchTransform,
}: CanvasDrawingLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const highlightCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement>(null);

  // Refs for ultra-low-latency zero-React-render stroke tracking
  const strokesRef = useRef<StrokeRecord[]>(strokes);
  const workingStrokesRef = useRef<StrokeRecord[]>(strokes);
  const activeStrokeRef = useRef<StrokeRecord | null>(null);
  const predictedPointsRef = useRef<StrokePoint[]>([]);
  const activePointerIdRef = useRef<number | null>(null);
  const activeEraseKindRef = useRef<ActiveEraseKind>("none");
  const eraseSnapshotRef = useRef<StrokeRecord[] | null>(null);
  const eraseDirtyRef = useRef(false);
  const eraseDeletedIdsRef = useRef<Set<string>>(new Set());
  const eraseUpsertedMapRef = useRef<Map<string, StrokeRecord>>(new Map());
  const lastStylusTimeRef = useRef<number>(0);
  const stylusDownRef = useRef<boolean>(false);
  const rafLiveRef = useRef<number | null>(null);
  const rafCommittedRef = useRef<number | null>(null);

  // Multi-touch pinch/pan tracker
  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const lastPinchRef = useRef<{
    dist: number;
    cx: number;
    cy: number;
  } | null>(null);
  const isPanningRef = useRef<boolean>(false);
  const lastPanPointRef = useRef<{ x: number; y: number } | null>(null);

  // Lightweight cursor ring feedback state
  const [cursorRing, setCursorRing] = useState<{
    visible: boolean;
    xPct: number;
    yPct: number;
    diameterPxFallback: number;
    kind: ActiveEraseKind;
  }>({
    visible: false,
    xPct: 0,
    yPct: 0,
    diameterPxFallback: 32,
    kind: "none",
  });

  useEffect(() => {
    strokesRef.current = strokes;
    if (activeEraseKindRef.current === "none") {
      workingStrokesRef.current = strokes;
    }
  }, [strokes]);

  const getDpr = useCallback(() => {
    if (typeof window === "undefined") return 1;
    // Render crisp native devicePixelRatio (capped safely at 3 for Retina & 4K Smartboards)
    return Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  }, []);

  const syncCanvasBackingSize = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return 1;
      const dpr = getDpr();
      const targetW = Math.round(logicalWidth * dpr);
      const targetH = Math.round(logicalHeight * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      return dpr;
    },
    [getDpr, logicalWidth, logicalHeight]
  );

  const redrawCommittedLayers = useCallback(
    (list: StrokeRecord[]) => {
      const hlCanvas = highlightCanvasRef.current;
      const inkCanvas = inkCanvasRef.current;
      if (!hlCanvas || !inkCanvas) return;

      const dpr = syncCanvasBackingSize(hlCanvas);
      syncCanvasBackingSize(inkCanvas);

      const hlCtx = hlCanvas.getContext("2d");
      const inkCtx = inkCanvas.getContext("2d");
      if (!hlCtx || !inkCtx) return;

      const highlights: StrokeRecord[] = [];
      const inks: StrokeRecord[] = [];
      for (let i = 0; i < list.length; i++) {
        const s = list[i];
        const brush = getBrushById(s.brushId);
        const layer = s.layer ?? brush.layer;
        if (layer === "highlight") {
          highlights.push(s);
        } else {
          inks.push(s);
        }
      }

      renderStrokesToCanvas(
        hlCtx,
        highlights,
        logicalWidth,
        logicalHeight,
        dpr,
        isDarkPaper
      );
      renderStrokesToCanvas(
        inkCtx,
        inks,
        logicalWidth,
        logicalHeight,
        dpr,
        isDarkPaper
      );
    },
    [isDarkPaper, logicalHeight, logicalWidth, syncCanvasBackingSize]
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

  const redrawLiveCanvas = useCallback(() => {
    const liveCanvas = liveCanvasRef.current;
    if (!liveCanvas) return;
    const dpr = syncCanvasBackingSize(liveCanvas);
    const ctx = liveCanvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);

    const stroke = activeStrokeRef.current;
    if (stroke && stroke.points.length > 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const predicted = predictedPointsRef.current;
      // Render real points + ephemeral predicted lookahead points on the top active layer
      const renderRecord: StrokeRecord =
        predicted.length > 0
          ? { ...stroke, points: [...stroke.points, ...predicted] }
          : stroke;
      renderStroke(ctx, renderRecord, isDarkPaper);
    }
    ctx.restore();
  }, [isDarkPaper, syncCanvasBackingSize]);

  const scheduleLiveRedraw = useCallback(() => {
    if (rafLiveRef.current !== null) return;
    rafLiveRef.current = requestAnimationFrame(() => {
      rafLiveRef.current = null;
      redrawLiveCanvas();
    });
  }, [redrawLiveCanvas]);

  // Redraw committed layers whenever strokes, paper polarity, or page dimensions change
  useEffect(() => {
    redrawCommittedLayers(strokes);
    redrawLiveCanvas();
  }, [
    strokes,
    isDarkPaper,
    logicalWidth,
    logicalHeight,
    pageId,
    redrawCommittedLayers,
    redrawLiveCanvas,
  ]);

  // Keep canvas crisp if display DPR or container size changes (e.g. moving across Smartboard / tablet rotation)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      scheduleCommittedRedraw(workingStrokesRef.current);
      scheduleLiveRedraw();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [scheduleCommittedRedraw, scheduleLiveRedraw]);

  useEffect(() => {
    return () => {
      if (rafLiveRef.current !== null) cancelAnimationFrame(rafLiveRef.current);
      if (rafCommittedRef.current !== null)
        cancelAnimationFrame(rafCommittedRef.current);
    };
  }, []);

  const toLogicalPoint = useCallback(
    (e: {
      clientX: number;
      clientY: number;
      pressure?: number;
      pointerType?: string;
      tiltX?: number;
      tiltY?: number;
    }): StrokePoint => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) {
        return {
          x: 0,
          y: 0,
          pressure: 0.5,
          timestamp: performance.now(),
        };
      }
      const x = ((e.clientX - rect.left) / rect.width) * logicalWidth;
      const y = ((e.clientY - rect.top) / rect.height) * logicalHeight;
      const isPen = e.pointerType === "pen";
      const rawPressure =
        isPen && typeof e.pressure === "number" && e.pressure > 0
          ? e.pressure
          : 0.52;
      return {
        x: Math.max(0, Math.min(logicalWidth, x)),
        y: Math.max(0, Math.min(logicalHeight, y)),
        pressure: Math.max(0.05, Math.min(1, rawPressure)),
        tiltX: isPen ? (e.tiltX ?? 0) : 0,
        tiltY: isPen ? (e.tiltY ?? 0) : 0,
        timestamp: performance.now(),
      };
    },
    [logicalHeight, logicalWidth]
  );

  const updateRingVisual = useCallback(
    (
      clientX: number,
      clientY: number,
      radiusLogical: number,
      kind: ActiveEraseKind
    ) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const xPct = ((clientX - rect.left) / rect.width) * 100;
      const yPct = ((clientY - rect.top) / rect.height) * 100;
      const diameterLogical = radiusLogical * 2;
      const diameterPxFallback = (diameterLogical / logicalWidth) * rect.width;
      setCursorRing({
        visible: true,
        xPct,
        yPct,
        diameterPxFallback,
        kind,
      });
    },
    [logicalWidth]
  );

  const isBroadPalmContact = (e: React.PointerEvent<HTMLDivElement>): boolean => {
    const w = e.width || 0;
    const h = e.height || 0;
    return w >= PALM_CONTACT_THRESHOLD_PX || h >= PALM_CONTACT_THRESHOLD_PX;
  };

  const getEraseKindForEvent = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): {
      kind: ActiveEraseKind;
      radiusLogical: number;
    } => {
      const contactSize = Math.max(e.width || 0, e.height || 0);
      const isWideContact = isBroadPalmContact(e);
      const stylusTailEraser = e.pointerType === "pen" && (e.buttons & 32) !== 0;
      const stylusRecentlyUsed =
        stylusDownRef.current ||
        (lastStylusTimeRef.current > 0 &&
          performance.now() - lastStylusTimeRef.current < STYLUS_RECENCY_MS);

      // 1. Stylus eraser end button
      if (stylusTailEraser) {
        return {
          kind: "standard",
          radiusLogical: Math.max(8, mmToLogicalPx(eraserSizeMm) * 0.6),
        };
      }

      // 2. Simultaneous Back-of-Hand / Palm Eraser (width >= 22 || height >= 22)
      //    When Hand-Erase Mode is ON: Stylus & fine finger tip WRITE; broad palm immediately ERASES and reverts on lift!
      //    When Hand-Erase Mode is OFF: Smart palm erase still triggers if stylus was used recently.
      if (
        e.pointerType === "touch" &&
        isWideContact &&
        (handEraseMode || stylusRecentlyUsed)
      ) {
        const palmRadius = Math.max(
          28,
          Math.min(76, Math.max(mmToLogicalPx(eraserSizeMm) * 0.92, contactSize * 1.15))
        );
        return { kind: "palm", radiusLogical: palmRadius };
      }

      // 3. Explicit Eraser Tool
      if (activeTool === "eraser") {
        return {
          kind: "standard",
          radiusLogical: Math.max(6, mmToLogicalPx(eraserSizeMm) * 0.55),
        };
      }

      return { kind: "none", radiusLogical: 0 };
    },
    [activeTool, eraserSizeMm, handEraseMode]
  );

  const applyEraseAt = useCallback(
    (pt: StrokePoint, radiusLogical: number, kind: ActiveEraseKind) => {
      const mode: EraserMode = kind === "palm" ? "precision" : eraserMode;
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
        scheduleCommittedRedraw(nextList);
      }
    },
    [eraserMode, scheduleCommittedRedraw]
  );

  const commitActiveErase = useCallback(() => {
    const dirty = eraseDirtyRef.current;
    const snapshot = eraseSnapshotRef.current ?? strokesRef.current;
    const next = workingStrokesRef.current;
    const deletedIds = Array.from(eraseDeletedIdsRef.current);
    const upserted = Array.from(eraseUpsertedMapRef.current.values());

    activeEraseKindRef.current = "none";
    eraseSnapshotRef.current = null;
    eraseDirtyRef.current = false;
    eraseDeletedIdsRef.current.clear();
    eraseUpsertedMapRef.current.clear();
    onDrawingStateChange?.(false);

    if (dirty) {
      onStrokesMutated(pageId, next, deletedIds, upserted, true, snapshot);
    }
  }, [onDrawingStateChange, onStrokesMutated, pageId]);

  const cancelActiveEraseForPinch = useCallback(() => {
    if (activeEraseKindRef.current === "none") return;
    const snapshot = eraseSnapshotRef.current;
    activeEraseKindRef.current = "none";
    eraseSnapshotRef.current = null;
    eraseDirtyRef.current = false;
    eraseDeletedIdsRef.current.clear();
    eraseUpsertedMapRef.current.clear();
    onDrawingStateChange?.(false);
    if (snapshot) {
      workingStrokesRef.current = snapshot;
      scheduleCommittedRedraw(snapshot);
    }
  }, [onDrawingStateChange, scheduleCommittedRedraw]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    onFocusPage?.(pageId);
    if (activeTool === "text" && !spacePressed) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    if (e.pointerType === "pen") {
      lastStylusTimeRef.current = performance.now();
      stylusDownRef.current = true;
    }

    // Multi-touch pinch-to-zoom & two-finger pan (disabled when canvasLocked is ON)
    if (e.pointerType === "touch") {
      touchPointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });
      if (!canvasLocked && touchPointersRef.current.size === 2) {
        if (activeStrokeRef.current) {
          activeStrokeRef.current = null;
          predictedPointsRef.current = [];
          scheduleLiveRedraw();
          onDrawingStateChange?.(false);
        }
        cancelActiveEraseForPinch();
        activePointerIdRef.current = null;
        const pts = Array.from(touchPointersRef.current.values());
        lastPinchRef.current = {
          dist: Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
          cx: (pts[0].x + pts[1].x) * 0.5,
          cy: (pts[0].y + pts[1].y) * 0.5,
        };
        setCursorRing((prev) => ({ ...prev, visible: false }));
        return;
      }

      // Palm rejection when stylus is actively writing and contact is NOT broad enough for palm erase
      if (stylusDownRef.current && !isBroadPalmContact(e)) {
        return;
      }
    }

    // Pan mode (Select tool or Space+drag, only when canvas is unlocked)
    if ((activeTool === "select" || spacePressed) && !canvasLocked) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      isPanningRef.current = true;
      activePointerIdRef.current = e.pointerId;
      lastPanPointRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    if (activeTool === "select" && canvasLocked) {
      return;
    }

    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);

    const { kind, radiusLogical } = getEraseKindForEvent(e);
    const pt = toLogicalPoint(e);

    if (kind !== "none") {
      // If a stylus stroke was mid-flight and a broad palm hits, seamlessly switch to palm erasing
      if (activeStrokeRef.current && kind === "palm") {
        activeStrokeRef.current = null;
        predictedPointsRef.current = [];
        redrawLiveCanvas();
      }
      activePointerIdRef.current = e.pointerId;
      activeEraseKindRef.current = kind;
      eraseSnapshotRef.current = strokesRef.current;
      workingStrokesRef.current = strokesRef.current;
      eraseDirtyRef.current = false;
      eraseDeletedIdsRef.current.clear();
      eraseUpsertedMapRef.current.clear();
      onDrawingStateChange?.(true);
      updateRingVisual(e.clientX, e.clientY, radiusLogical, kind);
      applyEraseAt(pt, radiusLogical, kind);
      return;
    }

    // Start ultra-low-latency stroke on top active canvas layer
    if (activeTool === "pen" || activeTool === "highlighter") {
      activePointerIdRef.current = e.pointerId;
      predictedPointsRef.current = [];
      const stroke: StrokeRecord = {
        id: genId("str"),
        pageId,
        notebookId,
        brushId: activeBrush.id,
        color: activeColor,
        width: mmToLogicalPx(brushWidthMm),
        opacity: brushOpacity,
        points: [pt],
        blendMode: activeBrush.blendMode,
        layer: activeBrush.layer,
        stabilization: brushStabilization,
        dashPattern: activeBrush.dashPattern,
        nibAngleDeg: brushNibAngleDeg ?? activeBrush.nibAngleDeg,
        nibRatio: activeBrush.nibRatio,
        grainStrength: brushGrainStrength ?? activeBrush.grainStrength,
        glowBlur: brushGlowBlur ?? activeBrush.glowBlur,
        pressureCurve: brushPressureCurve ?? activeBrush.pressureCurve,
        pressureSensitivity:
          brushPressureSensitivity ?? activeBrush.pressureSensitivity,
        renderStyle: activeBrush.renderStyle,
        createdAt: Date.now(),
      };
      activeStrokeRef.current = stroke;
      onDrawingStateChange?.(true);
      scheduleLiveRedraw();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool === "text" && !spacePressed) return;

    // Multi-touch pinch/pan
    if (e.pointerType === "touch" && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });
      if (!canvasLocked && touchPointersRef.current.size === 2 && lastPinchRef.current) {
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
        onPinchTransform?.({ scaleFactor, dx, dy });
        return;
      }
    }

    // Dynamic mid-stroke transition to palm eraser if contact widens to palm (width >= 22 || height >= 22)
    if (
      activePointerIdRef.current === e.pointerId &&
      activeEraseKindRef.current === "none" &&
      e.pointerType === "touch" &&
      isBroadPalmContact(e) &&
      handEraseMode
    ) {
      activeStrokeRef.current = null;
      predictedPointsRef.current = [];
      redrawLiveCanvas();
      activeEraseKindRef.current = "palm";
      eraseSnapshotRef.current = strokesRef.current;
      workingStrokesRef.current = strokesRef.current;
      eraseDirtyRef.current = false;
      eraseDeletedIdsRef.current.clear();
      eraseUpsertedMapRef.current.clear();
    }

    // Hover feedback ring for explicit eraser or wide palm contact when Hand-Erase is ON
    if (activePointerIdRef.current === null) {
      if (activeTool === "eraser") {
        updateRingVisual(
          e.clientX,
          e.clientY,
          Math.max(6, mmToLogicalPx(eraserSizeMm) * 0.55),
          "standard"
        );
      } else if (handEraseMode && e.pointerType === "touch" && isBroadPalmContact(e)) {
        const contactSize = Math.max(e.width || 0, e.height || 0);
        updateRingVisual(
          e.clientX,
          e.clientY,
          Math.max(28, Math.min(76, contactSize * 1.15)),
          "palm"
        );
      } else if (cursorRing.visible) {
        setCursorRing((prev) => ({ ...prev, visible: false }));
      }
      return;
    }

    if (e.pointerId !== activePointerIdRef.current) return;

    if (isPanningRef.current && lastPanPointRef.current) {
      e.preventDefault();
      const dx = e.clientX - lastPanPointRef.current.x;
      const dy = e.clientY - lastPanPointRef.current.y;
      lastPanPointRef.current = { x: e.clientX, y: e.clientY };
      onPinchTransform?.({ dx, dy });
      return;
    }

    // High-frequency coalesced events + predictive lookahead for zero-lag ink
    const native = e.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function"
        ? native.getCoalescedEvents()
        : [native];
    const events = coalesced.length > 0 ? coalesced : [native];

    if (activeEraseKindRef.current !== "none") {
      e.preventDefault();
      const kind = activeEraseKindRef.current;
      const contactSize = Math.max(e.width || 0, e.height || 0);
      const radiusLogical =
        kind === "palm"
          ? Math.max(
              28,
              Math.min(
                76,
                Math.max(mmToLogicalPx(eraserSizeMm) * 0.92, contactSize * 1.15)
              )
            )
          : Math.max(6, mmToLogicalPx(eraserSizeMm) * 0.55);

      updateRingVisual(e.clientX, e.clientY, radiusLogical, kind);
      for (let i = 0; i < events.length; i++) {
        applyEraseAt(toLogicalPoint(events[i]), radiusLogical, kind);
      }
      return;
    }

    const stroke = activeStrokeRef.current;
    if (stroke) {
      e.preventDefault();
      for (let i = 0; i < events.length; i++) {
        const rawPt = toLogicalPoint(events[i]);
        const prev = stroke.points[stroke.points.length - 1];
        const dist = Math.hypot(rawPt.x - prev.x, rawPt.y - prev.y);
        if (dist < 0.7) continue;
        const smoothed = smoothNextPoint(prev, rawPt, brushStabilization);
        stroke.points.push(smoothed);
      }

      // Compute ephemeral predicted points for zero-latency tip tracking
      if (typeof native.getPredictedEvents === "function") {
        const predictedRaw = native.getPredictedEvents();
        if (predictedRaw && predictedRaw.length > 0) {
          const lastReal = stroke.points[stroke.points.length - 1];
          const pOut: StrokePoint[] = [];
          let anchor = lastReal;
          for (let i = 0; i < Math.min(3, predictedRaw.length); i++) {
            const pPt = smoothNextPoint(
              anchor,
              toLogicalPoint(predictedRaw[i]),
              brushStabilization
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

      scheduleLiveRedraw();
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

    if (e.pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;

    if (isPanningRef.current) {
      isPanningRef.current = false;
      lastPanPointRef.current = null;
      return;
    }

    // Automatically reverts to writing upon palm lift
    if (activeEraseKindRef.current !== "none") {
      commitActiveErase();
      if (activeTool !== "eraser") {
        setCursorRing((prev) => ({ ...prev, visible: false }));
      }
      return;
    }

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    predictedPointsRef.current = [];
    onDrawingStateChange?.(false);

    if (finished && finished.points.length > 0) {
      // Immediately stamp onto the static committed canvas layer (no blank frame flash!)
      const nextList = [...workingStrokesRef.current, finished];
      workingStrokesRef.current = nextList;
      strokesRef.current = nextList;
      const targetCanvas =
        finished.layer === "highlight"
          ? highlightCanvasRef.current
          : inkCanvasRef.current;
      const ctx = targetCanvas?.getContext("2d");
      if (targetCanvas && ctx) {
        const dpr = getDpr();
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderStroke(ctx, finished, isDarkPaper);
        ctx.restore();
      }
      redrawLiveCanvas();
      onStrokeComplete(pageId, finished);
    } else {
      redrawLiveCanvas();
    }
  };

  const handlePointerLeave = () => {
    if (activePointerIdRef.current === null) {
      setCursorRing((prev) => ({ ...prev, visible: false }));
    }
  };

  const interactive = activeTool !== "text" || spacePressed;
  const cursorClass =
    (spacePressed || activeTool === "select") && !canvasLocked
      ? "cursor-grab active:cursor-grabbing"
      : activeTool === "eraser"
        ? "cursor-none"
        : activeTool === "pen" || activeTool === "highlighter"
          ? "cursor-crosshair"
          : canvasLocked && activeTool === "select"
            ? "cursor-default"
            : "cursor-text";

  const ringColor =
    cursorRing.kind === "palm"
      ? "border-amber-400 bg-amber-400/20 shadow-[0_0_24px_rgba(251,191,36,0.5)]"
      : cursorRing.kind === "hand"
        ? "border-cyan-400 bg-cyan-400/20 shadow-[0_0_22px_rgba(34,211,238,0.45)]"
        : "border-rose-400 bg-rose-400/15 shadow-[0_0_18px_rgba(244,63,94,0.35)]";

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
        touchAction: interactive ? "none" : "auto",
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

      {/* Layer 3: Dedicated Top Active Stroke Canvas (rAF + coalesced + predicted) */}
      <canvas
        ref={liveCanvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Layer 4: Visual Eraser / Palm Feedback Ring */}
      {cursorRing.visible && (
        <div
          aria-hidden="true"
          className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 pointer-events-none transition-[border-color,background-color] duration-100 ${ringColor}`}
          style={{
            left: `${cursorRing.xPct}%`,
            top: `${cursorRing.yPct}%`,
            width: `${Math.max(18, cursorRing.diameterPxFallback)}px`,
            height: `${Math.max(18, cursorRing.diameterPxFallback)}px`,
          }}
        >
          {(cursorRing.kind === "palm" || cursorRing.kind === "hand") && (
            <span
              className={`absolute -top-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[9px] font-extrabold whitespace-nowrap shadow-md ${
                cursorRing.kind === "palm"
                  ? "bg-amber-500 text-slate-950"
                  : "bg-cyan-500 text-slate-950"
              }`}
            >
              {cursorRing.kind === "palm" ? palmLabel : handLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

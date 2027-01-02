"use client";
import { TestYourselfModal } from "@/components/quiz/TestYourselfModal";
import { ZorviaAiSuiteModal } from "@/components/editor/ZorviaAiSuiteModal";
import { PdfStudioModal } from "@/components/editor/PdfStudioModal";
import { SmartDocumentScannerModal } from "@/components/editor/SmartDocumentScannerModal";
import { AudioLectureRecorderModal } from "@/components/editor/AudioLectureRecorderModal";
import { BarcodeQrScannerModal } from "@/components/editor/BarcodeQrScannerModal";
import { ProToolsSuite } from "./ProToolsSuite";
import { SubscriptionPlansModal } from "@/components/dashboard/SubscriptionPlansModal";
import {
  OWNER_STATE_EVENT,
  readLocalCloudState,
} from "@/lib/analytics/ownerTelemetry";
import { isVerifiedOwnerProfile } from "@/lib/subscriptions/ownerAccess";
import { ChevronLeft, ChevronRight } from "lucide-react";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Calculator,
  Check,
  ChevronDown,
  Columns2,
  Copy,
  Eraser,
  Expand,
  FileDown,
  FilePlus2,
  FileText,
  GripVertical,
  Highlighter,
  LayoutGrid,
  LayoutTemplate,
  Loader2,
  Lock,
  Maximize2,
  MousePointer2,
  Palette,
  PanelLeft,
  PanelTop,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  Redo2,
  RotateCcw,
  Shapes,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Wand2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { BackOfHandEraseIcon } from "@/components/editor/BackOfHandEraseIcon";
import { CanvasDrawingLayer } from "@/components/editor/CanvasDrawingLayer";
import { CanvasTextBoxItem } from "@/components/editor/CanvasTextBoxItem";
import { ColorPickerPopover } from "@/components/editor/ColorPickerPopover";
import { EraserPopover } from "@/components/editor/EraserPopover";
import {
  FloatingCalculatorWidget,
  type CalcStampInsertPayload,
} from "@/components/editor/FloatingCalculatorWidget";
import { FloatingPenWidget } from "@/components/editor/FloatingPenWidget";
import { HandErasePopover } from "@/components/editor/HandErasePopover";
import { PageStampItem } from "@/components/editor/PageStampItem";
import { PageStrokeThumbnail } from "@/components/editor/PageStrokeThumbnail";
import { PageTemplateModal } from "@/components/editor/PageTemplateModal";
import { FloatingPaperSettingsWidget } from "@/components/editor/FloatingPaperSettingsWidget";
import { PdfMarginPopover } from "@/components/editor/PdfMarginPopover";
import { PdfModeSwitcher } from "@/components/editor/PdfModeSwitcher";
import { PdfThumbnailsGridDrawer } from "@/components/editor/PdfThumbnailsGridDrawer";
import {
  PdfPageRenderLayer,
  PdfPageThumbnailBg,
} from "@/components/editor/PdfPageRenderLayer";
import { PenPickerPopover } from "@/components/editor/PenPickerPopover";
import { PageShapeItem } from "@/components/editor/PageShapeItem";
import { RealisticPenIcon } from "@/components/editor/RealisticPenIcon";
import { ShapesPopover } from "@/components/editor/ShapesPopover";
import { StraightLineDrawingOverlay } from "@/components/editor/StraightLineDrawingOverlay";
import {
  readLastSidePagePrefs,
  SidePageColorPickerModal,
} from "@/components/editor/SidePageColorPickerPopover";
import { PaperBackgroundLayer } from "@/components/shared/PaperBackgroundLayer";
import { PaperTemplateSurface } from "@/components/shared/PaperTemplateSurface";
import { ThemeAndLangControls } from "@/components/shared/ThemeAndLangControls";
import { useTranslation } from "@/hooks/useTranslation";
import { QUICK_TOOLBAR_COLORS } from "@/lib/brushes/colorUtils";
import {
  canAccessBrush,
  getBrushById,
  mmToLogicalPx,
  normalizePlanType,
  type BrushDefinition,
} from "@/lib/brushes/penCatalog";
import {
  getShapeDefinition,
  type ShapeKind,
} from "@/lib/shapes/shapeCatalog";
import {
  applyStrokeDelta,
  clearPageStrokes,
  replacePageStrokes,
} from "@/lib/db/canvasService";
import { runWhenIdle } from "@/lib/perf/memoryManager";
import { getCoverById } from "@/lib/covers/notebookCovers";
import {
  applyPaperSettingsToAllPages,
  applyPdfMarginSettingsToAllPdfPages,
  createPage,
  deletePage,
  duplicatePage,
  genId,
  reorderPages,
  saveNotebookViewState,
  togglePageBookmark,
  touchNotebookOpened,
  updateNotebook,
  updatePage,
} from "@/lib/db/workspaceService";
import {
  getCurrentOwnerUserId,
  getZorviaDb,
  type PageOrientation,
  type PageRecord,
  type PageShapeRecord,
  type PageStampRecord,
  type PageTextBoxRecord,
  type PdfWorkspaceMode,
  type StrokeCoordSpace,
  type StrokePoint,
  type StrokeRecord,
} from "@/lib/db/zorviaDb";
import {
  exportNotebookToAnnotatedPdf,
  shareOrDownloadPdfBlob,
} from "@/lib/pdf/pdfExporter";
import {
  buildInfiniteSurroundStyle,
  classifyStrokeCoordSpace,
  computeWorkspaceSplitOrigin,
  isPointOnPdfPage,
  partitionPageStrokes,
  readDefaultPdfMarginPrefs,
  resolvePdfMarginConfig,
  resolvePdfWorkspaceMode,
  saveDefaultPdfMarginPrefs,
  type PdfMarginConfig,
} from "@/lib/pdf/pdfMarginConfig";
import {
  getPageDimensions,
  getTemplateById,
  isDarkPaperColor,
} from "@/lib/templates/paperTemplates";
import { useAppStore } from "@/store/useAppStore";

interface NotebookEditorShellProps {
  notebookId: string;
}

const MAX_UNDO_STEPS = 50;
const AUTO_APPEND_COOLDOWN_MS = 1800;
const IDB_DEBOUNCE_MS = 3000;
const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 6;

function computePdfFitWidthView(
  pageWidth: number,
  pageHeight: number,
  containerWidth: number,
  containerHeight: number,
  isLeftDock: boolean
): { zoom: number; panX: number; panY: number } {
  const safeW = Math.max(1, pageWidth);
  const safeH = Math.max(1, pageHeight);
  const sideMargin = containerWidth < 640 ? 10 : 20;
  const topSafeY = isLeftDock ? 54 : 106;
  const bottomSafeMargin = 18;
  const availW = Math.max(200, containerWidth - sideMargin * 2);
  const availH = Math.max(180, containerHeight - topSafeY - bottomSafeMargin);
  const fitZoom = Math.max(MIN_ZOOM, Math.min(2.5, availW / safeW));
  const scaledW = safeW * fitZoom;
  const scaledH = safeH * fitZoom;
  const panX = Math.round((containerWidth - scaledW) * 0.5);
  // If page is shorter than viewport (e.g. landscape slide), vertically center;
  // otherwise start cleanly right below the top floating toolbar so line 1 is readable immediately.
  const panY =
    scaledH <= availH
      ? Math.round(topSafeY + (availH - scaledH) * 0.5)
      : topSafeY;
  return { zoom: fitZoom, panX, panY };
}

function computePdfFitPageView(
  pageWidth: number,
  pageHeight: number,
  containerWidth: number,
  containerHeight: number,
  isLeftDock: boolean
): { zoom: number; panX: number; panY: number } {
  const safeW = Math.max(1, pageWidth);
  const safeH = Math.max(1, pageHeight);
  const topSafeY = isLeftDock ? 54 : 106;
  const bottomSafeMargin = 18;
  const availW = Math.max(200, containerWidth - 28);
  const availH = Math.max(180, containerHeight - topSafeY - bottomSafeMargin);
  const fitZoom = Math.max(
    MIN_ZOOM,
    Math.min(2.2, Math.min(availW / safeW, availH / safeH))
  );
  const panX = Math.round((containerWidth - safeW * fitZoom) * 0.5);
  const panY = Math.round(topSafeY + (availH - safeH * fitZoom) * 0.5);
  return { zoom: fitZoom, panX, panY };
}

export function NotebookEditorShell({ notebookId }: NotebookEditorShellProps) {
  const { t, locale, isRTL } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedPageId = searchParams.get("page");

  const setHydrated = useAppStore((s) => s.setHydrated);
  const showToast = useAppStore((s) => s.showToast);
  const statusToast = useAppStore((s) => s.statusToast);
  const userProfile = useAppStore((s) => s.userProfile);
  const refreshUserProfile = useAppStore((s) => s.refreshUserProfile);
  const syncEntitlementsFromCloud = useAppStore((s) => s.syncEntitlementsFromCloud);
  const [upgradePlansOpen, setUpgradePlansOpen] = useState(false);
  const [ownerCfgTick, setOwnerCfgTick] = useState(0);
  useEffect(() => {
    const refresh = () => {
      setOwnerCfgTick((x) => x + 1);
      void syncEntitlementsFromCloud();
    };
    window.addEventListener(OWNER_STATE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(OWNER_STATE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [syncEntitlementsFromCloud]);

  // Persisted canvas tool preferences
  const activeTool = useAppStore((s) => s.activeEditorTool);
  const setActiveTool = useAppStore((s) => s.setActiveEditorTool);
  const activePenId = useAppStore((s) => s.activePenId);
  const setActivePenId = useAppStore((s) => s.setActivePenId);
  const activeHighlighterId = useAppStore((s) => s.activeHighlighterId);
  const setActiveHighlighterId = useAppStore((s) => s.setActiveHighlighterId);
  const activePenColor = useAppStore((s) => s.activeColor);
  const activeHighlighterColor = useAppStore((s) => s.activeHighlighterColor);
  const setActiveColor = useAppStore((s) => s.setActiveColor);
  const brushOverrides = useAppStore((s) => s.brushOverrides);
  const setBrushOverride = useAppStore((s) => s.setBrushOverride);
  const resetBrushOverride = useAppStore((s) => s.resetBrushOverride);
  const eraserMode = useAppStore((s) => s.eraserMode);
  const setEraserMode = useAppStore((s) => s.setEraserMode);
  const eraserSizeMm = useAppStore((s) => s.eraserSizeMm);
  const setEraserSizeMm = useAppStore((s) => s.setEraserSizeMm);
  const theme = useAppStore((s) => s.theme);
  const handEraseMode = useAppStore((s) => s.handEraseMode);
  const toggleHandEraseMode = useAppStore((s) => s.toggleHandEraseMode);
  const handEraseThresholdPx = useAppStore((s) => s.handEraseThresholdPx);
  const setHandEraseThresholdPx = useAppStore((s) => s.setHandEraseThresholdPx);
  const paperEdgeToEdge = useAppStore((s) => s.paperEdgeToEdge);
  const togglePaperEdgeToEdge = useAppStore((s) => s.togglePaperEdgeToEdge);
  const canvasLocked = useAppStore((s) => s.canvasLocked);
  const toggleCanvasLocked = useAppStore((s) => s.toggleCanvasLocked);
  const floatingPenEnabled = useAppStore((s) => s.floatingPenEnabled);
  const toggleFloatingPen = useAppStore((s) => s.toggleFloatingPen);
  const setFloatingPenEnabled = useAppStore((s) => s.setFloatingPenEnabled);
  const floatingPenPos = useAppStore((s) => s.floatingPenPos);
  const setFloatingPenPos = useAppStore((s) => s.setFloatingPenPos);
  const floatingCalcEnabled = useAppStore((s) => s.floatingCalcEnabled);
  const toggleFloatingCalc = useAppStore((s) => s.toggleFloatingCalc);
  const setFloatingCalcEnabled = useAppStore((s) => s.setFloatingCalcEnabled);
  const floatingCalcPos = useAppStore((s) => s.floatingCalcPos);
  const setFloatingCalcPos = useAppStore((s) => s.setFloatingCalcPos);
  const calcAdUnlockUntil = useAppStore((s) => s.calcAdUnlockUntil);
  const grantCalcAdUnlock = useAppStore((s) => s.grantCalcAdUnlock);
  const toolbarDockPosition = useAppStore((s) => s.toolbarDockPosition);
  const toggleToolbarDockPosition = useAppStore(
    (s) => s.toggleToolbarDockPosition
  );
  const recentColors = useAppStore((s) => s.recentColors);

  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [pdfThumbnailsOpen, setPdfThumbnailsOpen] = useState(false);
  const [pdfViewFitMode, setPdfViewFitMode] = useState<"fit-width" | "fit-page">("fit-width");
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("zorvia_pdf_view_fit_mode_v1");
      if (saved === "fit-width" || saved === "fit-page") {
        queueMicrotask(() => setPdfViewFitMode(saved));
      }
    } catch {
      // ignore storage errors
    }
  }, []);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [templateModal, setTemplateModal] = useState<{
    open: boolean;
    mode: "add" | "edit";
  }>({ open: false, mode: "add" });
  const [floatingPaperSettingsEnabled, setFloatingPaperSettingsEnabled] = useState(false);
  const [paperSettingsOpen, setPaperSettingsOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [laserActive, setLaserActive] = useState(false);
  const [pdfMarginPopoverOpen, setPdfMarginPopoverOpen] = useState(false);
  const [sidePagePicker, setSidePagePicker] = useState<{
    open: boolean;
    mode: "insert" | "edit";
    side: "before" | "after";
    targetPageId?: string;
    targetPageNumber?: number;
    initialColor: string;
    initialTemplateId: string;
  }>({
    open: false,
    mode: "insert",
    side: "after",
    initialColor: "#FDF6E3",
    initialTemplateId: "lined",
  });
  const [lastSidePageColor, setLastSidePageColor] = useState("#FDF6E3");
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [livePaperColor, setLivePaperColor] = useState<{
    pageId: string;
    hex: string;
  } | null>(null);
  const [handErasePopoverOpen, setHandErasePopoverOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [bookmarkEditorOpen, setBookmarkEditorOpen] = useState(false);
  const [bookmarkDraft, setBookmarkDraft] = useState("");
  const [selectedTextBoxId, setSelectedTextBoxId] = useState<string | null>(
    null
  );
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<"saved" | "saving" | "drawing">(
    "saved"
  );
  // True vector world-space camera state (zoom: 0.1..6.0, completely unbounded pan in 360°)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  // Unified PDF Workspace Mode override (for instant 0ms switching with zero reload)
  const [pdfWorkspaceModeOverride, setPdfWorkspaceModeOverride] =
    useState<PdfWorkspaceMode | null>(null);
  // Independent Split Side-by-Side infinite whiteboard camera & divider state
  const [splitZoom, setSplitZoom] = useState(1);
  const [splitPan, setSplitPan] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [splitSwapped, setSplitSwapped] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [dragOverPageId, setDragOverPageId] = useState<string | null>(null);
  const [pageJumpDraft, setPageJumpDraft] = useState<string>("1");
  const [exportState, setExportState] = useState<{
    active: boolean;
    pct: number;
    label: string;
  }>({ active: false, pct: 0, label: "" });

  // Dynamic viewport measurement for true infinite canvas
  const [viewportSize, setViewportSize] = useState<{
    width: number;
    height: number;
  }>({ width: 1024, height: 768 });

  // Floating Popovers
  const [openPopover, setOpenPopover] = useState<
    "none" | "pen" | "highlighter" | "color" | "eraser" | "shapes" | "zoom"
  >("none");
  const [colorTarget, setColorTarget] = useState<"pen" | "highlighter">("pen");

  // Geometric Shapes & Straight Line Mode
  const [straightLineMode, setStraightLineMode] = useState(false);
  const [straightLineAngleSnap, setStraightLineAngleSnap] = useState(false);
  const [shapeFillEnabled, setShapeFillEnabled] = useState(false);
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);

  // Optimistic stroke overrides per page for zero-latency redraws
  const [optimisticStrokes, setOptimisticStrokes] = useState<
    Record<string, StrokeRecord[]>
  >({});

  // Per-page Undo/Redo stacks
  const [undoStacks, setUndoStacks] = useState<
    Record<string, StrokeRecord[][]>
  >({});
  const [redoStacks, setRedoStacks] = useState<
    Record<string, StrokeRecord[][]>
  >({});

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idbFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idbIdleCancelRef = useRef<(() => void) | null>(null);
  const viewSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didRestoreViewRef = useRef(false);
  const didInitSplitCamRef = useRef<string | null>(null);
  const splitCameraRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const splitBoardRef = useRef<HTMLDivElement>(null);
  const splitDividerDragRef = useRef<{
    pointerId: number;
    axis: "x" | "y";
  } | null>(null);
  const lastViewStateRef = useRef<{
    notebookId: string;
    pageId: string;
    zoom: number;
    panX: number;
    panY: number;
    pdfMode: PdfWorkspaceMode;
    splitZoom: number;
    splitPanX: number;
    splitPanY: number;
    splitRatio: number;
    splitSwapped: boolean;
  } | null>(null);
  const exportCancelledRef = useRef(false);
  const pendingWritesRef = useRef<
    Map<
      string,
      {
        notebookId: string;
        upserts: Map<string, StrokeRecord>;
        deletes: Set<string>;
      }
    >
  >(new Map());
  const optimisticStrokesRef = useRef<Record<string, StrokeRecord[]>>({});
  const strokesByPageRef = useRef<Record<string, StrokeRecord[]>>({});
  const undoStacksRef = useRef<Record<string, StrokeRecord[][]>>({});
  const redoStacksRef = useRef<Record<string, StrokeRecord[][]>>({});
  const saveStateRef = useRef<"saved" | "saving" | "drawing">("saved");
  const isErasingRef = useRef(false);
  const anyPopoverOpenRef = useRef(false);
  const zoomAnimRafRef = useRef<number | null>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLElement>(null);
  const pageRefsMap = useRef<Map<string, HTMLDivElement>>(new Map());
  const autoAppendBusyRef = useRef(false);
  const lastAutoAppendRef = useRef(0);
  const didInitialScrollRef = useRef(false);
  const paperColorSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const flushPendingStrokeWritesRef = useRef<() => Promise<void>>(async () => {});
  const prevViewportSizeRef = useRef<{ width: number; height: number } | null>(null);

  useEffect(() => {
    saveStateRef.current = saveState;
  }, [saveState]);

  useEffect(() => {
    anyPopoverOpenRef.current =
      openPopover !== "none" ||
      addMenuOpen ||
      paperSettingsOpen ||
      pdfMarginPopoverOpen ||
      handErasePopoverOpen ||
      bookmarkEditorOpen;
  }, [
    addMenuOpen,
    bookmarkEditorOpen,
    handErasePopoverOpen,
    openPopover,
    paperSettingsOpen,
    pdfMarginPopoverOpen,
  ]);

  const dismissAllPopovers = useCallback(() => {
    // Skip React state updates completely when no popover is open (zero-lag pointerdown!)
    if (!anyPopoverOpenRef.current) return;
    anyPopoverOpenRef.current = false;
    setOpenPopover("none");
    setAddMenuOpen(false);
    setPaperSettingsOpen(false);
    setPdfMarginPopoverOpen(false);
    setHandErasePopoverOpen(false);
    setBookmarkEditorOpen(false);
  }, []);

  useEffect(() => {
    setHydrated();
    refreshUserProfile().catch(() => {});
    touchNotebookOpened(notebookId).catch(() => {});
  }, [notebookId, setHydrated, refreshUserProfile]);

  useEffect(() => {
    if (!statusToast) return;
    const timer = setTimeout(() => showToast(null), 2800);
    return () => clearTimeout(timer);
  }, [statusToast, showToast]);

  // Instant write-through auto-dismiss for ALL popovers & dropdowns on outside pointerdown
  // Capture + passive: NEVER blocks the first pen touch from reaching the canvas!
  useEffect(() => {
    const anyOpen =
      openPopover !== "none" ||
      addMenuOpen ||
      paperSettingsOpen ||
      pdfMarginPopoverOpen ||
      handErasePopoverOpen ||
      bookmarkEditorOpen;
    if (!anyOpen) return;

    const onPointerDownOutside = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      if (addMenuOpen && addMenuRef.current && !addMenuRef.current.contains(target)) {
        setAddMenuOpen(false);
      }
      if (openPopover !== "none" && toolbarRef.current && !toolbarRef.current.contains(target)) {
        setOpenPopover("none");
      }
      if (
        paperSettingsOpen &&
        !target.closest('[data-testid="paper-settings-popover"]') &&
        !target.closest('[data-testid="floating-paper-settings-widget"]') &&
        !target.closest('[data-testid="paper-settings-toggle"]')
      ) {
        setPaperSettingsOpen(false);
      }
      if (
        pdfMarginPopoverOpen &&
        !target.closest('[data-testid="pdf-margin-popover"]') &&
        !target.closest('[data-testid="pdf-margin-picker-trigger"]')
      ) {
        setPdfMarginPopoverOpen(false);
      }
      if (
        handErasePopoverOpen &&
        !target.closest('[data-testid="hand-erase-popover"]') &&
        !target.closest('[data-testid="hand-erase-popover-trigger"]')
      ) {
        setHandErasePopoverOpen(false);
      }
      if (
        bookmarkEditorOpen &&
        !target.closest('[data-testid="bookmark-editor-popover"]')
      ) {
        setBookmarkEditorOpen(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDownOutside, {
      capture: true,
      passive: true,
    });
    return () => {
      document.removeEventListener("pointerdown", onPointerDownOutside, {
        capture: true,
      });
    };
  }, [
    addMenuOpen,
    bookmarkEditorOpen,
    handErasePopoverOpen,
    openPopover,
    paperSettingsOpen,
    pdfMarginPopoverOpen,
  ]);

  // Live Dexie query for notebook & pages (never scans all strokes of 600+ pages!)
  const data = useLiveQuery(async () => {
    const db = getZorviaDb();
    const ownerId = getCurrentOwnerUserId();
    const notebook = await db.notebooks.get(notebookId);
    if (!notebook || (notebook.ownerUserId && notebook.ownerUserId !== ownerId)) {
      return {
        notebook: null,
        pages: [] as PageRecord[],
      };
    }
    const pages = await db.pages.where("notebookId").equals(notebookId).sortBy("pageNumber");
    return { notebook, pages };
  }, [notebookId]);

  const notebook = data?.notebook ?? null;
  const pages = useMemo(() => data?.pages ?? [], [data?.pages]);

  const resolvedQueryPageId = useMemo(() => {
    if (activePageId && pages.some((p) => p.id === activePageId)) return activePageId;
    if (requestedPageId && pages.some((p) => p.id === requestedPageId)) return requestedPageId;
    if (notebook?.lastActivePageId && pages.some((p) => p.id === notebook.lastActivePageId)) {
      return notebook.lastActivePageId;
    }
    return pages[0]?.id ?? null;
  }, [activePageId, requestedPageId, notebook?.lastActivePageId, pages]);

  const needsAllStrokes =
    sidebarOpen || overviewOpen || pdfThumbnailsOpen || exportState.active;

  // Query ONLY the active page's strokes while writing (O(page) instead of O(600 pages)!)
  const activePageDbStrokes = useLiveQuery(async () => {
    if (!resolvedQueryPageId) return [] as StrokeRecord[];
    const db = getZorviaDb();
    const list = await db.strokes.where("pageId").equals(resolvedQueryPageId).toArray();
    list.sort((a, b) => a.createdAt - b.createdAt);
    return list;
  }, [resolvedQueryPageId]);

  // Lazy-load all-notebook strokes ONLY when overview/thumbnails/sidebar/export are open
  const allDbStrokes = useLiveQuery(async () => {
    if (!needsAllStrokes) return null;
    const db = getZorviaDb();
    const list = await db.strokes.where("notebookId").equals(notebookId).toArray();
    list.sort((a, b) => a.createdAt - b.createdAt);
    return list;
  }, [notebookId, needsAllStrokes]);

  // Dynamic ResizeObserver for Infinite Canvas Viewport (attaches reliably once notebook loads)
  const hasNotebook = Boolean(notebook);
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      setViewportSize({
        width: el.clientWidth,
        height: el.clientHeight,
      });
    };
    updateSize();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasNotebook, sidebarOpen, toolbarDockPosition]);

  // Group strokes by pageId (active page only during drawing; full map when thumbnails/export open)
  const strokesByPage = useMemo(() => {
    const map: Record<string, StrokeRecord[]> = {};
    if (allDbStrokes) {
      for (let i = 0; i < allDbStrokes.length; i++) {
        const s = allDbStrokes[i];
        if (!map[s.pageId]) map[s.pageId] = [];
        map[s.pageId].push(s);
      }
    } else if (resolvedQueryPageId && activePageDbStrokes) {
      map[resolvedQueryPageId] = activePageDbStrokes;
    }
    return map;
  }, [allDbStrokes, activePageDbStrokes, resolvedQueryPageId]);

  useEffect(() => {
    strokesByPageRef.current = strokesByPage;
  }, [strokesByPage]);

  const savedLastActivePageId = notebook?.lastActivePageId;
  const activePage = useMemo(() => {
    if (pages.length === 0) return null;
    if (activePageId) {
      const found = pages.find((p) => p.id === activePageId);
      if (found) return found;
    }
    if (requestedPageId) {
      const foundReq = pages.find((p) => p.id === requestedPageId);
      if (foundReq) return foundReq;
    }
    if (savedLastActivePageId) {
      const foundSaved = pages.find((p) => p.id === savedLastActivePageId);
      if (foundSaved) return foundSaved;
    }
    return pages[0];
  }, [pages, activePageId, requestedPageId, savedLastActivePageId]);

  const activePageIsPdf = Boolean(
    activePage &&
      (activePage.pageType === "pdf" ||
        activePage.pdfDocId ||
        activePage.pdfBackgroundDataUrl)
  );

  const activePdfWorkspaceMode = useMemo<PdfWorkspaceMode>(() => {
    if (!activePage || !activePageIsPdf) return "pdf-only";
    if (pdfWorkspaceModeOverride) return pdfWorkspaceModeOverride;
    return resolvePdfWorkspaceMode(activePage, notebook);
  }, [activePage, activePageIsPdf, notebook, pdfWorkspaceModeOverride]);

  const activePdfMarginConfig = useMemo<PdfMarginConfig>(
    () =>
      activePage
        ? resolvePdfMarginConfig(activePage)
        : {
            enabled: false,
            color: "#FDF6E3",
            pattern: "blank",
            sideWidth: 420,
            bottomHeight: 460,
          },
    [activePage]
  );

  const pdfPagesCount = useMemo(
    () =>
      pages.filter(
        (p) => p.pageType === "pdf" || Boolean(p.pdfDocId) || Boolean(p.pdfBackgroundDataUrl)
      ).length,
    [pages]
  );

  // Strictly the 2 adjacent PDF pages (previous & next) sharing the same pdfDocId
  const adjacentPdfSourcePages = useMemo<number[]>(() => {
    if (!activePage?.pdfDocId || !activePage.pdfSourcePageNumber) return [];
    const idx = pages.findIndex((p) => p.id === activePage.id);
    if (idx < 0) return [];
    const neighbors: number[] = [];
    for (let i = idx - 1; i >= 0; i--) {
      const p = pages[i];
      if (p.pdfDocId === activePage.pdfDocId && p.pdfSourcePageNumber) {
        neighbors.push(p.pdfSourcePageNumber);
        break;
      }
    }
    for (let i = idx + 1; i < pages.length; i++) {
      const p = pages[i];
      if (p.pdfDocId === activePage.pdfDocId && p.pdfSourcePageNumber) {
        neighbors.push(p.pdfSourcePageNumber);
        break;
      }
    }
    return neighbors;
  }, [activePage, pages]);

  // Restore last active page, PDF workspace mode & zoom/pan (both PDF and split whiteboard)
  useEffect(() => {
    didRestoreViewRef.current = false;
    didInitSplitCamRef.current = null;
    queueMicrotask(() => {
      setPdfWorkspaceModeOverride(null);
    });
  }, [notebookId]);

  useEffect(() => {
    if (didRestoreViewRef.current || !notebook || pages.length === 0) return;
    const realEl = viewportRef.current;
    const realW = realEl?.clientWidth || viewportSize.width;
    const realH = realEl?.clientHeight || viewportSize.height;
    if (!realEl || realW < 100 || realH < 100) return;
    didRestoreViewRef.current = true;

    const targetPage =
      (requestedPageId && pages.find((p) => p.id === requestedPageId)) ||
      (notebook.lastActivePageId &&
        pages.find((p) => p.id === notebook.lastActivePageId)) ||
      pages[0];

    const hasSavedZoom =
      typeof notebook.lastZoom === "number" &&
      Number.isFinite(notebook.lastZoom) &&
      notebook.lastZoom >= MIN_ZOOM &&
      notebook.lastZoom <= MAX_ZOOM;
    const isTargetPdf = Boolean(
      targetPage &&
        (targetPage.pageType === "pdf" ||
          targetPage.pdfDocId ||
          targetPage.pdfBackgroundDataUrl)
    );
    const restoredMode = isTargetPdf
      ? resolvePdfWorkspaceMode(targetPage, notebook)
      : "pdf-only";

    const hasSavedSplit =
      typeof notebook.lastSplitZoom === "number" &&
      Number.isFinite(notebook.lastSplitZoom) &&
      notebook.lastSplitZoom >= MIN_ZOOM &&
      notebook.lastSplitZoom <= MAX_ZOOM;

    const restoredSplitRatio =
      typeof notebook.lastSplitRatio === "number" &&
      Number.isFinite(notebook.lastSplitRatio) &&
      notebook.lastSplitRatio >= 0.25 &&
      notebook.lastSplitRatio <= 0.75
        ? notebook.lastSplitRatio
        : 0.5;
    const restoredSplitSwapped = Boolean(notebook.lastSplitSwapped);

    queueMicrotask(() => {
      if (targetPage) {
        setActivePageId(targetPage.id);
        setPageJumpDraft(String(targetPage.pageNumber));
      }
      if (isTargetPdf) {
        setPdfWorkspaceModeOverride(restoredMode);
        setSplitRatio(restoredSplitRatio);
        setSplitSwapped(restoredSplitSwapped);
        if (hasSavedSplit && typeof notebook.lastSplitZoom === "number") {
          const sx =
            typeof notebook.lastSplitPanX === "number" &&
            Number.isFinite(notebook.lastSplitPanX)
              ? notebook.lastSplitPanX
              : 0;
          const sy =
            typeof notebook.lastSplitPanY === "number" &&
            Number.isFinite(notebook.lastSplitPanY)
              ? notebook.lastSplitPanY
              : 0;
          splitCameraRef.current = {
            zoom: notebook.lastSplitZoom,
            panX: sx,
            panY: sy,
          };
          setSplitZoom(notebook.lastSplitZoom);
          setSplitPan({ x: sx, y: sy });
          if (targetPage) didInitSplitCamRef.current = targetPage.id;
        } else if (targetPage) {
          const origin = computeWorkspaceSplitOrigin(targetPage.width);
          const initPanX = Math.round(36 - origin.x);
          const initPanY = 72;
          splitCameraRef.current = { zoom: 1, panX: initPanX, panY: initPanY };
          setSplitZoom(1);
          setSplitPan({ x: initPanX, y: initPanY });
          didInitSplitCamRef.current = targetPage.id;
        }
      }

      if (hasSavedZoom && typeof notebook.lastZoom === "number") {
        const savedPanX =
          typeof notebook.lastPanX === "number" && Number.isFinite(notebook.lastPanX)
            ? notebook.lastPanX
            : 0;
        const savedPanY =
          typeof notebook.lastPanY === "number" && Number.isFinite(notebook.lastPanY)
            ? notebook.lastPanY
            : 0;
        cameraRef.current = {
          zoom: notebook.lastZoom,
          panX: savedPanX,
          panY: savedPanY,
        };
        setZoom(notebook.lastZoom);
        setPan({ x: savedPanX, y: savedPanY });
      } else if (targetPage && isTargetPdf) {
        const paneW =
          restoredMode === "split" && realW >= 768
            ? Math.max(220, realW * restoredSplitRatio)
            : realW;
        const paneH =
          restoredMode === "split" && realW < 768
            ? Math.max(220, realH * restoredSplitRatio)
            : realH;
        const savedFitMode = (() => {
          try {
            return window.localStorage.getItem("zorvia_pdf_view_fit_mode_v1");
          } catch {
            return null;
          }
        })();
        const fit =
          savedFitMode === "fit-page"
            ? computePdfFitPageView(
                targetPage.width,
                targetPage.height,
                paneW,
                paneH,
                toolbarDockPosition === "left"
              )
            : computePdfFitWidthView(
                targetPage.width,
                targetPage.height,
                paneW,
                paneH,
                toolbarDockPosition === "left"
              );
        cameraRef.current = { zoom: fit.zoom, panX: fit.panX, panY: fit.panY };
        setZoom(fit.zoom);
        setPan({ x: fit.panX, y: fit.panY });
      }
    });
  }, [notebook, pages, requestedPageId, toolbarDockPosition, viewportSize.width, viewportSize.height]);

  // Keep split camera ref synchronized
  useEffect(() => {
    splitCameraRef.current = { zoom: splitZoom, panX: splitPan.x, panY: splitPan.y };
  }, [splitPan.x, splitPan.y, splitZoom]);

  // Keep direct page-jump input synchronized with current page number
  const activePageNumber = activePage?.pageNumber;
  useEffect(() => {
    if (typeof activePageNumber !== "number") return;
    queueMicrotask(() => {
      setPageJumpDraft(String(activePageNumber));
    });
  }, [activePageNumber]);

  // Clear local mode override when navigating between pages so each page honors its saved mode if set
  const activePageIdForSync = activePage?.id;
  useEffect(() => {
    if (!activePageIdForSync || !activePageIsPdf || !didRestoreViewRef.current) return;
    if (didInitSplitCamRef.current === activePageIdForSync) return;
    const origin = computeWorkspaceSplitOrigin(activePage?.width ?? 794);
    const nextPanX = Math.round(36 - origin.x);
    const nextPanY = 72;
    didInitSplitCamRef.current = activePageIdForSync;
    splitCameraRef.current = { zoom: 1, panX: nextPanX, panY: nextPanY };
    queueMicrotask(() => {
      setSplitZoom(1);
      setSplitPan({ x: nextPanX, y: nextPanY });
    });
  }, [activePage?.width, activePageIdForSync, activePageIsPdf]);

  const flushPendingViewState = useCallback(() => {
    if (viewSaveTimerRef.current) {
      clearTimeout(viewSaveTimerRef.current);
      viewSaveTimerRef.current = null;
    }
    const snap = lastViewStateRef.current;
    if (!snap) return;
    saveNotebookViewState(snap.notebookId, {
      lastActivePageId: snap.pageId,
      lastZoom: Number(snap.zoom.toFixed(4)),
      lastPanX: Math.round(snap.panX),
      lastPanY: Math.round(snap.panY),
      lastPdfWorkspaceMode: snap.pdfMode,
      lastSplitZoom: Number(snap.splitZoom.toFixed(4)),
      lastSplitPanX: Math.round(snap.splitPanX),
      lastSplitPanY: Math.round(snap.splitPanY),
      lastSplitRatio: Number(snap.splitRatio.toFixed(3)),
      lastSplitSwapped: snap.splitSwapped,
    }).catch(() => {});
  }, []);

  // Debounced IndexedDB autosave of active page, mode, PDF camera, and split whiteboard camera
  useEffect(() => {
    if (!didRestoreViewRef.current || !notebook || !activePage) return;
    lastViewStateRef.current = {
      notebookId: notebook.id,
      pageId: activePage.id,
      zoom,
      panX: pan.x,
      panY: pan.y,
      pdfMode: activePdfWorkspaceMode,
      splitZoom,
      splitPanX: splitPan.x,
      splitPanY: splitPan.y,
      splitRatio,
      splitSwapped,
    };
    if (viewSaveTimerRef.current) clearTimeout(viewSaveTimerRef.current);
    viewSaveTimerRef.current = setTimeout(() => {
      flushPendingViewState();
    }, 450);
    return () => {
      if (viewSaveTimerRef.current) clearTimeout(viewSaveTimerRef.current);
    };
  }, [
    notebook,
    activePage,
    zoom,
    pan.x,
    pan.y,
    activePdfWorkspaceMode,
    splitZoom,
    splitPan.x,
    splitPan.y,
    splitRatio,
    splitSwapped,
    flushPendingViewState,
  ]);

  const activePageStrokes = useMemo(() => {
    if (!activePage) return [];
    return optimisticStrokes[activePage.id] ?? strokesByPage[activePage.id] ?? [];
  }, [activePage, optimisticStrokes, strokesByPage]);

  // Separate PDF page-relative strokes from infinite surround/split workspace strokes
  const {
    pageStrokes: activePageSpaceStrokes,
    workspaceStrokes: activeWorkspaceSpaceStrokes,
  } = useMemo(() => {
    if (!activePage || !activePageIsPdf) {
      return { pageStrokes: activePageStrokes, workspaceStrokes: [] as StrokeRecord[] };
    }
    return partitionPageStrokes(
      activePageStrokes,
      activePage.width,
      activePage.height
    );
  }, [activePage, activePageIsPdf, activePageStrokes]);

  const ownerCloudConfig = useMemo(() => {
    void ownerCfgTick;
    return readLocalCloudState().config;
  }, [ownerCfgTick]);
  const rawUserPlan = normalizePlanType(userProfile?.plan_type);
  const userPlan = isVerifiedOwnerProfile(userProfile)
    ? "VIP_UNLIMITED"
    : ownerCloudConfig.freeVipEvent && rawUserPlan === "FREE"
      ? "VIP"
      : rawUserPlan;

  // Active brush & resolved advanced settings
  const currentBrushId =
    activeTool === "highlighter" ? activeHighlighterId : activePenId;
  const activeBrush = useMemo(
    () => getBrushById(currentBrushId),
    [currentBrushId]
  );
  const currentOverride = brushOverrides[activeBrush.id];
  const activeWidthMm = currentOverride?.widthMm ?? activeBrush.defaultWidthMm;
  const activeOpacity = currentOverride?.opacity ?? activeBrush.defaultOpacity;
  const activeStabilization =
    currentOverride?.stabilization ?? activeBrush.defaultStabilization;
  const activePressureCurve =
    currentOverride?.pressureCurve ?? activeBrush.pressureCurve;
  const activePressureSensitivity =
    currentOverride?.pressureSensitivity ?? activeBrush.pressureSensitivity;
  const activeNibAngleDeg =
    currentOverride?.nibAngleDeg ?? activeBrush.nibAngleDeg;
  const activeGrainStrength =
    currentOverride?.grainStrength ?? activeBrush.grainStrength;
  const activeGlowBlur = currentOverride?.glowBlur ?? activeBrush.glowBlur;

  const activeDrawColor =
    activeTool === "highlighter" ? activeHighlighterColor : activePenColor;

  const quickSwatches = useMemo(() => {
    const base = [activeDrawColor, ...recentColors, ...QUICK_TOOLBAR_COLORS];
    return Array.from(new Set(base.map((c) => c.toUpperCase()))).slice(0, 6);
  }, [activeDrawColor, recentColors]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (paperColorSaveTimerRef.current) {
        clearTimeout(paperColorSaveTimerRef.current);
      }
    };
  }, []);

  const handleLivePaperColorChange = useCallback(
    (hex: string) => {
      const targetPageId = activePage?.id;
      if (!targetPageId) return;
      const upper = hex.toUpperCase();
      setLivePaperColor({ pageId: targetPageId, hex: upper });
      if (paperColorSaveTimerRef.current) {
        clearTimeout(paperColorSaveTimerRef.current);
      }
      paperColorSaveTimerRef.current = setTimeout(() => {
        updatePage(targetPageId, { backgroundColor: upper }).catch(() => {});
      }, 90);
    },
    [activePage?.id]
  );

  // Scroll to requested page once on initial load
  useEffect(() => {
    if (didInitialScrollRef.current || !requestedPageId || pages.length === 0)
      return;
    const node = pageRefsMap.current.get(requestedPageId);
    if (node) {
      didInitialScrollRef.current = true;
      node.scrollIntoView({ behavior: "auto", block: "start" });
    }
  }, [requestedPageId, pages]);

  // Continuous Vertical Page Flow: live active page tracking + auto-append new page at bottom
  const handleJumpToPage = useCallback((pageId: string) => {
    void flushPendingStrokeWritesRef.current();
    setActivePageId(pageId);
    const el = pageRefsMap.current.get(pageId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const maybeAutoAppendPage = useCallback(async () => {
    if (!notebook || pages.length === 0) return;
    if (autoAppendBusyRef.current) return;
    const now = Date.now();
    if (now - lastAutoAppendRef.current < AUTO_APPEND_COOLDOWN_MS) return;

    autoAppendBusyRef.current = true;
    lastAutoAppendRef.current = now;
    try {
      const lastPage = pages[pages.length - 1];
      await createPage({
        notebookId: notebook.id,
        templateId: lastPage.templateId,
        backgroundColor: lastPage.backgroundColor,
        paperSpacingMm: lastPage.paperSpacingMm,
        paperLineOpacity: lastPage.paperLineOpacity,
        orientation: lastPage.orientation ?? notebook.orientation ?? "landscape",
      });
      showToast(t.editor.canvas.autoPageAdded);
    } finally {
      autoAppendBusyRef.current = false;
    }
  }, [notebook, pages, showToast, t.editor.canvas.autoPageAdded]);

  // Infinite 360° canvas eliminates scroll-based vertical page tracking.

  // Push snapshot onto Undo stack for a page
  const pushUndoSnapshot = useCallback(
    (pageId: string, snapshot: StrokeRecord[]) => {
      const prevUndo = undoStacksRef.current[pageId] ?? [];
      const wasUndoEmpty = prevUndo.length === 0;
      const nextUndo = [...prevUndo, snapshot].slice(-MAX_UNDO_STEPS);
      undoStacksRef.current = { ...undoStacksRef.current, [pageId]: nextUndo };

      const prevRedo = redoStacksRef.current[pageId] ?? [];
      const hadRedo = prevRedo.length > 0;
      if (hadRedo) {
        redoStacksRef.current = { ...redoStacksRef.current, [pageId]: [] };
      }

      // Only trigger React state update when undo/redo button enabledness actually flips!
      if (wasUndoEmpty) {
        setUndoStacks((prev) => ({ ...prev, [pageId]: nextUndo }));
      }
      if (hadRedo) {
        setRedoStacks((prev) => ({ ...prev, [pageId]: [] }));
      }
    },
    []
  );

  // Flush queued stroke deltas to IndexedDB asynchronously (3s debounce, unmount, and tab hide)
  const flushPendingStrokeWrites = useCallback(async () => {
    if (idbFlushTimerRef.current) {
      clearTimeout(idbFlushTimerRef.current);
      idbFlushTimerRef.current = null;
    }
    if (idbIdleCancelRef.current) {
      idbIdleCancelRef.current();
      idbIdleCancelRef.current = null;
    }
    const entries = Array.from(pendingWritesRef.current.entries());
    if (entries.length === 0) return;
    pendingWritesRef.current.clear();

    // Sync buffered ref strokes into React state once after user stops writing
    const snapshotOptimistic = { ...optimisticStrokesRef.current };
    setOptimisticStrokes(snapshotOptimistic);

    try {
      await Promise.all(
        entries.map(([pageId, batch]) =>
          applyStrokeDelta(
            pageId,
            batch.notebookId,
            Array.from(batch.deletes),
            Array.from(batch.upserts.values())
          )
        )
      );
    } finally {
      if (pendingWritesRef.current.size === 0 && saveStateRef.current !== "saved") {
        saveStateRef.current = "saved";
        setSaveState("saved");
      }
    }
  }, []);

  useEffect(() => {
    flushPendingStrokeWritesRef.current = flushPendingStrokeWrites;
  }, [flushPendingStrokeWrites]);

  const scheduleDebouncedStrokeFlush = useCallback(() => {
    if (idbFlushTimerRef.current) {
      clearTimeout(idbFlushTimerRef.current);
      idbFlushTimerRef.current = null;
    }
    if (idbIdleCancelRef.current) {
      idbIdleCancelRef.current();
      idbIdleCancelRef.current = null;
    }
    idbFlushTimerRef.current = setTimeout(() => {
      idbFlushTimerRef.current = null;
      idbIdleCancelRef.current = runWhenIdle(() => {
        idbIdleCancelRef.current = null;
        flushPendingStrokeWrites().catch(() => {});
      }, 2000);
    }, IDB_DEBOUNCE_MS);
  }, [flushPendingStrokeWrites]);

  // Flush pending debounced IndexedDB writes & view state if user leaves tab or unmounts editor
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushPendingStrokeWrites().catch(() => {});
        flushPendingViewState();
      }
    };
    const onBeforeUnload = () => {
      flushPendingStrokeWrites().catch(() => {});
      flushPendingViewState();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (zoomAnimRafRef.current !== null) {
        cancelAnimationFrame(zoomAnimRafRef.current);
        zoomAnimRafRef.current = null;
      }
      flushPendingStrokeWrites().catch(() => {});
      flushPendingViewState();
    };
  }, [flushPendingStrokeWrites, flushPendingViewState]);

  const handleStrokeComplete = useCallback(
    (pageId: string, stroke: StrokeRecord) => {
      const prev =
        optimisticStrokesRef.current[pageId] ??
        strokesByPageRef.current[pageId] ??
        [];
      pushUndoSnapshot(pageId, prev);

      const next = [...prev, stroke];
      optimisticStrokesRef.current = {
        ...optimisticStrokesRef.current,
        [pageId]: next,
      };
      // Zero main-tree React re-render on every pen stroke!
      // CanvasDrawingLayer already drew the stroke onto its committed layer;
      // optimisticStrokes React state syncs cleanly during the 3s background idle flush.

      let batch = pendingWritesRef.current.get(pageId);
      if (!batch) {
        batch = {
          notebookId: stroke.notebookId,
          upserts: new Map(),
          deletes: new Set(),
        };
        pendingWritesRef.current.set(pageId, batch);
      }
      batch.deletes.delete(stroke.id);
      batch.upserts.set(stroke.id, stroke);

      if (saveStateRef.current !== "saving") {
        saveStateRef.current = "saving";
        setSaveState("saving");
      }
      scheduleDebouncedStrokeFlush();
    },
    [pushUndoSnapshot, scheduleDebouncedStrokeFlush]
  );

  // Separate callback for StraightLineDrawingOverlay, which clears itself and relies on React props to paint the committed line
  const handleOverlayStrokeComplete = useCallback(
    (pageId: string, stroke: StrokeRecord) => {
      handleStrokeComplete(pageId, stroke);
      setOptimisticStrokes({ ...optimisticStrokesRef.current });
    },
    [handleStrokeComplete]
  );

  const handleStrokesMutated = useCallback(
    (
      pageId: string,
      nextStrokes: StrokeRecord[],
      deletedIds: string[],
      upsertedStrokes: StrokeRecord[],
      recordHistory: boolean,
      historySnapshot?: StrokeRecord[],
      scope: "all" | StrokeCoordSpace = "all"
    ) => {
      if (!notebook) return;
      const fullCurrent =
        optimisticStrokesRef.current[pageId] ??
        strokesByPageRef.current[pageId] ??
        [];
      const targetPage = pages.find((p) => p.id === pageId);
      const pw = targetPage?.width ?? 794;
      const ph = targetPage?.height ?? 1123;

      let mergedNext = nextStrokes;
      let mergedSnapshot = historySnapshot ?? fullCurrent;

      if (scope !== "all" && targetPage) {
        const untouchedOther = fullCurrent.filter(
          (s) => classifyStrokeCoordSpace(s, pw, ph) !== scope
        );
        mergedNext = [...untouchedOther, ...nextStrokes].sort(
          (a, b) => a.createdAt - b.createdAt
        );
        if (historySnapshot) {
          mergedSnapshot = [...untouchedOther, ...historySnapshot].sort(
            (a, b) => a.createdAt - b.createdAt
          );
        }
      }

      if (recordHistory) {
        pushUndoSnapshot(pageId, mergedSnapshot);
      }

      optimisticStrokesRef.current = {
        ...optimisticStrokesRef.current,
        [pageId]: mergedNext,
      };
      setOptimisticStrokes((map) => ({ ...map, [pageId]: mergedNext }));

      let batch = pendingWritesRef.current.get(pageId);
      if (!batch) {
        batch = {
          notebookId: notebook.id,
          upserts: new Map(),
          deletes: new Set(),
        };
        pendingWritesRef.current.set(pageId, batch);
      }
      for (const id of deletedIds) {
        batch.upserts.delete(id);
        batch.deletes.add(id);
      }
      for (const s of upsertedStrokes) {
        batch.deletes.delete(s.id);
        batch.upserts.set(s.id, s);
      }

      if (saveStateRef.current !== "saving") {
        saveStateRef.current = "saving";
        setSaveState("saving");
      }
      scheduleDebouncedStrokeFlush();
    },
    [notebook, pages, pushUndoSnapshot, scheduleDebouncedStrokeFlush]
  );

  const handlePageSpaceStrokesMutated = useCallback(
    (
      pageId: string,
      nextStrokes: StrokeRecord[],
      deletedIds: string[],
      upsertedStrokes: StrokeRecord[],
      recordHistory: boolean,
      historySnapshot?: StrokeRecord[]
    ) => {
      handleStrokesMutated(
        pageId,
        nextStrokes,
        deletedIds,
        upsertedStrokes,
        recordHistory,
        historySnapshot,
        "page"
      );
    },
    [handleStrokesMutated]
  );

  const handleWorkspaceSpaceStrokesMutated = useCallback(
    (
      pageId: string,
      nextStrokes: StrokeRecord[],
      deletedIds: string[],
      upsertedStrokes: StrokeRecord[],
      recordHistory: boolean,
      historySnapshot?: StrokeRecord[]
    ) => {
      handleStrokesMutated(
        pageId,
        nextStrokes,
        deletedIds,
        upsertedStrokes,
        recordHistory,
        historySnapshot,
        "workspace"
      );
    },
    [handleStrokesMutated]
  );

  const handleUndo = useCallback(async () => {
    if (!activePage || !notebook) return;
    const pageId = activePage.id;
    const undoStack = undoStacksRef.current[pageId] ?? undoStacks[pageId] ?? [];
    if (undoStack.length === 0) return;

    // Authoritative full-page replace supersedes any pending debounced delta for this page
    pendingWritesRef.current.delete(pageId);

    const current =
      optimisticStrokesRef.current[pageId] ??
      strokesByPageRef.current[pageId] ??
      [];
    const target = undoStack[undoStack.length - 1];
    const nextUndo = undoStack.slice(0, -1);
    const nextRedo = [...(redoStacksRef.current[pageId] ?? redoStacks[pageId] ?? []), current].slice(
      -MAX_UNDO_STEPS
    );
    undoStacksRef.current = { ...undoStacksRef.current, [pageId]: nextUndo };
    redoStacksRef.current = { ...redoStacksRef.current, [pageId]: nextRedo };
    setUndoStacks((prev) => ({ ...prev, [pageId]: nextUndo }));
    setRedoStacks((prev) => ({ ...prev, [pageId]: nextRedo }));

    optimisticStrokesRef.current = {
      ...optimisticStrokesRef.current,
      [pageId]: target,
    };
    setOptimisticStrokes((map) => ({ ...map, [pageId]: target }));
    saveStateRef.current = "saving";
    setSaveState("saving");
    await replacePageStrokes(pageId, notebook.id, target);
    saveStateRef.current = "saved";
    setSaveState("saved");
    // silent undo
  }, [activePage, notebook, undoStacks, redoStacks]);

  const handleRedo = useCallback(async () => {
    if (!activePage || !notebook) return;
    const pageId = activePage.id;
    const redoStack = redoStacksRef.current[pageId] ?? redoStacks[pageId] ?? [];
    if (redoStack.length === 0) return;

    pendingWritesRef.current.delete(pageId);

    const current =
      optimisticStrokesRef.current[pageId] ??
      strokesByPageRef.current[pageId] ??
      [];
    const target = redoStack[redoStack.length - 1];
    const nextRedo = redoStack.slice(0, -1);
    const nextUndo = [...(undoStacksRef.current[pageId] ?? undoStacks[pageId] ?? []), current].slice(
      -MAX_UNDO_STEPS
    );
    redoStacksRef.current = { ...redoStacksRef.current, [pageId]: nextRedo };
    undoStacksRef.current = { ...undoStacksRef.current, [pageId]: nextUndo };
    setRedoStacks((prev) => ({ ...prev, [pageId]: nextRedo }));
    setUndoStacks((prev) => ({ ...prev, [pageId]: nextUndo }));

    optimisticStrokesRef.current = {
      ...optimisticStrokesRef.current,
      [pageId]: target,
    };
    setOptimisticStrokes((map) => ({ ...map, [pageId]: target }));
    saveStateRef.current = "saving";
    setSaveState("saving");
    await replacePageStrokes(pageId, notebook.id, target);
    saveStateRef.current = "saved";
    setSaveState("saved");
    // silent redo
  }, [activePage, notebook, undoStacks, redoStacks]);

  const handleClearPageInk = useCallback(async () => {
    if (!activePage || !notebook) return;
    const pageId = activePage.id;
    const prev =
      optimisticStrokesRef.current[pageId] ??
      strokesByPageRef.current[pageId] ??
      [];
    if (prev.length === 0) return;
    pendingWritesRef.current.delete(pageId);
    pushUndoSnapshot(pageId, prev);
    optimisticStrokesRef.current = {
      ...optimisticStrokesRef.current,
      [pageId]: [],
    };
    setOptimisticStrokes((map) => ({ ...map, [pageId]: [] }));
    saveStateRef.current = "saving";
    setSaveState("saving");
    await clearPageStrokes(pageId, notebook.id);
    saveStateRef.current = "saved";
    setSaveState("saved");
    setOpenPopover("none");
    showToast(t.editor.canvas.pageCleared);
  }, [
    activePage,
    notebook,
    pushUndoSnapshot,
    showToast,
    t.editor.canvas.pageCleared,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === "input" || tag === "textarea" || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenPopover("none");
        setAddMenuOpen(false);
        setPaperSettingsOpen(false);
        setHandErasePopoverOpen(false);
        return;
      }
      if (isTypingTarget(e.target)) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "p") setActiveTool("pen");
      else if (key === "h") setActiveTool("highlighter");
      else if (key === "e") setActiveTool("eraser");
      else if (key === "t") setActiveTool("text");
      else if (key === "v") setActiveTool("select");
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [handleRedo, handleUndo, setActiveTool]);

  // Track latest camera in a ref so anchored wheel/pinch zoom never hits stale closures
  const cameraRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  useEffect(() => {
    cameraRef.current = { zoom, panX: pan.x, panY: pan.y };
  }, [pan.x, pan.y, zoom]);

  // Preserve the exact PDF document center when rotating the tablet or resizing the viewport
  useEffect(() => {
    const prev = prevViewportSizeRef.current;
    prevViewportSizeRef.current = viewportSize;
    if (!prev || !didRestoreViewRef.current || !activePageIsPdf) return;
    if (viewportSize.width < 100 || viewportSize.height < 100) return;
    const dw = Math.abs(viewportSize.width - prev.width);
    const dh = Math.abs(viewportSize.height - prev.height);
    if (dw < 4 && dh < 4) return;
    const cam = cameraRef.current;
    if (!Number.isFinite(cam.zoom) || cam.zoom <= 0) return;
    const docCenterX = (prev.width * 0.5 - cam.panX) / cam.zoom;
    const docCenterY = (prev.height * 0.5 - cam.panY) / cam.zoom;
    const nextPanX = Math.round(viewportSize.width * 0.5 - docCenterX * cam.zoom);
    const nextPanY = Math.round(viewportSize.height * 0.5 - docCenterY * cam.zoom);
    cameraRef.current = { zoom: cam.zoom, panX: nextPanX, panY: nextPanY };
    queueMicrotask(() => {
      setPan({ x: nextPanX, y: nextPanY });
    });
  }, [viewportSize, activePageIsPdf]);

  const cancelZoomAnimation = useCallback(() => {
    if (zoomAnimRafRef.current !== null) {
      cancelAnimationFrame(zoomAnimRafRef.current);
      zoomAnimRafRef.current = null;
    }
  }, []);

  const applyCameraZoomAt = useCallback(
    (scaleFactor: number, anchorX: number, anchorY: number, dx = 0, dy = 0) => {
      cancelZoomAnimation();
      const prev = cameraRef.current;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * scaleFactor));
      const worldX = (anchorX - prev.panX) / prev.zoom;
      const worldY = (anchorY - prev.panY) / prev.zoom;
      const nextPanX = anchorX - worldX * nextZoom + dx;
      const nextPanY = anchorY - worldY * nextZoom + dy;
      cameraRef.current = { zoom: nextZoom, panX: nextPanX, panY: nextPanY };
      setZoom(nextZoom);
      setPan({ x: nextPanX, y: nextPanY });
    },
    [cancelZoomAnimation]
  );

  // Smoothly animate zoom to a preset percentage centered on the viewport (or PDF pane in split mode)
  const animateZoomToPreset = useCallback(
    (targetZoomRaw: number) => {
      cancelZoomAnimation();
      const targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoomRaw));
      const start = { ...cameraRef.current };
      const inSplitWide =
        activePageIsPdf &&
        activePdfWorkspaceMode === "split" &&
        viewportSize.width >= 768;
      const inSplitStacked =
        activePageIsPdf &&
        activePdfWorkspaceMode === "split" &&
        viewportSize.width < 768;
      const anchorX = inSplitWide
        ? viewportSize.width * splitRatio * 0.5
        : viewportSize.width * 0.5;
      const anchorY = inSplitStacked
        ? viewportSize.height * splitRatio * 0.5
        : viewportSize.height * 0.5;
      const worldX = (anchorX - start.panX) / start.zoom;
      const worldY = (anchorY - start.panY) / start.zoom;
      const targetPanX =
        targetZoom === 1 && !activePageIsPdf ? 0 : anchorX - worldX * targetZoom;
      const targetPanY =
        targetZoom === 1 && !activePageIsPdf ? 0 : anchorY - worldY * targetZoom;

      const durationMs = 170;
      const t0 = performance.now();

      const step = (now: number) => {
        const progress = Math.min(1, (now - t0) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        const nextZoom = start.zoom + (targetZoom - start.zoom) * eased;
        const nextPanX = start.panX + (targetPanX - start.panX) * eased;
        const nextPanY = start.panY + (targetPanY - start.panY) * eased;
        cameraRef.current = { zoom: nextZoom, panX: nextPanX, panY: nextPanY };
        setZoom(nextZoom);
        setPan({ x: nextPanX, y: nextPanY });
        if (progress < 1) {
          zoomAnimRafRef.current = requestAnimationFrame(step);
        } else {
          zoomAnimRafRef.current = null;
        }
      };
      zoomAnimRafRef.current = requestAnimationFrame(step);
    },
    [
      activePageIsPdf,
      activePdfWorkspaceMode,
      cancelZoomAnimation,
      splitRatio,
      viewportSize.height,
      viewportSize.width,
    ]
  );

  // Direct anchored Zoom In / Zoom Out button step handler (respects Zoom Lock)
  const handleZoomStep = useCallback(
    (factor: number) => {
      if (canvasLocked) {
        showToast(t.editor.canvas.canvasLockedToast);
        return;
      }
      const nextTarget = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, cameraRef.current.zoom * factor)
      );
      animateZoomToPreset(nextTarget);
    },
    [animateZoomToPreset, canvasLocked, showToast, t.editor.canvas.canvasLockedToast]
  );

  // Wheel: Ctrl/Cmd+Wheel = anchored vector zoom (Zoom Lock respected); plain Wheel = unbounded 360° pan!
  // Completely frozen while palm/hand erasing so the paper NEVER slides!
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (isErasingRef.current) {
        e.preventDefault();
        return;
      }
      const target = e.target as HTMLElement | null;
      const inSplitBoard =
        splitBoardRef.current && target && splitBoardRef.current.contains(target);

      if (inSplitBoard && splitBoardRef.current) {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          if (!canvasLocked) {
            const rect = splitBoardRef.current.getBoundingClientRect();
            const ax = e.clientX - rect.left;
            const ay = e.clientY - rect.top;
            const factor = Math.exp(-e.deltaY * 0.0022);
            const prev = splitCameraRef.current;
            const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
            const wx = (ax - prev.panX) / prev.zoom;
            const wy = (ay - prev.panY) / prev.zoom;
            const nextPanX = ax - wx * nextZoom;
            const nextPanY = ay - wy * nextZoom;
            splitCameraRef.current = { zoom: nextZoom, panX: nextPanX, panY: nextPanY };
            setSplitZoom(nextZoom);
            setSplitPan({ x: nextPanX, y: nextPanY });
          }
        } else {
          e.preventDefault();
          const prev = splitCameraRef.current;
          const nextPanX = prev.panX - e.deltaX;
          const nextPanY = prev.panY - e.deltaY;
          splitCameraRef.current = { ...prev, panX: nextPanX, panY: nextPanY };
          setSplitPan({ x: nextPanX, y: nextPanY });
        }
        return;
      }

      cancelZoomAnimation();
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (!canvasLocked) {
          const rect = el.getBoundingClientRect();
          const anchorX = e.clientX - rect.left;
          const anchorY = e.clientY - rect.top;
          const factor = Math.exp(-e.deltaY * 0.0022);
          applyCameraZoomAt(factor, anchorX, anchorY);
        }
      } else {
        // Infinite 360° omnidirectional wheel/trackpad panning
        e.preventDefault();
        const prev = cameraRef.current;
        const nextPanX = prev.panX - e.deltaX;
        const nextPanY = prev.panY - e.deltaY;
        cameraRef.current = { ...prev, panX: nextPanX, panY: nextPanY };
        setPan({ x: nextPanX, y: nextPanY });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyCameraZoomAt, cancelZoomAnimation, canvasLocked]);

  // Zoom Lock freezes zoom scale ONLY — 360° panning stays unlocked except when actively palm/hand erasing!
  const handlePinchTransform = useCallback(
    (delta: {
      scaleFactor?: number;
      dx?: number;
      dy?: number;
      anchorX?: number;
      anchorY?: number;
    }) => {
      if (isErasingRef.current) return;
      cancelZoomAnimation();
      const dx = delta.dx ?? 0;
      const dy = delta.dy ?? 0;
      if (delta.scaleFactor && !canvasLocked) {
        const ax = delta.anchorX ?? viewportSize.width * 0.5;
        const ay = delta.anchorY ?? viewportSize.height * 0.5;
        applyCameraZoomAt(delta.scaleFactor, ax, ay, dx, dy);
      } else if (dx || dy) {
        const prev = cameraRef.current;
        const nextPanX = prev.panX + dx;
        const nextPanY = prev.panY + dy;
        cameraRef.current = { ...prev, panX: nextPanX, panY: nextPanY };
        setPan({ x: nextPanX, y: nextPanY });
      }
    },
    [applyCameraZoomAt, cancelZoomAnimation, canvasLocked, viewportSize.height, viewportSize.width]
  );

  // Independent pinch/pan handler for the Split Side-by-Side Infinite Whiteboard pane
  const handleSplitPinchTransform = useCallback(
    (delta: {
      scaleFactor?: number;
      dx?: number;
      dy?: number;
      anchorX?: number;
      anchorY?: number;
    }) => {
      if (isErasingRef.current) return;
      const dx = delta.dx ?? 0;
      const dy = delta.dy ?? 0;
      const prev = splitCameraRef.current;
      if (delta.scaleFactor && !canvasLocked) {
        const rect = splitBoardRef.current?.getBoundingClientRect();
        const ax = delta.anchorX ?? (rect?.width ?? 400) * 0.5;
        const ay = delta.anchorY ?? (rect?.height ?? 400) * 0.5;
        const nextZoom = Math.max(
          MIN_ZOOM,
          Math.min(MAX_ZOOM, prev.zoom * delta.scaleFactor)
        );
        const wx = (ax - prev.panX) / prev.zoom;
        const wy = (ay - prev.panY) / prev.zoom;
        const nextPanX = ax - wx * nextZoom + dx;
        const nextPanY = ay - wy * nextZoom + dy;
        splitCameraRef.current = { zoom: nextZoom, panX: nextPanX, panY: nextPanY };
        setSplitZoom(nextZoom);
        setSplitPan({ x: nextPanX, y: nextPanY });
      } else if (dx || dy) {
        const nextPanX = prev.panX + dx;
        const nextPanY = prev.panY + dy;
        splitCameraRef.current = { ...prev, panX: nextPanX, panY: nextPanY };
        setSplitPan({ x: nextPanX, y: nextPanY });
      }
    },
    [canvasLocked]
  );

  // Shared stable callbacks across ALL CanvasDrawingLayer mounts (regular, PDF, surround, split)
  const handleEraseActiveChange = useCallback((active: boolean) => {
    isErasingRef.current = active;
  }, []);

  const handleFocusPage = useCallback((id: string) => {
    setActivePageId((curr) => (curr === id ? curr : id));
  }, []);

  const handleOpenPdfImport = useCallback(() => {
    setPdfModalOpen(true);
  }, []);

  const resolvePageOnlyCoordSpace = useCallback((): StrokeCoordSpace => "page", []);
  const resolveWorkspaceOnlyCoordSpace = useCallback((): StrokeCoordSpace => "workspace", []);
  const activePageW = activePage?.width ?? 794;
  const activePageH = activePage?.height ?? 1123;
  const resolveSurroundCoordSpace = useCallback(
    (pt: StrokePoint): StrokeCoordSpace =>
      isPointOnPdfPage(pt.x, pt.y, activePageW, activePageH) ? "page" : "workspace",
    [activePageW, activePageH]
  );

  // Sync any buffered freehand strokes into React state before rendering thumbnails/overview
  useEffect(() => {
    if (!pdfThumbnailsOpen && !overviewOpen && !sidebarOpen) return;
    if (pendingWritesRef.current.size === 0) return;
    queueMicrotask(() => {
      setOptimisticStrokes({ ...optimisticStrokesRef.current });
    });
  }, [pdfThumbnailsOpen, overviewOpen, sidebarOpen]);

  const toggleFloatingPaperSettings = useCallback(() => {
    setFloatingPaperSettingsEnabled((prev) => {
      const next = !prev;
      if (!next) {
        setPaperSettingsOpen(false);
      }
      try {
        window.localStorage.setItem(
          "zorvia_floating_paper_settings_enabled_v1",
          next ? "true" : "false"
        );
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("zorvia_floating_paper_settings_enabled_v1");
      if (raw === "true") {
        queueMicrotask(() => setFloatingPaperSettingsEnabled(true));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleNoteChange = (pageId: string, value: string) => {
    setNoteDrafts((prev) => ({ ...prev, [pageId]: value }));
    setSaveState("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      await updatePage(pageId, { textContent: value });
      setSaveState("saved");
    }, 350);
  };

  const handleSaveTitle = async () => {
    setEditingTitle(false);
    if (!notebook) return;
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== notebook.title) {
      await updateNotebook(notebook.id, { title: trimmed });
    }
  };

  const handleAddSameTemplatePage = async () => {
    if (!notebook) return;
    setAddMenuOpen(false);
    const created = await createPage({
      notebookId: notebook.id,
      pageType: "blank",
      templateId: activePageIsPdf ? "lined" : activePage?.templateId,
      backgroundColor: activePageIsPdf ? "#FFFFFF" : activePage?.backgroundColor,
      paperSpacingMm: activePage?.paperSpacingMm,
      paperLineOpacity: activePage?.paperLineOpacity,
      orientation: activePage?.orientation ?? notebook.orientation ?? "landscape",
      width: activePage?.width,
      height: activePage?.height,
      insertAfterPageNumber: activePage?.pageNumber,
    });
    setSelectedTextBoxId(null);
    setTimeout(() => handleJumpToPage(created.id), 40);
    showToast(t.editor.pageAdded);
  };

  useEffect(() => {
    const prefs = readLastSidePagePrefs();
    queueMicrotask(() => {
      setLastSidePageColor(prefs.color);
    });
  }, []);

  const openInsertSidePagePicker = useCallback(
    (side: "before" | "after", targetPage?: PageRecord) => {
      const refPage = targetPage ?? activePage ?? undefined;
      const prefs = readLastSidePagePrefs();
      setSidePagePicker({
        open: true,
        mode: "insert",
        side,
        targetPageId: refPage?.id,
        targetPageNumber: refPage?.pageNumber,
        initialColor: prefs.color,
        initialTemplateId: prefs.templateId,
      });
    },
    [activePage]
  );

  const openEditSidePageColorPicker = useCallback(
    (targetPage?: PageRecord) => {
      const refPage = targetPage ?? activePage ?? undefined;
      if (!refPage) return;
      const isRefPdf = Boolean(
        refPage.pageType === "pdf" ||
          refPage.pdfDocId ||
          refPage.pdfBackgroundDataUrl
      );
      if (isRefPdf) return;
      setSidePagePicker({
        open: true,
        mode: "edit",
        side: "after",
        targetPageId: refPage.id,
        targetPageNumber: refPage.pageNumber,
        initialColor: refPage.backgroundColor || "#FFFFFF",
        initialTemplateId: refPage.templateId || "lined",
      });
    },
    [activePage]
  );

  const handleAddBlankSidePage = async (
    side: "before" | "after",
    options?: {
      backgroundColor?: string;
      templateId?: string;
      targetPageId?: string;
    }
  ) => {
    if (!notebook) return;
    const refId = options?.targetPageId ?? activePage?.id;
    const refIdx = Math.max(
      0,
      pages.findIndex((p) => p.id === refId)
    );
    const refPage = pages[refIdx] ?? activePage;
    const refIsPdf = Boolean(
      refPage &&
        (refPage.pageType === "pdf" ||
          refPage.pdfDocId ||
          refPage.pdfBackgroundDataUrl)
    );
    const prefs = readLastSidePagePrefs();
    const resolvedColor = (
      options?.backgroundColor ??
      prefs.color ??
      "#FFFFFF"
    ).toUpperCase();
    const resolvedTemplate =
      options?.templateId ??
      (refIsPdf ? prefs.templateId : (refPage?.templateId ?? "lined"));

    const insertAfterPageNumber = side === "before" ? refIdx : refIdx + 1;
    const created = await createPage({
      notebookId: notebook.id,
      pageType: "blank",
      templateId: resolvedTemplate,
      backgroundColor: resolvedColor,
      paperSpacingMm: refPage?.paperSpacingMm,
      paperLineOpacity: refPage?.paperLineOpacity,
      orientation: refPage?.orientation ?? notebook.orientation ?? "portrait",
      width: refPage?.width,
      height: refPage?.height,
      insertAfterPageNumber,
    });
    setLastSidePageColor(resolvedColor);
    setSelectedTextBoxId(null);
    setTimeout(() => handleJumpToPage(created.id), 40);
    showToast(
      side === "after"
        ? `تمت إضافة صفحة جانبية يميناً (${resolvedColor})`
        : `تمت إضافة صفحة جانبية يساراً (${resolvedColor})`
    );
  };

  const handleConfirmSidePagePicker = async (payload: {
    backgroundColor: string;
    templateId: string;
  }) => {
    const upper = payload.backgroundColor.toUpperCase();
    setLastSidePageColor(upper);
    if (sidePagePicker.mode === "edit" && sidePagePicker.targetPageId) {
      if (paperColorSaveTimerRef.current) {
        clearTimeout(paperColorSaveTimerRef.current);
        paperColorSaveTimerRef.current = null;
      }
      setLivePaperColor(null);
      await updatePage(sidePagePicker.targetPageId, {
        backgroundColor: upper,
        templateId: payload.templateId,
      });
      showToast(`تم تحديث لون الصفحة الجانبية إلى ${upper}`);
      return;
    }

    await handleAddBlankSidePage(sidePagePicker.side, {
      backgroundColor: upper,
      templateId: payload.templateId,
      targetPageId: sidePagePicker.targetPageId,
    });
  };

  const handleJumpToPageNumber = (rawValue: string) => {
    if (pages.length === 0) return;
    const parsed = parseInt(rawValue, 10);
    if (!Number.isFinite(parsed)) {
      if (activePage) setPageJumpDraft(String(activePage.pageNumber));
      return;
    }
    const clamped = Math.max(1, Math.min(pages.length, parsed));
    const target = pages[clamped - 1];
    if (target) {
      setSelectedTextBoxId(null);
      handleJumpToPage(target.id);
      setPageJumpDraft(String(clamped));
    }
  };

  const handleExportAnnotatedPdf = async () => {
    if (!notebook || exportState.active) return;
    exportCancelledRef.current = false;
    setExportState({ active: true, pct: 2, label: "جاري تجهيز ملف PDF المدمج..." });
    try {
      await flushPendingStrokeWrites();
      flushPendingViewState();
      const result = await exportNotebookToAnnotatedPdf({
        notebookId: notebook.id,
        notebookTitle: notebook.title,
        exportScale: 2,
        onProgress: (cur, total, label) => {
          setExportState({
            active: true,
            pct: Math.round((cur / Math.max(1, total)) * 100),
            label,
          });
        },
        isCancelled: () => exportCancelledRef.current,
      });
      if (!result.cancelled) {
        const mode = await shareOrDownloadPdfBlob(
          result.blob,
          result.fileName,
          notebook.title
        );
        showToast(
          mode === "shared"
            ? `تمت مشاركة PDF (${result.pageCount} صفحة) بنجاح`
            : `تم تنزيل PDF (${result.pageCount} صفحة) بنجاح`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر تصدير PDF.";
      showToast(msg);
    } finally {
      setExportState({ active: false, pct: 0, label: "" });
    }
  };

  const handleDuplicatePage = async (pageId: string) => {
    const clone = await duplicatePage(pageId);
    if (clone) {
      setTimeout(() => handleJumpToPage(clone.id), 60);
      showToast(t.editor.pageDuplicated);
    }
  };

  const handleDeletePage = async (pageId: string) => {
    if (pages.length <= 1) {
      showToast(t.editor.minOnePage);
      return;
    }
    const idx = pages.findIndex((p) => p.id === pageId);
    const deleted = await deletePage(pageId);
    if (deleted) {
      const next = pages[idx + 1] ?? pages[idx - 1];
      if (next && next.id !== pageId) setActivePageId(next.id);
      showToast(t.editor.pageDeleted);
    }
  };

  const handleToggleBookmark = async () => {
    if (!activePage) return;
    if (activePage.isBookmarked) {
      await togglePageBookmark(activePage.id);
      showToast(t.editor.bookmarkRemoved);
    } else {
      await togglePageBookmark(
        activePage.id,
        `${t.editor.pageLabel} ${activePage.pageNumber}`
      );
      setBookmarkDraft(`${t.editor.pageLabel} ${activePage.pageNumber}`);
      setBookmarkEditorOpen(true);
      showToast(t.editor.pageBookmarked);
    }
  };

  const handleSaveBookmarkLabel = async () => {
    if (!activePage) return;
    await updatePage(activePage.id, {
      isBookmarked: true,
      bookmarkLabel:
        bookmarkDraft.trim() || `${t.editor.pageLabel} ${activePage.pageNumber}`,
    });
    setBookmarkEditorOpen(false);
    showToast(t.editor.pageBookmarked);
  };

  const handleDropReorder = async (targetPageId: string) => {
    if (!notebook || !draggedPageId || draggedPageId === targetPageId) {
      setDraggedPageId(null);
      setDragOverPageId(null);
      return;
    }
    const ids = pages.map((p) => p.id);
    const fromIdx = ids.indexOf(draggedPageId);
    const toIdx = ids.indexOf(targetPageId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDraggedPageId(null);
    setDragOverPageId(null);
    await reorderPages(notebook.id, next);
    showToast(t.editor.pagesReordered);
  };

  const handleMovePageStep = async (pageId: string, delta: -1 | 1) => {
    if (!notebook) return;
    const ids = pages.map((p) => p.id);
    const idx = ids.indexOf(pageId);
    const target = idx + delta;
    if (idx === -1 || target < 0 || target >= ids.length) return;
    const next = [...ids];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    await reorderPages(notebook.id, next);
  };

  const handleSelectBrushFromCatalog = (brush: BrushDefinition) => {
    if (!canAccessBrush(brush, userPlan)) {
      showToast(
        `${locale === "ar" ? brush.nameAr : brush.nameEn} — ${t.editor.canvas.proLockedToast}`
      );
      return;
    }
    if (brush.toolGroup === "highlighter") {
      setActiveHighlighterId(brush.id);
      setColorTarget("highlighter");
    } else {
      setActivePenId(brush.id);
      setColorTarget("pen");
    }
    showToast(locale === "ar" ? brush.nameAr : brush.nameEn);
  };

  const handleToggleHandErase = () => {
    const nextState = !handEraseMode;
    toggleHandEraseMode();
    showToast(
      nextState
        ? t.editor.canvas.handEraseOnToast
        : t.editor.canvas.handEraseOffToast
    );
  };

  const handleToggleCanvasLock = () => {
    const nextState = !canvasLocked;
    toggleCanvasLocked();
    showToast(
      nextState
        ? t.editor.canvas.canvasLockedToast
        : t.editor.canvas.canvasUnlockedToast
    );
  };

  const handleToggleFloatingPen = () => {
    const nextState = !floatingPenEnabled;
    toggleFloatingPen();
    showToast(
      nextState
        ? t.editor.canvas.floatingPenOnToast
        : t.editor.canvas.floatingPenOffToast
    );
  };

  const handleToggleFloatingCalc = () => {
    const nextState = !floatingCalcEnabled;
    toggleFloatingCalc();
    showToast(
      nextState
        ? t.editor.calculator.onToast
        : t.editor.calculator.offToast
    );
  };

  const handleToggleEdgeToEdge = () => {
    const nextState = !paperEdgeToEdge;
    togglePaperEdgeToEdge();
    showToast(
      nextState
        ? t.editor.paper.edgeToEdgeOnToast
        : t.editor.paper.edgeToEdgeOffToast
    );
  };

  const handleInsertCalcStamp = useCallback(
    async (payload: CalcStampInsertPayload) => {
      if (!activePage) return;
      const existing = activePage.stamps ?? [];
      const offset = (existing.length % 6) * 26;
      const stampWidth = payload.width ?? (payload.kind === "calc-graph" ? 340 : 250);
      const stampHeight = payload.height ?? (payload.kind === "calc-graph" ? 224 : 96);
      const dims = getPageDimensions(activePage.orientation ?? "landscape");
      const newStamp: PageStampRecord = {
        id: genId("stp"),
        kind: payload.kind,
        title: payload.title,
        expression: payload.expression,
        resultText: payload.resultText,
        imageDataUrl: payload.imageDataUrl,
        x: Math.max(24, Math.min(dims.width - stampWidth - 24, 60 + offset)),
        y: Math.max(72, Math.min(dims.height - stampHeight - 40, 120 + offset)),
        width: stampWidth,
        height: stampHeight,
        createdAt: Date.now(),
      };
      await updatePage(activePage.id, { stamps: [...existing, newStamp] });
      showToast(
        payload.kind === "calc-graph"
          ? t.editor.calculator.insertedGraphToast
          : t.editor.calculator.insertedResultToast
      );
    },
    [activePage, showToast, t.editor.calculator.insertedGraphToast, t.editor.calculator.insertedResultToast]
  );

  const handleMoveStamp = useCallback(
    async (pageId: string, stampId: string, x: number, y: number) => {
      const target = pages.find((p) => p.id === pageId);
      if (!target || !target.stamps) return;
      const next = target.stamps.map((s) => (s.id === stampId ? { ...s, x, y } : s));
      await updatePage(pageId, { stamps: next });
    },
    [pages]
  );

  const handleResizeStamp = useCallback(
    async (pageId: string, stampId: string, width: number, height: number) => {
      const target = pages.find((p) => p.id === pageId);
      if (!target || !target.stamps) return;
      const next = target.stamps.map((s) =>
        s.id === stampId ? { ...s, width, height } : s
      );
      await updatePage(pageId, { stamps: next });
    },
    [pages]
  );

  const handleDeleteStamp = useCallback(
    async (pageId: string, stampId: string) => {
      const target = pages.find((p) => p.id === pageId);
      if (!target || !target.stamps) return;
      const next = target.stamps.filter((s) => s.id !== stampId);
      await updatePage(pageId, { stamps: next });
      showToast(t.editor.calculator.stampRemovedToast);
    },
    [pages, showToast, t.editor.calculator.stampRemovedToast]
  );

  // Geometric Shapes CRUD (100% Free for all plans, persisted to IndexedDB)
  const handleInsertShape = useCallback(
    async (kind: ShapeKind) => {
      if (!activePage) return;
      const def = getShapeDefinition(kind);
      const existing = activePage.shapes ?? [];
      const rect = viewportRef.current?.getBoundingClientRect();
      const safeZoom = Math.max(0.15, zoom || 1);
      const centerWorldX = rect
        ? (rect.width / 2 - pan.x) / safeZoom
        : activePage.width / 2;
      const centerWorldY = rect
        ? (rect.height / 2 - pan.y) / safeZoom
        : activePage.height / 2;
      const cascade = (existing.length % 5) * 18;
      const now = Date.now();
      const strokePx = Math.max(1.5, Math.min(8, mmToLogicalPx(activeWidthMm)));
      const newShape: PageShapeRecord = {
        id: genId("shp"),
        kind,
        x: Math.round(centerWorldX - def.defaultWidth / 2 + cascade),
        y: Math.round(centerWorldY - def.defaultHeight / 2 + cascade),
        width: def.defaultWidth,
        height: def.defaultHeight,
        rotation: 0,
        color: activeDrawColor,
        strokeWidth: Number(strokePx.toFixed(1)),
        filled: shapeFillEnabled && def.supportsFill,
        opacity: activeOpacity,
        createdAt: now,
        updatedAt: now,
      };
      await updatePage(activePage.id, { shapes: [...existing, newShape] });
      setStraightLineMode(false);
      setLaserActive(false);
      setActiveTool("select");
      setSelectedShapeId(newShape.id);
      showToast(
        locale === "ar"
          ? `تم إدراج ${def.nameAr}`
          : `Inserted ${def.nameEn}`
      );
    },
    [
      activeDrawColor,
      activeOpacity,
      activePage,
      activeWidthMm,
      locale,
      pan.x,
      pan.y,
      setActiveTool,
      shapeFillEnabled,
      showToast,
      zoom,
    ]
  );

  const handleUpdateShape = useCallback(
    async (
      pageId: string,
      shapeId: string,
      patch: Partial<Omit<PageShapeRecord, "id" | "createdAt">>
    ) => {
      const target = pages.find((p) => p.id === pageId);
      if (!target || !target.shapes) return;
      const next = target.shapes.map((s) =>
        s.id === shapeId ? { ...s, ...patch, updatedAt: Date.now() } : s
      );
      await updatePage(pageId, { shapes: next });
    },
    [pages]
  );

  const handleDuplicateShape = useCallback(
    async (pageId: string, shapeId: string) => {
      const target = pages.find((p) => p.id === pageId);
      if (!target || !target.shapes) return;
      const orig = target.shapes.find((s) => s.id === shapeId);
      if (!orig) return;
      const now = Date.now();
      const copy: PageShapeRecord = {
        ...orig,
        id: genId("shp"),
        x: orig.x + 24,
        y: orig.y + 24,
        createdAt: now,
        updatedAt: now,
      };
      await updatePage(pageId, { shapes: [...target.shapes, copy] });
      setSelectedShapeId(copy.id);
    },
    [pages]
  );

  const handleDeleteShape = useCallback(
    async (pageId: string, shapeId: string) => {
      const target = pages.find((p) => p.id === pageId);
      if (!target || !target.shapes) return;
      const next = target.shapes.filter((s) => s.id !== shapeId);
      await updatePage(pageId, { shapes: next });
      setSelectedShapeId((curr) => (curr === shapeId ? null : curr));
    },
    [pages]
  );

  const handlePlaceTextBox = useCallback(
    async (clientX: number, clientY: number) => {
      if (!activePage || !viewportRef.current) return;
      const rect = viewportRef.current.getBoundingClientRect();
      const safeZoom = Math.max(0.15, zoom);
      const worldX = Math.round((clientX - rect.left - pan.x) / safeZoom);
      const worldY = Math.round((clientY - rect.top - pan.y) / safeZoom);
      const isDark = isDarkPaperColor(
        livePaperColor?.pageId === activePage.id
          ? livePaperColor.hex
          : activePage.backgroundColor
      );
      const defaultColor = isDark
        ? activePenColor.toUpperCase() === "#0F172A" ||
          activePenColor.toUpperCase() === "#000000"
          ? "#FFFFFF"
          : activePenColor
        : activePenColor;
      const newBox: PageTextBoxRecord = {
        id: genId("txt"),
        text: "",
        x: worldX,
        y: worldY,
        width: 240,
        fontSize: 20,
        color: defaultColor,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const existing = activePage.textBoxes ?? [];
      await updatePage(activePage.id, { textBoxes: [...existing, newBox] });
      setSelectedTextBoxId(newBox.id);
    },
    [activePage, activePenColor, livePaperColor, pan.x, pan.y, zoom]
  );

  const handleUpdateTextBox = useCallback(
    async (
      pageId: string,
      boxId: string,
      patch: Partial<
        Pick<
          PageTextBoxRecord,
          "text" | "x" | "y" | "width" | "fontSize" | "color"
        >
      >
    ) => {
      const target = pages.find((p) => p.id === pageId);
      if (!target || !target.textBoxes) return;
      const next = target.textBoxes.map((b) =>
        b.id === boxId ? { ...b, ...patch, updatedAt: Date.now() } : b
      );
      await updatePage(pageId, { textBoxes: next });
    },
    [pages]
  );

  const handleDeleteTextBox = useCallback(
    async (pageId: string, boxId: string) => {
      const target = pages.find((p) => p.id === pageId);
      if (!target || !target.textBoxes) return;
      const next = target.textBoxes.filter((b) => b.id !== boxId);
      await updatePage(pageId, { textBoxes: next });
      setSelectedTextBoxId((cur) => (cur === boxId ? null : cur));
      showToast(t.editor.canvas.textBoxDeletedToast);
    },
    [pages, showToast, t.editor.canvas.textBoxDeletedToast]
  );

  const handleToggleToolbarDock = () => {
    const nextDock = toolbarDockPosition === "top" ? "left" : "top";
    toggleToolbarDockPosition();
    setOpenPopover("none");
    showToast(
      nextDock === "left"
        ? t.editor.canvas.dockSwitchedLeft
        : t.editor.canvas.dockSwitchedTop
    );
  };

  const handlePageDimensionsDetected = useCallback(
    (
      pageId: string,
      width: number,
      height: number,
      orientation: PageOrientation
    ) => {
      updatePage(pageId, { width, height, orientation }).catch(() => {});
    },
    []
  );

  const handleSwitchPdfWorkspaceMode = useCallback(
    (nextMode: PdfWorkspaceMode) => {
      if (!activePage || !activePageIsPdf) return;
      const prevMode = activePdfWorkspaceMode;
      // 0ms instant switch: NEVER closes the document or loses ink!
      setPdfWorkspaceModeOverride(nextMode);
      const defaults = readDefaultPdfMarginPrefs();
      const resolvedColor = activePage.pdfMarginColor ?? defaults.color;
      const resolvedPattern = activePage.pdfMarginPattern ?? defaults.pattern;
      const resolvedSide = activePage.pdfMarginSideWidth ?? defaults.sideWidth;
      const resolvedBottom =
        activePage.pdfMarginBottomHeight ?? defaults.bottomHeight;

      // Re-fit PDF smoothly to pane width only when entering/exiting split mode
      // so the PDF never gets clipped by the narrower half-screen pane
      if (prevMode !== nextMode && (prevMode === "split" || nextMode === "split")) {
        const realEl = viewportRef.current;
        const realW = realEl?.clientWidth || viewportSize.width;
        const realH = realEl?.clientHeight || viewportSize.height;
        const paneW =
          nextMode === "split" && realW >= 768
            ? Math.max(220, realW * splitRatio)
            : realW;
        const paneH =
          nextMode === "split" && realW < 768
            ? Math.max(220, realH * splitRatio)
            : realH;
        const fit =
          pdfViewFitMode === "fit-page"
            ? computePdfFitPageView(
                activePage.width,
                activePage.height,
                paneW,
                paneH,
                toolbarDockPosition === "left"
              )
            : computePdfFitWidthView(
                activePage.width,
                activePage.height,
                paneW,
                paneH,
                toolbarDockPosition === "left"
              );
        cameraRef.current = { zoom: fit.zoom, panX: fit.panX, panY: fit.panY };
        setZoom(fit.zoom);
        setPan({ x: fit.panX, y: fit.panY });
      }

      if (nextMode === "split" && didInitSplitCamRef.current !== activePage.id) {
        const origin = computeWorkspaceSplitOrigin(activePage.width);
        const initPanX = Math.round(36 - origin.x);
        const initPanY = 72;
        didInitSplitCamRef.current = activePage.id;
        splitCameraRef.current = { zoom: 1, panX: initPanX, panY: initPanY };
        setSplitZoom(1);
        setSplitPan({ x: initPanX, y: initPanY });
      }

      // Persist asynchronously in background (zero blocking on drawing or UI!)
      updatePage(activePage.id, {
        pdfWorkspaceMode: nextMode,
        pdfMarginEnabled: nextMode !== "pdf-only",
        ...(nextMode !== "pdf-only"
          ? {
              pdfMarginColor: resolvedColor,
              pdfMarginPattern: resolvedPattern,
              pdfMarginSideWidth: resolvedSide,
              pdfMarginBottomHeight: resolvedBottom,
            }
          : {}),
      }).catch(() => {});

      if (notebook) {
        saveNotebookViewState(notebook.id, {
          lastPdfWorkspaceMode: nextMode,
        }).catch(() => {});
      }

      if (nextMode === "pdf-only") {
        setPdfMarginPopoverOpen(false);
        showToast("وضع PDF فقط (تم حفظ كتابات السبورة في الخلفية)");
      } else if (nextMode === "surround") {
        showToast("وضع PDF + السبورة المحيطة اللانهائية في جميع الجهات");
      } else {
        showToast("وضع صفحة جانبية + السبورة الحرة");
      }
    },
    [
      activePage,
      activePageIsPdf,
      activePdfWorkspaceMode,
      notebook,
      pdfViewFitMode,
      showToast,
      splitRatio,
      toolbarDockPosition,
      viewportSize.height,
      viewportSize.width,
    ]
  );

  const handleResetSplitWhiteboardView = useCallback(() => {
    if (!activePage) return;
    const origin = computeWorkspaceSplitOrigin(activePage.width);
    const nextPanX = Math.round(36 - origin.x);
    const nextPanY = 72;
    splitCameraRef.current = { zoom: 1, panX: nextPanX, panY: nextPanY };
    setSplitZoom(1);
    setSplitPan({ x: nextPanX, y: nextPanY });
    showToast("تمت إعادة تمركز السبورة الجانبية");
  }, [activePage, showToast]);

  const handleSplitDividerPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const isVerticalStack =
        typeof window !== "undefined" && window.innerWidth < 768;
      splitDividerDragRef.current = {
        pointerId: e.pointerId,
        axis: isVerticalStack ? "y" : "x",
      };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    []
  );

  const handleSplitDividerPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = splitDividerDragRef.current;
      const container = splitContainerRef.current;
      if (!drag || drag.pointerId !== e.pointerId || !container) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = container.getBoundingClientRect();
      if (drag.axis === "y") {
        const raw = (e.clientY - rect.top) / Math.max(1, rect.height);
        setSplitRatio(Math.max(0.28, Math.min(0.72, raw)));
      } else {
        const raw = (e.clientX - rect.left) / Math.max(1, rect.width);
        // Respect RTL direction so dragging divider tracks the finger naturally
        const logical = isRTL ? 1 - raw : raw;
        setSplitRatio(Math.max(0.28, Math.min(0.72, logical)));
      }
    },
    [isRTL]
  );

  const handleSplitDividerPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = splitDividerDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      e.stopPropagation();
      splitDividerDragRef.current = null;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    },
    []
  );

  const handleTogglePdfMargin = useCallback(async () => {
    if (!activePage || !activePageIsPdf) return;
    const nextMode: PdfWorkspaceMode =
      activePdfWorkspaceMode === "pdf-only" ? "surround" : "pdf-only";
    handleSwitchPdfWorkspaceMode(nextMode);
  }, [activePage, activePageIsPdf, activePdfWorkspaceMode, handleSwitchPdfWorkspaceMode]);

  const handleUpdatePdfMargin = useCallback(
    async (patch: Partial<PdfMarginConfig>) => {
      if (!activePage || !activePageIsPdf) return;
      const updates: Partial<PageRecord> = {};
      if (patch.enabled !== undefined) {
        updates.pdfMarginEnabled = patch.enabled;
        if (patch.enabled && activePdfWorkspaceMode === "pdf-only") {
          setPdfWorkspaceModeOverride("surround");
          updates.pdfWorkspaceMode = "surround";
        }
      }
      if (patch.color !== undefined) updates.pdfMarginColor = patch.color.toUpperCase();
      if (patch.pattern !== undefined) updates.pdfMarginPattern = patch.pattern;
      if (patch.sideWidth !== undefined) updates.pdfMarginSideWidth = patch.sideWidth;
      if (patch.bottomHeight !== undefined)
        updates.pdfMarginBottomHeight = patch.bottomHeight;
      saveDefaultPdfMarginPrefs({
        ...(patch.color ? { color: patch.color.toUpperCase() } : {}),
        ...(patch.pattern ? { pattern: patch.pattern } : {}),
        ...(patch.sideWidth ? { sideWidth: patch.sideWidth } : {}),
        ...(patch.bottomHeight ? { bottomHeight: patch.bottomHeight } : {}),
      });
      await updatePage(activePage.id, updates);
    },
    [activePage, activePageIsPdf, activePdfWorkspaceMode]
  );

  const handleApplyPdfMarginAll = useCallback(async () => {
    if (!notebook || !activePage) return;
    const count = await applyPdfMarginSettingsToAllPdfPages(notebook.id, {
      pdfWorkspaceMode: activePdfWorkspaceMode,
      pdfMarginEnabled: activePdfWorkspaceMode !== "pdf-only",
      pdfMarginColor: activePdfMarginConfig.color,
      pdfMarginPattern: activePdfMarginConfig.pattern,
      pdfMarginSideWidth: activePdfMarginConfig.sideWidth,
      pdfMarginBottomHeight: activePdfMarginConfig.bottomHeight,
    });
    showToast(`تم تطبيق نمط العرض والخلفية على ${count} صفحة PDF`);
  }, [activePage, activePdfMarginConfig, activePdfWorkspaceMode, notebook, showToast]);

  const handleFitPdfWithMargins = useCallback(() => {
    if (!activePage || !activePageIsPdf) return;
    cancelZoomAnimation();
    const totalW = activePage.width + activePdfMarginConfig.sideWidth * 2;
    const totalH = activePage.height + activePdfMarginConfig.bottomHeight;
    const availW = Math.max(220, viewportSize.width - 28);
    const availH = Math.max(220, viewportSize.height - 155);
    const fitZoom = Math.max(
      MIN_ZOOM,
      Math.min(1.4, Math.min(availW / totalW, availH / totalH))
    );
    const cx = Math.round(
      (viewportSize.width - totalW * fitZoom) * 0.5 +
        activePdfMarginConfig.sideWidth * fitZoom
    );
    const cy = Math.max(
      98,
      Math.round((viewportSize.height - totalH * fitZoom) * 0.5)
    );
    cameraRef.current = { zoom: fitZoom, panX: cx, panY: cy };
    setZoom(fitZoom);
    setPan({ x: cx, y: cy });
  }, [
    activePage,
    activePageIsPdf,
    activePdfMarginConfig.bottomHeight,
    activePdfMarginConfig.sideWidth,
    cancelZoomAnimation,
    viewportSize.height,
    viewportSize.width,
  ]);

  const handleFitScreen = useCallback(() => {
    if (activePage && activePageIsPdf) {
      cancelZoomAnimation();
      const realEl = viewportRef.current;
      const realW = realEl?.clientWidth || viewportSize.width;
      const realH = realEl?.clientHeight || viewportSize.height;
      const paneW =
        activePdfWorkspaceMode === "split" && realW >= 768
          ? Math.max(220, realW * splitRatio)
          : realW;
      const paneH =
        activePdfWorkspaceMode === "split" && realW < 768
          ? Math.max(220, realH * splitRatio)
          : realH;
      const fit = computePdfFitWidthView(
        activePage.width,
        activePage.height,
        paneW,
        paneH,
        toolbarDockPosition === "left"
      );
      cameraRef.current = { zoom: fit.zoom, panX: fit.panX, panY: fit.panY };
      setZoom(fit.zoom);
      setPan({ x: fit.panX, y: fit.panY });
      setPdfViewFitMode("fit-width");
      try {
        window.localStorage.setItem("zorvia_pdf_view_fit_mode_v1", "fit-width");
      } catch {
        // ignore storage errors
      }
      return;
    }
    animateZoomToPreset(1);
  }, [
    activePage,
    activePageIsPdf,
    activePdfWorkspaceMode,
    animateZoomToPreset,
    cancelZoomAnimation,
    splitRatio,
    toolbarDockPosition,
    viewportSize.height,
    viewportSize.width,
  ]);

  const handleFitPdfFullPage = useCallback(() => {
    if (!activePage || !activePageIsPdf) return;
    cancelZoomAnimation();
    const realEl = viewportRef.current;
    const realW = realEl?.clientWidth || viewportSize.width;
    const realH = realEl?.clientHeight || viewportSize.height;
    const paneW =
      activePdfWorkspaceMode === "split" && realW >= 768
        ? Math.max(220, realW * splitRatio)
        : realW;
    const paneH =
      activePdfWorkspaceMode === "split" && realW < 768
        ? Math.max(220, realH * splitRatio)
        : realH;
    const fit = computePdfFitPageView(
      activePage.width,
      activePage.height,
      paneW,
      paneH,
      toolbarDockPosition === "left"
    );
    cameraRef.current = { zoom: fit.zoom, panX: fit.panX, panY: fit.panY };
    setZoom(fit.zoom);
    setPan({ x: fit.panX, y: fit.panY });
    setPdfViewFitMode("fit-page");
    try {
      window.localStorage.setItem("zorvia_pdf_view_fit_mode_v1", "fit-page");
    } catch {
      // ignore storage errors
    }
  }, [
    activePage,
    activePageIsPdf,
    activePdfWorkspaceMode,
    cancelZoomAnimation,
    splitRatio,
    toolbarDockPosition,
    viewportSize.height,
    viewportSize.width,
  ]);

  const handleSwitchPdfViewFitMode = useCallback(
    (mode: "fit-width" | "fit-page") => {
      if (!activePage || !activePageIsPdf) return;
      if (mode === "fit-width") {
        handleFitScreen();
        showToast("العرض العرضي (ملء عرض الشاشة)");
      } else {
        handleFitPdfFullPage();
        showToast("العرض الطولي (الصفحة كاملة)");
      }
    },
    [activePage, activePageIsPdf, handleFitPdfFullPage, handleFitScreen, showToast]
  );

  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const PrevIcon = isRTL ? ChevronRight : ChevronLeft;
  const NextIcon = isRTL ? ChevronLeft : ChevronRight;

  if (data === undefined) {
    return (
      <div className="zorvia-aura-bg min-h-screen flex items-center justify-center">
        <div className="zorvia-glass px-6 py-4 rounded-2xl text-sm font-semibold text-[var(--text-secondary)]">
          {t.brand.loading}
        </div>
      </div>
    );
  }

  if (!notebook) {
    return (
      <div className="zorvia-aura-bg min-h-screen flex items-center justify-center p-6">
        <div className="zorvia-glass rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
            {t.editor.notFoundTitle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t.editor.notFoundDesc}
          </p>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="zorvia-btn-primary h-11 px-6 rounded-full text-sm font-bold cursor-pointer"
          >
            {t.editor.returnHomeBtn}
          </button>
        </div>
      </div>
    );
  }

  const cover = getCoverById(notebook.coverDesignId);
  const activeIdx = Math.max(
    0,
    pages.findIndex((p) => p.id === activePage?.id)
  );
  const effectivePaperBg =
    activePage && livePaperColor?.pageId === activePage.id
      ? livePaperColor.hex
      : activePage?.backgroundColor;
  const darkPaper = activePageIsPdf ? false : isDarkPaperColor(effectivePaperBg);
  const canUndo = activePage
    ? (undoStacks[activePage.id]?.length ?? 0) > 0
    : false;
  const canRedo = activePage
    ? (redoStacks[activePage.id]?.length ?? 0) > 0
    : false;

  const isLeftDock = toolbarDockPosition === "left";

  // Full-Screen Edge-to-Edge Paper Fit powered by ResizeObserver (zero gaps by default!)
  const sidePadding = paperEdgeToEdge ? 0 : viewportSize.width < 640 ? 12 : 28;
  const fitPaperWidth = Math.max(280, viewportSize.width - sidePadding * 2);

  const renderThumbnailCard = (page: PageRecord, inOverview = false) => {
    const isActive = page.id === activePage?.id;
    const isDragTarget =
      dragOverPageId === page.id && draggedPageId !== page.id;
    const tpl = getTemplateById(page.templateId);
    const tplName = locale === "ar" ? tpl.nameAr : tpl.nameEn;
    const thumbStrokes =
      optimisticStrokes[page.id] ?? strokesByPage[page.id] ?? [];
    const pageIsPdf = Boolean(
      page.pageType === "pdf" || page.pdfDocId || page.pdfBackgroundDataUrl
    );
    const thumbDims = {
      width: page.width || getPageDimensions(page.orientation ?? "landscape").width,
      height: page.height || getPageDimensions(page.orientation ?? "landscape").height,
    };

    return (
      <div
        key={page.id}
        draggable
        onDragStart={(e) => {
          setDraggedPageId(page.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setDragOverPageId(page.id);
        }}
        onDragLeave={() => setDragOverPageId(null)}
        onDrop={(e) => {
          e.preventDefault();
          handleDropReorder(page.id);
        }}
        onDragEnd={() => {
          setDraggedPageId(null);
          setDragOverPageId(null);
        }}
        style={{ contentVisibility: "auto", containIntrinsicSize: "210px" }}
        className={`group rounded-2xl p-2 border transition-all relative ${
          isActive
            ? "border-violet-500 bg-violet-500/15 ring-2 ring-violet-500/30"
            : isDragTarget
              ? "border-sky-400 bg-sky-500/15 scale-[1.02]"
              : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-violet-400/45"
        } ${draggedPageId === page.id ? "opacity-50" : ""}`}
      >
        <button
          type="button"
          onClick={() => {
            handleJumpToPage(page.id);
            if (inOverview) setOverviewOpen(false);
          }}
          className="w-full block cursor-pointer"
        >
          <div className="relative rounded-xl overflow-hidden border border-[var(--border-subtle)] shadow-sm">
            <div
              className={`w-full relative ${
                thumbDims.height > thumbDims.width ? "aspect-[3/4]" : "aspect-[4/3]"
              }`}
            >
              {pageIsPdf ? (
                <div className="w-full h-full relative bg-white overflow-hidden">
                  <PdfPageThumbnailBg page={page} />
                  <PageStrokeThumbnail
                    strokes={thumbStrokes}
                    logicalWidth={thumbDims.width}
                    logicalHeight={thumbDims.height}
                    isDarkPaper={false}
                  />
                </div>
              ) : (
                <PaperTemplateSurface
                  templateId={page.templateId}
                  backgroundColor={page.backgroundColor}
                  spacingMm={page.paperSpacingMm}
                  lineOpacity={page.paperLineOpacity}
                  mini
                  className="w-full h-full"
                >
                  {page.textContent && (
                    <p
                      className={`relative z-[2] p-2 text-[7px] leading-tight line-clamp-5 text-start ${
                        isDarkPaperColor(page.backgroundColor)
                          ? "text-slate-200/80"
                          : "text-slate-700/80"
                      }`}
                    >
                      {page.textContent}
                    </p>
                  )}
                  <PageStrokeThumbnail
                    strokes={thumbStrokes}
                    logicalWidth={thumbDims.width}
                    logicalHeight={thumbDims.height}
                    isDarkPaper={isDarkPaperColor(page.backgroundColor)}
                  />
                </PaperTemplateSurface>
              )}
            </div>

            <span
              className={`absolute top-1 start-1 z-10 px-1.5 py-0.5 rounded-full text-[8px] font-black shadow flex items-center gap-1 ${
                pageIsPdf
                  ? "bg-amber-500/95 text-slate-950"
                  : "bg-violet-600/90 text-white"
              }`}
            >
              {!pageIsPdf && (
                <span
                  className="w-2 h-2 rounded-full border border-white/70 shrink-0"
                  style={{ backgroundColor: page.backgroundColor || "#FFFFFF" }}
                />
              )}
              <span>{pageIsPdf ? "PDF" : "جانبية"}</span>
            </span>

            {page.isBookmarked && (
              <span className="absolute top-1 end-1 z-10 w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center shadow">
                <Bookmark className="w-3 h-3 fill-white" />
              </span>
            )}
          </div>
        </button>

        <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
          <div className="flex items-center gap-1 min-w-0">
            <GripVertical className="w-3 h-3 text-[var(--text-muted)] cursor-grab shrink-0" />
            <span className="text-[11px] font-bold text-[var(--text-primary)]">
              {page.pageNumber}
            </span>
            {inOverview && (
              <span className="text-[10px] text-[var(--text-muted)] truncate">
                · {tplName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {!pageIsPdf && (
              <button
                type="button"
                title="تغيير لون الصفحة الجانبية"
                aria-label="تغيير لون الصفحة الجانبية"
                onClick={(e) => {
                  e.stopPropagation();
                  openEditSidePageColorPicker(page);
                }}
                className="w-5 h-5 rounded flex items-center justify-center text-violet-500 hover:bg-violet-500/15 cursor-pointer"
              >
                <Palette className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              title={t.editor.moveUp}
              disabled={page.pageNumber === 1}
              onClick={() => handleMovePageStep(page.id, -1)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              title={t.editor.moveDown}
              disabled={page.pageNumber === pages.length}
              onClick={() => handleMovePageStep(page.id, 1)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              title={t.editor.duplicatePage}
              onClick={() => handleDuplicatePage(page.id)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-violet-500 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              title={t.editor.deletePage}
              onClick={() => handleDeletePage(page.id)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Quick colored side-page insert buttons beside ANY page (between any two PDF pages!) */}
        <div className="mt-1.5 pt-1.5 border-t border-[var(--border-subtle)]/70 grid grid-cols-2 gap-1 opacity-90 sm:opacity-75 sm:group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            title={`إضافة صفحة جانبية يساراً قبل ص ${page.pageNumber}`}
            onClick={(e) => {
              e.stopPropagation();
              openInsertSidePagePicker("before", page);
            }}
            className="h-6 rounded-lg text-[9.5px] font-extrabold bg-sky-500/12 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 border border-sky-500/25 cursor-pointer truncate px-1"
          >
            + يساراً
          </button>
          <button
            type="button"
            title={`إضافة صفحة جانبية يميناً بعد ص ${page.pageNumber}`}
            onClick={(e) => {
              e.stopPropagation();
              openInsertSidePagePicker("after", page);
            }}
            className="h-6 rounded-lg text-[9.5px] font-extrabold bg-emerald-500/12 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25 cursor-pointer truncate px-1"
          >
            + يميناً
          </button>
        </div>
      </div>
    );
  };

  // Compact PDF-specific controls (mode switcher, landscape/portrait toggle, up/down arrows + counter, thumbnails grid)
  const renderPdfToolbarControls = (vertical: boolean) => (
    <>
      <PdfModeSwitcher
        mode={activePdfWorkspaceMode}
        surroundColor={activePdfMarginConfig.color}
        vertical={vertical}
        onChangeMode={handleSwitchPdfWorkspaceMode}
        onOpenBackgroundPicker={() => {
          setOpenPopover("none");
          setPdfMarginPopoverOpen((v) => !v);
        }}
      />

      {/* Landscape (Fit-Width) / Portrait (Fit-Page) View Toggle */}
      <div
        data-testid="pdf-view-fit-switcher"
        role="radiogroup"
        aria-label="طريقة عرض صفحات PDF"
        className={`inline-flex items-center shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5 gap-0.5 ${
          vertical ? "flex-col rounded-2xl w-9" : "h-7"
        }`}
      >
        <button
          type="button"
          role="radio"
          aria-checked={pdfViewFitMode === "fit-width"}
          data-testid="pdf-view-landscape"
          title="عرض عرضي (Landscape / Fit-Width — يملأ عرض الشاشة)"
          aria-label="عرض عرضي"
          onClick={() => handleSwitchPdfViewFitMode("fit-width")}
          className={`flex items-center justify-center gap-1 font-extrabold cursor-pointer transition-all shrink-0 ${
            vertical
              ? "w-8 h-7 rounded-xl"
              : "h-full px-2 rounded-full text-[10px] whitespace-nowrap"
          } ${
            pdfViewFitMode === "fit-width"
              ? "bg-amber-500 text-slate-950 shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10"
          }`}
        >
          <RectangleHorizontal className="w-3.5 h-3.5 shrink-0" />
          {!vertical && <span>عرضي</span>}
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={pdfViewFitMode === "fit-page"}
          data-testid="pdf-view-portrait"
          title="عرض طولي (Portrait / Fit-Page — يعرض الصفحة كاملة بالطول)"
          aria-label="عرض طولي"
          onClick={() => handleSwitchPdfViewFitMode("fit-page")}
          className={`flex items-center justify-center gap-1 font-extrabold cursor-pointer transition-all shrink-0 ${
            vertical
              ? "w-8 h-7 rounded-xl"
              : "h-full px-2 rounded-full text-[10px] whitespace-nowrap"
          } ${
            pdfViewFitMode === "fit-page"
              ? "bg-violet-500 text-white shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10"
          }`}
        >
          <RectangleVertical className="w-3.5 h-3.5 shrink-0" />
          {!vertical && <span>طولي</span>}
        </button>
      </div>

      {/* Up / Down PDF Page Navigation Arrows + Counter (ONLY two arrows) */}
      <div
        data-testid="pdf-toolbar-page-nav"
        role="group"
        aria-label="التنقل بين صفحات PDF"
        className={`inline-flex items-center shrink-0 rounded-full border border-amber-400/40 bg-amber-500/10 p-0.5 gap-0.5 ${
          vertical ? "flex-col rounded-2xl w-9" : "h-7"
        }`}
      >
        <button
          type="button"
          data-testid="pdf-toolbar-prev-page"
          disabled={activeIdx <= 0}
          onClick={() => {
            const prev = pages[activeIdx - 1];
            if (prev) {
              setSelectedTextBoxId(null);
              handleJumpToPage(prev.id);
            }
          }}
          aria-label="الصفحة السابقة"
          title="الصفحة السابقة (↑)"
          className={`rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-amber-500/25 disabled:opacity-30 cursor-pointer shrink-0 transition-colors ${
            vertical ? "w-8 h-6" : "w-6 h-6"
          }`}
        >
          <ArrowUp className="w-3.5 h-3.5 shrink-0" />
        </button>

        <button
          type="button"
          data-testid="pdf-toolbar-page-counter"
          dir="ltr"
          onClick={() => setPdfThumbnailsOpen((v) => !v)}
          title={
            activePage?.pdfSourcePageNumber &&
            activePage.pdfSourcePageNumber !== activePage.pageNumber
              ? `صفحة PDF رقم ${activePage.pdfSourcePageNumber} — اضغط لعرض مصغرات الصفحات`
              : "اضغط لعرض مصغرات جميع صفحات PDF"
          }
          aria-label={`الصفحة ${activePage?.pageNumber ?? 1} من ${pages.length}`}
          className={`rounded-full flex items-center justify-center font-mono font-black tabular-nums text-amber-700 dark:text-amber-200 hover:bg-amber-500/20 cursor-pointer shrink-0 transition-colors ${
            vertical
              ? "w-8 py-0.5 text-[9px] flex-col leading-tight"
              : "h-6 px-2 text-[11px] gap-0.5 whitespace-nowrap"
          }`}
        >
          <span>{activePage?.pageNumber ?? 1}</span>
          <span className="opacity-55">/</span>
          <span className="opacity-80">{pages.length}</span>
        </button>

        <button
          type="button"
          data-testid="pdf-toolbar-next-page"
          disabled={activeIdx >= pages.length - 1}
          onClick={() => {
            const next = pages[activeIdx + 1];
            if (next) {
              setSelectedTextBoxId(null);
              handleJumpToPage(next.id);
            }
          }}
          aria-label="الصفحة التالية"
          title="الصفحة التالية (↓)"
          className={`rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-amber-500/25 disabled:opacity-30 cursor-pointer shrink-0 transition-colors ${
            vertical ? "w-8 h-6" : "w-6 h-6"
          }`}
        >
          <ArrowDown className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>

      {/* Page Thumbnails Grid Button (Samsung Notes style) */}
      <button
        type="button"
        data-testid="pdf-thumbnails-grid-button"
        aria-expanded={pdfThumbnailsOpen}
        aria-haspopup="dialog"
        title="مصغرات الصفحات (عرض جميع صفحات PDF في شبكة)"
        aria-label="مصغرات الصفحات"
        onClick={() => {
          setOpenPopover("none");
          setPdfMarginPopoverOpen(false);
          setPdfThumbnailsOpen((v) => !v);
        }}
        className={`rounded-full border flex items-center justify-center gap-1 shrink-0 transition-all cursor-pointer font-extrabold ${
          vertical
            ? "w-9 h-9"
            : "h-7 px-2.5 text-[10px] whitespace-nowrap"
        } ${
          pdfThumbnailsOpen
            ? "bg-amber-500 border-amber-400 text-slate-950 shadow-[0_0_12px_rgba(245,158,11,0.45)]"
            : "border-amber-400/40 bg-amber-500/12 text-amber-700 dark:text-amber-200 hover:bg-amber-500/25"
        }`}
      >
        <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
        {!vertical && <span className="hidden sm:inline">مصغرات الصفحات</span>}
      </button>
    </>
  );

  // Shared Dockable Main Toolbar Inner Controls (Samsung-Notes-grade slim profile, zero overflow on desktop)
  const renderMainToolbarControls = (vertical: boolean) => (
    <div
      data-testid="editor-main-toolbar"
      data-dock={vertical ? "left" : "top"}
      className={`zorvia-glass shadow-xl flex ${
        vertical
          ? "flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 max-h-[calc(100vh-4.5rem)] overflow-y-auto overflow-x-hidden w-[48px]"
          : activePageIsPdf
            ? "flex-col items-center gap-1 rounded-2xl px-2 py-1 max-w-[96vw]"
            : "flex-row items-center gap-0.5 rounded-full px-1.5 py-1 overflow-x-auto max-w-[96vw] [scrollbar-width:none]"
      }`}
    >
      <div
        className={
          vertical
            ? "flex flex-col items-center gap-0.5"
            : "flex flex-row items-center gap-0.5 overflow-x-auto max-w-full [scrollbar-width:none]"
        }
      >
      {/* Toolbar Dock Position Toggle (Top <-> Left) */}
      <button
        type="button"
        data-testid="toolbar-dock-toggle"
        title={
          vertical
            ? t.editor.canvas.dockTopLabel
            : t.editor.canvas.dockLeftLabel
        }
        aria-label={
          vertical
            ? t.editor.canvas.dockTopLabel
            : t.editor.canvas.dockLeftLabel
        }
        onClick={handleToggleToolbarDock}
        className="w-9 h-9 min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center shrink-0 text-violet-500 hover:bg-violet-500/15 cursor-pointer transition-all"
      >
        {vertical ? (
          <PanelTop className="w-[18px] h-[18px]" />
        ) : (
          <PanelLeft className="w-[18px] h-[18px]" />
        )}
      </button>

      {/* Optional Floating Pen Toggle */}
      <button
        type="button"
        data-testid="floating-pen-toggle"
        aria-pressed={floatingPenEnabled}
        title={t.editor.canvas.floatingPenTitle}
        onClick={handleToggleFloatingPen}
        className={`w-9 h-9 min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer border ${
          floatingPenEnabled
            ? "bg-fuchsia-500/22 border-fuchsia-400 text-fuchsia-500 dark:text-fuchsia-300 shadow-[0_0_12px_rgba(217,70,239,0.38)]"
            : "border-transparent text-[var(--text-secondary)] hover:text-fuchsia-500 hover:bg-fuchsia-500/12"
        }`}
      >
        <Wand2 className="w-[18px] h-[18px]" />
      </button>

      {/* Floating Multi-Model Calculator Toggle */}
      <button
        type="button"
        data-testid="floating-calc-toggle"
        aria-pressed={floatingCalcEnabled}
        title={t.editor.calculator.toggleTooltip}
        onClick={handleToggleFloatingCalc}
        className={`w-9 h-9 min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer border ${
          floatingCalcEnabled
            ? "bg-sky-500/22 border-sky-400 text-sky-500 dark:text-sky-300 shadow-[0_0_12px_rgba(14,165,233,0.38)]"
            : "border-transparent text-[var(--text-secondary)] hover:text-sky-500 hover:bg-sky-500/12"
        }`}
      >
        <Calculator className="w-[18px] h-[18px]" />
      </button>

      <div
        className={
          vertical
            ? "w-5 h-px bg-[var(--border-subtle)] my-0.5 shrink-0"
            : "w-px h-4 bg-[var(--border-subtle)] mx-0.5 shrink-0"
        }
      />

      {/* Select / Pan Tool */}
      <button
        type="button"
        title={t.editor.canvasTools.select}
        onClick={() => {
          setLaserActive(false);
          setStraightLineMode(false);
          setActiveTool("select");
          setOpenPopover("none");
        }}
        className={`w-9 h-9 min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
          activeTool === "select" && !laserActive && !straightLineMode
            ? "zorvia-btn-primary"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12"
        }`}
      >
        <MousePointer2 className="w-[18px] h-[18px]" />
      </button>

      {/* Pen Tool with Realistic SVG Icon */}
      <button
        type="button"
        data-testid="tool-pen"
        title={t.editor.canvasTools.pen}
        onClick={() => {
          setLaserActive(false);
          setStraightLineMode(false);
          setSelectedShapeId(null);
          if (activeTool === "pen") {
            setOpenPopover((p) => (p === "pen" ? "none" : "pen"));
          } else {
            setActiveTool("pen");
            setColorTarget("pen");
            setOpenPopover("none");
          }
        }}
        className={`min-h-[36px] rounded-full flex items-center justify-center gap-0.5 shrink-0 transition-all cursor-pointer ${
          vertical ? "w-9 h-9" : "h-9 px-1.5"
        } ${
          activeTool === "pen" && !laserActive && !straightLineMode
            ? "zorvia-btn-primary ring-1 ring-white/40"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12"
        }`}
      >
        <RealisticPenIcon
          kind={activeBrush.toolGroup === "highlighter" ? "gel" : activeBrush.iconKind}
          color={activePenColor}
          size={19}
        />
        {!vertical && <ChevronDown className="w-3 h-3 opacity-80" />}
      </button>

      {/* Highlighter Tool */}
      <button
        type="button"
        data-testid="tool-highlighter"
        title={t.editor.canvasTools.highlighter}
        onClick={() => {
          setLaserActive(false);
          setStraightLineMode(false);
          setSelectedShapeId(null);
          if (activeTool === "highlighter") {
            setOpenPopover((p) =>
              p === "highlighter" ? "none" : "highlighter"
            );
          } else {
            setActiveTool("highlighter");
            setColorTarget("highlighter");
            setOpenPopover("none");
          }
        }}
        className={`min-h-[36px] rounded-full flex items-center justify-center gap-0.5 shrink-0 transition-all cursor-pointer ${
          vertical ? "w-9 h-9" : "h-9 px-1.5"
        } ${
          activeTool === "highlighter" && !laserActive && !straightLineMode
            ? "zorvia-btn-primary"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12"
        }`}
      >
        <Highlighter className="w-[18px] h-[18px]" />
        {!vertical && <ChevronDown className="w-3 h-3 opacity-80" />}
      </button>

      {/* Eraser Tool */}
      <button
        type="button"
        data-testid="tool-eraser"
        title={t.editor.canvasTools.eraser}
        onClick={() => {
          setLaserActive(false);
          setStraightLineMode(false);
          setSelectedShapeId(null);
          if (activeTool === "eraser") {
            setOpenPopover((p) => (p === "eraser" ? "none" : "eraser"));
          } else {
            setActiveTool("eraser");
            setOpenPopover("none");
          }
        }}
        className={`min-h-[36px] rounded-full flex items-center justify-center gap-0.5 shrink-0 transition-all cursor-pointer ${
          vertical ? "w-9 h-9" : "h-9 px-1.5"
        } ${
          activeTool === "eraser" && !laserActive && !straightLineMode
            ? "bg-rose-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.42)]"
            : "text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/12"
        }`}
      >
        <Eraser className="w-[18px] h-[18px]" />
        {!vertical && <ChevronDown className="w-3 h-3 opacity-80" />}
      </button>

      {/* Geometric Shapes Tool (100% Free Library + Straight Line Mode) */}
      <button
        type="button"
        data-testid="tool-shapes"
        aria-expanded={openPopover === "shapes"}
        aria-haspopup="dialog"
        title={locale === "ar" ? "الأشكال الهندسية والخط المستقيم" : "Geometric Shapes & Straight Line"}
        onClick={() => {
          setLaserActive(false);
          setPdfMarginPopoverOpen(false);
          setOpenPopover((p) => (p === "shapes" ? "none" : "shapes"));
        }}
        className={`min-h-[36px] rounded-full flex items-center justify-center gap-0.5 shrink-0 transition-all cursor-pointer ${
          vertical ? "w-9 h-9" : "h-9 px-1.5"
        } ${
          openPopover === "shapes" || straightLineMode
            ? "zorvia-btn-primary ring-1 ring-white/40"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12"
        }`}
      >
        <Shapes className="w-[18px] h-[18px]" />
        {!vertical && <ChevronDown className="w-3 h-3 opacity-80" />}
      </button>

      {/* Text Notes Mode */}
      <button
        type="button"
        data-testid="tool-text"
        title={t.editor.canvasTools.text}
        onClick={() => {
          setLaserActive(false);
          setStraightLineMode(false);
          setSelectedShapeId(null);
          setActiveTool("text");
          setOpenPopover("none");
        }}
        className={`w-9 h-9 min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
          activeTool === "text" && !laserActive && !straightLineMode
            ? "zorvia-btn-primary"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12"
        }`}
      >
        <Type className="w-[18px] h-[18px]" />
      </button>

      {/* Laser Pointer Tool (Direct access above PDF viewer & notes) */}
      <button
        type="button"
        data-testid="tool-laser"
        aria-pressed={laserActive}
        title={locale === "ar" ? "مؤشر الليزر" : "Laser Pointer"}
        onClick={() => {
          setOpenPopover("none");
          setStraightLineMode(false);
          setSelectedShapeId(null);
          setPdfMarginPopoverOpen(false);
          setLaserActive((v) => !v);
        }}
        className={`w-9 h-9 min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer border ${
          laserActive
            ? "bg-rose-500/25 border-rose-400 text-rose-500 dark:text-rose-300 shadow-[0_0_14px_rgba(244,63,94,0.45)]"
            : "border-transparent text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/12"
        }`}
      >
        <Zap className="w-[18px] h-[18px]" />
      </button>

      {/* Vertical left-dock PDF controls stay inline */}
      {vertical && activePageIsPdf && renderPdfToolbarControls(true)}

      {/* Thickness Quick Pill */}
      {!vertical && (activeTool === "pen" || activeTool === "highlighter") && (
        <button
          type="button"
          onClick={() =>
            setOpenPopover((p) => (p === activeTool ? "none" : activeTool))
          }
          className="hidden sm:inline-flex items-center gap-1 h-6 px-1.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[9.5px] font-mono font-bold text-[var(--text-primary)] hover:border-violet-400/60 cursor-pointer shrink-0"
          title={locale === "ar" ? activeBrush.nameAr : activeBrush.nameEn}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: activeDrawColor }}
          />
          {activeWidthMm.toFixed(1)}mm
        </button>
      )}

      <div
        className={
          vertical
            ? "w-5 h-px bg-[var(--border-subtle)] my-0.5 shrink-0"
            : "w-px h-4 bg-[var(--border-subtle)] mx-0.5 shrink-0"
        }
      />

      {/* Slimmer Quick Color Swatches + Spectrum Picker Trigger */}
      <div
        className={`flex items-center gap-1 shrink-0 ${
          vertical ? "flex-col py-0.5" : "flex-row px-0.5"
        }`}
      >
        {quickSwatches.map((hex) => {
          const selected = hex === activeDrawColor.toUpperCase();
          return (
            <button
              key={hex}
              type="button"
              title={hex}
              onClick={() => {
                setActiveColor(
                  hex,
                  activeTool === "highlighter" ? "highlighter" : "pen"
                );
                if (activeTool === "eraser" || activeTool === "text") {
                  setActiveTool("pen");
                }
              }}
              className={`w-4 h-4 rounded-full border cursor-pointer transition-transform hover:scale-110 shrink-0 ${
                selected
                  ? "border-white ring-2 ring-violet-500 scale-110"
                  : "border-black/20 dark:border-white/25"
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}

        <button
          type="button"
          data-testid="color-picker-trigger"
          title={t.editor.canvas.colorsTitle}
          onClick={() => {
            setColorTarget(
              activeTool === "highlighter" ? "highlighter" : "pen"
            );
            setOpenPopover((p) => (p === "color" ? "none" : "color"));
          }}
          className="w-6 h-6 rounded-full p-[1.5px] cursor-pointer hover:scale-105 transition-transform shrink-0 shadow-sm"
          style={{
            background:
              "conic-gradient(#f43f5e, #f59e0b, #eab308, #22c55e, #06b6d4, #6366f1, #a855f7, #f43f5e)",
          }}
        >
          <span
            className="block w-full h-full rounded-full border border-white/80"
            style={{ backgroundColor: activeDrawColor }}
          />
        </button>
      </div>

      <div
        className={
          vertical
            ? "w-5 h-px bg-[var(--border-subtle)] my-0.5 shrink-0"
            : "w-px h-4 bg-[var(--border-subtle)] mx-0.5 shrink-0"
        }
      />

      {/* Vector Zoom Controls: Direct Zoom Out / Readout Presets / Zoom In */}
      <div
        className={`flex items-center gap-0.5 shrink-0 ${
          vertical ? "flex-col" : "flex-row"
        }`}
      >
        <button
          type="button"
          data-testid="zoom-out-button"
          title={locale === "ar" ? "تصغير" : "Zoom Out"}
          aria-label={locale === "ar" ? "تصغير" : "Zoom Out"}
          onClick={() => handleZoomStep(1 / 1.25)}
          className={`rounded-full flex items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-primary)] hover:border-violet-400/60 hover:bg-violet-500/12 cursor-pointer shrink-0 transition-colors ${
            vertical ? "w-8 h-6" : "w-7 h-7"
          }`}
        >
          <ZoomOut className="w-3.5 h-3.5 shrink-0" />
        </button>

        <button
          type="button"
          data-testid="fit-screen-button"
          aria-expanded={openPopover === "zoom"}
          aria-haspopup="menu"
          onClick={() =>
            setOpenPopover((p) => (p === "zoom" ? "none" : "zoom"))
          }
          title={t.editor.canvas.zoomPresetsTitle}
          className={`inline-flex items-center justify-center gap-1 rounded-full border cursor-pointer shrink-0 font-mono font-extrabold tabular-nums transition-colors ${
            vertical
              ? "w-9 h-7 text-[9px] flex-col gap-0"
              : "h-7 px-2 text-[10px]"
          } ${
            openPopover === "zoom"
              ? "bg-violet-500/20 border-violet-400 text-violet-600 dark:text-violet-200 ring-1 ring-violet-400/40"
              : canvasLocked
                ? "bg-rose-500/15 border-rose-400/50 text-rose-500 hover:border-rose-400"
                : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-violet-400/60"
          }`}
        >
          {!vertical &&
            (canvasLocked ? (
              <Lock className="w-2.5 h-2.5 shrink-0" />
            ) : (
              <Maximize2 className="w-2.5 h-2.5 shrink-0 opacity-70" />
            ))}
          <span>{Math.round(zoom * 100)}%</span>
          {!vertical && <ChevronDown className="w-2.5 h-2.5 opacity-70 shrink-0" />}
        </button>

        <button
          type="button"
          data-testid="zoom-in-button"
          title={locale === "ar" ? "تكبير" : "Zoom In"}
          aria-label={locale === "ar" ? "تكبير" : "Zoom In"}
          onClick={() => handleZoomStep(1.25)}
          className={`rounded-full flex items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-primary)] hover:border-violet-400/60 hover:bg-violet-500/12 cursor-pointer shrink-0 transition-colors ${
            vertical ? "w-8 h-6" : "w-7 h-7"
          }`}
        >
          <ZoomIn className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>

      <div
        className={
          vertical
            ? "w-5 h-px bg-[var(--border-subtle)] my-0.5 shrink-0"
            : "w-px h-4 bg-[var(--border-subtle)] mx-0.5 shrink-0"
        }
      />

      {/* Undo / Redo */}
      <button
        type="button"
        data-testid="undo-button"
        disabled={!canUndo}
        title={t.editor.canvasTools.undo}
        onClick={handleUndo}
        className="w-8 h-8 min-h-[36px] rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-violet-500/15 disabled:opacity-30 cursor-pointer shrink-0"
      >
        <Undo2 className="w-[18px] h-[18px]" />
      </button>
      <button
        type="button"
        data-testid="redo-button"
        disabled={!canRedo}
        title={t.editor.canvasTools.redo}
        onClick={handleRedo}
        className="w-8 h-8 min-h-[36px] rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-violet-500/15 disabled:opacity-30 cursor-pointer shrink-0"
      >
        <Redo2 className="w-[18px] h-[18px]" />
      </button>

      {!vertical && (
        <>
          <div className="w-px h-4 bg-[var(--border-subtle)] mx-0.5 shrink-0 hidden md:block" />
          <span className="hidden md:inline-flex items-center gap-1 px-1.5 text-[9.5px] font-bold text-violet-600 dark:text-violet-300 whitespace-nowrap shrink-0">
            <Sparkles className="w-3 h-3" />
            {saveState === "drawing"
              ? t.editor.canvas.drawingState
              : saveState === "saving"
                ? t.editor.savingLabel
                : t.editor.savedLabel}
          </span>
        </>
      )}
      </div>

      {/* Compact PDF Sub-Row inside Unified Top Toolbar (zero clipping, zero scrollbar at 1280x800) */}
      {!vertical && activePageIsPdf && (
        <div
          data-testid="pdf-toolbar-row"
          className="w-full pt-1 border-t border-[var(--border-subtle)]/70 flex flex-wrap items-center justify-center gap-1.5"
        >
          {renderPdfToolbarControls(false)}
        </div>
      )}
    </div>
  );

  const renderToolbarPopovers = () => (
    <>
      <PenPickerPopover
        key={openPopover === "highlighter" ? "highlighter" : "pen"}
        open={openPopover === "pen" || openPopover === "highlighter"}
        dockPosition={toolbarDockPosition}
        userPlan={userPlan}
        filterGroup={openPopover === "highlighter" ? "highlighter" : "all"}
        activeBrushId={
          openPopover === "highlighter" ? activeHighlighterId : activePenId
        }
        activeColor={
          openPopover === "highlighter"
            ? activeHighlighterColor
            : activePenColor
        }
        widthMm={activeWidthMm}
        opacity={activeOpacity}
        stabilization={activeStabilization}
        pressureCurve={activePressureCurve}
        pressureSensitivity={activePressureSensitivity}
        nibAngleDeg={activeNibAngleDeg}
        grainStrength={activeGrainStrength}
        glowBlur={activeGlowBlur}
        isDarkPaper={darkPaper}
        onSelectBrush={handleSelectBrushFromCatalog}
        onUpdateSettings={(patch) =>
          setBrushOverride(activeBrush.id, patch, {
            widthMm: activeBrush.defaultWidthMm,
            opacity: activeBrush.defaultOpacity,
            stabilization: activeBrush.defaultStabilization,
            pressureCurve: activeBrush.pressureCurve,
            pressureSensitivity: activeBrush.pressureSensitivity,
            nibAngleDeg: activeBrush.nibAngleDeg,
            grainStrength: activeBrush.grainStrength,
            glowBlur: activeBrush.glowBlur,
          })
        }
        onResetSettings={() => resetBrushOverride(activeBrush.id)}
        onLockedBrushClick={(brush) => {
          showToast(
            `${locale === "ar" ? brush.nameAr : brush.nameEn} — ${t.editor.canvas.proLockedToast}`
          );
          setOpenPopover("none");
          setUpgradePlansOpen(true);
        }}
        onClose={() => setOpenPopover("none")}
      />

      <ColorPickerPopover
        open={openPopover === "color"}
        dockPosition={toolbarDockPosition}
        target={colorTarget}
        penColor={activePenColor}
        highlighterColor={activeHighlighterColor}
        recentColors={recentColors}
        onTargetChange={setColorTarget}
        onSelectColor={(hex, tgt) => setActiveColor(hex, tgt)}
        onNotify={(msg) => showToast(msg)}
        onClose={() => setOpenPopover("none")}
      />

      <EraserPopover
        open={openPopover === "eraser"}
        dockPosition={toolbarDockPosition}
        eraserMode={eraserMode}
        eraserSizeMm={eraserSizeMm}
        handEraseMode={handEraseMode}
        handEraseThresholdPx={handEraseThresholdPx}
        hasStrokes={activePageStrokes.length > 0}
        onModeChange={setEraserMode}
        onSizeChange={setEraserSizeMm}
        onToggleHandErase={handleToggleHandErase}
        onHandEraseThresholdChange={setHandEraseThresholdPx}
        onClearPage={handleClearPageInk}
        onClose={() => setOpenPopover("none")}
      />

      <ShapesPopover
        open={openPopover === "shapes"}
        dockPosition={toolbarDockPosition}
        activeColor={activeDrawColor}
        activeWidthMm={activeWidthMm}
        filled={shapeFillEnabled}
        straightLineMode={straightLineMode}
        onToggleFill={setShapeFillEnabled}
        onToggleStraightLineMode={(enabled) => {
          setStraightLineMode(enabled);
          if (enabled) {
            setLaserActive(false);
            setSelectedShapeId(null);
            if (activeTool === "eraser" || activeTool === "text" || activeTool === "select") {
              setActiveTool("pen");
            }
          }
        }}
        onInsertShape={handleInsertShape}
        onClose={() => setOpenPopover("none")}
      />

      <PdfMarginPopover
        open={pdfMarginPopoverOpen && activePageIsPdf}
        config={activePdfMarginConfig}
        pdfPageCount={pdfPagesCount}
        dockPosition={toolbarDockPosition}
        onChange={handleUpdatePdfMargin}
        onApplyAllPdfPages={handleApplyPdfMarginAll}
        onFitWithMargins={handleFitPdfWithMargins}
        onFitPdfOnly={handleFitScreen}
        onClose={() => setPdfMarginPopoverOpen(false)}
      />

      {openPopover === "zoom" && (
        <div
          data-testid="zoom-presets-popover"
          role="menu"
          aria-label={t.editor.canvas.zoomPresetsTitle}
          className={`z-[64] zorvia-dropdown rounded-2xl p-1.5 shadow-2xl border border-violet-400/40 min-w-[148px] ${
            toolbarDockPosition === "left"
              ? "fixed left-[60px] top-64 sm:absolute sm:left-full sm:bottom-12 sm:top-auto sm:ml-2.5"
              : "absolute end-12 top-full mt-2"
          }`}
        >
          <div className="px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
            {t.editor.canvas.zoomPresetsTitle}
          </div>
          <div className="space-y-0.5">
            {ZOOM_PRESETS.map((preset) => {
              const pct = Math.round(preset * 100);
              const isCurrent = Math.abs(zoom - preset) < 0.025;
              return (
                <button
                  key={pct}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isCurrent}
                  data-testid={`zoom-preset-${pct}`}
                  onClick={() => {
                    animateZoomToPreset(preset);
                    setOpenPopover("none");
                  }}
                  className={`w-full h-8 px-2.5 rounded-xl flex items-center justify-between gap-2 text-xs font-mono font-bold transition-colors cursor-pointer ${
                    isCurrent
                      ? "bg-violet-500/20 text-violet-600 dark:text-violet-200 ring-1 ring-violet-400/45"
                      : "text-[var(--text-primary)] hover:bg-violet-500/12"
                  }`}
                >
                  <span>{pct}%</span>
                  {isCurrent && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="mt-1 pt-1 border-t border-[var(--border-subtle)] space-y-0.5">
            <button
              type="button"
              data-testid="zoom-fit-width"
              onClick={() => {
                handleFitScreen();
                setOpenPopover("none");
              }}
              className="w-full h-7 px-2.5 rounded-xl flex items-center justify-between gap-2 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
            >
              <span>
                {activePageIsPdf
                  ? locale === "ar"
                    ? "ملاءمة العرض"
                    : "Fit Width"
                  : t.editor.canvas.fitScreen}
              </span>
              <Maximize2 className="w-3 h-3 shrink-0 opacity-75" />
            </button>
            {activePageIsPdf && (
              <button
                type="button"
                data-testid="zoom-fit-page"
                onClick={() => {
                  handleFitPdfFullPage();
                  setOpenPopover("none");
                }}
                className="w-full h-7 px-2.5 rounded-xl flex items-center justify-between gap-2 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
              >
                <span>
                  {locale === "ar" ? "ملاءمة الصفحة كاملة" : "Fit Page"}
                </span>
                <Expand className="w-3 h-3 shrink-0 opacity-75" />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className="zorvia-aura-bg h-screen flex flex-col relative z-10 overflow-hidden">
      {/* Slim Samsung-Notes-Grade Top Header Shell (h-11 = 44px, ~21% sleeker) */}
      <header className="shrink-0 z-[63] w-full max-w-[100vw] min-h-11 pt-[env(safe-area-inset-top)] ps-[max(0.5rem,env(safe-area-inset-left))] pe-[max(0.5rem,env(safe-area-inset-right))] sm:px-3 zorvia-glass-sidebar border-b border-[var(--border-subtle)] flex items-center justify-between gap-1.5">
        {/* Start: Back + Sidebar Toggle + Cover + Title */}
        <div className="flex items-center gap-1.5 min-w-0 shrink">
          <Link
            href="/"
            className="h-9 min-h-[36px] px-2 sm:px-2.5 rounded-full zorvia-glass flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/60 shrink-0"
          >
            <BackIcon className="w-[18px] h-[18px]" />
            <span className="hidden sm:inline">{t.editor.backToLibrary}</span>
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={t.editor.pagesSidebar}
            title={t.editor.pagesSidebar}
            className={`w-9 h-9 min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
              sidebarOpen
                ? "bg-violet-500/20 border-violet-500/45 text-violet-600 dark:text-violet-300"
                : "zorvia-glass text-[var(--text-secondary)]"
            }`}
          >
            <LayoutGrid className="w-[18px] h-[18px]" />
          </button>

          <span
            className="w-2.5 h-5 rounded-sm shrink-0 shadow-sm hidden sm:inline-block"
            style={{ background: cover.backgroundCss }}
          />

          {editingTitle ? (
            <input
              type="text"
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={handleSaveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveTitle();
                if (e.key === "Escape") setEditingTitle(false);
              }}
              className="zorvia-input h-8 rounded-lg px-2 text-xs font-bold w-32 sm:w-48"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setTitleDraft(notebook.title);
                setEditingTitle(true);
              }}
              className="text-xs sm:text-[13px] font-extrabold text-[var(--text-primary)] truncate hover:text-violet-500 transition-colors cursor-pointer text-start"
            >
              {notebook.title}
            </button>
          )}
        </div>

        {/* Center: Quick Page Jump Navigator for normal notebooks (PDF uses clean up/down arrows in the main toolbar) */}
        {!activePageIsPdf && (
          <div
            data-testid="header-pdf-page-nav"
            className="hidden md:flex items-center gap-1 px-1.5 h-8 rounded-full zorvia-glass border border-[var(--border-subtle)] shrink-0"
          >
            <button
              type="button"
              disabled={activeIdx <= 0}
              onClick={() => {
                const prev = pages[activeIdx - 1];
                if (prev) {
                  setSelectedTextBoxId(null);
                  handleJumpToPage(prev.id);
                }
              }}
              aria-label="الصفحة السابقة"
              title="الصفحة السابقة"
              className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-violet-500/15 disabled:opacity-30 cursor-pointer shrink-0"
            >
              <PrevIcon className="w-3.5 h-3.5" />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleJumpToPageNumber(pageJumpDraft);
              }}
              className="flex items-center gap-1 shrink-0"
            >
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={Math.max(1, pages.length)}
                value={pageJumpDraft}
                aria-label="القفز الفوري لرقم الصفحة"
                title="اكتب رقم الصفحة واضغط Enter للقفز الفوري"
                onChange={(e) => setPageJumpDraft(e.target.value)}
                onBlur={() => handleJumpToPageNumber(pageJumpDraft)}
                style={{
                  width: `${Math.max(2.6, String(Math.max(1, pages.length)).length * 0.65 + 1.2)}rem`,
                }}
                className="h-6 px-1 rounded-md bg-[var(--bg-input)] border border-[var(--border-subtle)] text-center text-[11px] font-mono font-extrabold text-[var(--text-primary)] outline-none focus:border-amber-400"
              />
              <span className="text-[11px] font-mono font-bold text-[var(--text-muted)] whitespace-nowrap">
                / {pages.length}
              </span>
            </form>

            <button
              type="button"
              disabled={activeIdx >= pages.length - 1}
              onClick={() => {
                const next = pages[activeIdx + 1];
                if (next) {
                  setSelectedTextBoxId(null);
                  handleJumpToPage(next.id);
                }
              }}
              aria-label="الصفحة التالية"
              title="الصفحة التالية"
              className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-violet-500/15 disabled:opacity-30 cursor-pointer shrink-0"
            >
              <NextIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* End: Palm Erase Toggle + Popover + Canvas Lock Toggle + Actions + Theme/Lang */}
        <div className="flex items-center gap-1 min-w-0 shrink">
          <div className="flex items-center gap-1 min-w-0 overflow-x-auto [scrollbar-width:none] py-0.5">
          {/* Simultaneous Palm/Hand Eraser Toggle + Quick Threshold Popover Trigger */}
          <div className="inline-flex items-center rounded-full shrink-0 overflow-hidden">
            <button
              type="button"
              data-testid="hand-erase-toggle"
              aria-pressed={handEraseMode}
              onClick={handleToggleHandErase}
              title={t.editor.canvas.handEraseTooltip}
              className={`h-9 min-h-[36px] ps-2.5 pe-1.5 rounded-s-full border flex items-center gap-1 text-[11px] font-extrabold transition-all cursor-pointer shrink-0 ${
                handEraseMode
                  ? "bg-amber-500/25 border-amber-400 text-amber-700 dark:text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.4)]"
                  : "zorvia-glass text-[var(--text-secondary)] hover:text-amber-500 hover:border-amber-400/45"
              }`}
            >
              <BackOfHandEraseIcon className="w-[18px] h-[18px] shrink-0" />
              <span className="hidden lg:inline whitespace-nowrap">
                
              </span>
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  handEraseMode
                    ? "bg-amber-400 animate-pulse"
                    : "bg-slate-400/45"
                }`}
              />
            </button>
            <button
              type="button"
              data-testid="hand-erase-popover-trigger"
              onClick={() => setHandErasePopoverOpen((v) => !v)}
              title={t.editor.canvas.handErasePopoverTitle}
              aria-label={t.editor.canvas.handErasePopoverTitle}
              className={`h-9 min-h-[36px] px-1.5 rounded-e-full border border-s-0 flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                handErasePopoverOpen || handEraseMode
                  ? "bg-amber-500/20 border-amber-400 text-amber-600 dark:text-amber-200"
                  : "zorvia-glass text-[var(--text-muted)] hover:text-amber-500"
              }`}
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Canvas Zoom Lock Toggle */}
          <button
            type="button"
            data-testid="canvas-lock-toggle"
            aria-pressed={canvasLocked}
            onClick={handleToggleCanvasLock}
            title={
              canvasLocked
                ? t.editor.canvas.canvasUnlockTitle
                : t.editor.canvas.canvasLockTitle
            }
            className={`w-9 h-9 min-h-[36px] min-w-[36px] rounded-full border flex items-center justify-center text-xs font-extrabold transition-all cursor-pointer shrink-0 ${
              canvasLocked
                ? "bg-rose-500/22 border-rose-400 text-rose-600 dark:text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.32)]"
                : "zorvia-glass text-[var(--text-secondary)] hover:text-violet-500 hover:border-violet-400/45"
            }`}
          >
            {canvasLocked ? (
              <Lock className="w-[18px] h-[18px] shrink-0" />
            ) : (
              <Unlock className="w-[18px] h-[18px] shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setOverviewOpen(true)}
            title={t.editor.gridOverview}
            className="hidden sm:flex h-9 w-9 min-h-[36px] min-w-[36px] rounded-full zorvia-glass items-center justify-center text-[var(--text-primary)] hover:border-violet-400/50 cursor-pointer"
          >
            <LayoutGrid className="w-[18px] h-[18px] text-violet-500" />
          </button>

          <button
            type="button"
            data-testid="paper-settings-toggle"
            aria-pressed={floatingPaperSettingsEnabled}
            onClick={toggleFloatingPaperSettings}
            title={
              locale === "ar"
                ? "إظهار/إخفاء أيقونة إعدادات ولون الصفحة العائمة"
                : "Show/hide floating page settings & color icon"
            }
            aria-label={t.editor.paper.settingsTitle}
            className={`h-9 w-9 min-h-[36px] min-w-[36px] rounded-full border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
              floatingPaperSettingsEnabled
                ? "bg-sky-500/20 border-sky-400/60 text-sky-500 shadow-[0_0_12px_rgba(56,189,248,0.35)]"
                : "zorvia-glass text-[var(--text-primary)] hover:border-sky-400/50"
            }`}
          >
            <SlidersHorizontal className="w-[18px] h-[18px] text-sky-500" />
          </button>

          <button
            type="button"
            data-testid="paper-template-toggle"
            onClick={() => {
              setPaperSettingsOpen(false);
              setTemplateModal({ open: true, mode: "edit" });
            }}
            title={t.editor.changeTemplate}
            className="hidden sm:flex h-9 w-9 min-h-[36px] min-w-[36px] rounded-full zorvia-glass items-center justify-center text-[var(--text-primary)] hover:border-violet-400/50 cursor-pointer"
          >
            <LayoutTemplate className="w-[18px] h-[18px] text-violet-500" />
          </button>

          <button
            type="button"
            onClick={handleToggleBookmark}
            title={
              activePage?.isBookmarked
                ? t.editor.bookmarked
                : t.editor.bookmarkPage
            }
            className={`w-9 h-9 min-h-[36px] min-w-[36px] rounded-full border flex items-center justify-center transition-all cursor-pointer ${
              activePage?.isBookmarked
                ? "bg-amber-500/20 border-amber-400/55 text-amber-500"
                : "zorvia-glass text-[var(--text-secondary)] hover:text-amber-500"
            }`}
          >
            <Bookmark
              className={`w-[18px] h-[18px] ${
                activePage?.isBookmarked ? "fill-amber-400" : ""
              }`}
            />
          </button>

          {/* Open Test Yourself (Full-Screen Quiz Setup) */}
          <button
            type="button"
            data-testid="open-test-yourself-button"
            onClick={() => setQuizModalOpen(true)}
            title={locale === "ar" ? "اختبر نفسك" : "Test Yourself"}
            aria-label={locale === "ar" ? "اختبر نفسك" : "Test Yourself"}
            className="h-9 min-h-[36px] px-2.5 sm:px-3 rounded-full zorvia-glass border border-emerald-500/40 bg-emerald-500/12 flex items-center justify-center gap-1.5 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-400/70 transition cursor-pointer shrink-0 text-xs font-bold"
          >
            <Target className="w-[17px] h-[17px] shrink-0" />
            <span className="hidden md:inline whitespace-nowrap">
              {locale === "ar" ? "اختبر نفسك" : "Test Yourself"}
            </span>
          </button>

          {/* Open / Import PDF Studio */}
          <button
            type="button"
            data-testid="open-pdf-studio-button"
            onClick={() => setPdfModalOpen(true)}
            title="استيراد / فتح PDF"
            aria-label="استيراد / فتح PDF"
            className="h-9 w-9 min-h-[36px] min-w-[36px] rounded-full zorvia-glass flex items-center justify-center text-amber-500 hover:border-amber-400/60 cursor-pointer shrink-0"
          >
            <FileText className="w-[18px] h-[18px]" />
          </button>

          {/* Export & Share Annotated PDF */}
          <button
            type="button"
            data-testid="export-annotated-pdf-button"
            disabled={exportState.active}
            onClick={handleExportAnnotatedPdf}
            title="تصدير ومشاركة PDF مع الملاحظات والصفحات الإضافية"
            aria-label="تصدير PDF"
            className="hidden sm:flex h-9 w-9 min-h-[36px] min-w-[36px] rounded-full zorvia-glass items-center justify-center text-sky-500 hover:border-sky-400/60 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {exportState.active ? (
              <Loader2 className="w-[18px] h-[18px] animate-spin" />
            ) : (
              <FileDown className="w-[18px] h-[18px]" />
            )}
          </button>

          </div>

          {/* Add Page dropdown (kept outside overflow-x-auto so dropdown popover is never clipped!) */}
          <div className="relative shrink-0" ref={addMenuRef}>
            <button
              type="button"
              onClick={() => setAddMenuOpen((v) => !v)}
              className="zorvia-btn-primary h-9 min-h-[36px] px-2.5 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-[18px] h-[18px]" />
              <span className="hidden sm:inline">{t.editor.addPage}</span>
            </button>
            {addMenuOpen && (
              <div className="absolute end-0 top-full mt-1.5 w-52 zorvia-dropdown rounded-2xl p-1.5 z-50 space-y-1">
                <button
                  type="button"
                  onClick={handleAddSameTemplatePage}
                  className="w-full px-3 h-9 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-violet-500" />
                  <span>{t.editor.addPageSame}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setTemplateModal({ open: true, mode: "add" });
                  }}
                  className="w-full px-3 h-9 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-sky-500" />
                  <span>{t.editor.addPageCustom}</span>
                </button>
              </div>
            )}
          </div>

          <div className="hidden xl:flex shrink-0">
            <ThemeAndLangControls compact />
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Left Vertical Docked Toolbar (Physical Left Anchor for Smartboard/Left-Hand Ergonomics) */}
        {isLeftDock && (
          <div
            ref={toolbarRef}
            className="zorvia-locked-chrome fixed left-2 top-14 z-[61]"
          >
            {renderMainToolbarControls(true)}
            {renderToolbarPopovers()}
          </div>
        )}

        {/* Collapsible Page Thumbnail Sidebar */}
        {sidebarOpen && (
          <aside className="w-44 sm:w-52 shrink-0 zorvia-glass-sidebar border-e border-[var(--border-subtle)] flex flex-col max-h-full z-20">
            <div className="p-3 border-b border-[var(--border-subtle)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    {t.editor.pagesSidebar} ({pages.length})
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate">
                    {t.editor.dragHint}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddSameTemplatePage}
                  title={t.editor.addPage}
                  className="w-7 h-7 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => openInsertSidePagePicker("before")}
                  className="px-1.5 py-1 rounded-lg text-[10px] font-bold bg-sky-600/15 text-sky-600 dark:text-sky-300 border border-sky-500/30 hover:bg-sky-600/25 cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
                >
                  <span
                    className="w-2 h-2 rounded-full border border-white/60 shrink-0"
                    style={{ backgroundColor: lastSidePageColor }}
                  />
                  <span>+ يساراً</span>
                </button>
                <button
                  type="button"
                  onClick={() => openInsertSidePagePicker("after")}
                  className="px-1.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-600/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-600/25 cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
                >
                  <span
                    className="w-2 h-2 rounded-full border border-white/60 shrink-0"
                    style={{ backgroundColor: lastSidePageColor }}
                  />
                  <span>+ يميناً</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
              {pages.map((pg) => renderThumbnailCard(pg, false))}
            </div>
          </aside>
        )}

        {/* 360° Seamless Omnidirectional Infinite Zero-Gap Canvas Viewport */}
        <main
          ref={viewportRef}
          data-testid="infinite-canvas-viewport"
          data-pdf-workspace-mode={activePageIsPdf ? activePdfWorkspaceMode : "notebook"}
          data-pdf-view-fit={activePageIsPdf ? pdfViewFitMode : undefined}
          onContextMenu={(e) => e.preventDefault()}
          className="flex-1 min-w-0 relative overflow-hidden p-0 zorvia-ink-viewport"
          style={{
            touchAction: "none",
            userSelect: "none",
            WebkitUserSelect: "none",
            WebkitTouchCallout: "none",
            backgroundColor: activePageIsPdf
              ? activePdfWorkspaceMode === "surround"
                ? activePdfMarginConfig.color
                : theme === "dark"
                  ? "#141824"
                  : "#dce3ec"
              : (effectivePaperBg ??
                getTemplateById(activePage?.templateId ?? notebook.templateId).defaultBg ??
                "#FFFFFF"),
          }}
        >
          {/* Top Horizontal Docked Toolbar (GPU-locked zero-jitter chrome, above Floating Pen z-60) */}
          {!isLeftDock && (
            <div
              ref={toolbarRef}
              className="zorvia-locked-chrome fixed top-[50px] left-1/2 -translate-x-1/2 z-[61] max-w-[96vw]"
            >
              {renderMainToolbarControls(false)}
              {renderToolbarPopovers()}
            </div>
          )}

          {/* MODE 3: SPLIT SIDE-BY-SIDE (PDF on one half + Infinite Whiteboard on the other half) */}
          {activePage && activePageIsPdf && activePdfWorkspaceMode === "split" ? (
            <div
              ref={splitContainerRef}
              data-testid="pdf-split-workspace"
              className={`absolute inset-0 flex flex-col ${
                splitSwapped ? "md:flex-row-reverse" : "md:flex-row"
              } overflow-hidden`}
            >
              {/* Half A: Interactive PDF Document Pane (page-relative coordinates only) */}
              <div
                data-testid="pdf-split-pdf-pane"
                className="relative min-w-0 min-h-0 overflow-hidden"
                style={{
                  flexBasis: `${Math.round(splitRatio * 100)}%`,
                  flexGrow: 0,
                  flexShrink: 0,
                  backgroundColor: theme === "dark" ? "#141824" : "#dce3ec",
                }}
              >
                <PdfPageRenderLayer
                  page={activePage}
                  panX={pan.x}
                  panY={pan.y}
                  zoom={zoom}
                  adjacentSourcePages={adjacentPdfSourcePages}
                  marginConfig={activePdfMarginConfig}
                  workspaceMode="pdf-only"
                  onPageDimensionsDetected={handlePageDimensionsDetected}
                  onOpenPdfImport={handleOpenPdfImport}
                />

                {/* Stamps, text boxes & legacy text pinned to PDF page coords */}
                {(() => {
                  const textBoxes = activePage.textBoxes ?? [];
                  const pgNoteDraft = noteDrafts[activePage.id] ?? activePage.textContent ?? "";
                  const showLegacyNote = pgNoteDraft.length > 0;
                  return (
                    <div
                      aria-hidden={
                        !showLegacyNote &&
                        textBoxes.length === 0 &&
                        (activePage.stamps ?? []).length === 0
                      }
                      className="absolute top-0 left-0 origin-top-left pointer-events-none z-[20]"
                      style={{
                        width: `${activePage.width}px`,
                        height: `${activePage.height}px`,
                        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                      }}
                    >
                      {(activePage.stamps ?? []).map((stamp) => (
                        <div
                          key={stamp.id}
                          className="pointer-events-auto"
                          style={{ touchAction: "none" }}
                        >
                          <PageStampItem
                            stamp={stamp}
                            logicalWidth={activePage.width}
                            logicalHeight={activePage.height}
                            isDarkPaper={false}
                            onMove={(id, x, y) => handleMoveStamp(activePage.id, id, x, y)}
                            onResize={(id, w, h) => handleResizeStamp(activePage.id, id, w, h)}
                            onDelete={(id) => handleDeleteStamp(activePage.id, id)}
                          />
                        </div>
                      ))}
                      {(activePage.shapes ?? []).map((shape) => (
                        <PageShapeItem
                          key={shape.id}
                          shape={shape}
                          zoom={zoom}
                          interactive={activeTool === "select" && !laserActive && !straightLineMode}
                          isSelected={selectedShapeId === shape.id}
                          eraserActive={activeTool === "eraser" && !laserActive && !straightLineMode}
                          locale={locale}
                          onSelect={(id) => setSelectedShapeId(id)}
                          onUpdate={(id, patch) => handleUpdateShape(activePage.id, id, patch)}
                          onDuplicate={(id) => handleDuplicateShape(activePage.id, id)}
                          onDelete={(id) => handleDeleteShape(activePage.id, id)}
                        />
                      ))}
                      {textBoxes.map((box) => (
                        <CanvasTextBoxItem
                          key={box.id}
                          box={box}
                          isSelected={selectedTextBoxId === box.id}
                          isDarkPaper={false}
                          zoom={zoom}
                          onSelect={(id) => setSelectedTextBoxId(id)}
                          onChange={(id, patch) =>
                            handleUpdateTextBox(activePage.id, id, patch)
                          }
                          onDelete={(id) => handleDeleteTextBox(activePage.id, id)}
                        />
                      ))}
                    </div>
                  );
                })()}

                <CanvasDrawingLayer
                  pageId={activePage.id}
                  notebookId={notebook.id}
                  logicalWidth={activePage.width}
                  logicalHeight={activePage.height}
                  unbounded={false}
                  resolveStrokeCoordSpace={resolvePageOnlyCoordSpace}
                  workspacePageNumber={activePage.pageNumber}
                  panX={pan.x}
                  panY={pan.y}
                  zoom={zoom}
                  isDarkPaper={false}
                  strokes={activePageSpaceStrokes}
                  activeTool={activeTool}
                  activeBrush={activeBrush}
                  activeColor={activeDrawColor}
                  brushWidthMm={activeWidthMm}
                  brushOpacity={activeOpacity}
                  brushStabilization={activeStabilization}
                  brushPressureCurve={activePressureCurve}
                  brushPressureSensitivity={activePressureSensitivity}
                  brushNibAngleDeg={activeNibAngleDeg}
                  brushGrainStrength={activeGrainStrength}
                  brushGlowBlur={activeGlowBlur}
                  eraserMode={eraserMode}
                  eraserSizeMm={eraserSizeMm}
                  handEraseMode={handEraseMode}
                  handEraseThresholdPx={handEraseThresholdPx}
                  canvasLocked={canvasLocked}
                  spacePressed={spacePressed}
                  palmLabel={t.editor.canvas.palmEraseActive}
                  handLabel={t.editor.canvas.handEraseActive}
                  onStrokeStart={dismissAllPopovers}
                  onEraseActiveChange={handleEraseActiveChange}
                  onFocusPage={handleFocusPage}
                  onStrokeComplete={handleStrokeComplete}
                  onStrokesMutated={handlePageSpaceStrokesMutated}
                  onPinchTransform={handlePinchTransform}
                />
                <StraightLineDrawingOverlay
                  active={straightLineMode && !laserActive && activeTool !== "eraser" && activeTool !== "text" && activeTool !== "select"}
                  pageId={activePage.id}
                  notebookId={notebook.id}
                  panX={pan.x}
                  panY={pan.y}
                  zoom={zoom}
                  activeBrush={activeBrush}
                  activeColor={activeDrawColor}
                  brushWidthMm={activeWidthMm}
                  brushOpacity={activeOpacity}
                  brushStabilization={activeStabilization}
                  brushPressureCurve={activePressureCurve}
                  brushPressureSensitivity={activePressureSensitivity}
                  brushNibAngleDeg={activeNibAngleDeg}
                  brushGrainStrength={activeGrainStrength}
                  brushGlowBlur={activeGlowBlur}
                  angleSnap={straightLineAngleSnap}
                  canvasLocked={canvasLocked}
                  spacePressed={spacePressed}
                  resolveStrokeCoordSpace={resolvePageOnlyCoordSpace}
                  workspacePageNumber={activePage.pageNumber}
                  onStrokeStart={dismissAllPopovers}
                  onStrokeComplete={handleOverlayStrokeComplete}
                />

                {/* Subtle floating pane badge */}
                <div className="pointer-events-none fixed md:absolute bottom-14 md:bottom-auto md:top-16 start-3 z-[32] px-2 py-0.5 rounded-full bg-slate-900/75 text-amber-200 border border-amber-400/35 text-[9.5px] font-extrabold backdrop-blur-md">
                  صفحة PDF {activePage.pageNumber}
                </div>
              </div>

              {/* Draggable Split Divider + 1-Tap Swap Sides */}
              <div
                role="separator"
                aria-label="اسحب لتعديل حجم العرض الجانبي"
                data-testid="pdf-split-divider"
                onPointerDown={handleSplitDividerPointerDown}
                onPointerMove={handleSplitDividerPointerMove}
                onPointerUp={handleSplitDividerPointerUp}
                onPointerCancel={handleSplitDividerPointerUp}
                onDoubleClick={() => setSplitRatio(0.5)}
                className="relative z-[38] shrink-0 h-2.5 md:h-auto md:w-2.5 bg-slate-900/40 dark:bg-black/55 hover:bg-sky-500/45 active:bg-sky-500/65 border-y md:border-y-0 md:border-x border-white/15 cursor-row-resize md:cursor-col-resize flex items-center justify-center transition-colors select-none"
                style={{ touchAction: "none" }}
              >
                <div className="w-10 h-1 md:w-1 md:h-10 rounded-full bg-white/45 pointer-events-none" />
                <button
                  type="button"
                  data-testid="pdf-split-swap-button"
                  title="تبديل جهة الـ PDF والسبورة"
                  aria-label="تبديل جهة الـ PDF والسبورة"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSplitSwapped((v) => !v);
                  }}
                  className="absolute w-6 h-6 rounded-full bg-slate-900/90 hover:bg-sky-600 text-white border border-white/30 shadow-lg flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                </button>
              </div>

              {/* Half B: Infinite Freehand Whiteboard Pane (workspace coordinates linked to current page) */}
              <div
                ref={splitBoardRef}
                data-testid="pdf-split-whiteboard-pane"
                className="relative flex-1 min-w-0 min-h-0 overflow-hidden"
                style={buildInfiniteSurroundStyle(
                  activePdfMarginConfig.color,
                  activePdfMarginConfig.pattern,
                  splitPan.x,
                  splitPan.y,
                  splitZoom
                )}
              >
                <CanvasDrawingLayer
                  pageId={activePage.id}
                  notebookId={notebook.id}
                  logicalWidth={Math.max(1024, activePage.width)}
                  logicalHeight={Math.max(768, activePage.height)}
                  unbounded={true}
                  resolveStrokeCoordSpace={resolveWorkspaceOnlyCoordSpace}
                  workspacePageNumber={activePage.pageNumber}
                  panX={splitPan.x}
                  panY={splitPan.y}
                  zoom={splitZoom}
                  isDarkPaper={isDarkPaperColor(activePdfMarginConfig.color)}
                  strokes={activeWorkspaceSpaceStrokes}
                  activeTool={activeTool}
                  activeBrush={activeBrush}
                  activeColor={activeDrawColor}
                  brushWidthMm={activeWidthMm}
                  brushOpacity={activeOpacity}
                  brushStabilization={activeStabilization}
                  brushPressureCurve={activePressureCurve}
                  brushPressureSensitivity={activePressureSensitivity}
                  brushNibAngleDeg={activeNibAngleDeg}
                  brushGrainStrength={activeGrainStrength}
                  brushGlowBlur={activeGlowBlur}
                  eraserMode={eraserMode}
                  eraserSizeMm={eraserSizeMm}
                  handEraseMode={handEraseMode}
                  handEraseThresholdPx={handEraseThresholdPx}
                  canvasLocked={canvasLocked}
                  spacePressed={spacePressed}
                  palmLabel={t.editor.canvas.palmEraseActive}
                  handLabel={t.editor.canvas.handEraseActive}
                  onStrokeStart={dismissAllPopovers}
                  onEraseActiveChange={handleEraseActiveChange}
                  onFocusPage={handleFocusPage}
                  onStrokeComplete={handleStrokeComplete}
                  onStrokesMutated={handleWorkspaceSpaceStrokesMutated}
                  onPinchTransform={handleSplitPinchTransform}
                />

                {/* Compact Floating Whiteboard Controls */}
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute top-3 md:top-16 end-3 z-[32] flex items-center gap-1"
                >
                  <span className="px-2 py-0.5 rounded-full bg-slate-900/75 text-emerald-200 border border-emerald-400/35 text-[9.5px] font-extrabold backdrop-blur-md select-none">
                    سبورة لا نهائية · صفحة {activePage.pageNumber}
                  </span>
                  <button
                    type="button"
                    data-testid="pdf-split-board-reset"
                    title="إعادة تمركز السبورة الجانبية"
                    onClick={handleResetSplitWhiteboardView}
                    className="w-6 h-6 rounded-full bg-slate-900/75 hover:bg-emerald-600/80 text-white border border-white/20 flex items-center justify-center cursor-pointer backdrop-blur-md"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="تغيير لون ونمط خلفية السبورة"
                    onClick={() => {
                      setOpenPopover("none");
                      setPdfMarginPopoverOpen((v) => !v);
                    }}
                    className="w-6 h-6 rounded-full bg-slate-900/75 hover:bg-slate-800 border border-white/25 flex items-center justify-center cursor-pointer backdrop-blur-md"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/75"
                      style={{ backgroundColor: activePdfMarginConfig.color }}
                    />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Layer 1: PDF Page Rendering Layer (PDF Only or Infinite Surround) OR Seamless Infinite 360° Paper Pattern */}
              {activePage &&
                (activePageIsPdf ? (
                  <PdfPageRenderLayer
                    page={activePage}
                    panX={pan.x}
                    panY={pan.y}
                    zoom={zoom}
                    adjacentSourcePages={adjacentPdfSourcePages}
                    marginConfig={activePdfMarginConfig}
                    workspaceMode={activePdfWorkspaceMode}
                    onPageDimensionsDetected={handlePageDimensionsDetected}
                    onOpenPdfImport={handleOpenPdfImport}
                  />
                ) : (
                  <PaperBackgroundLayer
                    templateId={activePage.templateId}
                    backgroundColor={effectivePaperBg}
                    spacingMm={activePage.paperSpacingMm}
                    lineOpacity={activePage.paperLineOpacity}
                    patternTransform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}
                  />
                ))}

              {/* Active Text Tool Hint Chip */}
              {activeTool === "text" && (
                <div
                  data-testid="text-tool-hint"
                  className="fixed top-[102px] left-1/2 -translate-x-1/2 z-[41] px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/50 text-violet-700 dark:text-violet-200 text-[10.5px] font-bold flex items-center gap-1.5 shadow-sm backdrop-blur-md pointer-events-none"
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>{t.editor.canvas.textToolHint}</span>
                </div>
              )}

              {/* Bookmark Label Inline Popover */}
              {bookmarkEditorOpen && activePage?.isBookmarked && (
                <div
                  data-testid="bookmark-editor-popover"
                  className="zorvia-glass rounded-2xl px-3 py-2 flex items-center gap-2 border border-amber-400/45 shadow-lg max-w-md w-full shrink-0 fixed top-[104px] left-1/2 -translate-x-1/2 z-[42]"
                >
                  <Bookmark className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={bookmarkDraft}
                    onChange={(e) => setBookmarkDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveBookmarkLabel();
                      if (e.key === "Escape") setBookmarkEditorOpen(false);
                    }}
                    placeholder={t.editor.bookmarkLabelPrompt}
                    className="flex-1 bg-transparent outline-none text-xs font-medium text-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveBookmarkLabel}
                    className="w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookmarkEditorOpen(false)}
                    className="w-7 h-7 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Active Page Bookmark Ribbon */}
              {activePage?.isBookmarked && (
                <button
                  type="button"
                  onClick={() => {
                    setBookmarkDraft(
                      activePage.bookmarkLabel ??
                        `${t.editor.pageLabel} ${activePage.pageNumber}`
                    );
                    setBookmarkEditorOpen(true);
                  }}
                  title={activePage.bookmarkLabel || t.editor.bookmarked}
                  className="absolute top-0 end-6 z-30 px-2.5 pt-2 pb-3 rounded-b-xl bg-amber-500 text-white shadow-lg flex items-center gap-1 text-[10px] font-bold cursor-pointer"
                >
                  <Bookmark className="w-3 h-3 fill-white" />
                  {activePage.bookmarkLabel && (
                    <span className="max-w-[120px] truncate">
                      {activePage.bookmarkLabel}
                    </span>
                  )}
                </button>
              )}

              {/* Full-Viewport Tap-to-Place Text Overlay when Text Tool (T) is active */}
              {activePage && activeTool === "text" && !spacePressed && (
                <div
                  data-testid="text-placement-overlay"
                  onClick={(e) => {
                    const target = e.target as HTMLElement | null;
                    if (target?.closest('[data-canvas-textbox="true"]')) return;
                    handlePlaceTextBox(e.clientX, e.clientY);
                  }}
                  className="absolute inset-0 z-[19] cursor-text pointer-events-auto"
                />
              )}

              {/* Layer 3: Selection & Interaction Layer (Stamps, Text Boxes & Legacy Text) */}
              {activePage && (() => {
                const fallbackDims = getPageDimensions(
                  (activePage.orientation ?? notebook.orientation ?? "landscape") === "portrait"
                    ? "portrait"
                    : "landscape"
                );
                const pgDims = {
                  width: activePage.width || fallbackDims.width,
                  height: activePage.height || fallbackDims.height,
                };
                const pgNoteDraft = noteDrafts[activePage.id] ?? activePage.textContent ?? "";
                const textBoxes = activePage.textBoxes ?? [];
                const showLegacyNote = pgNoteDraft.length > 0;

                return (
                  <div
                    aria-hidden={
                      !showLegacyNote &&
                      textBoxes.length === 0 &&
                      (activePage.stamps ?? []).length === 0
                    }
                    className="absolute top-0 left-0 origin-top-left pointer-events-none z-[20]"
                    style={{
                      width: `${pgDims.width}px`,
                      height: `${pgDims.height}px`,
                      transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    }}
                  >
                    {(activePage.stamps ?? []).map((stamp) => (
                      <div
                        key={stamp.id}
                        className="pointer-events-auto"
                        style={{ touchAction: "none" }}
                      >
                        <PageStampItem
                          stamp={stamp}
                          logicalWidth={pgDims.width}
                          logicalHeight={pgDims.height}
                          isDarkPaper={darkPaper}
                          onMove={(id, x, y) => handleMoveStamp(activePage.id, id, x, y)}
                          onResize={(id, w, h) => handleResizeStamp(activePage.id, id, w, h)}
                          onDelete={(id) => handleDeleteStamp(activePage.id, id)}
                        />
                      </div>
                    ))}

                    {/* Interactive Geometric Shapes (100% Free, draggable/resizable/rotatable/erasable) */}
                    {(activePage.shapes ?? []).map((shape) => (
                      <PageShapeItem
                        key={shape.id}
                        shape={shape}
                        zoom={zoom}
                        interactive={activeTool === "select" && !laserActive && !straightLineMode}
                        isSelected={selectedShapeId === shape.id}
                        eraserActive={activeTool === "eraser" && !laserActive && !straightLineMode}
                        locale={locale}
                        onSelect={(id) => setSelectedShapeId(id)}
                        onUpdate={(id, patch) => handleUpdateShape(activePage.id, id, patch)}
                        onDuplicate={(id) => handleDuplicateShape(activePage.id, id)}
                        onDelete={(id) => handleDeleteShape(activePage.id, id)}
                      />
                    ))}

                    {/* Interactive Editable Draggable World-Space Text Boxes */}
                    {textBoxes.map((box) => (
                      <CanvasTextBoxItem
                        key={box.id}
                        box={box}
                        isSelected={selectedTextBoxId === box.id}
                        isDarkPaper={darkPaper}
                        zoom={zoom}
                        onSelect={(id) => setSelectedTextBoxId(id)}
                        onChange={(id, patch) =>
                          handleUpdateTextBox(activePage.id, id, patch)
                        }
                        onDelete={(id) => handleDeleteTextBox(activePage.id, id)}
                      />
                    ))}

                    {showLegacyNote && (
                      <div
                        className={`absolute inset-0 flex flex-col p-6 sm:p-10 ${
                          activeTool === "text" && !spacePressed
                            ? "pointer-events-auto"
                            : "pointer-events-none"
                        }`}
                      >
                        <textarea
                          value={pgNoteDraft}
                          onChange={(e) => handleNoteChange(activePage.id, e.target.value)}
                          placeholder=""
                          readOnly={activeTool !== "text"}
                          className={`flex-1 w-full bg-transparent border-none outline-none resize-none text-sm sm:text-base leading-relaxed font-medium ${
                            darkPaper ? "text-slate-100" : "text-slate-800"
                          }`}
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* True Vector World-Space Infinite Canvas Drawing Engine (Single Shared Ink Engine for Notes & PDF) */}
              {activePage && (
                <>
                <CanvasDrawingLayer
                  pageId={activePage.id}
                  notebookId={notebook.id}
                  logicalWidth={
                    activePageIsPdf ? activePage.width : viewportSize.width
                  }
                  logicalHeight={
                    activePageIsPdf ? activePage.height : viewportSize.height
                  }
                  unbounded={!activePageIsPdf || activePdfWorkspaceMode === "surround"}
                  resolveStrokeCoordSpace={
                    activePageIsPdf
                      ? activePdfWorkspaceMode === "surround"
                        ? resolveSurroundCoordSpace
                        : resolvePageOnlyCoordSpace
                      : undefined
                  }
                  workspacePageNumber={activePageIsPdf ? activePage.pageNumber : undefined}
                  panX={pan.x}
                  panY={pan.y}
                  zoom={zoom}
                  isDarkPaper={darkPaper}
                  strokes={
                    activePageIsPdf && activePdfWorkspaceMode === "pdf-only"
                      ? activePageSpaceStrokes
                      : activePageStrokes
                  }
                  activeTool={activeTool}
                  activeBrush={activeBrush}
                  activeColor={activeDrawColor}
                  brushWidthMm={activeWidthMm}
                  brushOpacity={activeOpacity}
                  brushStabilization={activeStabilization}
                  brushPressureCurve={activePressureCurve}
                  brushPressureSensitivity={activePressureSensitivity}
                  brushNibAngleDeg={activeNibAngleDeg}
                  brushGrainStrength={activeGrainStrength}
                  brushGlowBlur={activeGlowBlur}
                  eraserMode={eraserMode}
                  eraserSizeMm={eraserSizeMm}
                  handEraseMode={handEraseMode}
                  handEraseThresholdPx={handEraseThresholdPx}
                  canvasLocked={canvasLocked}
                  spacePressed={spacePressed}
                  palmLabel={t.editor.canvas.palmEraseActive}
                  handLabel={t.editor.canvas.handEraseActive}
                  onStrokeStart={dismissAllPopovers}
                  onEraseActiveChange={handleEraseActiveChange}
                  onFocusPage={handleFocusPage}
                  onStrokeComplete={handleStrokeComplete}
                  onStrokesMutated={
                    activePageIsPdf && activePdfWorkspaceMode === "pdf-only"
                      ? handlePageSpaceStrokesMutated
                      : handleStrokesMutated
                  }
                  onPinchTransform={handlePinchTransform}
                />
                <StraightLineDrawingOverlay
                  active={straightLineMode && !laserActive && activeTool !== "eraser" && activeTool !== "text" && activeTool !== "select"}
                  pageId={activePage.id}
                  notebookId={notebook.id}
                  panX={pan.x}
                  panY={pan.y}
                  zoom={zoom}
                  activeBrush={activeBrush}
                  activeColor={activeDrawColor}
                  brushWidthMm={activeWidthMm}
                  brushOpacity={activeOpacity}
                  brushStabilization={activeStabilization}
                  brushPressureCurve={activePressureCurve}
                  brushPressureSensitivity={activePressureSensitivity}
                  brushNibAngleDeg={activeNibAngleDeg}
                  brushGrainStrength={activeGrainStrength}
                  brushGlowBlur={activeGlowBlur}
                  angleSnap={straightLineAngleSnap}
                  canvasLocked={canvasLocked}
                  spacePressed={spacePressed}
                  resolveStrokeCoordSpace={
                    activePageIsPdf
                      ? activePdfWorkspaceMode === "surround"
                        ? resolveSurroundCoordSpace
                        : resolvePageOnlyCoordSpace
                      : undefined
                  }
                  workspacePageNumber={activePageIsPdf ? activePage.pageNumber : undefined}
                  onStrokeStart={dismissAllPopovers}
                  onStrokeComplete={handleOverlayStrokeComplete}
                />
                </>
              )}
              {straightLineMode && !laserActive && (
                <div
                  data-testid="straight-line-mode-pill"
                  className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[46] flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 text-white border border-violet-400/50 shadow-2xl backdrop-blur-md text-xs"
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: activeDrawColor }} />
                  <span className="font-bold whitespace-nowrap">
                    {locale === "ar" ? "وضع الخط الطولي المستقيم" : "Straight Line Mode"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStraightLineAngleSnap((v) => !v)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      straightLineAngleSnap
                        ? "bg-violet-600 border-violet-400 text-white"
                        : "bg-white/10 border-white/20 text-white/80 hover:bg-white/20"
                    }`}
                  >
                    {locale === "ar" ? "انجذاب 45°" : "Snap 45°"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStraightLineMode(false)}
                    aria-label={locale === "ar" ? "إنهاء" : "Exit"}
                    className="p-0.5 rounded-full hover:bg-white/15 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Optional Draggable Edge-Snapping Floating Pen Radial Widget */}
      <FloatingPenWidget
        enabled={floatingPenEnabled}
        position={floatingPenPos}
        activeTool={activeTool}
        activeBrush={activeBrush}
        activeColor={activeDrawColor}
        activeWidthMm={activeWidthMm}
        handEraseMode={handEraseMode}
        handEraseThresholdPx={handEraseThresholdPx}
        eraserMode={eraserMode}
        eraserSizeMm={eraserSizeMm}
        hasStrokes={activePageStrokes.length > 0}
        recentColors={recentColors}
        userPlan={userPlan}
        canUndo={canUndo}
        onMove={setFloatingPenPos}
        onSelectBrush={handleSelectBrushFromCatalog}
        onSelectColor={(hex) => {
          setActiveColor(
            hex,
            activeTool === "highlighter" ? "highlighter" : "pen"
          );
          if (activeTool === "eraser" || activeTool === "text") {
            setActiveTool("pen");
          }
        }}
        onSelectWidthMm={(w) =>
          setBrushOverride(
            activeBrush.id,
            { widthMm: w },
            {
              widthMm: activeBrush.defaultWidthMm,
              opacity: activeBrush.defaultOpacity,
              stabilization: activeBrush.defaultStabilization,
            }
          )
        }
        onSelectEraser={() => setActiveTool("eraser")}
        onEraserModeChange={setEraserMode}
        onEraserSizeChange={setEraserSizeMm}
        onToggleHandErase={handleToggleHandErase}
        onHandEraseThresholdChange={setHandEraseThresholdPx}
        onClearPage={handleClearPageInk}
        onUndo={handleUndo}
        onOpenFullPenPicker={() => {
          setActiveTool("pen");
          setColorTarget("pen");
          setOpenPopover("pen");
        }}
        onOpenFullColorPicker={() => setOpenPopover("color")}
        onDisable={() => setFloatingPenEnabled(false)}
      />

      {/* Toggleable Draggable Edge-Snapping Floating Multi-Model Calculator Suite */}
      
              
              
              
              
              
              <ProToolsSuite
                locale={locale}
                isVip={true}
                onActivateTextTool={() => setActiveTool("text")}
                externalLaserActive={laserActive}
                onExternalLaserChange={setLaserActive}
              />
      <FloatingCalculatorWidget
        enabled={floatingCalcEnabled}
        position={floatingCalcPos}
        userPlan={userPlan}
        isDarkTheme={theme === "dark"}
        calcAdUnlockUntil={calcAdUnlockUntil}
        onMoveButton={setFloatingCalcPos}
        onInsertStamp={handleInsertCalcStamp}
        onGrantAdUnlock={() => {
          grantCalcAdUnlock();
          showToast(t.editor.calculator.adUnlockedToast);
        }}
        adsEnabled={ownerCloudConfig.adsEnabled}
        onOpenUpgrade={() => setUpgradePlansOpen(true)}
        onDisable={() => setFloatingCalcEnabled(false)}
      />

      {/* Samsung-Notes-Style PDF Page Thumbnails Grid Drawer */}
      <PdfThumbnailsGridDrawer
        open={pdfThumbnailsOpen && activePageIsPdf}
        pages={pages}
        activePageId={activePage?.id}
        activePdfDocId={activePage?.pdfDocId}
        strokesByPage={strokesByPage}
        optimisticStrokes={optimisticStrokes}
        notebookTitle={notebook.title}
        isRTL={isRTL}
        onJumpToPage={(pageId) => {
          setSelectedTextBoxId(null);
          handleJumpToPage(pageId);
        }}
        onClose={() => setPdfThumbnailsOpen(false)}
      />

      {/* Quick Hand-Erase Sensitivity Threshold Popover */}
      <HandErasePopover
        open={handErasePopoverOpen}
        handEraseMode={handEraseMode}
        handEraseThresholdPx={handEraseThresholdPx}
        onToggleHandErase={handleToggleHandErase}
        onThresholdChange={setHandEraseThresholdPx}
        onClose={() => setHandErasePopoverOpen(false)}
      />

      {/* Full Page Grid Overview Modal */}
      {overviewOpen && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setOverviewOpen(false)}
          />
          <div className="relative z-10 w-full max-w-5xl max-h-[88vh] zorvia-glass rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
                  {t.editor.gridOverview} · {notebook.title}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {pages.length}{" "}
                  {pages.length === 1
                    ? t.workspace.pageSingle
                    : t.workspace.pagesCount}{" "}
                  · {t.editor.dragHint}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOverviewOpen(false);
                    setTemplateModal({ open: true, mode: "add" });
                  }}
                  className="zorvia-btn-primary h-9 px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.editor.addPage}</span>
                  </button>
                  <button type="button" onClick={() => openInsertSidePagePicker("after")} title="إضافة صفحة شرح جانبية ملوّنة يميناً" className="px-2 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-600/20 text-emerald-400 border border-emerald-500/35 hover:bg-emerald-600/30 whitespace-nowrap cursor-pointer">+ جانبية يميناً</button>
                  <button type="button" onClick={() => openInsertSidePagePicker("before")} title="إضافة صفحة شرح جانبية ملوّنة يساراً" className="px-2 py-1.5 rounded-xl text-[11px] font-bold bg-sky-600/20 text-sky-400 border border-sky-500/35 hover:bg-sky-600/30 whitespace-nowrap cursor-pointer">+ جانبية يساراً</button>
                <button
                  type="button"
                  onClick={() => setOverviewOpen(false)}
                  aria-label={t.common.close}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {pages.map((pg) => renderThumbnailCard(pg, true))}
            </div>
          </div>
        </div>
      )}

      {/* Paper Settings Popover (Edge-to-Edge Toggle, Color Tint, Spacing, Opacity, Orientation, Current/All Pages) */}
      <TestYourselfModal
        open={quizModalOpen}
        onClose={() => setQuizModalOpen(false)}
        onOpenPlans={() => setUpgradePlansOpen(true)}
        context={{
          notebookTitle: notebook.title,
          subjectTag: notebook.subjectTag,
          pageNumber: activePage?.pageNumber,
        }}
      />
        <ZorviaAiSuiteModal open={aiModalOpen} onClose={() => setAiModalOpen(false)} notebookTitle={notebook?.title} />
        <PdfStudioModal open={pdfModalOpen} onClose={() => setPdfModalOpen(false)} notebookId={notebook.id} notebookTitle={notebook?.title} />
        <SmartDocumentScannerModal open={scanModalOpen} onClose={() => setScanModalOpen(false)} />
        <AudioLectureRecorderModal open={audioModalOpen} onClose={() => setAudioModalOpen(false)} />
        <BarcodeQrScannerModal open={qrModalOpen} onClose={() => setQrModalOpen(false)} onInsertText={(txt) => { navigator.clipboard?.writeText(txt); showToast("تم نسخ محتوى QR/الباركود وجاهز للصق في الورقة"); }} />
      <FloatingPaperSettingsWidget
        enabled={floatingPaperSettingsEnabled}
        menuOpen={paperSettingsOpen}
        onMenuOpenChange={setPaperSettingsOpen}
        onDisable={() => {
          setPaperSettingsOpen(false);
          setFloatingPaperSettingsEnabled(false);
          try {
            window.localStorage.setItem("zorvia_floating_paper_settings_enabled_v1", "false");
          } catch {
            // ignore storage errors
          }
        }}
        pageCount={pages.length}
        templateId={activePage?.templateId ?? notebook.templateId}
        backgroundColor={effectivePaperBg ?? notebook.paperColor ?? "#FFFFFF"}
        spacingMm={
          activePage?.paperSpacingMm ??
          notebook.paperSpacingMm ??
          getTemplateById(activePage?.templateId ?? notebook.templateId)
            .defaultSpacingMm ??
          8
        }
        lineOpacity={
          activePage?.paperLineOpacity ?? notebook.paperLineOpacity ?? 1
        }
        orientation={
          activePage?.orientation ?? notebook.orientation ?? "landscape"
        }
        paperEdgeToEdge={paperEdgeToEdge}
        onToggleEdgeToEdge={handleToggleEdgeToEdge}
        onLiveColorChange={handleLivePaperColorChange}
        onNotify={showToast}
        onOpenTemplateGallery={() =>
          setTemplateModal({ open: true, mode: "edit" })
        }
        onApply={async (patch, scope) => {
          if (paperColorSaveTimerRef.current) {
            clearTimeout(paperColorSaveTimerRef.current);
            paperColorSaveTimerRef.current = null;
          }
          setLivePaperColor(null);
          if (scope === "all") {
            await applyPaperSettingsToAllPages(notebook.id, patch);
            showToast(t.editor.paper.appliedAllToast);
          } else if (activePage) {
            await updatePage(activePage.id, patch);
            showToast(t.editor.paper.appliedCurrentToast);
          }
        }}
      />

      {/* Add / Edit Page Template Modal (105 Procedural Templates: 42 Free + 63 VIP) */}
      <PageTemplateModal
        open={templateModal.open}
        mode={templateModal.mode}
        initialTemplateId={activePage?.templateId ?? notebook.templateId}
        initialColor={
          activePage?.backgroundColor ?? notebook.paperColor ?? "#FFFFFF"
        }
        initialOrientation={
          activePage?.orientation ?? notebook.orientation ?? "landscape"
        }
        initialSpacingMm={
          activePage?.paperSpacingMm ?? notebook.paperSpacingMm ?? 8
        }
        initialLineOpacity={
          activePage?.paperLineOpacity ?? notebook.paperLineOpacity ?? 1
        }
        userPlan={userPlan}
        pageCount={pages.length}
        onLockedTemplateClick={(tpl) => {
          showToast(
            `${locale === "ar" ? tpl.nameAr : tpl.nameEn} — ${t.editor.paper.vipLockedToast}`
          );
          setTemplateModal((s) => ({ ...s, open: false }));
          setUpgradePlansOpen(true);
        }}
        onClose={() => setTemplateModal((s) => ({ ...s, open: false }))}
        onSubmit={async (payload, scope) => {
          if (templateModal.mode === "add") {
            const created = await createPage({
              notebookId: notebook.id,
              templateId: payload.templateId,
              backgroundColor: payload.backgroundColor,
              paperSpacingMm: payload.paperSpacingMm,
              paperLineOpacity: payload.paperLineOpacity,
              orientation: payload.orientation,
              insertAfterPageNumber: activePage?.pageNumber,
            });
            setTimeout(() => handleJumpToPage(created.id), 60);
            showToast(t.editor.pageAdded);
          } else if (scope === "all") {
            await applyPaperSettingsToAllPages(notebook.id, payload);
            showToast(t.editor.paper.appliedAllToast);
          } else if (activePage) {
            await updatePage(activePage.id, payload);
            showToast(t.editor.templateApplied);
          }
        }}
      />

      {/* Side-Page Background Color & Pattern Picker (Insert before/after ANY page OR Edit color anytime) */}
      <SidePageColorPickerModal
        open={sidePagePicker.open}
        mode={sidePagePicker.mode}
        side={sidePagePicker.side}
        referencePageNumber={sidePagePicker.targetPageNumber}
        initialColor={sidePagePicker.initialColor}
        initialTemplateId={sidePagePicker.initialTemplateId}
        onLivePreviewColor={
          sidePagePicker.mode === "edit" &&
          sidePagePicker.targetPageId === activePage?.id
            ? handleLivePaperColorChange
            : undefined
        }
        onConfirm={handleConfirmSidePagePicker}
        onClose={() => {
          setSidePagePicker((prev) => ({ ...prev, open: false }));
          setLivePaperColor(null);
        }}
      />

      {/* Annotated PDF Export Progress Banner */}
      {exportState.active && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[75] w-[min(92vw,360px)] zorvia-glass rounded-2xl p-3 border border-sky-400/50 shadow-2xl space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--text-primary)]">
            <span className="flex items-center gap-2 truncate">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
              <span className="truncate">{exportState.label}</span>
            </span>
            <span className="font-mono text-sky-400 shrink-0">{exportState.pct}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-150"
              style={{ width: `${exportState.pct}%` }}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                exportCancelledRef.current = true;
              }}
              className="text-[10px] font-bold text-rose-400 hover:underline cursor-pointer"
            >
              إلغاء التصدير
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {statusToast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] zorvia-glass px-4 py-2 rounded-full text-xs font-semibold text-[var(--text-primary)] border border-violet-400/50 shadow-xl whitespace-nowrap"
        >
          {statusToast}
        </div>
      )}

      <SubscriptionPlansModal
        open={upgradePlansOpen}
        onClose={() => setUpgradePlansOpen(false)}
        userEmail={userProfile?.email ?? ""}
      />
    </div>
  );
}

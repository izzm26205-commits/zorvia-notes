import type { CSSProperties } from "react";
import {
  getScopedStorageKey,
  type NotebookRecord,
  type PageRecord,
  type PdfMarginPatternType,
  type PdfWorkspaceMode,
  type StrokeCoordSpace,
  type StrokeRecord,
} from "@/lib/db/zorviaDb";
import { isDarkPaperColor } from "@/lib/templates/paperTemplates";

export type { PdfWorkspaceMode, StrokeCoordSpace };
export type PdfMarginPattern = PdfMarginPatternType;

export interface PdfMarginConfig {
  enabled: boolean;
  color: string;
  pattern: PdfMarginPattern;
  sideWidth: number;
  bottomHeight: number;
}

export interface PdfMarginPreset {
  id: string;
  labelAr: string;
  color: string;
  pattern: PdfMarginPattern;
  swatchBorder?: string;
}

export interface PdfWorkspaceModeOption {
  id: PdfWorkspaceMode;
  labelAr: string;
  shortLabelAr: string;
  descAr: string;
}

export const PDF_WORKSPACE_MODES: PdfWorkspaceModeOption[] = [
  {
    id: "pdf-only",
    labelAr: "PDF فقط",
    shortLabelAr: "PDF فقط",
    descAr: "عرض صفحة الـ PDF والكتابة عليها مباشرة",
  },
  {
    id: "surround",
    labelAr: "PDF + السبورة المحيطة",
    shortLabelAr: "PDF + محيطة",
    descAr: "مساحة كتابة لا نهائية حول الصفحة من جميع الجهات",
  },
  {
    id: "split",
    labelAr: "صفحة جانبية",
    shortLabelAr: "صفحة جانبية",
    descAr: "الـ PDF في نصف الشاشة والسبورة اللانهائية في النصف الآخر",
  },
];

export const DEFAULT_PDF_MARGIN_SIDE_WIDTH = 420;
export const DEFAULT_PDF_MARGIN_BOTTOM_HEIGHT = 460;
export const DEFAULT_PDF_MARGIN_COLOR = "#FDF6E3";
export const DEFAULT_PDF_MARGIN_PATTERN: PdfMarginPattern = "blank";

/** Gap separating the PDF page right edge from the default split-mode whiteboard origin */
export const SPLIT_WORKSPACE_GAP_PX = 120;

/** Minimum breathing padding around strokes when dynamically expanding exported PDF bounds */
export const EXPORT_INK_PADDING_PX = 64;

export const PDF_MARGIN_PREFS_STORAGE_KEY = "zorvia_pdf_margin_prefs_v1";

/**
 * Curated expanded-margin / infinite-surround presets matching Samsung Notes style:
 * White, Cream, Light Gray, Dark/Night, Lined, Grid, and Dots.
 */
export const PDF_MARGIN_PRESETS: PdfMarginPreset[] = [
  { id: "white", labelAr: "أبيض", color: "#FFFFFF", pattern: "blank" },
  { id: "cream", labelAr: "كريمي", color: "#FDF6E3", pattern: "blank" },
  { id: "light-gray", labelAr: "رمادي فاتح", color: "#F1F5F9", pattern: "blank" },
  { id: "dark-night", labelAr: "داكن/ليلي", color: "#0F172A", pattern: "blank" },
  { id: "lined", labelAr: "مسطر", color: "#FFFFFF", pattern: "lined" },
  { id: "grid", labelAr: "مربعات", color: "#FFFFFF", pattern: "grid" },
  { id: "dots", labelAr: "منقط", color: "#FDF6E3", pattern: "dots" },
];

export const PDF_MARGIN_COLORS: Array<{ id: string; hex: string; labelAr: string }> = [
  { id: "white", hex: "#FFFFFF", labelAr: "أبيض" },
  { id: "cream", hex: "#FDF6E3", labelAr: "كريمي" },
  { id: "light-gray", hex: "#F1F5F9", labelAr: "رمادي فاتح" },
  { id: "dark-night", hex: "#0F172A", labelAr: "داكن/ليلي" },
];

export const PDF_MARGIN_PATTERNS: Array<{ id: PdfMarginPattern; labelAr: string }> = [
  { id: "blank", labelAr: "سادة" },
  { id: "lined", labelAr: "مسطر" },
  { id: "grid", labelAr: "مربعات" },
  { id: "dots", labelAr: "منقط" },
];

function isValidHex(hex: unknown): hex is string {
  return typeof hex === "string" && /^#[0-9a-fA-F]{6}$/.test(hex);
}

function isValidPattern(pattern: unknown): pattern is PdfMarginPattern {
  return (
    pattern === "blank" ||
    pattern === "lined" ||
    pattern === "grid" ||
    pattern === "dots"
  );
}

export function isValidPdfWorkspaceMode(mode: unknown): mode is PdfWorkspaceMode {
  return mode === "pdf-only" || mode === "surround" || mode === "split";
}

export function resolvePdfWorkspaceMode(
  page?: PageRecord | null,
  notebook?: NotebookRecord | null
): PdfWorkspaceMode {
  if (page && isValidPdfWorkspaceMode(page.pdfWorkspaceMode)) {
    return page.pdfWorkspaceMode;
  }
  if (notebook && isValidPdfWorkspaceMode(notebook.lastPdfWorkspaceMode)) {
    return notebook.lastPdfWorkspaceMode;
  }
  if (page?.pdfMarginEnabled) {
    return "surround";
  }
  return "pdf-only";
}

export function readDefaultPdfMarginPrefs(): Omit<PdfMarginConfig, "enabled"> {
  if (typeof window === "undefined") {
    return {
      color: DEFAULT_PDF_MARGIN_COLOR,
      pattern: DEFAULT_PDF_MARGIN_PATTERN,
      sideWidth: DEFAULT_PDF_MARGIN_SIDE_WIDTH,
      bottomHeight: DEFAULT_PDF_MARGIN_BOTTOM_HEIGHT,
    };
  }
  try {
    const raw = window.localStorage.getItem(getScopedStorageKey(PDF_MARGIN_PREFS_STORAGE_KEY));
    if (!raw) {
      return {
        color: DEFAULT_PDF_MARGIN_COLOR,
        pattern: DEFAULT_PDF_MARGIN_PATTERN,
        sideWidth: DEFAULT_PDF_MARGIN_SIDE_WIDTH,
        bottomHeight: DEFAULT_PDF_MARGIN_BOTTOM_HEIGHT,
      };
    }
    const parsed = JSON.parse(raw) as Partial<Omit<PdfMarginConfig, "enabled">>;
    return {
      color: isValidHex(parsed.color)
        ? parsed.color.toUpperCase()
        : DEFAULT_PDF_MARGIN_COLOR,
      pattern: isValidPattern(parsed.pattern)
        ? parsed.pattern
        : DEFAULT_PDF_MARGIN_PATTERN,
      sideWidth:
        typeof parsed.sideWidth === "number" && parsed.sideWidth >= 180 && parsed.sideWidth <= 900
          ? Math.round(parsed.sideWidth)
          : DEFAULT_PDF_MARGIN_SIDE_WIDTH,
      bottomHeight:
        typeof parsed.bottomHeight === "number" &&
        parsed.bottomHeight >= 180 &&
        parsed.bottomHeight <= 1000
          ? Math.round(parsed.bottomHeight)
          : DEFAULT_PDF_MARGIN_BOTTOM_HEIGHT,
    };
  } catch {
    return {
      color: DEFAULT_PDF_MARGIN_COLOR,
      pattern: DEFAULT_PDF_MARGIN_PATTERN,
      sideWidth: DEFAULT_PDF_MARGIN_SIDE_WIDTH,
      bottomHeight: DEFAULT_PDF_MARGIN_BOTTOM_HEIGHT,
    };
  }
}

export function saveDefaultPdfMarginPrefs(
  patch: Partial<Omit<PdfMarginConfig, "enabled">>
): void {
  if (typeof window === "undefined") return;
  try {
    const cur = readDefaultPdfMarginPrefs();
    window.localStorage.setItem(
      getScopedStorageKey(PDF_MARGIN_PREFS_STORAGE_KEY),
      JSON.stringify({ ...cur, ...patch })
    );
  } catch {
    // ignore storage errors
  }
}

export function resolvePdfMarginConfig(page: PageRecord): PdfMarginConfig {
  return {
    enabled: Boolean(page.pdfMarginEnabled),
    color: isValidHex(page.pdfMarginColor)
      ? page.pdfMarginColor.toUpperCase()
      : DEFAULT_PDF_MARGIN_COLOR,
    pattern: isValidPattern(page.pdfMarginPattern)
      ? page.pdfMarginPattern
      : DEFAULT_PDF_MARGIN_PATTERN,
    sideWidth:
      typeof page.pdfMarginSideWidth === "number" && page.pdfMarginSideWidth >= 120
        ? Math.round(page.pdfMarginSideWidth)
        : DEFAULT_PDF_MARGIN_SIDE_WIDTH,
    bottomHeight:
      typeof page.pdfMarginBottomHeight === "number" && page.pdfMarginBottomHeight >= 120
        ? Math.round(page.pdfMarginBottomHeight)
        : DEFAULT_PDF_MARGIN_BOTTOM_HEIGHT,
  };
}

// =====================================================================
// Coordinate Separation Helpers (Page-Relative vs Infinite Workspace)
// =====================================================================

/** Returns true if a world-space point falls inside the PDF page rect [0, pageW] x [0, pageH]. */
export function isPointOnPdfPage(
  x: number,
  y: number,
  pageWidth: number,
  pageHeight: number,
  tolerance = 2
): boolean {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= -tolerance &&
    y >= -tolerance &&
    x <= pageWidth + tolerance &&
    y <= pageHeight + tolerance
  );
}

/**
 * Resolves the canonical coordinate space of a stroke:
 * - Explicit `stroke.coordSpace` always wins ("page" vs "workspace").
 * - Legacy strokes (saved before Phase 2) with any point outside the PDF page rect
 *   are classified as "workspace" so Phase 1 expanded-margin ink is preserved intact.
 */
export function classifyStrokeCoordSpace(
  stroke: StrokeRecord,
  pageWidth: number,
  pageHeight: number
): StrokeCoordSpace {
  if (stroke.coordSpace === "workspace") return "workspace";
  if (stroke.coordSpace === "page") return "page";
  for (let i = 0; i < stroke.points.length; i++) {
    const pt = stroke.points[i];
    if (!isPointOnPdfPage(pt.x, pt.y, pageWidth, pageHeight)) {
      return "workspace";
    }
  }
  return "page";
}

export function partitionPageStrokes(
  strokes: StrokeRecord[],
  pageWidth: number,
  pageHeight: number
): { pageStrokes: StrokeRecord[]; workspaceStrokes: StrokeRecord[] } {
  const pageStrokes: StrokeRecord[] = [];
  const workspaceStrokes: StrokeRecord[] = [];
  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    if (classifyStrokeCoordSpace(s, pageWidth, pageHeight) === "workspace") {
      workspaceStrokes.push(s);
    } else {
      pageStrokes.push(s);
    }
  }
  return { pageStrokes, workspaceStrokes };
}

/**
 * Canonical X origin for the Split Side-by-Side infinite whiteboard pane.
 * Keeping the whiteboard to the right of the PDF sheet guarantees that switching
 * between Split and Surround modes shows every whiteboard note cleanly beside the PDF
 * with zero overlap and zero coordinate conversion loss.
 */
export function computeWorkspaceSplitOrigin(pageWidth: number): { x: number; y: number } {
  return {
    x: Math.max(0, Math.round(pageWidth)) + SPLIT_WORKSPACE_GAP_PX,
    y: 0,
  };
}

export interface UnifiedExportBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  pdfOffsetX: number;
  pdfOffsetY: number;
  expanded: boolean;
}

/**
 * Computes the exact world-space bounding box needed to export a PDF page together with:
 * - all strokes written directly on the PDF page ("page" space)
 * - all strokes written on the infinite surround canvas (left/right/top/bottom, incl. negative coords!)
 * - all strokes written on the Split Side-by-Side whiteboard pane
 */
export function computeUnifiedExportBounds(
  page: PageRecord,
  allStrokes: StrokeRecord[],
  marginConfig: PdfMarginConfig | null,
  workspaceMode: PdfWorkspaceMode
): UnifiedExportBounds {
  const pw = Math.max(1, page.width);
  const ph = Math.max(1, page.height);

  let minX = 0;
  let minY = 0;
  let maxX = pw;
  let maxY = ph;

  let hasOutOfPageInk = false;
  for (let i = 0; i < allStrokes.length; i++) {
    const s = allStrokes[i];
    const pad = Math.max(12, s.width * 1.5 + (s.glowBlur ?? 0) * 1.6 + EXPORT_INK_PADDING_PX);
    for (let j = 0; j < s.points.length; j++) {
      const pt = s.points[j];
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      if (!isPointOnPdfPage(pt.x, pt.y, pw, ph)) {
        hasOutOfPageInk = true;
        if (pt.x - pad < minX) minX = pt.x - pad;
        if (pt.y - pad < minY) minY = pt.y - pad;
        if (pt.x + pad > maxX) maxX = pt.x + pad;
        if (pt.y + pad > maxY) maxY = pt.y + pad;
      }
    }
  }

  // Also include text boxes or stamps placed outside the PDF page frame
  for (const box of page.textBoxes ?? []) {
    const bw = Math.max(80, box.width || 240);
    const bh = Math.max(40, (box.fontSize || 20) * 3);
    if (
      box.x < -2 ||
      box.y < -2 ||
      box.x + bw > pw + 2 ||
      box.y + bh > ph + 2
    ) {
      hasOutOfPageInk = true;
      minX = Math.min(minX, box.x - 24);
      minY = Math.min(minY, box.y - 24);
      maxX = Math.max(maxX, box.x + bw + 24);
      maxY = Math.max(maxY, box.y + bh + 24);
    }
  }

  const expandedMarginRequested =
    Boolean(marginConfig?.enabled) && workspaceMode !== "pdf-only";

  if (expandedMarginRequested && marginConfig) {
    // Only enforce default margin wings if user explicitly enabled surround margin;
    // still expand beyond them seamlessly if infinite strokes go further!
    minX = Math.min(minX, -marginConfig.sideWidth);
    maxX = Math.max(maxX, pw + marginConfig.sideWidth);
    maxY = Math.max(maxY, ph + marginConfig.bottomHeight);
  }

  const expanded = hasOutOfPageInk || expandedMarginRequested;
  const rx = Math.floor(minX);
  const ry = Math.floor(minY);
  const rMaxX = Math.ceil(maxX);
  const rMaxY = Math.ceil(maxY);

  return {
    minX: rx,
    minY: ry,
    maxX: rMaxX,
    maxY: rMaxY,
    width: Math.max(pw, rMaxX - rx),
    height: Math.max(ph, rMaxY - ry),
    pdfOffsetX: -rx,
    pdfOffsetY: -ry,
    expanded,
  };
}

/**
 * Computes CSS background styles for the live world-space expanded annotation margin.
 * Pattern spacing is expressed in world-space px so lines scale smoothly with zoom.
 */
export function buildMarginBackdropStyle(
  color: string,
  pattern: PdfMarginPattern
): { backgroundColor: string; backgroundImage?: string; backgroundSize?: string } {
  const dark = isDarkPaperColor(color);
  if (pattern === "lined") {
    const lineCol = dark ? "rgba(196,181,253,0.22)" : "rgba(51,65,85,0.18)";
    return {
      backgroundColor: color,
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, ${lineCol} 31px, ${lineCol} 32px)`,
      backgroundSize: "100% 32px",
    };
  }
  if (pattern === "grid") {
    const lineCol = dark ? "rgba(196,181,253,0.18)" : "rgba(51,65,85,0.15)";
    return {
      backgroundColor: color,
      backgroundImage: `linear-gradient(to right, ${lineCol} 1px, transparent 1px), linear-gradient(to bottom, ${lineCol} 1px, transparent 1px)`,
      backgroundSize: "28px 28px",
    };
  }
  if (pattern === "dots") {
    const dotCol = dark ? "rgba(216,180,254,0.28)" : "rgba(71,85,105,0.28)";
    return {
      backgroundColor: color,
      backgroundImage: `radial-gradient(${dotCol} 1.4px, transparent 1.4px)`,
      backgroundSize: "24px 24px",
    };
  }
  return { backgroundColor: color };
}

/**
 * Builds an infinite viewport-filling CSS tiled background locked to camera (panX, panY, zoom)
 * with ZERO finite boundaries in any direction (left, right, top, bottom).
 */
export function buildInfiniteSurroundStyle(
  color: string,
  pattern: PdfMarginPattern,
  panX: number,
  panY: number,
  zoom: number
): CSSProperties {
  const dark = isDarkPaperColor(color);
  const safeZoom = Math.max(0.1, zoom);
  if (pattern === "lined") {
    const step = Math.max(6, 32 * safeZoom);
    const lineCol = dark ? "rgba(196,181,253,0.22)" : "rgba(51,65,85,0.18)";
    return {
      backgroundColor: color,
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${step - 1}px, ${lineCol} ${step - 1}px, ${lineCol} ${step}px)`,
      backgroundSize: `100% ${step}px`,
      backgroundPosition: `${panX}px ${panY}px`,
    };
  }
  if (pattern === "grid") {
    const step = Math.max(6, 28 * safeZoom);
    const lineCol = dark ? "rgba(196,181,253,0.18)" : "rgba(51,65,85,0.15)";
    return {
      backgroundColor: color,
      backgroundImage: `linear-gradient(to right, ${lineCol} 1px, transparent 1px), linear-gradient(to bottom, ${lineCol} 1px, transparent 1px)`,
      backgroundSize: `${step}px ${step}px`,
      backgroundPosition: `${panX}px ${panY}px`,
    };
  }
  if (pattern === "dots") {
    const step = Math.max(8, 24 * safeZoom);
    const r = Math.max(0.9, Math.min(2.6, 1.35 * safeZoom));
    const dotCol = dark ? "rgba(216,180,254,0.32)" : "rgba(71,85,105,0.28)";
    return {
      backgroundColor: color,
      backgroundImage: `radial-gradient(${dotCol} ${r}px, transparent ${r}px)`,
      backgroundSize: `${step}px ${step}px`,
      backgroundPosition: `${panX}px ${panY}px`,
    };
  }
  return { backgroundColor: color };
}

/**
 * Paints the exact same expanded margin / surround background & pattern onto a Canvas 2D context
 * for high-resolution merged PDF export.
 */
export function drawMarginBackdropToCanvas(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  color: string,
  pattern: PdfMarginPattern,
  scale: number,
  originX = 0,
  originY = 0
): void {
  const pixelW = Math.round(logicalWidth * scale);
  const pixelH = Math.round(logicalHeight * scale);
  const dark = isDarkPaperColor(color);

  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, pixelW, pixelH);

  const modOffset = (val: number, step: number) => ((val % step) + step) % step;

  if (pattern === "lined") {
    const step = 32 * scale;
    const startY = modOffset(originY * scale, step);
    ctx.strokeStyle = dark ? "rgba(196,181,253,0.24)" : "rgba(51,65,85,0.2)";
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    for (let y = startY; y < pixelH; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(pixelW, y);
    }
    ctx.stroke();
  } else if (pattern === "grid") {
    const step = 28 * scale;
    const startX = modOffset(originX * scale, step);
    const startY = modOffset(originY * scale, step);
    ctx.strokeStyle = dark ? "rgba(196,181,253,0.2)" : "rgba(51,65,85,0.16)";
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    for (let x = startX; x < pixelW; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, pixelH);
    }
    for (let y = startY; y < pixelH; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(pixelW, y);
    }
    ctx.stroke();
  } else if (pattern === "dots") {
    const step = 24 * scale;
    const startX = modOffset(originX * scale, step);
    const startY = modOffset(originY * scale, step);
    const r = Math.max(1, 1.35 * scale);
    ctx.fillStyle = dark ? "rgba(216,180,254,0.32)" : "rgba(71,85,105,0.28)";
    for (let y = startY; y < pixelH; y += step) {
      for (let x = startX; x < pixelW; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}


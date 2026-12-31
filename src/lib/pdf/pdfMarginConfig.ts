import type { PageRecord } from "@/lib/db/zorviaDb";
import { isDarkPaperColor } from "@/lib/templates/paperTemplates";

export type PdfMarginPattern = "blank" | "lined" | "grid";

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

export const DEFAULT_PDF_MARGIN_SIDE_WIDTH = 420;
export const DEFAULT_PDF_MARGIN_BOTTOM_HEIGHT = 460;
export const DEFAULT_PDF_MARGIN_COLOR = "#FDF6E3";
export const DEFAULT_PDF_MARGIN_PATTERN: PdfMarginPattern = "blank";

export const PDF_MARGIN_PREFS_STORAGE_KEY = "zorvia_pdf_margin_prefs_v1";

/**
 * Six curated expanded-margin presets matching Samsung Notes style:
 * White, Cream, Light Gray, Dark/Night, Lined, and Grid.
 */
export const PDF_MARGIN_PRESETS: PdfMarginPreset[] = [
  { id: "white", labelAr: "أبيض", color: "#FFFFFF", pattern: "blank" },
  { id: "cream", labelAr: "كريمي", color: "#FDF6E3", pattern: "blank" },
  { id: "light-gray", labelAr: "رمادي فاتح", color: "#F1F5F9", pattern: "blank" },
  { id: "dark-night", labelAr: "داكن/ليلي", color: "#0F172A", pattern: "blank" },
  { id: "lined", labelAr: "مسطر", color: "#FFFFFF", pattern: "lined" },
  { id: "grid", labelAr: "مربعات", color: "#FFFFFF", pattern: "grid" },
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
];

function isValidHex(hex: unknown): hex is string {
  return typeof hex === "string" && /^#[0-9a-fA-F]{6}$/.test(hex);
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
    const raw = window.localStorage.getItem(PDF_MARGIN_PREFS_STORAGE_KEY);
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
      pattern:
        parsed.pattern === "lined" || parsed.pattern === "grid" || parsed.pattern === "blank"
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
      PDF_MARGIN_PREFS_STORAGE_KEY,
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
    pattern:
      page.pdfMarginPattern === "lined" ||
      page.pdfMarginPattern === "grid" ||
      page.pdfMarginPattern === "blank"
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
  return { backgroundColor: color };
}

/**
 * Paints the exact same expanded margin background & pattern onto a Canvas 2D context
 * for high-resolution merged PDF export.
 */
export function drawMarginBackdropToCanvas(
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  color: string,
  pattern: PdfMarginPattern,
  scale: number
): void {
  const pixelW = Math.round(logicalWidth * scale);
  const pixelH = Math.round(logicalHeight * scale);
  const dark = isDarkPaperColor(color);

  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, pixelW, pixelH);

  if (pattern === "lined") {
    const step = 32 * scale;
    ctx.strokeStyle = dark ? "rgba(196,181,253,0.24)" : "rgba(51,65,85,0.2)";
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    for (let y = step; y < pixelH; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(pixelW, y);
    }
    ctx.stroke();
  } else if (pattern === "grid") {
    const step = 28 * scale;
    ctx.strokeStyle = dark ? "rgba(196,181,253,0.2)" : "rgba(51,65,85,0.16)";
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    for (let x = step; x < pixelW; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, pixelH);
    }
    for (let y = step; y < pixelH; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(pixelW, y);
    }
    ctx.stroke();
  }

  ctx.restore();
}

import {
  A4_HEIGHT,
  A4_MM_HEIGHT,
  A4_MM_WIDTH,
  A4_WIDTH,
  containsArabic,
  getPdfTheme,
  sanitizePdfFileName,
  type AiPdfDocument,
  type AiPdfSection,
  type AiPdfTable,
  type GeneratedPdfResult,
  type ManualImageElement,
  type ManualPdfDocument,
  type ManualPdfPage,
  type ManualTextBlock,
  type PdfThemePalette,
} from "@/lib/pdf/pdfCreatorTypes";
import { createNotebookFromPdf, openPdfDocumentFromBuffer } from "@/lib/pdf/pdfEngine";
import { cleanLatexToReadableMath } from "@/lib/ai/responseSanitizer";

let cachedFontStack: string | null = null;

/**
 * Resolves the real loaded Cairo/Tajawal font family strings injected by next/font/google
 * and ensures Arabic glyphs are loaded before any canvas drawText happens.
 */
export async function ensureArabicFontsLoaded(): Promise<string> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return '"Cairo", "Tajawal", system-ui, sans-serif';
  }

  if (!cachedFontStack) {
    const cs = getComputedStyle(document.documentElement);
    const cairoVar = cs.getPropertyValue("--font-cairo").trim();
    const tajawalVar = cs.getPropertyValue("--font-tajawal").trim();
    const jakartaVar = cs.getPropertyValue("--font-jakarta").trim();
    const parts = [
      cairoVar,
      tajawalVar,
      jakartaVar,
      '"Cairo"',
      '"Tajawal"',
      '"Noto Sans Arabic"',
      '"Segoe UI Arabic"',
      '"Geeza Pro"',
      "system-ui",
      "sans-serif",
    ].filter(Boolean);
    cachedFontStack = parts.join(", ");
  }

  if (document.fonts) {
    const sample = "مرحباً بكم في Zorvia Notes 123";
    const loadPromises: Promise<unknown>[] = [
      document.fonts.load(`400 18px ${cachedFontStack}`, sample).catch(() => []),
      document.fonts.load(`600 20px ${cachedFontStack}`, sample).catch(() => []),
      document.fonts.load(`700 24px ${cachedFontStack}`, sample).catch(() => []),
      document.fonts.load(`800 30px ${cachedFontStack}`, sample).catch(() => []),
    ];
    await Promise.race([
      Promise.all(loadPromises).then(() => document.fonts.ready),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  }

  return cachedFontStack;
}

export function getCachedArabicFontStack(): string {
  if (cachedFontStack) return cachedFontStack;
  if (typeof window !== "undefined") {
    const cs = getComputedStyle(document.documentElement);
    const cairoVar = cs.getPropertyValue("--font-cairo").trim();
    const tajawalVar = cs.getPropertyValue("--font-tajawal").trim();
    const parts = [cairoVar, tajawalVar, '"Cairo"', '"Tajawal"', "system-ui", "sans-serif"].filter(
      Boolean
    );
    return parts.join(", ");
  }
  return '"Cairo", "Tajawal", system-ui, sans-serif';
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith("data:") && !src.startsWith("blob:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function cleanInlineMarkdown(text: string): string {
  return cleanLatexToReadableMath(text)
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function breakLongWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  maxWidth: number
): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const ch of Array.from(word)) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current) {
      chunks.push(current);
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function wrapTextToLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number
): string[] {
  const safeMax = Math.max(24, maxWidth);
  const paragraphs = rawText.replace(/\r/g, "").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= safeMax) {
        line = candidate;
      } else {
        if (line) {
          lines.push(line);
          line = "";
        }
        if (ctx.measureText(word).width > safeMax) {
          const broken = breakLongWord(ctx, word, safeMax);
          if (broken.length > 1) {
            lines.push(...broken.slice(0, -1));
            line = broken[broken.length - 1];
          } else {
            line = broken[0] ?? word;
          }
        } else {
          line = word;
        }
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function resolveAnchorX(
  x: number,
  width: number,
  align: "right" | "center" | "left"
): number {
  if (align === "center") return x + width / 2;
  if (align === "right") return x + width;
  return x;
}

function drawLineText(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  width: number,
  align: "right" | "center" | "left",
  dir: "rtl" | "ltr"
): void {
  if (!line) return;
  ctx.direction = dir;
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  ctx.fillText(line, resolveAnchorX(x, width, align), y);
}

function formatArabicOrEnglishPageNum(
  pageIndex: number,
  totalPages: number,
  dir: "rtl" | "ltr"
): string {
  return dir === "rtl"
    ? `صفحة ${pageIndex + 1} من ${totalPages}`
    : `Page ${pageIndex + 1} of ${totalPages}`;
}

function drawPageChrome(
  ctx: CanvasRenderingContext2D,
  theme: PdfThemePalette,
  fontStack: string,
  opts: {
    docTitle: string;
    pageIndex: number;
    totalPages: number;
    dir: "rtl" | "ltr";
    marginPx: number;
    showHeader: boolean;
    showPageNumbers: boolean;
    isCover?: boolean;
  }
): void {
  const { docTitle, pageIndex, totalPages, dir, marginPx, showHeader, showPageNumbers, isCover } =
    opts;

  // Base paper background
  ctx.fillStyle = theme.pageBg;
  ctx.fillRect(0, 0, A4_WIDTH, A4_HEIGHT);

  // Subtle top accent strip on non-cover pages
  if (!isCover) {
    const grad = ctx.createLinearGradient(0, 0, A4_WIDTH, 0);
    grad.addColorStop(0, theme.primary);
    grad.addColorStop(1, theme.accent);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, A4_WIDTH, 6);
  }

  // Subtle page border frame for print polish
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 0.75;
  ctx.strokeRect(18, 18, A4_WIDTH - 36, A4_HEIGHT - 36);

  // Running Header
  if (showHeader && !isCover && docTitle.trim()) {
    ctx.save();
    ctx.font = `600 11px ${fontStack}`;
    ctx.fillStyle = theme.mutedText;
    drawLineText(
      ctx,
      docTitle.trim().slice(0, 72),
      marginPx,
      26,
      A4_WIDTH - marginPx * 2,
      dir === "rtl" ? "right" : "left",
      dir
    );
    ctx.font = `600 10px ${fontStack}`;
    drawLineText(
      ctx,
      "Zorvia Notes",
      marginPx,
      27,
      A4_WIDTH - marginPx * 2,
      dir === "rtl" ? "left" : "right",
      "ltr"
    );
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(marginPx, 46);
    ctx.lineTo(A4_WIDTH - marginPx, 46);
    ctx.stroke();
    ctx.restore();
  }

  // Footer + Page Numbers
  if (showPageNumbers) {
    ctx.save();
    const footerLineY = A4_HEIGHT - 46;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(marginPx, footerLineY);
    ctx.lineTo(A4_WIDTH - marginPx, footerLineY);
    ctx.stroke();

    ctx.font = `600 11px ${fontStack}`;
    ctx.fillStyle = theme.mutedText;
    drawLineText(
      ctx,
      formatArabicOrEnglishPageNum(pageIndex, totalPages, dir),
      marginPx,
      footerLineY + 10,
      A4_WIDTH - marginPx * 2,
      "center",
      dir
    );

    ctx.font = `500 9.5px ${fontStack}`;
    ctx.fillStyle = theme.mutedText;
    drawLineText(
      ctx,
      "Zorvia Notes PDF Studio",
      marginPx,
      footerLineY + 11,
      A4_WIDTH - marginPx * 2,
      dir === "rtl" ? "left" : "right",
      "ltr"
    );
    ctx.restore();
  }
}

export function measureManualTextBlockHeight(
  ctx: CanvasRenderingContext2D,
  block: ManualTextBlock,
  fontStack: string
): number {
  const fontSize = Math.max(10, Math.min(54, block.fontSize || 16));
  const weight =
    block.type === "heading"
      ? 800
      : block.type === "subheading"
        ? 700
        : block.bold
          ? 700
          : 500;
  ctx.font = `${weight} ${fontSize}px ${fontStack}`;
  const padX = block.type === "callout" ? 18 : 6;
  const padY = block.type === "callout" ? 14 : 4;
  const innerW = Math.max(40, block.width - padX * 2);
  const lineH = fontSize * (block.type === "heading" ? 1.4 : 1.65);

  const formattedLines = buildManualBlockLines(ctx, block, innerW);
  return Math.max(fontSize + padY * 2 + 8, formattedLines.length * lineH + padY * 2);
}

function buildManualBlockLines(
  ctx: CanvasRenderingContext2D,
  block: ManualTextBlock,
  innerW: number
): string[] {
  const raw = (block.content || "").replace(/\r/g, "");
  if (block.type === "bullet-list") {
    const items = raw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const out: string[] = [];
    for (const it of items) {
      const cleaned = it.replace(/^[-•*]\s+/, "");
      const wrapped = wrapTextToLines(ctx, `• ${cleaned}`, innerW);
      out.push(...wrapped);
    }
    return out.length > 0 ? out : ["• "];
  }
  if (block.type === "numbered-list") {
    const items = raw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const out: string[] = [];
    items.forEach((it, idx) => {
      const cleaned = it.replace(/^\d+[.)\-]\s+/, "");
      const wrapped = wrapTextToLines(ctx, `${idx + 1}. ${cleaned}`, innerW);
      out.push(...wrapped);
    });
    return out.length > 0 ? out : ["1. "];
  }
  return wrapTextToLines(ctx, raw || " ", innerW);
}

function drawManualTextBlock(
  ctx: CanvasRenderingContext2D,
  block: ManualTextBlock,
  theme: PdfThemePalette,
  fontStack: string,
  docDir: "rtl" | "ltr"
): void {
  const blockDir: "rtl" | "ltr" = containsArabic(block.content) ? "rtl" : docDir;
  const fontSize = Math.max(10, Math.min(54, block.fontSize || 16));
  const weight =
    block.type === "heading"
      ? 800
      : block.type === "subheading"
        ? 700
        : block.bold
          ? 700
          : 500;

  ctx.save();
  ctx.font = `${weight} ${fontSize}px ${fontStack}`;
  const padX = block.type === "callout" ? 18 : 6;
  const padY = block.type === "callout" ? 14 : 4;
  const innerW = Math.max(40, block.width - padX * 2);
  const lineH = fontSize * (block.type === "heading" ? 1.4 : 1.65);
  const lines = buildManualBlockLines(ctx, block, innerW);
  const totalH = Math.max(fontSize + padY * 2 + 8, lines.length * lineH + padY * 2);

  if (block.type === "callout") {
    roundRectPath(ctx, block.x, block.y, block.width, totalH, 10);
    ctx.fillStyle = theme.calloutBg;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Accent side bar
    ctx.fillStyle = theme.calloutBorder;
    if (blockDir === "rtl") {
      ctx.fillRect(block.x + block.width - 5, block.y + 4, 5, totalH - 8);
    } else {
      ctx.fillRect(block.x, block.y + 4, 5, totalH - 8);
    }
  } else if (block.type === "heading") {
    ctx.fillStyle = theme.primary;
    const barW = Math.min(block.width, 96);
    const barX =
      block.align === "center"
        ? block.x + (block.width - barW) / 2
        : block.align === "right"
          ? block.x + block.width - barW
          : block.x;
    ctx.fillRect(barX, block.y + totalH - 3, barW, 3);
  }

  ctx.fillStyle =
    block.color ||
    (block.type === "heading" || block.type === "subheading"
      ? theme.headingText
      : theme.bodyText);

  let cy = block.y + padY;
  for (const ln of lines) {
    drawLineText(ctx, ln, block.x + padX, cy, innerW, block.align, blockDir);
    cy += lineH;
  }
  ctx.restore();
}

async function drawManualImage(
  ctx: CanvasRenderingContext2D,
  imgEl: ManualImageElement,
  theme: PdfThemePalette,
  fontStack: string,
  docDir: "rtl" | "ltr"
): Promise<void> {
  try {
    const htmlImg = await loadHtmlImage(imgEl.dataUrl);
    ctx.save();
    if (imgEl.showShadow) {
      ctx.shadowColor = "rgba(15, 23, 42, 0.16)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 6;
    }

    roundRectPath(ctx, imgEl.x, imgEl.y, imgEl.width, imgEl.height, imgEl.borderRadius || 0);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();

    // Clear shadow before clipped image draw
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.save();
    roundRectPath(ctx, imgEl.x, imgEl.y, imgEl.width, imgEl.height, imgEl.borderRadius || 0);
    ctx.clip();
    ctx.drawImage(htmlImg, imgEl.x, imgEl.y, imgEl.width, imgEl.height);
    ctx.restore();

    if (imgEl.showBorder) {
      roundRectPath(ctx, imgEl.x, imgEl.y, imgEl.width, imgEl.height, imgEl.borderRadius || 0);
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    if (imgEl.caption && imgEl.caption.trim()) {
      const capDir = containsArabic(imgEl.caption) ? "rtl" : docDir;
      ctx.font = `600 11.5px ${fontStack}`;
      ctx.fillStyle = theme.mutedText;
      drawLineText(
        ctx,
        imgEl.caption.trim(),
        imgEl.x,
        imgEl.y + imgEl.height + 6,
        imgEl.width,
        "center",
        capDir
      );
    }
    ctx.restore();
  } catch {
    // Draw subtle placeholder frame if image decode fails
    ctx.save();
    roundRectPath(ctx, imgEl.x, imgEl.y, imgEl.width, imgEl.height, 8);
    ctx.fillStyle = "#F1F5F9";
    ctx.fill();
    ctx.strokeStyle = "#CBD5E1";
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Renders a Manual PDF page at EXACT user-defined coordinates (zero auto-reflow!).
 */
export async function renderManualPageToCanvas(
  canvas: HTMLCanvasElement,
  page: ManualPdfPage,
  doc: ManualPdfDocument,
  pageIndex: number,
  totalPages: number,
  scale = 2
): Promise<void> {
  const fontStack = await ensureArabicFontsLoaded();
  const theme = getPdfTheme(doc.themeId);
  canvas.width = Math.round(A4_WIDTH * scale);
  canvas.height = Math.round(A4_HEIGHT * scale);

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawPageChrome(ctx, theme, fontStack, {
    docTitle: doc.docTitle,
    pageIndex,
    totalPages,
    dir: doc.dir,
    marginPx: doc.marginPx,
    showHeader: doc.showHeader,
    showPageNumbers: doc.showPageNumbers,
  });

  // Sort ALL items by zIndex so layering matches the interactive canvas 1:1
  type LayerItem =
    | { kind: "text"; z: number; data: ManualTextBlock }
    | { kind: "image"; z: number; data: ManualImageElement };

  const items: LayerItem[] = [
    ...page.textBlocks.map((t) => ({ kind: "text" as const, z: t.zIndex, data: t })),
    ...page.images.map((im) => ({ kind: "image" as const, z: im.zIndex, data: im })),
  ].sort((a, b) => a.z - b.z);

  for (const item of items) {
    if (item.kind === "image") {
      await drawManualImage(ctx, item.data, theme, fontStack, doc.dir);
    } else {
      drawManualTextBlock(ctx, item.data, theme, fontStack, doc.dir);
    }
  }
}

export async function generateManualPdfBlob(
  doc: ManualPdfDocument,
  onProgress?: (pct: number, label: string) => void
): Promise<GeneratedPdfResult> {
  await ensureArabicFontsLoaded();
  const { jsPDF } = await import("jspdf");

  const pages = doc.pages.length > 0 ? doc.pages : [{ id: "empty", textBlocks: [], images: [] }];
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  pdf.setProperties({
    title: doc.docTitle || "Zorvia PDF",
    author: doc.author || "Zorvia Notes User",
    creator: "Zorvia Notes PDF Studio",
  });

  const canvas = document.createElement("canvas");
  const previewDataUrls: string[] = [];

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(
      Math.round(((i + 0.3) / pages.length) * 90),
      doc.dir === "rtl"
        ? `جاري تصيير الصفحة ${i + 1} من ${pages.length} بدقة عالية...`
        : `Rendering page ${i + 1} of ${pages.length} in high resolution...`
    );
    await renderManualPageToCanvas(canvas, pages[i], doc, i, pages.length, 2);
    const jpegUrl = canvas.toDataURL("image/jpeg", 0.93);
    if (i > 0) pdf.addPage("a4", "portrait");
    pdf.addImage(jpegUrl, "JPEG", 0, 0, A4_MM_WIDTH, A4_MM_HEIGHT, undefined, "FAST");

    // Store compact preview thumbnails for instant modal review
    if (i < 6) {
      previewDataUrls.push(canvas.toDataURL("image/jpeg", 0.72));
    }
    await new Promise((r) => setTimeout(r, 0));
  }

  canvas.width = 0;
  canvas.height = 0;

  onProgress?.(100, doc.dir === "rtl" ? "تم توليد ملف PDF بنجاح!" : "PDF ready!");

  const blob = pdf.output("blob");
  return {
    blob,
    fileName: `${sanitizePdfFileName(doc.docTitle || "Zorvia-Manual")}.pdf`,
    pageCount: pages.length,
    previewDataUrls,
  };
}

// ============================================================================
// AI Smart PDF Renderer (Magazine-Grade Arabic RTL Pagination + Tables + Images)
// ============================================================================

interface MeasuredTableLayout {
  headers: string[];
  colWidths: number[];
  headerLines: string[][];
  headerHeight: number;
  rows: Array<{ cellLines: string[][]; height: number }>;
  totalHeight: number;
}

function measureTableLayout(
  ctx: CanvasRenderingContext2D,
  table: AiPdfTable,
  maxWidth: number,
  fontStack: string
): MeasuredTableLayout | null {
  const headers = (table.headers || []).filter((h) => h && h.trim().length > 0);
  if (headers.length === 0) return null;
  const colCount = Math.min(5, headers.length);
  const activeHeaders = headers.slice(0, colCount);
  const colW = maxWidth / colCount;
  const colWidths = new Array<number>(colCount).fill(colW);
  const padX = 10;
  const padY = 8;

  ctx.font = `700 12.5px ${fontStack}`;
  const headerLines = activeHeaders.map((h) =>
    wrapTextToLines(ctx, cleanInlineMarkdown(h), colW - padX * 2)
  );
  const maxHeaderLineCount = Math.max(1, ...headerLines.map((l) => l.length));
  const headerHeight = maxHeaderLineCount * 19 + padY * 2;

  ctx.font = `500 12px ${fontStack}`;
  const rows = (table.rows || [])
    .slice(0, 12)
    .map((rawRow) => {
      const cells = Array.from({ length: colCount }, (_, idx) =>
        cleanInlineMarkdown(String(rawRow[idx] ?? "—"))
      );
      const cellLines = cells.map((c) => wrapTextToLines(ctx, c, colW - padX * 2));
      const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
      return { cellLines, height: maxLines * 19 + padY * 2 };
    });

  const totalHeight = headerHeight + rows.reduce((sum, r) => sum + r.height, 0);
  return {
    headers: activeHeaders,
    colWidths,
    headerLines,
    headerHeight,
    rows,
    totalHeight,
  };
}

function drawTableHeader(
  ctx: CanvasRenderingContext2D,
  layout: MeasuredTableLayout,
  x: number,
  y: number,
  totalW: number,
  theme: PdfThemePalette,
  fontStack: string,
  dir: "rtl" | "ltr"
): void {
  const padX = 10;
  const padY = 8;
  ctx.fillStyle = theme.tableHeaderBg;
  ctx.fillRect(x, y, totalW, layout.headerHeight);

  ctx.font = `700 12.5px ${fontStack}`;
  ctx.fillStyle = theme.tableHeaderText;
  const colCount = layout.headers.length;
  for (let c = 0; c < colCount; c++) {
    const visualCol = dir === "rtl" ? colCount - 1 - c : c;
    const cellX = x + visualCol * layout.colWidths[c];
    const lines = layout.headerLines[c];
    let ly = y + padY;
    for (const ln of lines) {
      drawLineText(
        ctx,
        ln,
        cellX + padX,
        ly,
        layout.colWidths[c] - padX * 2,
        dir === "rtl" ? "right" : "left",
        dir
      );
      ly += 19;
    }
    if (visualCol > 0) {
      ctx.strokeStyle = "rgba(255,255,255,0.2)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cellX, y);
      ctx.lineTo(cellX, y + layout.headerHeight);
      ctx.stroke();
    }
  }
}

function drawTableRow(
  ctx: CanvasRenderingContext2D,
  row: { cellLines: string[][]; height: number },
  colWidths: number[],
  rowIdx: number,
  x: number,
  y: number,
  totalW: number,
  theme: PdfThemePalette,
  fontStack: string,
  dir: "rtl" | "ltr"
): void {
  const padX = 10;
  const padY = 8;
  ctx.fillStyle = rowIdx % 2 === 1 ? theme.tableAltRow : "#FFFFFF";
  ctx.fillRect(x, y, totalW, row.height);

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x, y, totalW, row.height);

  ctx.font = `500 12px ${fontStack}`;
  ctx.fillStyle = theme.bodyText;
  const colCount = colWidths.length;
  for (let c = 0; c < colCount; c++) {
    const visualCol = dir === "rtl" ? colCount - 1 - c : c;
    const cellX = x + visualCol * colWidths[c];
    const lines = row.cellLines[c];
    let ly = y + padY;
    for (const ln of lines) {
      drawLineText(
        ctx,
        ln,
        cellX + padX,
        ly,
        colWidths[c] - padX * 2,
        dir === "rtl" ? "right" : "left",
        dir
      );
      ly += 19;
    }
    if (visualCol > 0) {
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(cellX, y);
      ctx.lineTo(cellX, y + row.height);
      ctx.stroke();
    }
  }
}

export async function generateAiPdfBlob(
  doc: AiPdfDocument,
  onProgress?: (pct: number, label: string) => void
): Promise<GeneratedPdfResult> {
  const fontStack = await ensureArabicFontsLoaded();
  const theme = getPdfTheme(doc.themeId);
  const dir = doc.dir;
  const isRtl = dir === "rtl";
  const textAlign = isRtl ? "right" : "left";
  const marginX = 52;
  const contentW = A4_WIDTH - marginX * 2;
  const topYNormal = 68;
  const bottomLimit = A4_HEIGHT - 64;
  const scale = 2;

  // Preload all section images ONLY if includeImages is strictly true
  const loadedImages = new Map<string, HTMLImageElement>();
  if (doc.includeImages) {
    for (const sec of doc.sections) {
      if (sec.image?.dataUrl) {
        try {
          const img = await loadHtmlImage(sec.image.dataUrl);
          loadedImages.set(sec.id, img);
        } catch {
          // skip failed image gracefully
        }
      }
    }
  }

  // Record canvases so we can paint final page numbers ("صفحة X من TOTAL") after pagination finishes!
  const pageCanvases: HTMLCanvasElement[] = [];

  const createPageCanvas = (isFirst: boolean): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const c = document.createElement("canvas");
    c.width = Math.round(A4_WIDTH * scale);
    c.height = Math.round(A4_HEIGHT * scale);
    const ctx = c.getContext("2d", { alpha: false })!;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    // Paint background immediately; header/footer chrome applied at end once totalPages is known
    ctx.fillStyle = theme.pageBg;
    ctx.fillRect(0, 0, A4_WIDTH, A4_HEIGHT);
    if (!isFirst) {
      const grad = ctx.createLinearGradient(0, 0, A4_WIDTH, 0);
      grad.addColorStop(0, theme.primary);
      grad.addColorStop(1, theme.accent);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, A4_WIDTH, 6);
    }
    pageCanvases.push(c);
    return { canvas: c, ctx };
  };

  let cur = createPageCanvas(true);
  let curY = 0;

  const startNewPage = () => {
    cur = createPageCanvas(false);
    curY = topYNormal;
  };

  const ensureSpace = (neededH: number) => {
    if (curY + neededH > bottomLimit && curY > topYNormal + 12) {
      startNewPage();
    }
  };

  // ==================== COVER HEADER BANNER (Page 1 Top) ====================
  onProgress?.(18, isRtl ? "تصميم الغلاف والهوامش العربية..." : "Designing document cover...");
  {
    const ctx = cur.ctx;
    ctx.font = `800 30px ${fontStack}`;
    const titleLines = wrapTextToLines(ctx, cleanInlineMarkdown(doc.title), contentW - 44);
    ctx.font = `500 15px ${fontStack}`;
    const subLines = doc.subtitle
      ? wrapTextToLines(ctx, cleanInlineMarkdown(doc.subtitle), contentW - 44)
      : [];

    const bannerH = Math.max(
      178,
      78 + titleLines.length * 42 + subLines.length * 24 + 34
    );

    const grad = ctx.createLinearGradient(0, 0, A4_WIDTH, bannerH);
    grad.addColorStop(0, theme.primaryDark);
    grad.addColorStop(0.55, theme.primary);
    grad.addColorStop(1, theme.accent);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, A4_WIDTH, bannerH);

    // Subtle geometric decoration inside banner
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.arc(isRtl ? 80 : A4_WIDTH - 80, 42, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(isRtl ? 185 : A4_WIDTH - 185, bannerH - 12, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Category Badge
    const catLabel = cleanInlineMarkdown(
      doc.category || (isRtl ? "تقرير وملخص ذكي" : "AI Smart Report")
    );
    ctx.font = `700 11.5px ${fontStack}`;
    const badgeW = Math.min(contentW - 24, ctx.measureText(catLabel).width + 28);
    const badgeX = isRtl ? A4_WIDTH - marginX - badgeW : marginX;
    roundRectPath(ctx, badgeX, 34, badgeW, 28, 14);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    drawLineText(ctx, catLabel, badgeX, 41, badgeW, "center", dir);

    // Main Title
    ctx.font = `800 30px ${fontStack}`;
    ctx.fillStyle = "#FFFFFF";
    let ty = 78;
    for (const ln of titleLines) {
      drawLineText(ctx, ln, marginX, ty, contentW, textAlign, dir);
      ty += 42;
    }

    // Subtitle
    if (subLines.length > 0) {
      ctx.font = `500 15px ${fontStack}`;
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ty += 4;
      for (const ln of subLines) {
        drawLineText(ctx, ln, marginX, ty, contentW, textAlign, dir);
        ty += 24;
      }
    }

    // Meta line at bottom of banner
    const dateStr = new Date().toLocaleDateString(isRtl ? "ar-EG" : "en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    ctx.font = `600 11.5px ${fontStack}`;
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    drawLineText(
      ctx,
      isRtl
        ? `تاريخ الإنشاء: ${dateStr}  •  مولّد عبر Zorvia Notes AI`
        : `Generated: ${dateStr}  •  Zorvia Notes AI`,
      marginX,
      bannerH - 30,
      contentW,
      textAlign,
      dir
    );

    curY = bannerH + 28;
  }

  // ==================== EXECUTIVE SUMMARY BOX ====================
  if (doc.summary && doc.summary.trim()) {
    const ctx = cur.ctx;
    ctx.font = `500 13.5px ${fontStack}`;
    const sumLines = wrapTextToLines(ctx, cleanInlineMarkdown(doc.summary), contentW - 44);
    const boxH = 44 + sumLines.length * 24 + 16;
    ensureSpace(boxH + 16);
    const c = cur.ctx;
    roundRectPath(c, marginX, curY, contentW, boxH, 12);
    c.fillStyle = theme.surfaceBg;
    c.fill();
    c.strokeStyle = theme.border;
    c.lineWidth = 1.2;
    c.stroke();

    // Accent strip
    c.fillStyle = theme.primary;
    if (isRtl) {
      c.fillRect(marginX + contentW - 6, curY + 8, 6, boxH - 16);
    } else {
      c.fillRect(marginX, curY + 8, 6, boxH - 16);
    }

    c.font = `700 14px ${fontStack}`;
    c.fillStyle = theme.primary;
    drawLineText(
      c,
      isRtl ? "ملخص تنفيذي" : "Executive Summary",
      marginX + 20,
      curY + 14,
      contentW - 40,
      textAlign,
      dir
    );

    c.font = `500 13.5px ${fontStack}`;
    c.fillStyle = theme.bodyText;
    let sy = curY + 42;
    for (const ln of sumLines) {
      drawLineText(c, ln, marginX + 20, sy, contentW - 40, textAlign, dir);
      sy += 24;
    }
    curY += boxH + 24;
  }

  // ==================== BODY SECTIONS ====================
  let figureIndex = 0;

  const drawSectionHeading = (sec: AiPdfSection, idx: number) => {
    const ctx = cur.ctx;
    const label = `${idx + 1}. ${cleanInlineMarkdown(sec.heading)}`;
    ctx.font = `800 18.5px ${fontStack}`;
    const lines = wrapTextToLines(ctx, label, contentW - 22);
    const h = lines.length * 28 + 14;
    // Keep heading attached to at least ~120px of following content
    ensureSpace(h + 110);
    const c = cur.ctx;

    // Accent bullet bar beside heading
    c.fillStyle = theme.accent;
    if (isRtl) {
      c.fillRect(marginX + contentW - 5, curY + 3, 5, Math.max(22, lines.length * 28 - 4));
    } else {
      c.fillRect(marginX, curY + 3, 5, Math.max(22, lines.length * 28 - 4));
    }

    c.font = `800 18.5px ${fontStack}`;
    c.fillStyle = theme.headingText;
    let hy = curY;
    for (const ln of lines) {
      drawLineText(c, ln, marginX + (isRtl ? 0 : 14), hy, contentW - 14, textAlign, dir);
      hy += 28;
    }
    c.strokeStyle = theme.border;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(marginX, hy + 4);
    c.lineTo(marginX + contentW, hy + 4);
    c.stroke();
    curY = hy + 16;
  };

  const targetPages = Math.max(1, Math.min(20, doc.targetPages || 0));

  for (let sIdx = 0; sIdx < doc.sections.length; sIdx++) {
    const sec = doc.sections[sIdx];
    onProgress?.(
      25 + Math.round((sIdx / Math.max(1, doc.sections.length)) * 55),
      isRtl
        ? `جاري تنسيق القسم ${sIdx + 1} من ${doc.sections.length}...`
        : `Laying out section ${sIdx + 1} of ${doc.sections.length}...`
    );

    // Distribute sections nicely across the requested page count
    if (
      targetPages >= 2 &&
      sIdx > 0 &&
      pageCanvases.length < targetPages
    ) {
      const remainingSections = doc.sections.length - sIdx;
      const remainingPagesNeeded = targetPages - pageCanvases.length;
      if (remainingPagesNeeded >= remainingSections || curY > topYNormal + 240) {
        startNewPage();
      }
    }

    drawSectionHeading(sec, sIdx);

    const imgEl = doc.includeImages ? loadedImages.get(sec.id) : undefined;
    const paragraphs = (sec.paragraphs || []).map(cleanInlineMarkdown).filter(Boolean);

    // Side-by-side image + first paragraph layout (ONLY when includeImages is true & image exists!)
    if (imgEl && sec.image && paragraphs.length > 0 && sec.imageLayout !== "wide") {
      figureIndex += 1;
      const figNum = figureIndex;
      const imgW = 248;
      const ratio = imgEl.naturalHeight / Math.max(1, imgEl.naturalWidth);
      const imgH = Math.max(145, Math.min(255, Math.round(imgW * ratio)));
      const gap = 20;
      const textW = contentW - imgW - gap;

      const captionText = `${isRtl ? "شكل" : "Fig."} ${figNum}: ${cleanInlineMarkdown(
        sec.image.caption || sec.heading
      )}`;
      cur.ctx.font = `600 10.5px ${fontStack}`;
      const capLines = wrapTextToLines(cur.ctx, captionText, imgW);
      const blockImgTotalH = imgH + 8 + capLines.length * 16;

      cur.ctx.font = `500 13.5px ${fontStack}`;
      const firstParaLines = wrapTextToLines(cur.ctx, paragraphs[0], textW);
      const firstParaH = firstParaLines.length * 24;

      const pairH = Math.max(blockImgTotalH, firstParaH);
      ensureSpace(pairH + 12);

      const c = cur.ctx;
      const placeImgLeft =
        sec.imageLayout === "side-left" ||
        (!sec.imageLayout && (isRtl ? sIdx % 2 === 0 : sIdx % 2 === 1));
      const imgX = placeImgLeft ? marginX : marginX + contentW - imgW;
      const textX = placeImgLeft ? marginX + imgW + gap : marginX;

      // Draw crisp rounded image
      c.save();
      c.shadowColor = "rgba(15, 23, 42, 0.14)";
      c.shadowBlur = 12;
      c.shadowOffsetY = 4;
      roundRectPath(c, imgX, curY, imgW, imgH, 10);
      c.fillStyle = "#FFFFFF";
      c.fill();
      c.shadowColor = "transparent";
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;

      c.save();
      roundRectPath(c, imgX, curY, imgW, imgH, 10);
      c.clip();
      // Cover-fit maintaining aspect ratio nicely
      const srcRatio = imgEl.naturalWidth / Math.max(1, imgEl.naturalHeight);
      const dstRatio = imgW / imgH;
      let sx = 0,
        sy = 0,
        sw = imgEl.naturalWidth,
        sh = imgEl.naturalHeight;
      if (srcRatio > dstRatio) {
        sw = imgEl.naturalHeight * dstRatio;
        sx = (imgEl.naturalWidth - sw) / 2;
      } else {
        sh = imgEl.naturalWidth / dstRatio;
        sy = (imgEl.naturalHeight - sh) / 2;
      }
      c.drawImage(imgEl, sx, sy, sw, sh, imgX, curY, imgW, imgH);
      c.restore();

      roundRectPath(c, imgX, curY, imgW, imgH, 10);
      c.strokeStyle = theme.border;
      c.lineWidth = 1.2;
      c.stroke();

      c.font = `600 10.5px ${fontStack}`;
      c.fillStyle = theme.mutedText;
      let capY = curY + imgH + 6;
      for (const cl of capLines) {
        drawLineText(c, cl, imgX, capY, imgW, "center", dir);
        capY += 16;
      }
      c.restore();

      // Draw paragraph neatly beside the image
      c.font = `500 13.5px ${fontStack}`;
      c.fillStyle = theme.bodyText;
      let py = curY;
      for (const pl of firstParaLines) {
        drawLineText(c, pl, textX, py, textW, textAlign, dir);
        py += 24;
      }

      curY += pairH + 16;

      // Remaining paragraphs flow full width
      for (let p = 1; p < paragraphs.length; p++) {
        cur.ctx.font = `500 13.5px ${fontStack}`;
        const lines = wrapTextToLines(cur.ctx, paragraphs[p], contentW);
        for (const ln of lines) {
          ensureSpace(24);
          cur.ctx.font = `500 13.5px ${fontStack}`;
          cur.ctx.fillStyle = theme.bodyText;
          drawLineText(cur.ctx, ln, marginX, curY, contentW, textAlign, dir);
          curY += 24;
        }
        curY += 8;
      }
    } else {
      // Standard full-width paragraphs (no image side-pair)
      for (const para of paragraphs) {
        cur.ctx.font = `500 13.5px ${fontStack}`;
        const lines = wrapTextToLines(cur.ctx, para, contentW);
        for (const ln of lines) {
          ensureSpace(24);
          cur.ctx.font = `500 13.5px ${fontStack}`;
          cur.ctx.fillStyle = theme.bodyText;
          drawLineText(cur.ctx, ln, marginX, curY, contentW, textAlign, dir);
          curY += 24;
        }
        curY += 8;
      }

      // Optional wide centered image card (ONLY when includeImages === true & image exists)
      if (imgEl && sec.image) {
        figureIndex += 1;
        const figNum = figureIndex;
        const maxImgW = Math.min(contentW - 40, 520);
        const ratio = imgEl.naturalHeight / Math.max(1, imgEl.naturalWidth);
        let drawW = maxImgW;
        let drawH = Math.round(drawW * ratio);
        if (drawH > 290) {
          drawH = 290;
          drawW = Math.round(drawH / Math.max(0.25, ratio));
        }
        const captionText = `${isRtl ? "شكل" : "Fig."} ${figNum}: ${cleanInlineMarkdown(
          sec.image.caption || sec.heading
        )}`;
        cur.ctx.font = `600 11px ${fontStack}`;
        const capLines = wrapTextToLines(cur.ctx, captionText, contentW - 40);
        const cardH = drawH + 14 + capLines.length * 16;
        ensureSpace(cardH + 18);

        const c = cur.ctx;
        const ix = marginX + (contentW - drawW) / 2;
        c.save();
        c.shadowColor = "rgba(15, 23, 42, 0.14)";
        c.shadowBlur = 14;
        c.shadowOffsetY = 5;
        roundRectPath(c, ix, curY, drawW, drawH, 12);
        c.fillStyle = "#FFFFFF";
        c.fill();
        c.shadowColor = "transparent";
        c.shadowBlur = 0;
        c.shadowOffsetY = 0;
        c.save();
        roundRectPath(c, ix, curY, drawW, drawH, 12);
        c.clip();
        c.drawImage(imgEl, ix, curY, drawW, drawH);
        c.restore();
        roundRectPath(c, ix, curY, drawW, drawH, 12);
        c.strokeStyle = theme.border;
        c.lineWidth = 1.2;
        c.stroke();

        c.font = `600 11px ${fontStack}`;
        c.fillStyle = theme.mutedText;
        let capY = curY + drawH + 8;
        for (const cl of capLines) {
          drawLineText(c, cl, marginX + 20, capY, contentW - 40, "center", dir);
          capY += 16;
        }
        c.restore();
        curY += cardH + 16;
      }
    }

    // Bullet points
    const bullets = (sec.bullets || []).map(cleanInlineMarkdown).filter(Boolean);
    if (bullets.length > 0) {
      for (const b of bullets) {
        cur.ctx.font = `500 13px ${fontStack}`;
        const bLines = wrapTextToLines(cur.ctx, b, contentW - 28);
        const bh = bLines.length * 22 + 6;
        ensureSpace(bh);
        const c = cur.ctx;
        // Colored dot bullet
        c.fillStyle = theme.accent;
        const dotX = isRtl ? marginX + contentW - 10 : marginX + 10;
        c.beginPath();
        c.arc(dotX, curY + 11, 3.2, 0, Math.PI * 2);
        c.fill();

        c.font = `500 13px ${fontStack}`;
        c.fillStyle = theme.bodyText;
        let by = curY;
        for (const bl of bLines) {
          drawLineText(
            c,
            bl,
            marginX + (isRtl ? 0 : 22),
            by,
            contentW - 22,
            textAlign,
            dir
          );
          by += 22;
        }
        curY += bh;
      }
      curY += 6;
    }

    // Callout / Formula / Key Note
    if (sec.callout && sec.callout.trim()) {
      const callText = cleanInlineMarkdown(sec.callout);
      cur.ctx.font = `600 13px ${fontStack}`;
      const callLines = wrapTextToLines(cur.ctx, callText, contentW - 44);
      const boxH = callLines.length * 22 + 24;
      ensureSpace(boxH + 12);
      const c = cur.ctx;
      roundRectPath(c, marginX, curY, contentW, boxH, 10);
      c.fillStyle = theme.calloutBg;
      c.fill();
      c.strokeStyle = theme.border;
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = theme.calloutBorder;
      if (isRtl) {
        c.fillRect(marginX + contentW - 5, curY + 6, 5, boxH - 12);
      } else {
        c.fillRect(marginX, curY + 6, 5, boxH - 12);
      }
      c.font = `600 13px ${fontStack}`;
      c.fillStyle = theme.headingText;
      let cy = curY + 12;
      for (const cl of callLines) {
        drawLineText(c, cl, marginX + 20, cy, contentW - 40, textAlign, dir);
        cy += 22;
      }
      curY += boxH + 14;
    }

    // Formatted Table
    if (sec.table) {
      const tLayout = measureTableLayout(cur.ctx, sec.table, contentW, fontStack);
      if (tLayout) {
        if (tLayout.totalHeight <= bottomLimit - topYNormal) {
          ensureSpace(tLayout.totalHeight + 16);
        } else {
          ensureSpace(tLayout.headerHeight + 52);
        }
        drawTableHeader(cur.ctx, tLayout, marginX, curY, contentW, theme, fontStack, dir);
        curY += tLayout.headerHeight;
        for (let r = 0; r < tLayout.rows.length; r++) {
          const row = tLayout.rows[r];
          if (curY + row.height > bottomLimit) {
            startNewPage();
            drawTableHeader(cur.ctx, tLayout, marginX, curY, contentW, theme, fontStack, dir);
            curY += tLayout.headerHeight;
          }
          drawTableRow(
            cur.ctx,
            row,
            tLayout.colWidths,
            r,
            marginX,
            curY,
            contentW,
            theme,
            fontStack,
            dir
          );
          curY += row.height;
        }
        curY += 18;
      }
    }

    curY += 10;
  }

  // ==================== KEY TAKEAWAYS BOX ====================
  const takeaways = (doc.keyTakeaways || []).map(cleanInlineMarkdown).filter(Boolean);
  if (takeaways.length > 0) {
    let estH = 54;
    cur.ctx.font = `600 13px ${fontStack}`;
    const wrappedTakeaways = takeaways.map((tk) =>
      wrapTextToLines(cur.ctx, tk, contentW - 56)
    );
    for (const lines of wrappedTakeaways) {
      estH += lines.length * 22 + 10;
    }
    ensureSpace(estH + 16);

    const c = cur.ctx;
    roundRectPath(c, marginX, curY, contentW, estH, 14);
    c.fillStyle = theme.surfaceBg;
    c.fill();
    c.strokeStyle = theme.primary;
    c.lineWidth = 1.6;
    c.stroke();

    c.font = `800 15.5px ${fontStack}`;
    c.fillStyle = theme.primary;
    drawLineText(
      c,
      isRtl ? "أهم الخلاصات والنقاط الرئيسية" : "Key Takeaways & Summary",
      marginX + 22,
      curY + 16,
      contentW - 44,
      textAlign,
      dir
    );

    let ky = curY + 46;
    wrappedTakeaways.forEach((lines, idx) => {
      // Number circle badge
      const badgeX = isRtl ? marginX + contentW - 34 : marginX + 22;
      c.fillStyle = theme.primary;
      c.beginPath();
      c.arc(badgeX + 6, ky + 9, 9.5, 0, Math.PI * 2);
      c.fill();
      c.font = `700 10.5px ${fontStack}`;
      c.fillStyle = "#FFFFFF";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(idx + 1), badgeX + 6, ky + 9.5);

      c.font = `600 13px ${fontStack}`;
      c.fillStyle = theme.bodyText;
      for (const ln of lines) {
        drawLineText(
          c,
          ln,
          marginX + (isRtl ? 20 : 48),
          ky,
          contentW - 68,
          textAlign,
          dir
        );
        ky += 22;
      }
      ky += 10;
    });
    curY += estH + 16;
  }

  // Optional Image Credits / Sources note
  if (doc.sources && doc.sources.length > 0) {
    ensureSpace(38);
    cur.ctx.font = `500 10.5px ${fontStack}`;
    cur.ctx.fillStyle = theme.mutedText;
    const srcText = `${isRtl ? "المصادر والمراجع: " : "Sources: "}${doc.sources.join(" • ")}`;
    const sLines = wrapTextToLines(cur.ctx, srcText, contentW);
    for (const sl of sLines) {
      ensureSpace(16);
      cur.ctx.font = `500 10.5px ${fontStack}`;
      cur.ctx.fillStyle = theme.mutedText;
      drawLineText(cur.ctx, sl, marginX, curY, contentW, textAlign, dir);
      curY += 16;
    }
  }

  // ==================== APPLY FINAL CHROME & PAGE NUMBERS + BUILD PDF ====================
  onProgress?.(88, isRtl ? "إضافة ترقيم الصفحات وتصدير ملف PDF..." : "Adding page numbers & saving PDF...");
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  pdf.setProperties({
    title: doc.title,
    subject: doc.subtitle || doc.category,
    creator: "Zorvia Notes AI PDF Generator",
  });

  const totalPages = pageCanvases.length;
  const previewDataUrls: string[] = [];

  for (let i = 0; i < totalPages; i++) {
    const c = pageCanvases[i];
    const ctx = c.getContext("2d")!;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // Subtle outer print frame
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 0.75;
    ctx.strokeRect(18, 18, A4_WIDTH - 36, A4_HEIGHT - 36);

    // Running Header on pages 2+
    if (i > 0) {
      ctx.font = `600 11px ${fontStack}`;
      ctx.fillStyle = theme.mutedText;
      drawLineText(
        ctx,
        cleanInlineMarkdown(doc.title).slice(0, 70),
        marginX,
        26,
        contentW,
        textAlign,
        dir
      );
      ctx.font = `600 10px ${fontStack}`;
      drawLineText(ctx, "Zorvia Notes", marginX, 27, contentW, isRtl ? "left" : "right", "ltr");
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(marginX, 46);
      ctx.lineTo(A4_WIDTH - marginX, 46);
      ctx.stroke();
    }

    // Footer + Page Numbering on EVERY page
    const footerLineY = A4_HEIGHT - 46;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(marginX, footerLineY);
    ctx.lineTo(A4_WIDTH - marginX, footerLineY);
    ctx.stroke();

    ctx.font = `600 11px ${fontStack}`;
    ctx.fillStyle = theme.mutedText;
    drawLineText(
      ctx,
      formatArabicOrEnglishPageNum(i, totalPages, dir),
      marginX,
      footerLineY + 10,
      contentW,
      "center",
      dir
    );
    ctx.font = `500 9.5px ${fontStack}`;
    drawLineText(
      ctx,
      doc.includeImages ? "Zorvia AI • Illustrated PDF" : "Zorvia AI • Smart PDF",
      marginX,
      footerLineY + 11,
      contentW,
      isRtl ? "left" : "right",
      "ltr"
    );

    const jpegUrl = c.toDataURL("image/jpeg", 0.92);
    if (i > 0) pdf.addPage("a4", "portrait");
    pdf.addImage(jpegUrl, "JPEG", 0, 0, A4_MM_WIDTH, A4_MM_HEIGHT, undefined, "FAST");

    if (i < 24) {
      previewDataUrls.push(c.toDataURL("image/jpeg", 0.68));
    }

    // Free memory right away
    c.width = 0;
    c.height = 0;
    await new Promise((r) => setTimeout(r, 0));
  }

  onProgress?.(100, isRtl ? "تم إنشاء ملف PDF الاحترافي بنجاح!" : "PDF generated successfully!");

  return {
    blob: pdf.output("blob"),
    fileName: `${sanitizePdfFileName(doc.title)}.pdf`,
    pageCount: totalPages,
    previewDataUrls,
  };
}

/**
 * Compresses & normalizes a user-selected image file from phone/tablet gallery
 * into a safe in-memory data URL while preserving its natural aspect ratio.
 */
export async function readAndOptimizeImageFile(
  file: File,
  maxDim = 1600
): Promise<{ dataUrl: string; naturalWidth: number; naturalHeight: number; name: string }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("IMAGE_READ_FAILED"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("IMAGE_READ_ERROR"));
    reader.readAsDataURL(file);
  });

  const img = await loadHtmlImage(rawDataUrl);
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  // Keep PNG for alpha transparency, JPEG for photographs
  const isPng = file.type === "image/png" || file.type === "image/webp";
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { dataUrl: rawDataUrl, naturalWidth: srcW, naturalHeight: srcH, name: file.name };
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const outUrl = isPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.88);
  canvas.width = 0;
  canvas.height = 0;

  return {
    dataUrl: outUrl,
    naturalWidth: targetW,
    naturalHeight: targetH,
    name: file.name || "image",
  };
}

/**
 * Opens any generated PDF Blob directly inside Zorvia Notes as a real editable notebook
 * using the existing pdfEngine without touching the writing engine.
 */
export async function openGeneratedPdfInEditor(
  blob: Blob,
  title: string
): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const doc = await openPdfDocumentFromBuffer(buffer);
  const { notebook } = await createNotebookFromPdf({
    rawBuffer: buffer,
    pdfDoc: doc,
    fileName: `${sanitizePdfFileName(title)}.pdf`,
    title: title.trim() || "مستند PDF",
    isEncrypted: false,
    coverDesignId: "midnight-gold",
  });
  return notebook.id;
}

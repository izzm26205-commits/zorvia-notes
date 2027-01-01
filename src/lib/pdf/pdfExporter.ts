import type { PDFDocumentProxy } from "pdfjs-dist";
import { getBrushById } from "@/lib/brushes/penCatalog";
import { renderStrokesToCanvas } from "@/lib/brushes/strokeRenderer";
import { getCurrentOwnerUserId, getZorviaDb, type PageRecord, type StrokeRecord } from "@/lib/db/zorviaDb";
import {
  clampRenderDimensions,
  getPdfDocumentById,
  renderPdfPageToCanvas,
} from "@/lib/pdf/pdfEngine";
import {
  computeUnifiedExportBounds,
  drawMarginBackdropToCanvas,
  resolvePdfMarginConfig,
  resolvePdfWorkspaceMode,
} from "@/lib/pdf/pdfMarginConfig";
import { getTemplateById, isDarkPaperColor } from "@/lib/templates/paperTemplates";

export interface ExportAnnotatedPdfOptions {
  notebookId: string;
  notebookTitle?: string;
  exportScale?: number;
  pdfDocOverrides?: Map<string, PDFDocumentProxy>;
  onProgress?: (current: number, total: number, label: string) => void;
  isCancelled?: () => boolean;
}

export interface ExportAnnotatedPdfResult {
  blob: Blob;
  fileName: string;
  pageCount: number;
  cancelled: boolean;
}

const MAX_EXPORT_DIM = 2400;
const MAX_EXPORT_PIXELS = 5_200_000;

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "Zorvia-Notes";
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawBlankTemplateBackground(
  ctx: CanvasRenderingContext2D,
  page: PageRecord,
  scale: number
): void {
  const w = page.width * scale;
  const h = page.height * scale;
  const tpl = getTemplateById(page.templateId);
  const bg = page.backgroundColor || tpl.defaultBg || "#FFFFFF";
  const dark = isDarkPaperColor(bg);
  const op = Math.max(0.08, Math.min(1, page.paperLineOpacity ?? 1));
  const stepMm = Math.max(4, Math.min(20, page.paperSpacingMm ?? tpl.defaultSpacingMm ?? 8));
  const step = stepMm * 3.5 * scale;

  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const lineColor = dark
    ? `rgba(196, 181, 253, ${(0.24 * op).toFixed(3)})`
    : `rgba(71, 85, 105, ${(0.25 * op).toFixed(3)})`;
  const strongColor = dark
    ? `rgba(196, 181, 253, ${(0.42 * op).toFixed(3)})`
    : `rgba(51, 65, 85, ${(0.42 * op).toFixed(3)})`;
  const marginColor = dark
    ? `rgba(244, 114, 182, ${(0.44 * op).toFixed(3)})`
    : `rgba(239, 68, 68, ${(0.42 * op).toFixed(3)})`;
  const dotColor = dark
    ? `rgba(216, 180, 254, ${(0.38 * op).toFixed(3)})`
    : `rgba(71, 85, 105, ${(0.4 * op).toFixed(3)})`;

  const tid = page.templateId || "blank";
  ctx.lineWidth = Math.max(1, 0.9 * scale);

  if (tid === "dot-grid" || tid === "bullet-journal") {
    const cell = step * 0.88;
    const r = Math.max(1, 1.45 * scale);
    ctx.fillStyle = dotColor;
    for (let y = cell * 0.5; y < h; y += cell) {
      for (let x = cell * 0.5; x < w; x += cell) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (tid === "bullet-journal") {
      ctx.strokeStyle = strongColor;
      ctx.strokeRect(w * 0.04, h * 0.05, w * 0.92, h * 0.9);
    }
  } else if (
    tid === "grid" ||
    tid === "small-grid" ||
    tid === "large-grid" ||
    tid === "math-grid" ||
    tid === "arch-blueprint"
  ) {
    const cell =
      tid === "small-grid"
        ? Math.max(6 * scale, step * 0.55)
        : tid === "large-grid"
          ? step * 1.3
          : tid === "math-grid"
            ? Math.max(8 * scale, step * 0.5)
            : step * 0.85;
    const majorEvery = tid === "math-grid" ? 4 : tid === "arch-blueprint" ? 5 : 0;

    ctx.beginPath();
    ctx.strokeStyle = lineColor;
    let xi = 0;
    for (let x = 0; x <= w; x += cell, xi++) {
      if (majorEvery > 0 && xi % majorEvery === 0) continue;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    let yi = 0;
    for (let y = 0; y <= h; y += cell, yi++) {
      if (majorEvery > 0 && yi % majorEvery === 0) continue;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    if (majorEvery > 0) {
      ctx.beginPath();
      ctx.strokeStyle = strongColor;
      ctx.lineWidth = Math.max(1.2, 1.4 * scale);
      for (let x = 0; x <= w; x += cell * majorEvery) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y <= h; y += cell * majorEvery) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
    }
  } else if (tid === "cornell") {
    const headerH = h * (92 / 720);
    const footerY = h * (590 / 720);
    const cueX = w * 0.27;
    ctx.fillStyle = dark ? "rgba(167,139,250,0.07)" : "rgba(99,102,241,0.045)";
    ctx.fillRect(0, 0, w, headerH);
    ctx.fillRect(0, footerY, w, h - footerY);
    ctx.strokeStyle = lineColor;
    ctx.beginPath();
    const lineGap = Math.max(18 * scale, step);
    for (let y = headerH + lineGap; y < footerY; y += lineGap) {
      ctx.moveTo(cueX, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.strokeStyle = strongColor;
    ctx.lineWidth = Math.max(1.4, 1.6 * scale);
    ctx.beginPath();
    ctx.moveTo(0, headerH);
    ctx.lineTo(w, headerH);
    ctx.moveTo(0, footerY);
    ctx.lineTo(w, footerY);
    ctx.stroke();
    ctx.strokeStyle = marginColor;
    ctx.beginPath();
    ctx.moveTo(cueX, headerH);
    ctx.lineTo(cueX, footerY);
    ctx.stroke();
  } else if (
    tid.includes("ruled") ||
    tid === "lined" ||
    tid === "freeform-diary" ||
    tid === "dictation-paper" ||
    tid === "arabic-calligraphy" ||
    tid === "primary-school" ||
    tid === "oled-dark-paper" ||
    tid === "lecture-summary" ||
    tid === "margin-notes"
  ) {
    const lineStep =
      tid === "wide-ruled"
        ? step * 1.25
        : tid === "college-ruled"
          ? Math.max(10 * scale, step * 0.78)
          : step;
    ctx.strokeStyle = lineColor;
    ctx.beginPath();
    for (let y = lineStep; y < h; y += lineStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    if (tid === "college-ruled" || tid === "wide-ruled" || tid === "margin-ruled") {
      ctx.strokeStyle = marginColor;
      ctx.lineWidth = Math.max(1.2, 1.4 * scale);
      ctx.beginPath();
      const mx = tid === "margin-ruled" ? w * 0.08 : 64 * scale;
      ctx.moveTo(mx, 0);
      ctx.lineTo(mx, h);
      if (tid === "margin-ruled") {
        ctx.moveTo(w * 0.92, 0);
        ctx.lineTo(w * 0.92, h);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): void {
  const paragraphs = text.split(/\r?\n/);
  let curY = y;
  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let line = "";
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, curY);
        line = words[i];
        curY += lineHeight;
      } else {
        line = test;
      }
    }
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
}

async function drawPageOverlays(
  ctx: CanvasRenderingContext2D,
  page: PageRecord,
  scale: number,
  isDark: boolean
): Promise<void> {
  // Stamps (calculator results / graphs)
  if (page.stamps && page.stamps.length > 0) {
    for (const stamp of page.stamps) {
      ctx.save();
      const sx = stamp.x * scale;
      const sy = stamp.y * scale;
      const sw = stamp.width * scale;
      const sh = stamp.height * scale;
      if (stamp.imageDataUrl) {
        try {
          const img = await loadImage(stamp.imageDataUrl);
          ctx.drawImage(img, sx, sy, sw, sh);
          ctx.restore();
          continue;
        } catch {
          // fallback to card rendering
        }
      }
      ctx.fillStyle = isDark ? "rgba(15,23,42,0.9)" : "rgba(248,250,252,0.95)";
      ctx.strokeStyle = isDark ? "rgba(139,92,246,0.55)" : "rgba(99,102,241,0.45)";
      ctx.lineWidth = Math.max(1, 1.2 * scale);
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.fillStyle = isDark ? "#F8FAFC" : "#0F172A";
      ctx.font = `bold ${Math.round(13 * scale)}px sans-serif`;
      ctx.fillText(stamp.title || "Calc", sx + 10 * scale, sy + 22 * scale);
      ctx.font = `${Math.round(15 * scale)}px monospace`;
      ctx.fillText(stamp.resultText || "", sx + 10 * scale, sy + 48 * scale);
      ctx.restore();
    }
  }

  // Legacy text content
  const legacyText = (page.textContent ?? "").trim();
  if (legacyText) {
    ctx.save();
    ctx.fillStyle = isDark ? "#F1F5F9" : "#1E293B";
    const fontSize = Math.round(16 * scale);
    ctx.font = `500 ${fontSize}px sans-serif`;
    ctx.textBaseline = "top";
    drawWrappedText(
      ctx,
      legacyText,
      36 * scale,
      36 * scale,
      Math.max(120, (page.width - 72) * scale),
      fontSize * 1.55
    );
    ctx.restore();
  }

  // World-space Text Boxes
  if (page.textBoxes && page.textBoxes.length > 0) {
    for (const box of page.textBoxes) {
      const content = (box.text ?? "").trim();
      if (!content) continue;
      ctx.save();
      const fontSize = Math.max(10, box.fontSize || 20) * scale;
      ctx.fillStyle = box.color || (isDark ? "#FFFFFF" : "#0F172A");
      ctx.font = `600 ${Math.round(fontSize)}px sans-serif`;
      ctx.textBaseline = "top";
      drawWrappedText(
        ctx,
        content,
        box.x * scale,
        box.y * scale,
        Math.max(80, (box.width || 240) * scale),
        fontSize * 1.38
      );
      ctx.restore();
    }
  }
}

export async function exportNotebookToAnnotatedPdf(
  options: ExportAnnotatedPdfOptions
): Promise<ExportAnnotatedPdfResult> {
  const {
    notebookId,
    notebookTitle,
    exportScale = 2,
    pdfDocOverrides,
    onProgress,
    isCancelled,
  } = options;

  const db = getZorviaDb();
  const ownerId = getCurrentOwnerUserId();
  const [notebook, pages, allStrokes] = await Promise.all([
    db.notebooks.get(notebookId),
    db.pages.where("notebookId").equals(notebookId).sortBy("pageNumber"),
    db.strokes.where("notebookId").equals(notebookId).toArray(),
  ]);

  if (!notebook || (notebook.ownerUserId && notebook.ownerUserId !== ownerId)) {
    throw new Error("غير مصرح بتصدير هذا الدفتر.");
  }

  if (!pages || pages.length === 0) {
    throw new Error("لا توجد صفحات في هذا الدفتر لتصديرها.");
  }

  // Group strokes by pageId sorted chronologically (exact render order)
  const strokesByPage = new Map<string, StrokeRecord[]>();
  for (const s of allStrokes) {
    const arr = strokesByPage.get(s.pageId) ?? [];
    arr.push(s);
    strokesByPage.set(s.pageId, arr);
  }
  for (const arr of strokesByPage.values()) {
    arr.sort((a, b) => a.createdAt - b.createdAt);
  }

  // Load any referenced PDF documents once
  const pdfDocsMap = new Map<string, PDFDocumentProxy>();
  const uniquePdfIds = Array.from(
    new Set(
      pages
        .map((p) => p.pdfDocId)
        .filter((id): id is string => Boolean(id))
    )
  );
  for (const pdfDocId of uniquePdfIds) {
    if (pdfDocOverrides?.has(pdfDocId)) {
      pdfDocsMap.set(pdfDocId, pdfDocOverrides.get(pdfDocId)!);
    } else {
      const { doc } = await getPdfDocumentById(pdfDocId);
      pdfDocsMap.set(pdfDocId, doc);
    }
  }

  const { jsPDF } = await import("jspdf");
  const first = pages[0];
  const firstIsPdf =
    first.pageType === "pdf" ||
    Boolean(first.pdfDocId) ||
    Boolean(first.pdfBackgroundDataUrl);
  const firstBounds = firstIsPdf
    ? computeUnifiedExportBounds(
        first,
        strokesByPage.get(first.id) ?? [],
        resolvePdfMarginConfig(first),
        resolvePdfWorkspaceMode(first, notebook)
      )
    : { width: first.width, height: first.height };
  const firstOrientation =
    firstBounds.width > firstBounds.height ? "landscape" : "portrait";
  const pdfOut = new jsPDF({
    orientation: firstOrientation,
    unit: "px",
    format: [firstBounds.width, firstBounds.height],
    compress: true,
    hotfixes: ["px_scaling"],
  });

  // Reusable scratch canvases for crisp layer compositing (minimal memory footprint!)
  const pageCanvas = document.createElement("canvas");
  const hlCanvas = document.createElement("canvas");
  const inkCanvas = document.createElement("canvas");
  const pdfScratchCanvas = document.createElement("canvas");

  const total = pages.length;
  for (let i = 0; i < total; i++) {
    if (isCancelled?.()) {
      return {
        blob: new Blob([], { type: "application/pdf" }),
        fileName: `${sanitizeFileName(notebookTitle || notebook?.title || "Zorvia-Notes")}-Annotated.pdf`,
        pageCount: i,
        cancelled: true,
      };
    }

    const pg = pages[i];
    const pageStrokes = strokesByPage.get(pg.id) ?? [];
    const isPdfPage =
      pg.pageType === "pdf" || Boolean(pg.pdfDocId) || Boolean(pg.pdfBackgroundDataUrl);
    const marginCfg = isPdfPage ? resolvePdfMarginConfig(pg) : null;
    const pageMode = isPdfPage ? resolvePdfWorkspaceMode(pg, notebook) : "pdf-only";
    const bounds = isPdfPage
      ? computeUnifiedExportBounds(pg, pageStrokes, marginCfg, pageMode)
      : {
          minX: 0,
          minY: 0,
          maxX: pg.width,
          maxY: pg.height,
          width: pg.width,
          height: pg.height,
          pdfOffsetX: 0,
          pdfOffsetY: 0,
          expanded: false,
        };
    const useExpandedCanvas = isPdfPage && bounds.expanded;
    const offsetX = bounds.pdfOffsetX;
    const offsetY = bounds.pdfOffsetY;
    const outLogicalW = bounds.width;
    const outLogicalH = bounds.height;
    const orientation = outLogicalW > outLogicalH ? "landscape" : "portrait";

    if (i > 0) {
      pdfOut.addPage([outLogicalW, outLogicalH], orientation);
    }

    const pageLabel = useExpandedCanvas
      ? `تصدير صفحة PDF مع السبورة والرسومات ${i + 1} / ${total}...`
      : pg.pageType === "pdf"
        ? `تصدير صفحة PDF ${i + 1} / ${total}...`
        : `تصدير صفحة إضافية ${i + 1} / ${total}...`;
    onProgress?.(i + 1, total, pageLabel);

    const clampFactor = clampRenderDimensions(
      outLogicalW * exportScale,
      outLogicalH * exportScale,
      MAX_EXPORT_DIM,
      MAX_EXPORT_PIXELS
    );
    const scale = exportScale * clampFactor;
    const pixelW = Math.max(1, Math.round(outLogicalW * scale));
    const pixelH = Math.max(1, Math.round(outLogicalH * scale));
    const pdfPixelX = Math.round(offsetX * scale);
    const pdfPixelY = Math.round(offsetY * scale);
    const pdfPixelW = Math.round(pg.width * scale);
    const pdfPixelH = Math.round(pg.height * scale);

    pageCanvas.width = pixelW;
    pageCanvas.height = pixelH;
    const pCtx = pageCanvas.getContext("2d", { alpha: false });
    if (!pCtx) continue;

    const isDarkMargin = useExpandedCanvas
      ? isDarkPaperColor(marginCfg?.color ?? "#FDF6E3")
      : false;
    const isDark = !isPdfPage && isDarkPaperColor(pg.backgroundColor);

    // 1. Base Layer: Infinite surround / split backdrop + PDF page OR standard PDF OR blank template page
    pCtx.setTransform(1, 0, 0, 1, 0, 0);
    if (useExpandedCanvas && marginCfg) {
      drawMarginBackdropToCanvas(
        pCtx,
        outLogicalW,
        outLogicalH,
        marginCfg.color,
        marginCfg.pattern,
        scale,
        offsetX,
        offsetY
      );
      // Soft frame around original PDF sheet so margins and whiteboard read cleanly
      pCtx.save();
      pCtx.shadowColor = "rgba(0,0,0,0.28)";
      pCtx.shadowBlur = Math.max(4, 16 * scale);
      pCtx.fillStyle = "#FFFFFF";
      pCtx.fillRect(pdfPixelX, pdfPixelY, pdfPixelW, pdfPixelH);
      pCtx.restore();
    } else {
      pCtx.fillStyle = isPdfPage ? "#FFFFFF" : pg.backgroundColor || "#FFFFFF";
      pCtx.fillRect(0, 0, pixelW, pixelH);
    }

    if (pg.pdfDocId && pg.pdfSourcePageNumber && pdfDocsMap.has(pg.pdfDocId)) {
      await renderPdfPageToCanvas({
        pdfDoc: pdfDocsMap.get(pg.pdfDocId)!,
        sourcePageNumber: pg.pdfSourcePageNumber,
        canvas: pdfScratchCanvas,
        logicalWidth: pg.width,
        logicalHeight: pg.height,
        scaleMultiplier: scale,
        rotation: pg.pdfRotation ?? 0,
        maxDim: MAX_EXPORT_DIM,
        maxPixels: MAX_EXPORT_PIXELS,
      });
      pCtx.drawImage(pdfScratchCanvas, pdfPixelX, pdfPixelY, pdfPixelW, pdfPixelH);
    } else if (pg.pdfBackgroundDataUrl) {
      try {
        const bgImg = await loadImage(pg.pdfBackgroundDataUrl);
        pCtx.drawImage(bgImg, pdfPixelX, pdfPixelY, pdfPixelW, pdfPixelH);
      } catch {
        // leave white base if legacy image fails
      }
    } else {
      drawBlankTemplateBackground(pCtx, pg, scale);
    }

    if (useExpandedCanvas) {
      pCtx.save();
      pCtx.strokeStyle = isDarkMargin ? "rgba(148,163,184,0.35)" : "rgba(15,23,42,0.18)";
      pCtx.lineWidth = Math.max(1, scale);
      pCtx.strokeRect(pdfPixelX, pdfPixelY, pdfPixelW, pdfPixelH);
      pCtx.restore();
    }

    // 2. Ink & Highlighter Layer using REAL strokeRenderer (all 36+ pens preserved!)
    if (pageStrokes.length > 0) {
      const highlights: StrokeRecord[] = [];
      const inks: StrokeRecord[] = [];
      for (const s of pageStrokes) {
        const brush = getBrushById(s.brushId);
        const layer = s.layer ?? brush.layer;
        if (layer === "highlight") highlights.push(s);
        else inks.push(s);
      }

      const camera =
        offsetX !== 0 || offsetY !== 0
          ? { panX: offsetX, panY: offsetY, zoom: 1 }
          : undefined;

      if (highlights.length > 0) {
        hlCanvas.width = pixelW;
        hlCanvas.height = pixelH;
        const hlCtx = hlCanvas.getContext("2d");
        if (hlCtx) {
          renderStrokesToCanvas(hlCtx, highlights, outLogicalW, outLogicalH, scale, isDark, camera);
          if (useExpandedCanvas && isDarkMargin) {
            // Multiply inside white PDF sheet, screen on dark surround/whiteboard
            pCtx.save();
            pCtx.beginPath();
            pCtx.rect(pdfPixelX, pdfPixelY, pdfPixelW, pdfPixelH);
            pCtx.clip();
            pCtx.globalCompositeOperation = "multiply";
            pCtx.drawImage(hlCanvas, 0, 0, pixelW, pixelH);
            pCtx.restore();

            pCtx.save();
            pCtx.beginPath();
            pCtx.rect(0, 0, pixelW, pixelH);
            pCtx.rect(pdfPixelX, pdfPixelY, pdfPixelW, pdfPixelH);
            pCtx.clip("evenodd");
            pCtx.globalCompositeOperation = "screen";
            pCtx.drawImage(hlCanvas, 0, 0, pixelW, pixelH);
            pCtx.restore();
          } else {
            pCtx.save();
            pCtx.globalCompositeOperation = isDark ? "screen" : "multiply";
            pCtx.drawImage(hlCanvas, 0, 0, pixelW, pixelH);
            pCtx.restore();
          }
        }
      }

      if (inks.length > 0) {
        inkCanvas.width = pixelW;
        inkCanvas.height = pixelH;
        const inkCtx = inkCanvas.getContext("2d");
        if (inkCtx) {
          renderStrokesToCanvas(inkCtx, inks, outLogicalW, outLogicalH, scale, isDark, camera);
          pCtx.drawImage(inkCanvas, 0, 0, pixelW, pixelH);
        }
      }
    }

    // 3. Stamps, text boxes, legacy notes (translated to match PDF position inside expanded workspace)
    pCtx.save();
    if (offsetX !== 0 || offsetY !== 0) {
      pCtx.translate(pdfPixelX, pdfPixelY);
    }
    await drawPageOverlays(pCtx, pg, scale, isDark);
    pCtx.restore();

    // Embed into NEW PDF
    const dataUrl = pageCanvas.toDataURL("image/jpeg", 0.92);
    pdfOut.addImage(dataUrl, "JPEG", 0, 0, outLogicalW, outLogicalH, undefined, "FAST");

    // Yield briefly so UI remains responsive during large exports
    await new Promise((r) => setTimeout(r, 0));
  }

  // Free scratch canvas memory immediately
  pageCanvas.width = 0;
  pageCanvas.height = 0;
  hlCanvas.width = 0;
  hlCanvas.height = 0;
  inkCanvas.width = 0;
  inkCanvas.height = 0;
  pdfScratchCanvas.width = 0;
  pdfScratchCanvas.height = 0;

  const blob = pdfOut.output("blob");
  const fileName = `${sanitizeFileName(notebookTitle || notebook?.title || "Zorvia-Notes")}-Annotated.pdf`;
  return { blob, fileName, pageCount: total, cancelled: false };
}

export async function exportRawPdfDocument(
  pdfDoc: PDFDocumentProxy,
  fileNameBase: string,
  onProgress?: (current: number, total: number, label: string) => void
): Promise<ExportAnnotatedPdfResult> {
  const { jsPDF } = await import("jspdf");
  const total = pdfDoc.numPages;
  const firstPage = await pdfDoc.getPage(1);
  const firstVp = firstPage.getViewport({ scale: 1 });
  const firstOri = firstVp.width > firstVp.height ? "landscape" : "portrait";

  const pdfOut = new jsPDF({
    orientation: firstOri,
    unit: "px",
    format: [firstVp.width, firstVp.height],
    compress: true,
    hotfixes: ["px_scaling"],
  });

  const scratch = document.createElement("canvas");
  for (let i = 1; i <= total; i++) {
    onProgress?.(i, total, `تصدير صفحة ${i} / ${total}...`);
    const page = await pdfDoc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    if (i > 1) {
      pdfOut.addPage([vp.width, vp.height], vp.width > vp.height ? "landscape" : "portrait");
    }
    await renderPdfPageToCanvas({
      pdfDoc,
      sourcePageNumber: i,
      canvas: scratch,
      logicalWidth: vp.width,
      logicalHeight: vp.height,
      scaleMultiplier: 1.75,
      maxDim: MAX_EXPORT_DIM,
      maxPixels: MAX_EXPORT_PIXELS,
    });
    pdfOut.addImage(
      scratch.toDataURL("image/jpeg", 0.92),
      "JPEG",
      0,
      0,
      vp.width,
      vp.height,
      undefined,
      "FAST"
    );
    await new Promise((r) => setTimeout(r, 0));
  }
  scratch.width = 0;
  scratch.height = 0;

  return {
    blob: pdfOut.output("blob"),
    fileName: `${sanitizeFileName(fileNameBase || "Document")}-Zorvia.pdf`,
    pageCount: total,
    cancelled: false,
  };
}

export function downloadPdfBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function shareOrDownloadPdfBlob(
  blob: Blob,
  fileName: string,
  title?: string
): Promise<"shared" | "downloaded"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      const file = new File([blob], fileName, { type: "application/pdf" });
      if (
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: title || fileName,
          files: [file],
        });
        return "shared";
      }
    } catch (err) {
      // User cancelled share sheet or platform refused; fall back only if unsupported
      const name = (err as { name?: string })?.name;
      if (name === "AbortError") {
        return "shared";
      }
    }
  }
  downloadPdfBlob(blob, fileName);
  return "downloaded";
}

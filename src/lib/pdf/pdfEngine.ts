import type {
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
} from "pdfjs-dist";
import { getCoverById } from "@/lib/covers/notebookCovers";
import { genId, syncStorageUsedBytes } from "@/lib/db/workspaceService";
import {
  getZorviaDb,
  type NotebookRecord,
  type PageOrientation,
  type PageRecord,
  type PdfDocumentRecord,
} from "@/lib/db/zorviaDb";

export const PDF_WORKER_SRC = "/pdf.worker.min.mjs";
const MAX_CANVAS_DIM = 3200;
const MAX_CANVAS_PIXELS = 8_000_000;
const LOGICAL_LONG_SIDE = 1123;

export type PdfErrorKind =
  | "password-required"
  | "password-incorrect"
  | "corrupted"
  | "empty"
  | "cancelled"
  | "not-found"
  | "unknown";

export class PdfEngineError extends Error {
  kind: PdfErrorKind;
  pdfDocId?: string;
  constructor(kind: PdfErrorKind, message: string, pdfDocId?: string) {
    super(message);
    this.name = "PdfEngineError";
    this.kind = kind;
    this.pdfDocId = pdfDocId;
  }
}

type PdfJsModule = typeof import("pdfjs-dist");

let pdfjsModulePromise: Promise<PdfJsModule> | null = null;

// Cache live PDFDocumentProxy objects in memory keyed by pdfDocId
const pdfDocCache = new Map<string, PDFDocumentProxy>();
const pdfDocLoadPromises = new Map<string, Promise<PDFDocumentProxy>>();

export async function loadPdfJs(): Promise<PdfJsModule> {
  if (typeof window === "undefined") {
    throw new PdfEngineError("unknown", "PDF engine is only available in browser contexts.");
  }
  if (!pdfjsModulePromise) {
    pdfjsModulePromise = import("pdfjs-dist").then((mod) => {
      // Strictly local offline worker so web & Android WebView never hit external CDN
      mod.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
      return mod;
    });
  }
  return pdfjsModulePromise;
}

export function isLikelyValidPdfBytes(bytes: Uint8Array): boolean {
  if (!bytes || bytes.byteLength < 8) return false;
  // Per PDF spec, %PDF- header must appear within the first 1024 bytes
  const scanLimit = Math.min(bytes.byteLength - 4, 1024);
  for (let i = 0; i <= scanLimit; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

export function classifyPdfError(err: unknown, pdfDocId?: string): PdfEngineError {
  if (err instanceof PdfEngineError) {
    if (pdfDocId && !err.pdfDocId) err.pdfDocId = pdfDocId;
    return err;
  }
  const e = err as { name?: string; code?: number; message?: string } | null;
  const name = e?.name ?? "";
  const msg = e?.message ?? "";

  if (name === "RenderingCancelledException" || name === "AbortError") {
    return new PdfEngineError("cancelled", "Rendering cancelled.", pdfDocId);
  }
  if (name === "PasswordException") {
    // pdfjs PasswordResponses: NEED_PASSWORD = 1, INCORRECT_PASSWORD = 2
    if (e?.code === 2 || /incorrect/i.test(msg)) {
      return new PdfEngineError(
        "password-incorrect",
        "كلمة المرور غير صحيحة. يرجى المحاولة مرة أخرى.",
        pdfDocId
      );
    }
    return new PdfEngineError(
      "password-required",
      "هذا الملف محمي بكلمة مرور. يرجى إدخال كلمة المرور لفتحه.",
      pdfDocId
    );
  }
  if (
    name === "InvalidPDFException" ||
    name === "FormatError" ||
    name === "MissingPDFException" ||
    /invalid pdf|corrupt|no pdf header/i.test(msg)
  ) {
    return new PdfEngineError(
      "corrupted",
      "ملف PDF تالف أو غير صالح ولا يمكن قراءته.",
      pdfDocId
    );
  }
  return new PdfEngineError(
    "unknown",
    msg ? `تعذر فتح ملف PDF: ${msg}` : "تعذر فتح ملف PDF غير معروف.",
    pdfDocId
  );
}

export function cachePdfDoc(pdfDocId: string, doc: PDFDocumentProxy): void {
  const existing = pdfDocCache.get(pdfDocId);
  if (existing && existing !== doc) {
    existing.cleanup(false).catch(() => {});
  }
  pdfDocCache.set(pdfDocId, doc);
}

export function getCachedPdfDoc(pdfDocId: string): PDFDocumentProxy | null {
  return pdfDocCache.get(pdfDocId) ?? null;
}

export function evictCachedPdfDoc(pdfDocId: string): void {
  pdfDocLoadPromises.delete(pdfDocId);
  const existing = pdfDocCache.get(pdfDocId);
  if (existing) {
    pdfDocCache.delete(pdfDocId);
    existing.cleanup(false).catch(() => {});
  }
}

export async function openPdfDocumentFromBuffer(
  rawBuffer: ArrayBuffer,
  password?: string
): Promise<PDFDocumentProxy> {
  if (!rawBuffer || rawBuffer.byteLength === 0) {
    throw new PdfEngineError("empty", "ملف PDF فارغ (0 بايت).");
  }
  // Always clone before handing to PDF.js worker because workers transfer/detach buffers!
  const copy = new Uint8Array(rawBuffer.slice(0));
  if (!isLikelyValidPdfBytes(copy)) {
    throw new PdfEngineError(
      "corrupted",
      "الملف المحدد ليس مستند PDF صالحاً أو أن محتواه تالف."
    );
  }

  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: copy,
    password: password || undefined,
    useSystemFonts: true,
    stopAtErrors: false,
  });

  try {
    const doc = await loadingTask.promise;
    if (!doc || doc.numPages < 1) {
      throw new PdfEngineError("corrupted", "المستند لا يحتوي على أي صفحات قابلة للعرض.");
    }
    return doc;
  } catch (err) {
    try {
      await loadingTask.destroy();
    } catch {
      // ignore destroy errors
    }
    throw classifyPdfError(err);
  }
}

export async function getPdfDocumentById(
  pdfDocId: string,
  password?: string
): Promise<{ doc: PDFDocumentProxy; record: PdfDocumentRecord }> {
  const db = getZorviaDb();
  const record = await db.pdfDocuments.get(pdfDocId);
  if (!record) {
    throw new PdfEngineError("not-found", "بيانات ملف PDF غير موجودة في التخزين المحلي.", pdfDocId);
  }

  // If password is explicitly provided, reopen cleanly with it
  if (password === undefined) {
    const cached = pdfDocCache.get(pdfDocId);
    if (cached) {
      return { doc: cached, record };
    }
    const pending = pdfDocLoadPromises.get(pdfDocId);
    if (pending) {
      const doc = await pending;
      return { doc, record };
    }
  }

  const loadPromise = (async () => {
    const buffer = await record.data.arrayBuffer();
    try {
      const doc = await openPdfDocumentFromBuffer(buffer, password);
      cachePdfDoc(pdfDocId, doc);
      return doc;
    } catch (err) {
      throw classifyPdfError(err, pdfDocId);
    } finally {
      pdfDocLoadPromises.delete(pdfDocId);
    }
  })();

  if (password === undefined) {
    pdfDocLoadPromises.set(pdfDocId, loadPromise);
  }
  const doc = await loadPromise;
  return { doc, record };
}

export function normalizeLogicalPageSize(
  pdfWidthPt: number,
  pdfHeightPt: number
): { width: number; height: number; orientation: PageOrientation } {
  const safeW = Math.max(1, Number.isFinite(pdfWidthPt) ? pdfWidthPt : 595.28);
  const safeH = Math.max(1, Number.isFinite(pdfHeightPt) ? pdfHeightPt : 841.89);
  const orientation: PageOrientation = safeW > safeH ? "landscape" : "portrait";
  const maxSide = Math.max(safeW, safeH);
  const ratio = LOGICAL_LONG_SIDE / maxSide;
  const width = Math.max(240, Math.round(safeW * ratio));
  const height = Math.max(240, Math.round(safeH * ratio));
  return { width, height, orientation };
}

export function clampRenderDimensions(
  targetWidth: number,
  targetHeight: number,
  maxDim = MAX_CANVAS_DIM,
  maxPixels = MAX_CANVAS_PIXELS
): number {
  let factor = 1;
  if (targetWidth > maxDim) factor = Math.min(factor, maxDim / targetWidth);
  if (targetHeight > maxDim) factor = Math.min(factor, maxDim / targetHeight);
  const total = targetWidth * targetHeight;
  if (total * factor * factor > maxPixels) {
    factor = Math.min(factor, Math.sqrt(maxPixels / total));
  }
  return Math.max(0.25, factor);
}

export interface RenderPdfPageOptions {
  pdfDoc: PDFDocumentProxy;
  sourcePageNumber: number;
  canvas: HTMLCanvasElement;
  logicalWidth: number;
  logicalHeight: number;
  scaleMultiplier: number; // e.g., dpr * zoom or exportScale
  rotation?: number;
  maxDim?: number;
  maxPixels?: number;
  onTaskCreated?: (task: RenderTask | null) => void;
  isCancelled?: () => boolean;
}

export async function renderPdfPageToCanvas(
  options: RenderPdfPageOptions
): Promise<{ status: "rendered" | "cancelled"; width: number; height: number }> {
  const {
    pdfDoc,
    sourcePageNumber,
    canvas,
    logicalWidth,
    logicalHeight,
    scaleMultiplier,
    rotation = 0,
    maxDim = MAX_CANVAS_DIM,
    maxPixels = MAX_CANVAS_PIXELS,
    onTaskCreated,
    isCancelled,
  } = options;

  const safePageNum = Math.max(1, Math.min(pdfDoc.numPages, Math.round(sourcePageNumber)));
  let page: PDFPageProxy;
  try {
    page = await pdfDoc.getPage(safePageNum);
  } catch (err) {
    throw classifyPdfError(err);
  }

  if (isCancelled?.()) {
    onTaskCreated?.(null);
    return { status: "cancelled", width: 0, height: 0 };
  }

  const baseVp = page.getViewport({ scale: 1, rotation });
  const fitScale = Math.min(
    logicalWidth / Math.max(1, baseVp.width),
    logicalHeight / Math.max(1, baseVp.height)
  );
  const desiredScale = fitScale * Math.max(0.5, scaleMultiplier);
  const rawW = baseVp.width * desiredScale;
  const rawH = baseVp.height * desiredScale;
  const clampFactor = clampRenderDimensions(rawW, rawH, maxDim, maxPixels);
  const finalScale = desiredScale * clampFactor;

  const viewport = page.getViewport({ scale: finalScale, rotation });
  const pixelW = Math.max(1, Math.round(viewport.width));
  const pixelH = Math.max(1, Math.round(viewport.height));

  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }

  // Paint crisp white paper base so transparent PDFs NEVER render black on dark themes
  const ctx = canvas.getContext("2d", { alpha: false });
  if (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, pixelW, pixelH);
  }

  const renderTask = page.render({
    canvas,
    viewport,
  });
  onTaskCreated?.(renderTask);

  try {
    await renderTask.promise;
    return { status: "rendered", width: pixelW, height: pixelH };
  } catch (err) {
    const classified = classifyPdfError(err);
    if (classified.kind === "cancelled") {
      return { status: "cancelled", width: 0, height: 0 };
    }
    throw classified;
  } finally {
    onTaskCreated?.(null);
  }
}

export interface CreatePdfNotebookInput {
  rawBuffer: ArrayBuffer;
  pdfDoc: PDFDocumentProxy;
  fileName: string;
  title?: string;
  isEncrypted?: boolean;
  coverDesignId?: string;
  onProgress?: (current: number, total: number, label: string) => void;
  isCancelled?: () => boolean;
}

/**
 * Stores the original PDF binary once in IndexedDB (`pdfDocuments`) and creates
 * lightweight independent PageRecord entries without rasterizing all pages up front.
 * Supports huge / multi-page / scanned / encrypted PDFs with instant open speed.
 */
export async function createNotebookFromPdf(
  input: CreatePdfNotebookInput
): Promise<{ notebook: NotebookRecord; pdfDocId: string; firstPage: PageRecord }> {
  const {
    rawBuffer,
    pdfDoc,
    fileName,
    title,
    isEncrypted = false,
    coverDesignId = "midnight-gold",
    onProgress,
    isCancelled,
  } = input;

  const db = getZorviaDb();
  const now = Date.now();
  const totalPages = pdfDoc.numPages;
  const notebookId = genId("nb");
  const pdfDocId = genId("pdf");
  const cover = getCoverById(coverDesignId);
  const cleanTitle =
    (title ?? fileName.replace(/\.pdf$/i, "")).trim() || "مستند PDF";

  // Copy raw bytes into Blob cleanly without touching original buffer
  const pdfBlob = new Blob([rawBuffer.slice(0)], { type: "application/pdf" });

  const pdfRecord: PdfDocumentRecord = {
    id: pdfDocId,
    notebookId,
    fileName: fileName || `${cleanTitle}.pdf`,
    mimeType: "application/pdf",
    byteSize: pdfBlob.size,
    numPages: totalPages,
    isEncrypted,
    data: pdfBlob,
    createdAt: now,
    updatedAt: now,
  };

  // Inspect page dimensions progressively (no canvas creation!)
  const pageRecords: PageRecord[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (isCancelled?.()) {
      throw new PdfEngineError("cancelled", "تم إلغاء استيراد ملف PDF.");
    }
    if (i === 1 || i % 10 === 0 || i === totalPages) {
      onProgress?.(i, totalPages, `تجهيز صفحات الدفتر ${i} / ${totalPages}...`);
      if (i % 10 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    const page = await pdfDoc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const { width, height, orientation } = normalizeLogicalPageSize(vp.width, vp.height);

    pageRecords.push({
      id: genId("pg"),
      notebookId,
      pageNumber: i,
      pageType: "pdf",
      pdfDocId,
      pdfSourcePageNumber: i,
      pdfRotation: 0,
      templateId: "blank",
      backgroundColor: "#FFFFFF",
      orientation,
      width,
      height,
      isBookmarked: false,
      bookmarkLabel: "",
      textContent: "",
      createdAt: now + i,
      updatedAt: now + i,
    });
  }

  const firstPage = pageRecords[0];
  const notebook: NotebookRecord = {
    id: notebookId,
    title: cleanTitle,
    subjectTag: "PDF",
    folderId: null,
    coverColor: cover.primaryColor,
    coverTheme: cover.category,
    coverDesignId: cover.id,
    templateId: "blank",
    paperColor: "#FFFFFF",
    orientation: firstPage.orientation ?? "portrait",
    isFavorite: false,
    isTrashed: false,
    trashedAt: null,
    lastOpenedAt: now,
    sourcePdfDocId: pdfDocId,
    lastActivePageId: firstPage.id,
    pageCount: pageRecords.length,
    createdAt: now,
    updatedAt: now,
  };

  onProgress?.(totalPages, totalPages, "حفظ المستند محلياً في IndexedDB...");

  await db.transaction(
    "rw",
    [db.notebooks, db.pages, db.pdfDocuments],
    async () => {
      await db.pdfDocuments.put(pdfRecord);
      await db.notebooks.put(notebook);
      await db.pages.bulkPut(pageRecords);
    }
  );

  // Keep already-unlocked PDF proxy cached so opening the notebook renders page 1 immediately
  cachePdfDoc(pdfDocId, pdfDoc);

  await syncStorageUsedBytes();
  return { notebook, pdfDocId, firstPage };
}

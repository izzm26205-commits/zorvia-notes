import type {
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
} from "pdfjs-dist";
import { getCoverById } from "@/lib/covers/notebookCovers";
import { genId, syncStorageUsedBytes } from "@/lib/db/workspaceService";
import {
  getCurrentOwnerUserId,
  getZorviaDb,
  type NotebookRecord,
  type PageOrientation,
  type PageRecord,
  type PdfDocumentRecord,
} from "@/lib/db/zorviaDb";

export const PDF_WORKER_SRC = "/pdf.worker.min.mjs";
const MAX_CANVAS_DIM = 4096;
const MAX_CANVAS_PIXELS = 12_000_000;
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
type GlobalWithPdfWorker = typeof globalThis & {
  pdfjsWorker?: { WorkerMessageHandler?: unknown };
};

let pdfjsModulePromise: Promise<PdfJsModule> | null = null;
let inMemoryWorkerPromise: Promise<boolean> | null = null;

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

function isWorkerLoadError(err: unknown): boolean {
  const e = err as { name?: string; message?: string } | null;
  const msg = `${e?.name ?? ""} ${e?.message ?? ""}`;
  return /fake worker|workerSrc|failed to fetch dynamically imported module|importScripts|error loading dynamically imported|networkerror|module script|worker/i.test(
    msg
  );
}

async function enableInMemoryPdfWorker(): Promise<boolean> {
  if (typeof globalThis === "undefined") return false;
  const g = globalThis as GlobalWithPdfWorker;
  if (g.pdfjsWorker?.WorkerMessageHandler) return true;
  if (!inMemoryWorkerPromise) {
    inMemoryWorkerPromise = import(
      // @ts-expect-error pdfjs-dist ships minified ESM worker without .d.ts
      "pdfjs-dist/build/pdf.worker.min.mjs"
    )
      .then((workerMod: { WorkerMessageHandler?: unknown }) => {
        if (workerMod?.WorkerMessageHandler) {
          g.pdfjsWorker = workerMod;
          return true;
        }
        return false;
      })
      .catch(() => false);
  }
  return inMemoryWorkerPromise;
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

// Track live PDFPageProxy handles per docId so distant pages get .cleanup() immediately
const activePageProxyMap = new Map<string, Map<number, PDFPageProxy>>();

function registerPdfPageProxy(
  pdfDocId: string,
  pageNumber: number,
  page: PDFPageProxy
): void {
  let docMap = activePageProxyMap.get(pdfDocId);
  if (!docMap) {
    docMap = new Map<number, PDFPageProxy>();
    activePageProxyMap.set(pdfDocId, docMap);
  }
  docMap.set(pageNumber, page);
}

export function prunePdfPageProxies(
  pdfDocId: string,
  allowedPageNumbers?: Set<number>
): void {
  const docMap = activePageProxyMap.get(pdfDocId);
  if (!docMap) return;
  for (const [pageNum, proxy] of Array.from(docMap.entries())) {
    if (!allowedPageNumbers || !allowedPageNumbers.has(pageNum)) {
      docMap.delete(pageNum);
      try {
        proxy.cleanup();
      } catch {
        // ignore cleanup errors on already-destroyed proxies
      }
    }
  }
  if (docMap.size === 0) {
    activePageProxyMap.delete(pdfDocId);
  }
}

export function evictCachedPdfDoc(pdfDocId: string): void {
  pdfDocLoadPromises.delete(pdfDocId);
  prunePdfPageProxies(pdfDocId);
  clearPdfPageBitmapCache(pdfDocId);
  const existing = pdfDocCache.get(pdfDocId);
  if (existing) {
    pdfDocCache.delete(pdfDocId);
    existing.cleanup(false).catch(() => {});
  }
}

// =====================================================================
// Virtualized High-DPI Bitmap Cache (STRICTLY current + 2 adjacent pages)
// =====================================================================

interface CachedRenderedPageEntry {
  canvas: HTMLCanvasElement;
  pdfDocId: string;
  sourcePageNumber: number;
  rotation: number;
  scaleBucket: number;
  logicalWidth: number;
  logicalHeight: number;
  lastUsedAt: number;
}

const MAX_CACHED_BITMAP_PAGES = 3; // Current page + previous + next ONLY
const renderedPageBitmapCache = new Map<string, CachedRenderedPageEntry>();

export function buildPdfPageCacheKey(
  pdfDocId: string,
  sourcePageNumber: number,
  rotation: number,
  scaleMultiplier: number
): string {
  const scaleBucket = Math.round(scaleMultiplier * 4) / 4;
  return `${pdfDocId}:${sourcePageNumber}:${rotation}:${scaleBucket.toFixed(2)}`;
}

function disposeCachedCanvas(entry: CachedRenderedPageEntry): void {
  try {
    entry.canvas.width = 0;
    entry.canvas.height = 0;
  } catch {
    // ignore
  }
}

export function getCachedPdfPageBitmap(
  pdfDocId: string,
  sourcePageNumber: number,
  rotation: number,
  scaleMultiplier: number
): HTMLCanvasElement | null {
  const key = buildPdfPageCacheKey(pdfDocId, sourcePageNumber, rotation, scaleMultiplier);
  const entry = renderedPageBitmapCache.get(key);
  if (!entry || entry.canvas.width === 0 || entry.canvas.height === 0) {
    return null;
  }
  entry.lastUsedAt = Date.now();
  return entry.canvas;
}

export function storePdfPageBitmap(
  pdfDocId: string,
  sourcePageNumber: number,
  rotation: number,
  scaleMultiplier: number,
  logicalWidth: number,
  logicalHeight: number,
  sourceCanvas: HTMLCanvasElement,
  allowedPageNumbers?: Set<number>
): void {
  if (typeof document === "undefined" || sourceCanvas.width === 0 || sourceCanvas.height === 0) {
    return;
  }
  const scaleBucket = Math.round(scaleMultiplier * 4) / 4;
  const key = buildPdfPageCacheKey(pdfDocId, sourcePageNumber, rotation, scaleMultiplier);

  // Keep at most 1 sharp bitmap per (pdfDocId, page, rotation) so zooming never evicts adjacent pages
  for (const [oldKey, oldEntry] of Array.from(renderedPageBitmapCache.entries())) {
    if (
      oldKey !== key &&
      oldEntry.pdfDocId === pdfDocId &&
      oldEntry.sourcePageNumber === sourcePageNumber &&
      oldEntry.rotation === rotation
    ) {
      disposeCachedCanvas(oldEntry);
      renderedPageBitmapCache.delete(oldKey);
    }
  }

  // Clone into dedicated cached offscreen canvas so target canvas stays isolated
  const existing = renderedPageBitmapCache.get(key);
  const cacheCanvas = existing ? existing.canvas : document.createElement("canvas");
  cacheCanvas.width = sourceCanvas.width;
  cacheCanvas.height = sourceCanvas.height;
  const ctx = cacheCanvas.getContext("2d", { alpha: false });
  if (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sourceCanvas, 0, 0);
  }

  renderedPageBitmapCache.set(key, {
    canvas: cacheCanvas,
    pdfDocId,
    sourcePageNumber,
    rotation,
    scaleBucket,
    logicalWidth,
    logicalHeight,
    lastUsedAt: Date.now(),
  });

  // Immediately evict anything outside the active window (current + 2 adjacent)
  prunePdfPageBitmapCache(pdfDocId, allowedPageNumbers);
}

export function prunePdfPageBitmapCache(
  pdfDocId: string,
  allowedPageNumbers?: Set<number>
): void {
  for (const [key, entry] of Array.from(renderedPageBitmapCache.entries())) {
    if (entry.pdfDocId !== pdfDocId) {
      disposeCachedCanvas(entry);
      renderedPageBitmapCache.delete(key);
      continue;
    }
    if (allowedPageNumbers && !allowedPageNumbers.has(entry.sourcePageNumber)) {
      disposeCachedCanvas(entry);
      renderedPageBitmapCache.delete(key);
    }
  }

  if (renderedPageBitmapCache.size > MAX_CACHED_BITMAP_PAGES) {
    const sorted = Array.from(renderedPageBitmapCache.entries()).sort(
      (a, b) => a[1].lastUsedAt - b[1].lastUsedAt
    );
    while (renderedPageBitmapCache.size > MAX_CACHED_BITMAP_PAGES && sorted.length > 0) {
      const oldest = sorted.shift()!;
      disposeCachedCanvas(oldest[1]);
      renderedPageBitmapCache.delete(oldest[0]);
    }
  }
}

export function clearPdfPageBitmapCache(pdfDocId?: string): void {
  for (const [key, entry] of Array.from(renderedPageBitmapCache.entries())) {
    if (!pdfDocId || entry.pdfDocId === pdfDocId) {
      disposeCachedCanvas(entry);
      renderedPageBitmapCache.delete(key);
    }
  }
}

export async function prerenderAdjacentPdfPages(options: {
  pdfDoc: PDFDocumentProxy;
  pdfDocId: string;
  currentSourcePage: number;
  adjacentSourcePages: number[];
  logicalWidth: number;
  logicalHeight: number;
  scaleMultiplier: number;
  rotation?: number;
  isCancelled?: () => boolean;
}): Promise<void> {
  const {
    pdfDoc,
    pdfDocId,
    currentSourcePage,
    adjacentSourcePages,
    logicalWidth,
    logicalHeight,
    scaleMultiplier,
    rotation = 0,
    isCancelled,
  } = options;

  // Strictly cap to current + 2 adjacent unique pages
  const uniqueNeighbors = Array.from(
    new Set(
      adjacentSourcePages.filter(
        (n) =>
          Number.isFinite(n) &&
          n >= 1 &&
          n <= pdfDoc.numPages &&
          n !== currentSourcePage
      )
    )
  ).slice(0, 2);

  const allowedSet = new Set<number>([currentSourcePage, ...uniqueNeighbors]);
  prunePdfPageBitmapCache(pdfDocId, allowedSet);
  prunePdfPageProxies(pdfDocId, allowedSet);

  const scratch = document.createElement("canvas");
  try {
    for (const neighborNum of uniqueNeighbors) {
      if (isCancelled?.()) break;
      if (getCachedPdfPageBitmap(pdfDocId, neighborNum, rotation, scaleMultiplier)) {
        continue;
      }
      const res = await renderPdfPageToCanvas({
        pdfDoc,
        pdfDocId,
        sourcePageNumber: neighborNum,
        canvas: scratch,
        logicalWidth,
        logicalHeight,
        scaleMultiplier,
        rotation,
        isCancelled,
      });
      if (isCancelled?.() || res.status === "cancelled") break;
      storePdfPageBitmap(
        pdfDocId,
        neighborNum,
        rotation,
        scaleMultiplier,
        logicalWidth,
        logicalHeight,
        scratch,
        allowedSet
      );
    }
  } catch {
    // Silent background prefetch failure never blocks UI
  } finally {
    scratch.width = 0;
    scratch.height = 0;
  }
}

export async function openPdfDocumentFromBuffer(
  rawBuffer: ArrayBuffer,
  password?: string
): Promise<PDFDocumentProxy> {
  if (!rawBuffer || rawBuffer.byteLength === 0) {
    throw new PdfEngineError("empty", "ملف PDF فارغ (0 بايت).");
  }
  // Zero-copy %PDF- header inspection (avoids duplicating huge 100MB+ PDF buffers!)
  const headerLen = Math.min(rawBuffer.byteLength, 1024);
  const headerBytes = new Uint8Array(rawBuffer, 0, headerLen);
  if (!isLikelyValidPdfBytes(headerBytes)) {
    throw new PdfEngineError(
      "corrupted",
      "الملف المحدد ليس مستند PDF صالحاً أو أن محتواه تالف."
    );
  }

  const pdfjs = await loadPdfJs();

  // If the environment lacks Web Worker support (older WebView), go directly in-memory.
  if (typeof Worker === "undefined") {
    await enableInMemoryPdfWorker();
  }

  const attemptOpen = async (): Promise<PDFDocumentProxy> => {
    // Clone once before handing to PDF.js worker because workers transfer/detach buffers!
    const copy = new Uint8Array(rawBuffer.slice(0));
    const loadingTask = pdfjs.getDocument({
      data: copy,
      password: password || undefined,
      useSystemFonts: true,
      stopAtErrors: false,
      enableXfa: false,
      disableAutoFetch: true,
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
      throw err;
    }
  };

  try {
    return await attemptOpen();
  } catch (err) {
    // If external /pdf.worker.min.mjs failed in Android WebView / offline cache,
    // transparently retry in-memory using the bundled WorkerMessageHandler.
    if (isWorkerLoadError(err)) {
      const enabled = await enableInMemoryPdfWorker();
      if (enabled) {
        try {
          return await attemptOpen();
        } catch (retryErr) {
          throw classifyPdfError(retryErr);
        }
      }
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
  const ownerId = getCurrentOwnerUserId();
  if (!record || (record.ownerUserId && record.ownerUserId !== ownerId)) {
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
  pdfDocId?: string;
  sourcePageNumber: number;
  canvas: HTMLCanvasElement;
  logicalWidth: number;
  logicalHeight: number;
  scaleMultiplier: number; // e.g., dpr * zoom or exportScale
  rotation?: number;
  maxDim?: number;
  maxPixels?: number;
  isThumbnail?: boolean;
  onTaskCreated?: (task: RenderTask | null) => void;
  onPageDimensions?: (logicalWidth: number, logicalHeight: number, orientation: PageOrientation) => void;
  isCancelled?: () => boolean;
}

// Lightweight semaphore capping concurrent PDF.js thumbnail renders (keeps 600-page scrolling silky)
const MAX_CONCURRENT_THUMB_RENDERS = 2;
let activeThumbRenders = 0;
const thumbRenderQueue: Array<() => void> = [];

function drainThumbQueue() {
  while (activeThumbRenders < MAX_CONCURRENT_THUMB_RENDERS && thumbRenderQueue.length > 0) {
    const next = thumbRenderQueue.shift();
    next?.();
  }
}

export function runThumbnailRenderTask<T>(
  work: () => Promise<T>,
  isCancelled?: () => boolean
): Promise<T | null> {
  return new Promise<T | null>((resolve, reject) => {
    const run = () => {
      if (isCancelled?.()) {
        resolve(null);
        drainThumbQueue();
        return;
      }
      activeThumbRenders += 1;
      work()
        .then(resolve, reject)
        .finally(() => {
          activeThumbRenders = Math.max(0, activeThumbRenders - 1);
          drainThumbQueue();
        });
    };
    if (activeThumbRenders < MAX_CONCURRENT_THUMB_RENDERS) {
      run();
    } else {
      thumbRenderQueue.push(run);
    }
  });
}

export async function renderPdfPageToCanvas(
  options: RenderPdfPageOptions
): Promise<{ status: "rendered" | "cancelled"; width: number; height: number }> {
  const {
    pdfDoc,
    pdfDocId,
    sourcePageNumber,
    canvas,
    logicalWidth,
    logicalHeight,
    scaleMultiplier,
    rotation = 0,
    maxDim = MAX_CANVAS_DIM,
    maxPixels = MAX_CANVAS_PIXELS,
    isThumbnail = false,
    onTaskCreated,
    onPageDimensions,
    isCancelled,
  } = options;

  const safePageNum = Math.max(1, Math.min(pdfDoc.numPages, Math.round(sourcePageNumber)));
  let page: PDFPageProxy;
  const alreadyTracked = Boolean(
    pdfDocId && activePageProxyMap.get(pdfDocId)?.has(safePageNum)
  );
  try {
    page = await pdfDoc.getPage(safePageNum);
    if (pdfDocId && !isThumbnail) {
      registerPdfPageProxy(pdfDocId, safePageNum, page);
    }
  } catch (err) {
    throw classifyPdfError(err);
  }

  const cleanupUntrackedThumbProxy = () => {
    if (isThumbnail && !alreadyTracked) {
      try {
        page.cleanup();
      } catch {
        // ignore cleanup errors
      }
    }
  };

  if (isCancelled?.()) {
    onTaskCreated?.(null);
    cleanupUntrackedThumbProxy();
    return { status: "cancelled", width: 0, height: 0 };
  }

  const baseVp = page.getViewport({ scale: 1, rotation });
  if (onPageDimensions) {
    const normalized = normalizeLogicalPageSize(baseVp.width, baseVp.height);
    onPageDimensions(normalized.width, normalized.height, normalized.orientation);
  }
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
    cleanupUntrackedThumbProxy();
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
  const ownerId = getCurrentOwnerUserId();
  const now = Date.now();
  const totalPages = pdfDoc.numPages;
  const notebookId = genId("nb");
  const pdfDocId = genId("pdf");
  const cover = getCoverById(coverDesignId);
  const cleanTitle =
    (title ?? fileName.replace(/\.pdf$/i, "")).trim() || "مستند PDF";

  // Blob constructor copies/captures bytes into an immutable store without extra slice allocation
  const pdfBlob = new Blob([rawBuffer], { type: "application/pdf" });

  const pdfRecord: PdfDocumentRecord = {
    id: pdfDocId,
    ownerUserId: ownerId,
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

  // Instant <1s open: inspect ONLY page 1 (never loop getPage(i) or rasterize all pages!)
  // Individual pages lazily sync their exact aspect ratio if different when rendered.
  onProgress?.(1, totalPages, `تجهيز هيكل المستند (${totalPages} صفحة) فوراً...`);
  const firstPdfPage = await pdfDoc.getPage(1);
  if (isCancelled?.()) {
    throw new PdfEngineError("cancelled", "تم إلغاء استيراد ملف PDF.");
  }
  const firstVp = firstPdfPage.getViewport({ scale: 1 });
  const defaultDims = normalizeLogicalPageSize(firstVp.width, firstVp.height);

  const pageRecords: PageRecord[] = new Array(totalPages);
  for (let i = 1; i <= totalPages; i++) {
    pageRecords[i - 1] = {
      id: genId("pg"),
      ownerUserId: ownerId,
      notebookId,
      pageNumber: i,
      pageType: "pdf",
      pdfDocId,
      pdfSourcePageNumber: i,
      pdfRotation: 0,
      templateId: "blank",
      backgroundColor: "#FFFFFF",
      orientation: defaultDims.orientation,
      width: defaultDims.width,
      height: defaultDims.height,
      isBookmarked: false,
      bookmarkLabel: "",
      textContent: "",
      createdAt: now + i,
      updatedAt: now + i,
    };
  }

  const firstPage = pageRecords[0];
  const notebook: NotebookRecord = {
    id: notebookId,
    ownerUserId: ownerId,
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

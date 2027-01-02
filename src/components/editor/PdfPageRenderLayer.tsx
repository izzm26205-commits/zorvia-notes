"use client";

import React, { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { AlertTriangle, Loader2, Lock, RefreshCw } from "lucide-react";
import type { PageOrientation, PageRecord } from "@/lib/db/zorviaDb";
import {
  classifyPdfError,
  getCachedPdfDoc,
  getCachedPdfPageBitmap,
  getPdfDocumentById,
  PdfEngineError,
  prerenderAdjacentPdfPages,
  prunePdfPageBitmapCache,
  prunePdfPageProxies,
  renderPdfPageToCanvas,
  runThumbnailRenderTask,
  storePdfPageBitmap,
} from "@/lib/pdf/pdfEngine";
import {
  buildInfiniteSurroundStyle,
  type PdfMarginConfig,
  type PdfWorkspaceMode,
} from "@/lib/pdf/pdfMarginConfig";
import { isDarkPaperColor } from "@/lib/templates/paperTemplates";

export interface PdfPageRenderLayerProps {
  page: PageRecord;
  panX: number;
  panY: number;
  zoom: number;
  adjacentSourcePages?: number[];
  marginConfig?: PdfMarginConfig;
  workspaceMode?: PdfWorkspaceMode;
  onPageDimensionsDetected?: (
    pageId: string,
    width: number,
    height: number,
    orientation: PageOrientation
  ) => void;
  onUnlockSuccess?: (pdfDocId: string, doc: PDFDocumentProxy) => void;
  onOpenPdfImport?: () => void;
}

/**
 * Layer 1 (bottom): True world-space Virtualized PDF Page Rendering Layer.
 * - Renders ONLY the active page on demand at devicePixelRatio crispness,
 *   then silently pre-renders ONLY the 2 adjacent pages (prev & next) in an LRU cache.
 * - When Expanded Annotation Margin ("مساحة شرح") is enabled, paints an extended
 *   left/right/bottom workspace canvas strictly BEHIND the PDF page without shrinking
 *   or lowering the resolution of the original PDF page.
 * - Shares exact (panX, panY, zoom) coordinate transform with CanvasDrawingLayer
 *   so ink strokes stay pixel-locked across zoom, pan, PDF page, and margins.
 */
export const PdfPageRenderLayer = React.memo(function PdfPageRenderLayer({
  page,
  panX,
  panY,
  zoom,
  adjacentSourcePages = [],
  marginConfig,
  workspaceMode,
  onPageDimensionsDetected,
  onUnlockSuccess,
  onOpenPdfImport,
}: PdfPageRenderLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(() =>
    page.pdfDocId ? getCachedPdfDoc(page.pdfDocId) : null
  );
  const [status, setStatus] = useState<"idle" | "loading" | "rendering" | "ready" | "password" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [passwordDraft, setPasswordDraft] = useState("");
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [settledZoom, setSettledZoom] = useState(zoom);
  const [retryToken, setRetryToken] = useState(0);

  const adjacentKey = adjacentSourcePages.join(",");

  // Keep latest callbacks in refs so re-renders never re-trigger PDF.js decoding
  const onPageDimsRef = useRef(onPageDimensionsDetected);
  useEffect(() => {
    onPageDimsRef.current = onPageDimensionsDetected;
  }, [onPageDimensionsDetected]);

  // Debounce zoom re-rasterization so active pinch/wheel runs at 60fps via GPU CSS transform,
  // then re-renders at razor-sharp resolution matching the new zoom level (up to 3.5x)
  useEffect(() => {
    const quantized = Math.max(0.75, Math.min(3.5, Math.round(zoom * 4) / 4));
    const timer = setTimeout(() => {
      setSettledZoom((prev) => (Math.abs(prev - quantized) >= 0.1 ? quantized : prev));
    }, 160);
    return () => clearTimeout(timer);
  }, [zoom]);

  // Explicitly free visible canvas backing RAM when unmounting or switching PDF document
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      const task = renderTaskRef.current;
      if (task) {
        renderTaskRef.current = null;
        try {
          task.cancel();
        } catch {
          // ignore
        }
      }
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [page.pdfDocId]);

  // Step 1: Load PDF document handle lazily (cached in memory per pdfDocId)
  useEffect(() => {
    const pdfDocId = page.pdfDocId;
    if (!pdfDocId) return;

    const cached = getCachedPdfDoc(pdfDocId);
    if (cached) {
      queueMicrotask(() => {
        setPdfDoc(cached);
        setErrorMsg("");
      });
      return;
    }

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setStatus("loading");
      setErrorMsg("");
    });

    getPdfDocumentById(pdfDocId)
      .then(({ doc }) => {
        if (cancelled) return;
        setPdfDoc(doc);
        setErrorMsg("");
      })
      .catch((err) => {
        if (cancelled) return;
        const classified = classifyPdfError(err, pdfDocId);
        if (classified.kind === "cancelled") return;
        if (
          classified.kind === "password-required" ||
          classified.kind === "password-incorrect"
        ) {
          setPdfDoc(null);
          setStatus("password");
          setErrorMsg(classified.message);
        } else {
          setPdfDoc(null);
          setStatus("error");
          setErrorMsg(classified.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [page.pdfDocId, retryToken]);

  // Step 2: Render ONLY the currently active PDF page (zero-flash cache + offscreen swap),
  // then idle-prefetch ONLY the 2 adjacent pages (prev & next).
  useEffect(() => {
    const pdfDocId = page.pdfDocId;
    const sourcePageNum = page.pdfSourcePageNumber;
    const targetCanvas = canvasRef.current;
    if (!pdfDoc || !pdfDocId || !sourcePageNum || !targetCanvas) return;

    let cancelled = false;
    let idleHandle: number | null = null;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

    const cancelActiveTask = () => {
      const task = renderTaskRef.current;
      if (task) {
        renderTaskRef.current = null;
        try {
          task.cancel();
        } catch {
          // ignore
        }
      }
    };

    const rotation = page.pdfRotation ?? 0;
    const dpr =
      typeof window !== "undefined"
        ? Math.min(2, Math.max(1, window.devicePixelRatio || 1))
        : 1;
    const scaleMultiplier = Math.max(1, Math.min(3.5, dpr * settledZoom));

    const neighbors = adjacentKey
      ? adjacentKey
          .split(",")
          .map((s) => parseInt(s, 10))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= pdfDoc.numPages && n !== sourcePageNum)
          .slice(0, 2)
      : [];
    const allowedSet = new Set<number>([sourcePageNum, ...neighbors]);

    // Immediately evict distant pages & PDF.js internal decoded page buffers
    prunePdfPageBitmapCache(pdfDocId, allowedSet);
    prunePdfPageProxies(pdfDocId, allowedSet);

    const scheduleAdjacentPrefetch = () => {
      if (cancelled || neighbors.length === 0) return;
      const run = () => {
        if (cancelled) return;
        prerenderAdjacentPdfPages({
          pdfDoc,
          pdfDocId,
          currentSourcePage: sourcePageNum,
          adjacentSourcePages: neighbors,
          logicalWidth: page.width,
          logicalHeight: page.height,
          scaleMultiplier,
          rotation,
          isCancelled: () => cancelled,
        }).catch(() => {});
      };
      if (typeof window !== "undefined" && "requestIdleCallback" in window) {
        idleHandle = (window as Window & {
          requestIdleCallback: (cb: () => void, opts?: { timeout?: number }) => number;
        }).requestIdleCallback(run, { timeout: 260 });
      } else {
        timeoutHandle = setTimeout(run, 60);
      }
    };

    const paintBitmapToVisibleCanvas = (bitmap: HTMLCanvasElement) => {
      if (targetCanvas.width !== bitmap.width || targetCanvas.height !== bitmap.height) {
        targetCanvas.width = bitmap.width;
        targetCanvas.height = bitmap.height;
      }
      const ctx = targetCanvas.getContext("2d", { alpha: false });
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(bitmap, 0, 0);
      }
    };

    cancelActiveTask();

    // Instant 0ms hit from 3-page LRU cache (no spinner, no white flash!)
    const cachedBitmap = getCachedPdfPageBitmap(pdfDocId, sourcePageNum, rotation, scaleMultiplier);
    if (cachedBitmap) {
      paintBitmapToVisibleCanvas(cachedBitmap);
      queueMicrotask(() => {
        if (cancelled) return;
        setStatus("ready");
        setErrorMsg("");
      });
      scheduleAdjacentPrefetch();
      return () => {
        cancelled = true;
        if (idleHandle !== null && typeof window !== "undefined" && "cancelIdleCallback" in window) {
          (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleHandle);
        }
        if (timeoutHandle !== null) clearTimeout(timeoutHandle);
      };
    }

    // Offscreen double-buffer canvas keeps previous page visible until new page is fully painted
    const scratchCanvas = document.createElement("canvas");
    queueMicrotask(() => {
      if (cancelled) return;
      setStatus((prev) => (prev === "ready" ? "rendering" : "loading"));
    });

    renderPdfPageToCanvas({
      pdfDoc,
      pdfDocId,
      sourcePageNumber: sourcePageNum,
      canvas: scratchCanvas,
      logicalWidth: page.width,
      logicalHeight: page.height,
      scaleMultiplier,
      rotation,
      onPageDimensions: (detW, detH, detOri) => {
        if (cancelled) return;
        if (Math.abs(detW - page.width) > 4 || Math.abs(detH - page.height) > 4) {
          onPageDimsRef.current?.(page.id, detW, detH, detOri);
        }
      },
      onTaskCreated: (task) => {
        if (cancelled && task) {
          try {
            task.cancel();
          } catch {
            // ignore
          }
          return;
        }
        renderTaskRef.current = task;
      },
      isCancelled: () => cancelled,
    })
      .then((res) => {
        if (cancelled || res.status === "cancelled") return;
        paintBitmapToVisibleCanvas(scratchCanvas);
        storePdfPageBitmap(
          pdfDocId,
          sourcePageNum,
          rotation,
          scaleMultiplier,
          page.width,
          page.height,
          scratchCanvas,
          allowedSet
        );
        setStatus("ready");
        setErrorMsg("");
        scheduleAdjacentPrefetch();
      })
      .catch((err) => {
        if (cancelled) return;
        const classified = classifyPdfError(err, pdfDocId);
        if (classified.kind === "cancelled") return;
        setStatus("error");
        setErrorMsg(classified.message);
      })
      .finally(() => {
        scratchCanvas.width = 0;
        scratchCanvas.height = 0;
      });

    return () => {
      cancelled = true;
      cancelActiveTask();
      if (idleHandle !== null && typeof window !== "undefined" && "cancelIdleCallback" in window) {
        (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== null) clearTimeout(timeoutHandle);
    };
  }, [
    pdfDoc,
    page.id,
    page.pdfDocId,
    page.pdfSourcePageNumber,
    page.pdfRotation,
    page.width,
    page.height,
    settledZoom,
    adjacentKey,
  ]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!page.pdfDocId || !passwordDraft || passwordSubmitting) return;
    setPasswordSubmitting(true);
    setErrorMsg("");
    try {
      const { doc } = await getPdfDocumentById(page.pdfDocId, passwordDraft);
      setPdfDoc(doc);
      setPasswordDraft("");
      onUnlockSuccess?.(page.pdfDocId, doc);
    } catch (err) {
      const classified =
        err instanceof PdfEngineError
          ? err
          : classifyPdfError(err, page.pdfDocId);
      setErrorMsg(classified.message);
      setStatus(
        classified.kind === "password-required" ||
          classified.kind === "password-incorrect"
          ? "password"
          : "error"
      );
    } finally {
      setPasswordSubmitting(false);
    }
  };

  const effectiveMode: PdfWorkspaceMode =
    workspaceMode ?? (marginConfig?.enabled ? "surround" : "pdf-only");
  const showInfiniteSurround = effectiveMode === "surround";
  const marginColor = marginConfig?.color ?? "#FDF6E3";
  const marginPattern = marginConfig?.pattern ?? "blank";
  const isDarkMargin = isDarkPaperColor(marginColor);
  const infiniteSurroundStyle = showInfiniteSurround
    ? buildInfiniteSurroundStyle(marginColor, marginPattern, panX, panY, zoom)
    : undefined;

  return (
    <>
      {/* Layer 1A: True Infinite Surround Canvas (NO finite white borders — spans all 4 directions infinitely!) */}
      {showInfiniteSurround && (
        <div
          data-testid="pdf-expanded-margin-layer"
          data-workspace-mode="surround"
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-[1]"
          style={infiniteSurroundStyle}
        >
          {/* Subtle floating directional hint pill locked outside top edge of PDF sheet in world space */}
          <div
            className="absolute top-0 left-0 origin-top-left pointer-events-none"
            style={{
              width: `${page.width}px`,
              height: `${page.height}px`,
              transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
            }}
          >
            {/* Soft hairline outline marking the PDF document boundary inside the infinite space */}
            <div
              className="absolute -inset-px rounded-[3px] border border-dashed pointer-events-none"
              style={{
                borderColor: isDarkMargin
                  ? "rgba(196,181,253,0.34)"
                  : "rgba(51,65,85,0.22)",
              }}
            />
            <span
              className="absolute -top-7 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide select-none whitespace-nowrap"
              style={{
                color: isDarkMargin
                  ? "rgba(226,232,240,0.58)"
                  : "rgba(51,65,85,0.55)",
                backgroundColor: isDarkMargin
                  ? "rgba(15,23,42,0.45)"
                  : "rgba(255,255,255,0.58)",
                border: `1px solid ${
                  isDarkMargin
                    ? "rgba(148,163,184,0.25)"
                    : "rgba(15,23,42,0.1)"
                }`,
              }}
            >
              مساحة كتابة لا نهائية في جميع الجهات
            </span>
          </div>
        </div>
      )}

      {/* Layer 1B: World-Space Original PDF Page Surface (exact native dimensions, non-interactive!) */}
      <div
        data-testid="pdf-page-render-layer"
        data-pdf-source-page={page.pdfSourcePageNumber ?? ""}
        aria-hidden="true"
        className="absolute top-0 left-0 origin-top-left pointer-events-none z-[2] bg-white shadow-[0_14px_48px_rgba(0,0,0,0.42)] ring-1 ring-slate-900/15 overflow-hidden"
        style={{
          width: `${page.width}px`,
          height: `${page.height}px`,
          transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
        }}
      >
        {page.pdfDocId ? (
          <canvas
            ref={canvasRef}
            className="w-full h-full block bg-white"
            style={{ width: "100%", height: "100%" }}
          />
        ) : page.pdfBackgroundDataUrl ? (
          // Fallback for legacy imported PDF notebooks stored as data URLs
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={page.pdfBackgroundDataUrl}
            alt=""
            draggable={false}
            className="w-full h-full object-fill block select-none"
          />
        ) : null}
      </div>

      {/* Transient Loading Badge (non-blocking UI chrome) */}
      {(status === "loading" || status === "rendering") && page.pdfDocId && (
        <div className="fixed top-[104px] start-1/2 -translate-x-1/2 z-[44] px-3.5 py-1.5 rounded-full bg-slate-900/85 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-2 shadow-xl backdrop-blur-md pointer-events-none">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>
            {status === "loading"
              ? `جاري تحميل صفحة PDF ${page.pdfSourcePageNumber ?? ""}...`
              : "جاري تحسين دقة الصفحة..."}
          </span>
        </div>
      )}

      {/* Password Unlock Overlay for Encrypted PDFs (interactive UI Controls Layer) */}
      {status === "password" && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <form
            onSubmit={handlePasswordSubmit}
            className="w-full max-w-sm rounded-3xl bg-[#0e111a] border border-amber-500/40 p-5 text-white shadow-2xl space-y-3"
          >
            <div className="flex items-center gap-2.5 text-amber-400">
              <Lock className="w-5 h-5 shrink-0" />
              <h3 className="font-extrabold text-sm">ملف PDF محمي بكلمة مرور</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {errorMsg || "أدخل كلمة المرور لفتح صفحات هذا المستند والكتابة عليها."}
            </p>
            <input
              type="password"
              autoFocus
              value={passwordDraft}
              onChange={(e) => setPasswordDraft(e.target.value)}
              placeholder="كلمة مرور PDF..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/20 text-sm outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={!passwordDraft || passwordSubmitting}
              className="w-full py-2.5 rounded-xl bg-amber-500 text-black text-xs font-black disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              {passwordSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{passwordSubmitting ? "جاري التحقق..." : "فتح المستند"}</span>
            </button>
          </form>
        </div>
      )}

      {/* Corrupted / Missing PDF Error Card (never treated as empty page!) */}
      {(status === "error" || (!page.pdfDocId && !page.pdfBackgroundDataUrl)) && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-[#0e111a] border border-rose-500/45 p-5 text-white shadow-2xl space-y-3 text-center">
            <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
            <h3 className="font-extrabold text-sm">تعذر عرض صفحة PDF</h3>
            <p className="text-xs text-rose-200 leading-relaxed">
              {errorMsg || "تعذر العثور على مصدر صفحة PDF الأصلية."}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRetryToken((n) => n + 1)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>إعادة المحاولة</span>
              </button>
              {onOpenPdfImport && (
                <button
                  type="button"
                  onClick={onOpenPdfImport}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-extrabold cursor-pointer"
                >
                  استيراد PDF جديد
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
});

/**
 * Strictly lazy-rendered thumbnail background for PDF pages inside sidebar & grid overview.
 * Uses continuous IntersectionObserver so 600+ page PDFs only keep visible thumbnails
 * allocated in RAM; offscreen canvases are immediately cleared (width = 0, height = 0).
 */
export const PdfPageThumbnailBg = React.memo(
  function PdfPageThumbnailBg({
    page,
    scrollRootRef,
  }: {
    page: PageRecord;
    scrollRootRef?: React.RefObject<HTMLDivElement | null>;
  }) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [visible, setVisible] = useState(
      () => typeof IntersectionObserver === "undefined"
    );
    const [failed, setFailed] = useState(false);

    useEffect(() => {
      const el = containerRef.current;
      if (!el || typeof IntersectionObserver === "undefined") return;
      const io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          setVisible((prev) =>
            prev === entry.isIntersecting ? prev : entry.isIntersecting
          );
        },
        {
          root: scrollRootRef?.current ?? null,
          rootMargin: "140px 0px",
          threshold: 0,
        }
      );
      io.observe(el);
      return () => io.disconnect();
    }, [scrollRootRef]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!visible || !page.pdfDocId || !page.pdfSourcePageNumber || !canvas) {
        if (canvas && (canvas.width !== 0 || canvas.height !== 0)) {
          canvas.width = 0;
          canvas.height = 0;
        }
        return;
      }

      let cancelled = false;
      let activeTask: RenderTask | null = null;
      const pdfDocId = page.pdfDocId;
      const sourcePageNumber = page.pdfSourcePageNumber;
      const logicalHeight = Math.max(
        40,
        Math.round((page.height / Math.max(1, page.width)) * 120)
      );

      runThumbnailRenderTask(
        async () => {
          const { doc } = await getPdfDocumentById(pdfDocId);
          if (cancelled || !canvasRef.current) return;
          await renderPdfPageToCanvas({
            pdfDoc: doc,
            pdfDocId,
            sourcePageNumber,
            canvas: canvasRef.current,
            logicalWidth: 120,
            logicalHeight,
            scaleMultiplier: 1,
            rotation: page.pdfRotation ?? 0,
            maxDim: 160,
            maxPixels: 45_000,
            isThumbnail: true,
            onTaskCreated: (task) => {
              activeTask = task;
            },
            isCancelled: () => cancelled,
          });
        },
        () => cancelled
      ).catch(() => {
        if (!cancelled) setFailed(true);
      });

      return () => {
        cancelled = true;
        if (activeTask) {
          try {
            activeTask.cancel();
          } catch {
            // ignore
          }
        }
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
      };
    }, [
      visible,
      page.pdfDocId,
      page.pdfSourcePageNumber,
      page.pdfRotation,
      page.width,
      page.height,
    ]);

    return (
      <div
        ref={containerRef}
        className="absolute inset-0 z-[1] bg-white overflow-hidden"
      >
        {page.pdfDocId && !failed ? (
          visible ? (
            <canvas ref={canvasRef} className="w-full h-full object-fill block" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-100 text-[9px] font-mono font-bold text-slate-400">
              {page.pdfSourcePageNumber ?? page.pageNumber}
            </div>
          )
        ) : page.pdfBackgroundDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={page.pdfBackgroundDataUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="w-full h-full object-fill block"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[9px] font-bold text-slate-400">
            PDF {page.pdfSourcePageNumber ?? page.pageNumber}
          </div>
        )}
      </div>
    );
  },
  (prev, next) =>
    prev.scrollRootRef === next.scrollRootRef &&
    prev.page.id === next.page.id &&
    prev.page.pdfDocId === next.page.pdfDocId &&
    prev.page.pdfSourcePageNumber === next.page.pdfSourcePageNumber &&
    prev.page.pdfRotation === next.page.pdfRotation &&
    prev.page.width === next.page.width &&
    prev.page.height === next.page.height &&
    prev.page.pdfBackgroundDataUrl === next.page.pdfBackgroundDataUrl
);

"use client";

import React, { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { AlertTriangle, Loader2, Lock, RefreshCw } from "lucide-react";
import type { PageRecord } from "@/lib/db/zorviaDb";
import {
  classifyPdfError,
  getCachedPdfDoc,
  getPdfDocumentById,
  PdfEngineError,
  renderPdfPageToCanvas,
} from "@/lib/pdf/pdfEngine";

export interface PdfPageRenderLayerProps {
  page: PageRecord;
  panX: number;
  panY: number;
  zoom: number;
  onUnlockSuccess?: (pdfDocId: string, doc: PDFDocumentProxy) => void;
  onOpenPdfImport?: () => void;
}

/**
 * Layer 1 (bottom): True world-space PDF Page Rendering Layer.
 * Shares exact (panX, panY, zoom) coordinate transform with CanvasDrawingLayer
 * so ink strokes stay pixel-locked to PDF content across zoom, pan, and rotation.
 */
export function PdfPageRenderLayer({
  page,
  panX,
  panY,
  zoom,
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

  // Debounce zoom re-rasterization so active pinch/wheel runs at 60fps via GPU CSS transform
  useEffect(() => {
    const quantized = Math.max(0.75, Math.min(3, Math.round(zoom * 4) / 4));
    const timer = setTimeout(() => {
      setSettledZoom((prev) => (Math.abs(prev - quantized) >= 0.2 ? quantized : prev));
    }, 180);
    return () => clearTimeout(timer);
  }, [zoom]);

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

  // Step 2: Render ONLY the currently active PDF page with renderTask.cancel() protection
  useEffect(() => {
    if (!pdfDoc || !page.pdfSourcePageNumber || !canvasRef.current) return;
    let cancelled = false;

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

    cancelActiveTask();
    setStatus((prev) => (prev === "ready" ? "rendering" : "loading"));

    const dpr =
      typeof window !== "undefined"
        ? Math.min(2, Math.max(1, window.devicePixelRatio || 1))
        : 1;
    const scaleMultiplier = Math.max(1.25, Math.min(3, dpr * settledZoom));

    renderPdfPageToCanvas({
      pdfDoc,
      sourcePageNumber: page.pdfSourcePageNumber,
      canvas: canvasRef.current,
      logicalWidth: page.width,
      logicalHeight: page.height,
      scaleMultiplier,
      rotation: page.pdfRotation ?? 0,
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
        setStatus("ready");
        setErrorMsg("");
      })
      .catch((err) => {
        if (cancelled) return;
        const classified = classifyPdfError(err, page.pdfDocId);
        if (classified.kind === "cancelled") return;
        setStatus("error");
        setErrorMsg(classified.message);
      });

    return () => {
      cancelled = true;
      cancelActiveTask();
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

  return (
    <>
      {/* Layer 1: World-Space PDF Page Surface (non-interactive so ink flows seamlessly!) */}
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
}

/**
 * Lazy-rendered thumbnail background for PDF pages inside sidebar & grid overview.
 * Uses IntersectionObserver so 100+ page documents stay lightweight and never stall.
 */
export function PdfPageThumbnailBg({ page }: { page: PageRecord }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(
    () => typeof IntersectionObserver === "undefined"
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || visible || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "120px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || !page.pdfDocId || !page.pdfSourcePageNumber || !canvasRef.current) return;
    let cancelled = false;
    let activeTask: RenderTask | null = null;

    getPdfDocumentById(page.pdfDocId)
      .then(({ doc }) => {
        if (cancelled || !canvasRef.current) return;
        return renderPdfPageToCanvas({
          pdfDoc: doc,
          sourcePageNumber: page.pdfSourcePageNumber!,
          canvas: canvasRef.current,
          logicalWidth: 160,
          logicalHeight: Math.round((page.height / Math.max(1, page.width)) * 160),
          scaleMultiplier: 1,
          rotation: page.pdfRotation ?? 0,
          maxDim: 220,
          maxPixels: 80_000,
          onTaskCreated: (task) => {
            activeTask = task;
          },
          isCancelled: () => cancelled,
        });
      })
      .catch(() => {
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
    };
  }, [visible, page.pdfDocId, page.pdfSourcePageNumber, page.pdfRotation, page.width, page.height]);

  return (
    <div ref={containerRef} className="absolute inset-0 z-[1] bg-white overflow-hidden">
      {page.pdfDocId && !failed ? (
        <canvas ref={canvasRef} className="w-full h-full object-fill block" />
      ) : page.pdfBackgroundDataUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={page.pdfBackgroundDataUrl} alt="" className="w-full h-full object-fill block" />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[9px] font-bold text-slate-400">
          PDF {page.pdfSourcePageNumber ?? page.pageNumber}
        </div>
      )}
    </div>
  );
}

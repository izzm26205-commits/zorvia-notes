"use client";

import React, { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FolderPlus,
  Loader2,
  Lock,
  Share2,
  Upload,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  classifyPdfError,
  createNotebookFromPdf,
  openPdfDocumentFromBuffer,
  renderPdfPageToCanvas,
} from "@/lib/pdf/pdfEngine";
import {
  downloadPdfBlob,
  exportNotebookToAnnotatedPdf,
  exportRawPdfDocument,
  shareOrDownloadPdfBlob,
} from "@/lib/pdf/pdfExporter";

export function PdfStudioModal({
  open,
  onClose,
  notebookId,
  notebookTitle,
}: {
  open: boolean;
  onClose: () => void;
  notebookId?: string;
  notebookTitle?: string;
}) {
  const router = useRouter();
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [rawBuffer, setRawBuffer] = useState<ArrayBuffer | null>(null);
  const [fileName, setFileName] = useState("");
  const [numPages, setNumPages] = useState(0);
  const [curPage, setCurPage] = useState(1);
  const [pageJumpDraft, setPageJumpDraft] = useState("1");
  const [isEncryptedDoc, setIsEncryptedDoc] = useState(false);

  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<"none" | "import" | "export" | "share">("none");
  const [progressText, setProgressText] = useState("");
  const [importPct, setImportPct] = useState(0);
  const [errMsg, setErrMsg] = useState("");
  const [needPassword, setNeedPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [pendingBuffer, setPendingBuffer] = useState<ArrayBuffer | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelExportRef = useRef(false);

  const cancelPreviewRender = () => {
    const task = renderTaskRef.current;
    if (task) {
      renderTaskRef.current = null;
      try {
        task.cancel();
      } catch {
        // ignore cancel error
      }
    }
  };

  useEffect(() => {
    if (!open) {
      cancelPreviewRender();
      cancelExportRef.current = true;
    }
  }, [open]);

  useEffect(() => {
    return () => {
      cancelPreviewRender();
    };
  }, []);

  const goToPage = (nextPage: number) => {
    const clamped = numPages > 0 ? Math.max(1, Math.min(numPages, nextPage)) : Math.max(1, nextPage);
    setCurPage(clamped);
    setPageJumpDraft(String(clamped));
  };

  const openPdfBuffer = async (buf: ArrayBuffer, name: string, pwd?: string) => {
    cancelPreviewRender();
    setLoading(true);
    setErrMsg("");
    setNeedPassword(false);
    const cleanName = name.replace(/\.pdf$/i, "") || "مستند PDF";
    setFileName(cleanName);

    try {
      const doc = await openPdfDocumentFromBuffer(buf, pwd);
      setPdfDoc(doc);
      setRawBuffer(buf.slice(0));
      setNumPages(doc.numPages);
      setCurPage(1);
      setPageJumpDraft("1");
      setIsEncryptedDoc(Boolean(pwd));
      setPendingBuffer(null);
      setPassword("");
      setNeedPassword(false);
    } catch (err) {
      const classified = classifyPdfError(err);
      if (
        classified.kind === "password-required" ||
        classified.kind === "password-incorrect"
      ) {
        setPdfDoc(null);
        setRawBuffer(null);
        setNeedPassword(true);
        setPendingBuffer(buf.slice(0));
        setErrMsg(classified.message);
      } else {
        setPdfDoc(null);
        setRawBuffer(null);
        setPendingBuffer(null);
        setNeedPassword(false);
        setErrMsg(classified.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      await openPdfBuffer(buf, file.name);
    } catch {
      setErrMsg("تعذر قراءة الملف المحدد. تأكد أنه ملف PDF غير تالف.");
    }
  };

  // Lazy single-page preview rendering with renderTask.cancel() on rapid flipping
  useEffect(() => {
    if (!open || !pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    cancelPreviewRender();

    (async () => {
      try {
        const page = await pdfDoc.getPage(curPage);
        if (cancelled || !canvasRef.current) return;
        const vp = page.getViewport({ scale: 1 });
        const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        await renderPdfPageToCanvas({
          pdfDoc,
          sourcePageNumber: curPage,
          canvas: canvasRef.current,
          logicalWidth: vp.width,
          logicalHeight: vp.height,
          scaleMultiplier: Math.max(1.25, dpr * 1.15),
          maxDim: 2200,
          maxPixels: 4_500_000,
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
        });
      } catch (err) {
        if (cancelled) return;
        const classified = classifyPdfError(err);
        if (classified.kind !== "cancelled") {
          setErrMsg(classified.message);
        }
      }
    })();

    return () => {
      cancelled = true;
      cancelPreviewRender();
    };
  }, [open, pdfDoc, curPage]);

  const handleOpenAsRealNotebook = async () => {
    if (!pdfDoc || !rawBuffer || busyAction !== "none") return;
    setBusyAction("import");
    setErrMsg("");
    setImportPct(5);
    setProgressText("جاري حفظ ملف PDF وإنشاء الدفتر...");
    try {
      const { notebook } = await createNotebookFromPdf({
        rawBuffer,
        pdfDoc,
        fileName: `${fileName || "مستند PDF"}.pdf`,
        title: fileName || "دفتر PDF",
        isEncrypted: isEncryptedDoc,
        onProgress: (cur, total, label) => {
          setProgressText(label);
          setImportPct(Math.max(5, Math.round((cur / Math.max(1, total)) * 100)));
        },
      });
      onClose();
      router.push(`/notebook/${notebook.id}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "تعذر إنشاء دفتر PDF. حاول مرة أخرى.";
      setErrMsg(msg);
    } finally {
      setBusyAction("none");
      setProgressText("");
      setImportPct(0);
    }
  };

  const handleExportOrShare = async (mode: "download" | "share") => {
    if (busyAction !== "none") return;
    cancelExportRef.current = false;
    setBusyAction(mode === "share" ? "share" : "export");
    setErrMsg("");
    setImportPct(2);
    setProgressText("جاري تجهيز ملف PDF الجديد...");
    try {
      const result = notebookId
        ? await exportNotebookToAnnotatedPdf({
            notebookId,
            notebookTitle,
            exportScale: 2,
            onProgress: (cur, total, label) => {
              setProgressText(label);
              setImportPct(Math.round((cur / Math.max(1, total)) * 100));
            },
            isCancelled: () => cancelExportRef.current,
          })
        : pdfDoc
          ? await exportRawPdfDocument(pdfDoc, fileName || "Document", (cur, total, label) => {
              setProgressText(label);
              setImportPct(Math.round((cur / Math.max(1, total)) * 100));
            })
          : null;

      if (!result || result.cancelled) return;

      if (mode === "share") {
        await shareOrDownloadPdfBlob(
          result.blob,
          result.fileName,
          notebookTitle || fileName || "Zorvia Notes"
        );
      } else {
        downloadPdfBlob(result.blob, result.fileName);
      }
    } catch (err) {
      const classified = classifyPdfError(err);
      setErrMsg(
        classified.kind === "password-required" ||
          classified.kind === "password-incorrect"
          ? "المستند الأصلي محمي بكلمة مرور. افتح المستند بكلمة المرور أولاً داخل المحرر ثم أعد التصدير."
          : err instanceof Error
            ? err.message
            : "تعذر تصدير PDF."
      );
    } finally {
      setBusyAction("none");
      setProgressText("");
      setImportPct(0);
    }
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageJumpDraft, 10);
    if (!Number.isFinite(parsed) || numPages < 1) {
      setPageJumpDraft(String(curPage));
      return;
    }
    setCurPage(Math.max(1, Math.min(numPages, parsed)));
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-3xl bg-[#0e111a] border border-amber-500/35 p-4 text-white space-y-3 max-h-[94vh] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setIsDragging(false);
          const f = e.dataTransfer.files?.[0];
          await handleFileSelected(f);
        }}
      >
        {/* Header Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-amber-400 shrink-0" />
            <h3 className="font-bold text-sm truncate">
              محرك PDF أوفلاين المدمج مع محرك الكتابة
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="px-3 py-2 rounded-xl text-xs font-extrabold bg-amber-500 text-black hover:bg-amber-400 cursor-pointer flex items-center gap-1.5 transition-colors">
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{loading ? "جاري الفتح..." : "استيراد PDF"}</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  await handleFileSelected(f);
                }}
                className="hidden"
              />
            </label>

            {pdfDoc && rawBuffer && (
              <button
                type="button"
                disabled={busyAction !== "none"}
                onClick={handleOpenAsRealNotebook}
                className="px-3 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white flex items-center gap-1.5 cursor-pointer"
              >
                {busyAction === "import" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FolderPlus className="w-3.5 h-3.5" />
                )}
                <span>فتح في دفتر للكتابة بالأقلام الـ 36</span>
              </button>
            )}

            {(notebookId || pdfDoc) && (
              <>
                <button
                  type="button"
                  disabled={busyAction !== "none"}
                  onClick={() => handleExportOrShare("download")}
                  className="px-3 py-2 rounded-xl text-xs font-extrabold bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {busyAction === "export" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>تصدير PDF</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction !== "none"}
                  onClick={() => handleExportOrShare("share")}
                  className="px-3 py-2 rounded-xl text-xs font-extrabold bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {busyAction === "share" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  <span>مشاركة</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Password Prompt for Encrypted PDFs */}
        {needPassword && pendingBuffer && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!password) return;
              await openPdfBuffer(pendingBuffer, fileName, password);
            }}
            className="flex flex-wrap items-center gap-2 bg-amber-950/45 border border-amber-500/45 p-3 rounded-2xl"
          >
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="أدخل كلمة مرور ملف PDF لفتحه..."
              className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-xs outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={!password || loading}
              className="px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-black disabled:opacity-50 cursor-pointer"
            >
              {loading ? "جاري الفتح..." : "فتح الملف"}
            </button>
          </form>
        )}

        {/* Progress Bar */}
        {busyAction !== "none" && (
          <div className="space-y-1.5 bg-white/5 rounded-2xl p-2.5 border border-white/10">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-emerald-300 truncate">{progressText}</span>
              <span className="font-mono text-amber-300">{importPct}%</span>
            </div>
            <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
              <div
                className="bg-emerald-500 h-full transition-all duration-150"
                style={{ width: `${Math.max(3, importPct)}%` }}
              />
            </div>
          </div>
        )}

        {/* Error Alert */}
        {errMsg && (
          <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center justify-center gap-2 text-center">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errMsg}</span>
          </div>
        )}

        {/* Preview Area */}
        {pdfDoc ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-black/40 px-3 py-2 rounded-2xl text-xs">
              <div className="flex items-center gap-2 min-w-0 max-w-[50%]">
                {isEncryptedDoc && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold shrink-0">
                    تم الفتح
                  </span>
                )}
                <span className="font-bold text-amber-300 truncate">{fileName}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={curPage <= 1}
                  onClick={() => goToPage(curPage - 1)}
                  aria-label="الصفحة السابقة"
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <form onSubmit={handleJumpSubmit} className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={numPages}
                    value={pageJumpDraft}
                    onChange={(e) => setPageJumpDraft(e.target.value)}
                    onBlur={handleJumpSubmit}
                    className="w-12 px-1 py-0.5 rounded-lg bg-black/60 border border-white/20 text-center font-mono font-bold text-xs outline-none focus:border-amber-400"
                  />
                  <span className="font-mono font-bold text-slate-300">/ {numPages}</span>
                </form>
                <button
                  type="button"
                  disabled={curPage >= numPages}
                  onClick={() => goToPage(curPage + 1)}
                  aria-label="الصفحة التالية"
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-950 rounded-2xl p-3 flex justify-center items-start">
              <canvas
                ref={canvasRef}
                className="max-w-full h-auto rounded-xl bg-white shadow-xl"
              />
            </div>

            <p className="text-[11px] text-center text-emerald-300/90 font-semibold">
              اضغط &quot;فتح في دفتر للكتابة بالأقلام الـ 36&quot; لدمج جميع صفحات المستند ({numPages} صفحة) فوراً أوفلاين بدون ضياع الجودة، مع إمكانية إضافة صفحات جانبية فارغة لانهائية.
            </p>
          </>
        ) : (
          <div
            onClick={() => fileInputRef.current?.click()}
            className={`flex-1 min-h-[250px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-3 p-6 text-center transition-colors cursor-pointer ${
              isDragging
                ? "border-amber-400 bg-amber-500/10"
                : "border-amber-500/35 hover:border-amber-400/60 bg-white/[0.02]"
            }`}
          >
            <Upload className="w-9 h-9 text-amber-400/80" />
            <div className="space-y-1 max-w-md">
              <p className="text-sm font-extrabold text-white">
                اسحب أي ملف PDF هنا أو اضغط للاختيار
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                يعمل محلياً أوفلاين بالكامل داخل المتصفح وAndroid WebView. يدعم الملفات متعددة الصفحات، كبيرة الحجم، الممسوحة ضوئياً، والمحمية بكلمة مرور — مع حفظ الأصل دون تعديل.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  CloudDownload,
  Download,
  Eye,
  FileText,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Link2,
  Loader2,
  Lock,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
  WifiOff,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  classifyPdfError,
  createNotebookFromPdf,
  getCachedPdfPageBitmap,
  openPdfDocumentFromBuffer,
  prerenderAdjacentPdfPages,
  renderPdfPageToCanvas,
  storePdfPageBitmap,
} from "@/lib/pdf/pdfEngine";
import {
  downloadPdfBlob,
  exportNotebookToAnnotatedPdf,
  exportRawPdfDocument,
  shareOrDownloadPdfBlob,
} from "@/lib/pdf/pdfExporter";
import {
  fetchGoogleDrivePdfByLink,
  GoogleDriveImportError,
  isGooglePickerConfigured,
  openGoogleDrivePicker,
  parseGoogleDriveLink,
} from "@/lib/pdf/googleDrivePdf";

type ImportSourceTab = "device" | "drive";
type BusyAction = "none" | "reading" | "downloading" | "importing" | "exporting" | "sharing";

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

  const [activeTab, setActiveTab] = useState<ImportSourceTab>("device");
  const [autoOpenNotebook, setAutoOpenNotebook] = useState(true);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [rawBuffer, setRawBuffer] = useState<ArrayBuffer | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [numPages, setNumPages] = useState(0);
  const [curPage, setCurPage] = useState(1);
  const [pageJumpDraft, setPageJumpDraft] = useState("1");
  const [isEncryptedDoc, setIsEncryptedDoc] = useState(false);

  const [driveUrl, setDriveUrl] = useState("");
  const [pickerNotice, setPickerNotice] = useState("");
  const [privateFileHint, setPrivateFileHint] = useState(false);

  const [busyAction, setBusyAction] = useState<BusyAction>("none");
  const [progressText, setProgressText] = useState("");
  const [progressPct, setProgressPct] = useState(0);
  const [errMsg, setErrMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [needPassword, setNeedPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [pendingBuffer, setPendingBuffer] = useState<ArrayBuffer | null>(null);
  const [pendingAutoOpen, setPendingAutoOpen] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelOpRef = useRef(false);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const parsedDriveLink = useMemo(() => parseGoogleDriveLink(driveUrl), [driveUrl]);
  const pickerConfigured = useMemo(() => isGooglePickerConfigured(), []);

  const isBusy = busyAction !== "none";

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

  const resetMessages = () => {
    setErrMsg("");
    setSuccessMsg("");
    setPickerNotice("");
    setPrivateFileHint(false);
  };

  const handleCancelCurrentOp = () => {
    cancelOpRef.current = true;
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
      fetchAbortRef.current = null;
    }
    cancelPreviewRender();
    setBusyAction("none");
    setProgressText("");
    setProgressPct(0);
  };

  useEffect(() => {
    if (!open) {
      cancelPreviewRender();
      cancelOpRef.current = true;
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
        fetchAbortRef.current = null;
      }
    } else {
      cancelOpRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open && !isBusy) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isBusy, onClose]);

  useEffect(() => {
    return () => {
      cancelPreviewRender();
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }
    };
  }, []);

  const formatBytes = (bytes: number): string => {
    if (!bytes) return "";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const goToPage = (nextPage: number) => {
    const clamped =
      numPages > 0 ? Math.max(1, Math.min(numPages, nextPage)) : Math.max(1, nextPage);
    setCurPage(clamped);
    setPageJumpDraft(String(clamped));
  };

  const createAndOpenNotebook = async (
    doc: PDFDocumentProxy,
    buffer: ArrayBuffer,
    cleanName: string,
    encrypted: boolean
  ) => {
    cancelOpRef.current = false;
    setBusyAction("importing");
    setProgressPct(6);
    setProgressText(`جاري إنشاء دفتر "${cleanName}" وحفظه محلياً...`);
    try {
      const { notebook } = await createNotebookFromPdf({
        rawBuffer: buffer,
        pdfDoc: doc,
        fileName: `${cleanName}.pdf`,
        title: cleanName,
        isEncrypted: encrypted,
        isCancelled: () => cancelOpRef.current,
        onProgress: (cur, total, label) => {
          setProgressText(label);
          setProgressPct(Math.max(8, Math.round((cur / Math.max(1, total)) * 96)));
        },
      });
      setProgressPct(100);
      setSuccessMsg(`تم فتح "${cleanName}" (${doc.numPages} صفحة) داخل الدفتر!`);
      onClose();
      router.push(`/notebook/${notebook.id}`);
    } catch (err) {
      const classified = classifyPdfError(err);
      if (classified.kind !== "cancelled") {
        setErrMsg(classified.message || "تعذر إنشاء دفتر PDF. حاول مرة أخرى.");
      }
    } finally {
      setBusyAction("none");
      setProgressText("");
      setProgressPct(0);
    }
  };

  const processPdfBuffer = async (
    buf: ArrayBuffer,
    name: string,
    options?: { password?: string; openImmediately?: boolean }
  ) => {
    const pwd = options?.password;
    const shouldOpenNow = options?.openImmediately ?? autoOpenNotebook;

    cancelPreviewRender();
    cancelOpRef.current = false;
    resetMessages();
    setNeedPassword(false);
    setBusyAction("reading");
    setProgressPct(20);
    setProgressText("جاري فحص ملف PDF عبر المحرك المحلي...");

    const cleanName = name.replace(/\.pdf$/i, "").trim() || "مستند PDF";
    setFileName(cleanName);
    setFileSizeBytes(buf.byteLength);

    try {
      const doc = await openPdfDocumentFromBuffer(buf, pwd);
      if (cancelOpRef.current) return;

      const safeCopy = buf.slice(0);
      setPdfDoc(doc);
      setRawBuffer(safeCopy);
      setNumPages(doc.numPages);
      setCurPage(1);
      setPageJumpDraft("1");
      setIsEncryptedDoc(Boolean(pwd));
      setPendingBuffer(null);
      setPassword("");
      setNeedPassword(false);

      if (shouldOpenNow) {
        await createAndOpenNotebook(doc, safeCopy, cleanName, Boolean(pwd));
      } else {
        setProgressPct(100);
        setSuccessMsg(`تم تجهيز "${cleanName}" (${doc.numPages} صفحة) للمعاينة أو الفتح المباشر.`);
        setBusyAction("none");
        setProgressText("");
        setProgressPct(0);
      }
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
        setPendingAutoOpen(shouldOpenNow);
        setErrMsg(classified.message);
      } else {
        setPdfDoc(null);
        setRawBuffer(null);
        setPendingBuffer(null);
        setNeedPassword(false);
        setErrMsg(classified.message);
      }
      setBusyAction("none");
      setProgressText("");
      setProgressPct(0);
    }
  };

  const readFileAsArrayBuffer = async (file: File): Promise<ArrayBuffer> => {
    if (typeof file.arrayBuffer === "function") {
      try {
        const direct = await file.arrayBuffer();
        if (direct && direct.byteLength > 0) return direct;
      } catch {
        // Fall through to FileReader (handles older Android WebView content:// URIs)
      }
    }
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error("UNREADABLE_BUFFER"));
        }
      };
      reader.onerror = () => {
        reject(reader.error ?? new Error("FILE_READ_ERROR"));
      };
      reader.onabort = () => {
        reject(new Error("FILE_READ_ABORTED"));
      };
      reader.readAsArrayBuffer(file);
    });
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file || isBusy) return;
    resetMessages();
    const displayName = file.name?.trim() || "مستند PDF";
    setBusyAction("reading");
    setProgressPct(10);
    setProgressText(`جاري قراءة "${displayName}" محلياً في الذاكرة...`);
    try {
      const buf = await readFileAsArrayBuffer(file);
      if (!buf || buf.byteLength === 0) {
        setErrMsg("الملف المحدد فارغ (0 بايت) أو تعذر الوصول لمحتواه. اختر ملف PDF آخر من جهازك.");
        setBusyAction("none");
        setProgressText("");
        setProgressPct(0);
        return;
      }
      await processPdfBuffer(buf, displayName, { openImmediately: autoOpenNotebook });
    } catch (err) {
      const detail = err instanceof Error ? err.message : "";
      if (detail === "FILE_READ_ABORTED") {
        setErrMsg("تم إلغاء قراءة الملف. حاول اختيار ملف PDF مرة أخرى.");
      } else {
        setErrMsg(
          "تعذر قراءة الملف المحدد في الذاكرة. تأكد أن الملف متوفر على الجهاز (ليس سحابياً فقط) وأنه ملف PDF صالح وغير تالف."
        );
      }
      setBusyAction("none");
      setProgressText("");
      setProgressPct(0);
    }
  };

  const handleDriveLinkImport = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isBusy) return;
    resetMessages();

    const trimmed = driveUrl.trim();
    if (!trimmed) {
      setErrMsg("يرجى لصق رابط مشاركة Google Drive العام أولاً.");
      return;
    }

    if (!parseGoogleDriveLink(trimmed)) {
      setErrMsg(
        "الرابط المدخل لا يبدو كرابط Google Drive صالح. استخدم رابطاً مثل: https://drive.google.com/file/d/.../view"
      );
      return;
    }

    cancelOpRef.current = false;
    const abortCtrl = new AbortController();
    fetchAbortRef.current = abortCtrl;
    setBusyAction("downloading");
    setProgressPct(5);
    setProgressText("جاري تحويل رابط Google Drive وبدء التنزيل...");

    try {
      const result = await fetchGoogleDrivePdfByLink(
        trimmed,
        (prog) => {
          setProgressPct(prog.percent);
          setProgressText(prog.label);
        },
        abortCtrl.signal
      );
      fetchAbortRef.current = null;
      if (cancelOpRef.current) return;

      await processPdfBuffer(result.buffer, result.fileName, {
        openImmediately: autoOpenNotebook,
      });
    } catch (err) {
      fetchAbortRef.current = null;
      if (err instanceof GoogleDriveImportError) {
        if (err.code === "PICKER_CANCELLED") {
          setBusyAction("none");
          setProgressText("");
          setProgressPct(0);
          return;
        }
        if (err.code === "PRIVATE_FILE") {
          setPrivateFileHint(true);
        }
        setErrMsg(err.message);
      } else {
        setErrMsg(
          err instanceof Error
            ? err.message
            : "تعذر استيراد الملف من Google Drive. تأكد من اتصالك بالإنترنت."
        );
      }
      setBusyAction("none");
      setProgressText("");
      setProgressPct(0);
    }
  };

  const handleGooglePickerClick = async () => {
    if (isBusy) return;
    resetMessages();
    if (!pickerConfigured) {
      setPickerNotice(
        "منتقي Google المباشر (OAuth Picker) يحتاج مفاتيح Google Cloud في بيئة النشر — لكن الاستيراد بالرابط العام أدناه يعمل فوراً ومجاناً 100% بدون تسجيل دخول أو اشتراك!"
      );
      return;
    }

    cancelOpRef.current = false;
    setBusyAction("downloading");
    setProgressPct(8);
    setProgressText("جاري فتح منتقي Google Drive...");
    try {
      const picked = await openGoogleDrivePicker((prog) => {
        setProgressPct(prog.percent);
        setProgressText(prog.label);
      });
      await processPdfBuffer(picked.buffer, picked.fileName, {
        openImmediately: autoOpenNotebook,
      });
    } catch (err) {
      if (err instanceof GoogleDriveImportError) {
        if (err.code === "PICKER_CANCELLED") {
          setBusyAction("none");
          setProgressText("");
          setProgressPct(0);
          return;
        }
        if (err.code === "PICKER_NOT_CONFIGURED") {
          setPickerNotice(err.message);
        } else {
          if (err.code === "PRIVATE_FILE") setPrivateFileHint(true);
          setErrMsg(err.message);
        }
      } else {
        setErrMsg("تعذر فتح منتقي Google Drive حالياً. استخدم لصق الرابط العام أدناه.");
      }
      setBusyAction("none");
      setProgressText("");
      setProgressPct(0);
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setDriveUrl(text.trim());
        resetMessages();
      }
    } catch {
      setErrMsg("تعذر الوصول للحافظة تلقائياً. الصق الرابط يدوياً داخل الحقل.");
    }
  };

  // Lazy virtualized preview rendering (current + adjacent prev/next pages only)
  useEffect(() => {
    if (!open || !pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    cancelPreviewRender();
    const targetCanvas = canvasRef.current;
    const previewCacheId = `preview:${fileName || "doc"}:${numPages}`;

    (async () => {
      try {
        const page = await pdfDoc.getPage(curPage);
        if (cancelled || !targetCanvas) return;
        const vp = page.getViewport({ scale: 1 });
        const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        const scaleMult = Math.max(1.25, dpr * 1.1);
        const neighbors = [curPage - 1, curPage + 1].filter(
          (n) => n >= 1 && n <= pdfDoc.numPages
        );
        const allowed = new Set<number>([curPage, ...neighbors]);

        const cached = getCachedPdfPageBitmap(previewCacheId, curPage, 0, scaleMult);
        if (cached) {
          targetCanvas.width = cached.width;
          targetCanvas.height = cached.height;
          const ctx = targetCanvas.getContext("2d", { alpha: false });
          ctx?.drawImage(cached, 0, 0);
        } else {
          const scratch = document.createElement("canvas");
          try {
            const res = await renderPdfPageToCanvas({
              pdfDoc,
              sourcePageNumber: curPage,
              canvas: scratch,
              logicalWidth: vp.width,
              logicalHeight: vp.height,
              scaleMultiplier: scaleMult,
              maxDim: 2000,
              maxPixels: 4_000_000,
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
            if (!cancelled && res.status !== "cancelled") {
              targetCanvas.width = scratch.width;
              targetCanvas.height = scratch.height;
              const ctx = targetCanvas.getContext("2d", { alpha: false });
              ctx?.drawImage(scratch, 0, 0);
              storePdfPageBitmap(
                previewCacheId,
                curPage,
                0,
                scaleMult,
                vp.width,
                vp.height,
                scratch,
                allowed
              );
            }
          } finally {
            scratch.width = 0;
            scratch.height = 0;
          }
        }

        if (!cancelled && neighbors.length > 0) {
          prerenderAdjacentPdfPages({
            pdfDoc,
            pdfDocId: previewCacheId,
            currentSourcePage: curPage,
            adjacentSourcePages: neighbors,
            logicalWidth: vp.width,
            logicalHeight: vp.height,
            scaleMultiplier: scaleMult,
            rotation: 0,
            isCancelled: () => cancelled,
          }).catch(() => {});
        }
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
  }, [open, pdfDoc, curPage, fileName, numPages]);

  const handleExportOrShare = async (mode: "download" | "share") => {
    if (isBusy) return;
    cancelOpRef.current = false;
    resetMessages();
    setBusyAction(mode === "share" ? "sharing" : "exporting");
    setProgressPct(4);
    setProgressText("جاري تجهيز ملف PDF المدمج بالصفحات والملاحظات...");
    try {
      const result = notebookId
        ? await exportNotebookToAnnotatedPdf({
            notebookId,
            notebookTitle,
            exportScale: 2,
            onProgress: (cur, total, label) => {
              setProgressText(label);
              setProgressPct(Math.round((cur / Math.max(1, total)) * 100));
            },
            isCancelled: () => cancelOpRef.current,
          })
        : pdfDoc
          ? await exportRawPdfDocument(pdfDoc, fileName || "Document", (cur, total, label) => {
              setProgressText(label);
              setProgressPct(Math.round((cur / Math.max(1, total)) * 100));
            })
          : null;

      if (!result || result.cancelled) return;

      if (mode === "share") {
        await shareOrDownloadPdfBlob(
          result.blob,
          result.fileName,
          notebookTitle || fileName || "Zorvia Notes"
        );
        setSuccessMsg(`تمت مشاركة PDF (${result.pageCount} صفحة) بنجاح.`);
      } else {
        downloadPdfBlob(result.blob, result.fileName);
        setSuccessMsg(`تم تنزيل PDF (${result.pageCount} صفحة) بنجاح.`);
      }
    } catch (err) {
      const classified = classifyPdfError(err);
      setErrMsg(
        classified.kind === "password-required" ||
          classified.kind === "password-incorrect"
          ? "المستند الأصلي محمي بكلمة مرور. افتح المستند بكلمة المرور أولاً ثم أعد التصدير."
          : err instanceof Error
            ? err.message
            : "تعذر تصدير PDF."
      );
    } finally {
      setBusyAction("none");
      setProgressText("");
      setProgressPct(0);
    }
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageJumpDraft, 10);
    if (!Number.isFinite(parsed) || numPages < 1) {
      setPageJumpDraft(String(curPage));
      return;
    }
    goToPage(parsed);
  };

  if (!open) return null;

  return (
    <div
      data-testid="pdf-studio-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-studio-title"
      className="fixed inset-0 z-[120] bg-slate-950/78 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-3xl rounded-t-[28px] sm:rounded-[28px] bg-[#0d111d] border border-white/12 text-white shadow-[0_28px_90px_rgba(0,0,0,0.65)] max-h-[94dvh] sm:max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          e.preventDefault();
          if (activeTab === "device") setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setIsDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) {
            setActiveTab("device");
            await handleFileSelected(f);
          }
        }}
      >
        {/* Top Accent Line */}
        <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-violet-500 to-sky-500 shrink-0" />

        {/* Clean Header */}
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-white/8 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-amber-500/25 to-orange-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0 shadow-inner">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="pdf-studio-title"
                className="font-extrabold text-sm sm:text-base text-white truncate"
              >
                استيراد وفتح مستندات PDF
              </h3>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                افتح ملفاتك فوراً داخل دفتر حقيقي بجميع الأقلام الـ 36 وصفحات جانبية ملوّنة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/16 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
          {/* Two Clear Source Tabs */}
          <div
            role="tablist"
            aria-label="مصدر استيراد PDF"
            className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-white/[0.04] border border-white/8"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "device"}
              data-testid="pdf-tab-device"
              onClick={() => {
                setActiveTab("device");
                resetMessages();
              }}
              className={`h-11 sm:h-12 px-3 rounded-xl text-xs sm:text-[13px] font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === "device"
                  ? "bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/20"
                  : "text-slate-300 hover:text-white hover:bg-white/6"
              }`}
            >
              <HardDrive className="w-4 h-4 shrink-0" />
              <span className="truncate">من الجهاز (أوفلاين)</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "drive"}
              data-testid="pdf-tab-drive"
              onClick={() => {
                setActiveTab("drive");
                resetMessages();
              }}
              className={`h-11 sm:h-12 px-3 rounded-xl text-xs sm:text-[13px] font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === "drive"
                  ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-lg shadow-sky-500/20"
                  : "text-slate-300 hover:text-white hover:bg-white/6"
              }`}
            >
              <CloudDownload className="w-4 h-4 shrink-0" />
              <span className="truncate">Google Drive (مجاناً)</span>
            </button>
          </div>

          {/* Auto-open mode toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-white/[0.03] border border-white/8">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-[11.5px] font-bold text-slate-200">
                الفتح الفوري داخل دفتر Zorvia Notes حقيقي بعد الاستيراد
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoOpenNotebook}
              onClick={() => setAutoOpenNotebook((v) => !v)}
              className={`h-7 px-3 rounded-full text-[11px] font-extrabold flex items-center gap-1.5 border transition-all cursor-pointer shrink-0 ${
                autoOpenNotebook
                  ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                  : "bg-white/6 border-white/15 text-slate-300"
              }`}
            >
              {autoOpenNotebook ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>فتح مباشر</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>معاينة أولاً</span>
                </>
              )}
            </button>
          </div>

          {/* Progress Bar (Active during reading, downloading, importing, or exporting) */}
          {isBusy && (
            <div
              data-testid="pdf-progress-panel"
              className="rounded-2xl bg-gradient-to-r from-violet-500/12 to-sky-500/12 border border-violet-400/35 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="flex items-center gap-2 text-white min-w-0">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-300 shrink-0" />
                  <span className="truncate">{progressText || "جاري المعالجة..."}</span>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-amber-300">{progressPct}%</span>
                  <button
                    type="button"
                    onClick={handleCancelCurrentOp}
                    className="px-2 py-0.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-[10px] font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
              <div className="w-full h-2.5 rounded-full bg-black/45 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-sky-400 transition-all duration-200"
                  style={{ width: `${Math.max(4, Math.min(100, progressPct))}%` }}
                />
              </div>
            </div>
          )}

          {/* Password Unlock Card for Encrypted PDFs (Device or Drive) */}
          {needPassword && pendingBuffer && (
            <form
              data-testid="pdf-password-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!password || isBusy) return;
                await processPdfBuffer(pendingBuffer, fileName, {
                  password,
                  openImmediately: pendingAutoOpen,
                });
              }}
              className="rounded-2xl bg-amber-950/45 border border-amber-400/45 p-4 space-y-3"
            >
              <div className="flex items-center gap-2.5 text-amber-300">
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-xs sm:text-sm">
                    ملف PDF محمي بكلمة مرور
                  </h4>
                  <p className="text-[11px] text-amber-200/80">
                    أدخل كلمة المرور لفتح &quot;{fileName}&quot; بأمان محلياً على جهازك
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="اكتب كلمة مرور ملف PDF..."
                  className="flex-1 h-11 px-3.5 rounded-xl bg-black/55 border border-amber-400/35 text-sm text-white placeholder:text-slate-400 outline-none focus:border-amber-300"
                />
                <button
                  type="submit"
                  disabled={!password || isBusy}
                  className="h-11 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-black cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>فتح الملف الآن</span>
                </button>
              </div>
            </form>
          )}

          {/* Error Alert (+ Helpful Private Google Drive Steps!) */}
          {errMsg && (
            <div
              data-testid="pdf-error-alert"
              className="rounded-2xl bg-rose-500/14 border border-rose-500/40 p-3.5 space-y-2"
            >
              <div className="flex items-start gap-2.5 text-rose-200 text-xs font-bold leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{errMsg}</span>
              </div>
              {privateFileHint && (
                <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-[11px] text-slate-200 space-y-1.5">
                  <p className="font-extrabold text-amber-300">
                    طريقة جعل رابط Google Drive عاماً مجاناً:
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-slate-300">
                    <li>افتح ملف الـ PDF في Google Drive واضغط <strong>مشاركة (Share)</strong></li>
                    <li>غيّر خيار <strong>الوصول العام</strong> إلى <strong>أي شخص لديه الرابط</strong></li>
                    <li>انسخ الرابط وأعد لصقه هنا للفتح الفوري</li>
                  </ol>
                </div>
              )}
            </div>
          )}

          {/* Success Banner */}
          {successMsg && !errMsg && (
            <div className="rounded-2xl bg-emerald-500/14 border border-emerald-400/35 px-3.5 py-2.5 flex items-center gap-2 text-emerald-200 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* TAB 1: Direct Offline Device Import */}
          {activeTab === "device" && (
            <div className="space-y-3">
              <label
                htmlFor="zorvia-pdf-file-input"
                className={`relative w-full rounded-3xl border-2 border-dashed p-6 sm:p-8 flex flex-col items-center justify-center gap-3 text-center transition-all select-none focus-within:ring-2 focus-within:ring-amber-400/70 ${
                  isBusy ? "opacity-60 cursor-wait" : "cursor-pointer"
                } ${
                  isDragging
                    ? "border-amber-400 bg-amber-500/12 scale-[1.01]"
                    : "border-amber-500/35 hover:border-amber-400/75 bg-gradient-to-b from-amber-500/[0.05] to-transparent"
                }`}
              >
                {/* Standard directly-clickable file input (never display:none) so Android WebView preserves User Gesture */}
                <input
                  ref={fileInputRef}
                  id="zorvia-pdf-file-input"
                  data-testid="pdf-file-input"
                  type="file"
                  accept=".pdf,application/pdf,*/*"
                  disabled={isBusy}
                  onClick={(e) => {
                    if (isBusy) {
                      e.preventDefault();
                      return;
                    }
                    // Synchronous reset lets the user re-select the exact same PDF immediately
                    e.currentTarget.value = "";
                  }}
                  onChange={(e) => {
                    const selected = e.currentTarget.files?.[0];
                    if (selected) {
                      void handleFileSelected(selected);
                    }
                  }}
                  className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  aria-label="اختيار ملف PDF من الجهاز"
                />

                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300 shadow-lg pointer-events-none">
                  {busyAction === "reading" || busyAction === "importing" ? (
                    <Loader2 className="w-7 h-7 sm:w-8 sm:h-8 animate-spin" />
                  ) : (
                    <Upload className="w-7 h-7 sm:w-8 sm:h-8" />
                  )}
                </div>

                <div className="space-y-1 max-w-md pointer-events-none">
                  <p className="text-sm sm:text-base font-extrabold text-white">
                    {busyAction === "reading"
                      ? "جاري قراءة ملف PDF..."
                      : busyAction === "importing"
                        ? "جاري فتح المستند داخل الدفتر..."
                        : "اضغط لاختيار ملف PDF من جهازك"}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    أو اسحب الملف وأفلته هنا مباشرة. يعمل محلياً أوفلاين 100% دون رفع ملفاتك لأي خادم.
                  </p>
                </div>

                <span className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-amber-500 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/20 pointer-events-none">
                  <FolderOpen className="w-4 h-4" />
                  <span>تصفح الملفات (PDF)</span>
                </span>
              </label>

              {/* Trust Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-2xl bg-white/[0.03] border border-white/8 px-3 py-2.5 flex items-center gap-2.5">
                  <WifiOff className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-white">أوفلاين 100%</div>
                    <div className="text-[10px] text-slate-400 truncate">قراءة محلية فورية في الذاكرة</div>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/[0.03] border border-white/8 px-3 py-2.5 flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-white">دعم كلمات المرور</div>
                    <div className="text-[10px] text-slate-400 truncate">فتح الملفات المشفّرة بأمان</div>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/[0.03] border border-white/8 px-3 py-2.5 flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-white">مئات الصفحات</div>
                    <div className="text-[10px] text-slate-400 truncate">تخزين خفيف في IndexedDB</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Free Google Drive Import */}
          {activeTab === "drive" && (
            <div className="space-y-3">
              {/* Public Share Link Card (Works Immediately & 100% Free!) */}
              <form
                onSubmit={handleDriveLinkImport}
                className="rounded-3xl bg-gradient-to-b from-sky-500/[0.09] to-indigo-500/[0.03] border border-sky-400/25 p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
                      <Link2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-white">
                        استيراد عبر رابط Google Drive العام
                      </h4>
                      <p className="text-[11px] text-slate-300">
                        مجاني تماماً بدون اشتراك — يتحول تلقائياً لرابط تنزيل مباشر ويُفتح كدفتر فوراً
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 shrink-0">
                    مجاني
                  </span>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="drive-pdf-url"
                    className="block text-[11px] font-bold text-slate-300"
                  >
                    الصق رابط المشاركة (مثل: https://drive.google.com/file/d/.../view)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <input
                        id="drive-pdf-url"
                        data-testid="drive-url-input"
                        type="text"
                        dir="ltr"
                        value={driveUrl}
                        onChange={(e) => {
                          setDriveUrl(e.target.value);
                          if (errMsg) resetMessages();
                        }}
                        placeholder="https://drive.google.com/file/d/1ABC.../view?usp=sharing"
                        className="w-full h-11 ps-3.5 pe-20 rounded-xl bg-black/50 border border-white/15 focus:border-sky-400 text-xs sm:text-[13px] text-white placeholder:text-slate-500 outline-none font-mono"
                      />
                      <button
                        type="button"
                        onClick={handlePasteFromClipboard}
                        className="absolute end-1.5 top-1/2 -translate-y-1/2 h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5" />
                        <span>لصق</span>
                      </button>
                    </div>

                    <button
                      type="submit"
                      data-testid="drive-import-submit"
                      disabled={isBusy || !driveUrl.trim()}
                      className="h-11 px-5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 disabled:opacity-45 text-white text-xs sm:text-[13px] font-black flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 cursor-pointer shrink-0"
                    >
                      {busyAction === "downloading" ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CloudDownload className="w-4 h-4" />
                      )}
                      <span>استيراد من Google Drive</span>
                    </button>
                  </div>

                  {/* Live Parsed Link Confirmation */}
                  {parsedDriveLink && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10.5px]">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/18 border border-emerald-400/35 text-emerald-300 font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        تم التعرف على الرابط تلقائياً
                      </span>
                      <span className="font-mono text-slate-400" dir="ltr">
                        ID: {parsedDriveLink.fileId.slice(0, 18)}
                        {parsedDriveLink.fileId.length > 18 ? "…" : ""}
                      </span>
                      {parsedDriveLink.sourceType !== "drive" && (
                        <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 font-bold">
                          سيتم التحويل إلى PDF تلقائياً
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </form>

              {/* Secondary Option: Free Google Drive Picker */}
              <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow">
                    <svg className="w-5 h-5" viewBox="0 0 87.3 78" aria-hidden="true">
                      <path
                        d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
                        fill="#0066da"
                      />
                      <path
                        d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
                        fill="#00ac47"
                      />
                      <path
                        d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
                        fill="#ea4335"
                      />
                      <path
                        d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
                        fill="#00832d"
                      />
                      <path
                        d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
                        fill="#2684fc"
                      />
                      <path
                        d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
                        fill="#ffba00"
                      />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white">
                      أو اختر عبر منتقي Google Drive
                    </div>
                    <div className="text-[10.5px] text-slate-400">
                      {pickerConfigured
                        ? "متاح الآن لتصفح ملفات PDF مباشرة من حسابك"
                        : "يدعم الروابط العامة فوراً بدون أي إعداد إضافي"}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="drive-picker-button"
                  disabled={isBusy}
                  onClick={handleGooglePickerClick}
                  className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <span>فتح منتقي Google</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {pickerNotice && (
                <div className="rounded-xl bg-sky-500/12 border border-sky-400/30 px-3 py-2.5 text-[11px] text-sky-200 leading-relaxed">
                  {pickerNotice}
                </div>
              )}

              <p className="text-[10.5px] text-slate-400 px-1 leading-relaxed">
                ملاحظة: يتم حفظ ملف الـ PDF محلياً في IndexedDB بعد تنزيله، لتتمكن من فتحه والكتابة عليه بالأقلام الـ 36 لاحقاً أوفلاين بالكامل.
              </p>
            </div>
          )}

          {/* Optional Preview Card (when user switches to "معاينة أولاً") */}
          {pdfDoc && rawBuffer && (
            <div className="rounded-3xl bg-black/45 border border-white/10 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {isEncryptedDoc && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold shrink-0">
                        مشفّر · تم الفتح
                      </span>
                    )}
                    <span className="text-xs sm:text-sm font-extrabold text-amber-300 truncate">
                      {fileName}
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5">
                    {numPages} صفحة {fileSizeBytes > 0 ? `· ${formatBytes(fileSizeBytes)}` : ""}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={curPage <= 1}
                    onClick={() => goToPage(curPage - 1)}
                    aria-label="الصفحة السابقة"
                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center cursor-pointer"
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
                      className="w-14 h-8 px-1 rounded-xl bg-black/60 border border-white/20 text-center font-mono font-bold text-xs outline-none focus:border-amber-400"
                    />
                    <span className="font-mono font-bold text-xs text-slate-300">
                      / {numPages}
                    </span>
                  </form>
                  <button
                    type="button"
                    disabled={curPage >= numPages}
                    onClick={() => goToPage(curPage + 1)}
                    aria-label="الصفحة التالية"
                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="max-h-[340px] overflow-auto bg-slate-950 rounded-2xl p-2.5 flex justify-center items-start border border-white/5">
                <canvas
                  ref={canvasRef}
                  className="max-w-full h-auto rounded-lg bg-white shadow-xl"
                />
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  createAndOpenNotebook(pdfDoc, rawBuffer, fileName, isEncryptedDoc)
                }
                className="w-full h-11 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer"
              >
                <FolderPlus className="w-4 h-4" />
                <span>فتح الآن في دفتر حقيقي ({numPages} صفحة) والكتابة بالأقلام الـ 36</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer: Export & Share Current Notebook PDF */}
        {(notebookId || pdfDoc) && (
          <div className="px-4 sm:px-6 py-3 border-t border-white/8 bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] text-slate-400 font-semibold truncate">
              {notebookId
                ? `تصدير الدفتر الحالي مع الصفحات الجانبية والأقلام`
                : `تصدير المستند المعروض`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleExportOrShare("download")}
                className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                {busyAction === "exporting" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>تصدير PDF مدمج</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleExportOrShare("share")}
                className="h-9 px-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                {busyAction === "sharing" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>مشاركة</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

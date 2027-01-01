"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bold,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Grid3x3,
  Heading1,
  Heading2,
  ImagePlus,
  Images,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Move,
  Plus,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
  Type,
  Unlock,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  ManualPageLayoutCanvas,
  type SelectedCanvasElement,
} from "@/components/editor/ManualPageLayoutCanvas";
import {
  generateAiPdfDocument,
  resolveShouldIncludeImages,
} from "@/lib/pdf/aiPdfEngine";
import {
  generateAiPdfBlob,
  generateManualPdfBlob,
  openGeneratedPdfInEditor,
  readAndOptimizeImageFile,
} from "@/lib/pdf/arabicPdfRenderer";
import {
  A4_WIDTH,
  PDF_THEMES,
  createCreatorId,
  getPdfTheme,
  type AiPdfDocument,
  type GeneratedPdfResult,
  type ManualImageElement,
  type ManualPdfDocument,
  type ManualPdfPage,
  type ManualTextBlock,
  type ManualTextBlockType,
  type PdfThemeId,
} from "@/lib/pdf/pdfCreatorTypes";
import { downloadPdfBlob, shareOrDownloadPdfBlob } from "@/lib/pdf/pdfExporter";

type GeneratorMode = "manual" | "ai";

const TEXT_COLOR_SWATCHES = [
  "#0F172A",
  "#1E293B",
  "#4C1D95",
  "#1D4ED8",
  "#047857",
  "#B45309",
  "#BE123C",
  "#475569",
];

const AI_PAGE_PRESETS = [2, 4, 6, 8, 10] as const;

function createInitialManualDoc(): ManualPdfDocument {
  const theme = getPdfTheme("modern-indigo");
  return {
    docTitle: "مستند جديد - Zorvia Notes",
    dir: "rtl",
    themeId: "modern-indigo",
    showHeader: true,
    showPageNumbers: true,
    marginPx: 48,
    pages: [
      {
        id: createCreatorId("pg"),
        textBlocks: [
          {
            id: createCreatorId("txt"),
            type: "heading",
            content: "عنوان المستند الرئيسي",
            x: 52,
            y: 72,
            width: A4_WIDTH - 104,
            fontSize: 28,
            color: theme.headingText,
            align: "right",
            bold: true,
            zIndex: 1,
          },
          {
            id: createCreatorId("txt"),
            type: "paragraph",
            content:
              "اكتب فقراتك وملاحظاتك هنا أو أضف عناوين وقوائم جديدة، وأرفق صوراً من جهازك ثم اسحب كل صورة بإصبعك أو القلم وغيّر حجمها لوضعها في المكان الدقيق الذي تريده داخل الصفحة.",
            x: 52,
            y: 138,
            width: A4_WIDTH - 104,
            fontSize: 16,
            color: theme.bodyText,
            align: "right",
            bold: false,
            zIndex: 2,
          },
        ],
        images: [],
      },
    ],
  };
}

export function PdfGeneratorModal({
  open,
  onClose,
  initialMode = "manual",
}: {
  open: boolean;
  onClose: () => void;
  initialMode?: GeneratorMode;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<GeneratorMode>(initialMode);

  // ==================== Manual Creator State ====================
  const [manualDoc, setManualDoc] = useState<ManualPdfDocument>(() => createInitialManualDoc());
  const [activePageIdx, setActivePageIdx] = useState(0);
  const [selected, setSelected] = useState<SelectedCanvasElement>(null);
  const [showGuides, setShowGuides] = useState(true);
  const [manualBusy, setManualBusy] = useState(false);
  const [manualProgress, setManualProgress] = useState({ pct: 0, label: "" });
  const [manualError, setManualError] = useState("");
  const [manualResult, setManualResult] = useState<GeneratedPdfResult | null>(null);
  const [manualPreviewIdx, setManualPreviewIdx] = useState(0);

  // ==================== AI Smart Generator State ====================
  const [aiTopic, setAiTopic] = useState("");
  const [aiDetails, setAiDetails] = useState("");
  const [aiAudience, setAiAudience] = useState("ثانوي / جامعي");
  const [aiTargetPages, setAiTargetPages] = useState<number>(4);
  const [aiThemeId, setAiThemeId] = useState<PdfThemeId>("modern-indigo");
  const [aiIncludeImages, setAiIncludeImages] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiProgress, setAiProgress] = useState({ pct: 0, label: "" });
  const [aiError, setAiError] = useState("");
  const [aiDocData, setAiDocData] = useState<AiPdfDocument | null>(null);
  const [aiResult, setAiResult] = useState<GeneratedPdfResult | null>(null);
  const [aiPreviewIdx, setAiPreviewIdx] = useState(0);
  const [aiShowSettings, setAiShowSettings] = useState(true);
  const [aiPreviewZoom, setAiPreviewZoom] = useState(100);

  const [openingInEditor, setOpeningInEditor] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveAiImages = useMemo(
    () => resolveShouldIncludeImages(aiTopic, aiDetails, aiIncludeImages),
    [aiTopic, aiDetails, aiIncludeImages]
  );

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setMode(initialMode);
    }
  }

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(""), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open && !manualBusy && !aiBusy && !openingInEditor) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, manualBusy, aiBusy, openingInEditor, onClose]);

  const activePage: ManualPdfPage =
    manualDoc.pages[activePageIdx] ?? manualDoc.pages[0] ?? { id: "fallback", textBlocks: [], images: [] };

  const activeTheme = getPdfTheme(manualDoc.themeId);

  const selectedImage = useMemo(() => {
    if (selected?.kind !== "image") return null;
    return activePage.images.find((i) => i.id === selected.id) ?? null;
  }, [selected, activePage.images]);

  const selectedText = useMemo(() => {
    if (selected?.kind !== "text") return null;
    return activePage.textBlocks.find((t) => t.id === selected.id) ?? null;
  }, [selected, activePage.textBlocks]);

  const getNextZIndex = (pg: ManualPdfPage): number => {
    const all = [
      ...pg.textBlocks.map((t) => t.zIndex),
      ...pg.images.map((i) => i.zIndex),
    ];
    return all.length > 0 ? Math.max(...all) + 1 : 1;
  };

  const updateActivePage = (updater: (pg: ManualPdfPage) => ManualPdfPage) => {
    setManualResult(null);
    setManualDoc((prev) => ({
      ...prev,
      pages: prev.pages.map((pg, idx) => (idx === activePageIdx ? updater(pg) : pg)),
    }));
  };

  const handleAddTextBlock = (type: ManualTextBlockType) => {
    const isRtl = manualDoc.dir === "rtl";
    const defaultText: Record<ManualTextBlockType, string> = {
      heading: isRtl ? "عنوان رئيسي جديد" : "New Main Heading",
      subheading: isRtl ? "عنوان فرعي" : "Subheading",
      paragraph: isRtl
        ? "اكتب الفقرة النصية هنا. يمكنك تعديل النص وتنسيقه وسحب الصندوق بحرية في الصفحة."
        : "Write your paragraph text here. You can edit, style, and move it freely.",
      "bullet-list": isRtl
        ? "النقطة الأولى المهمة\nالنقطة الثانية\nالنقطة الثالثة"
        : "First key point\nSecond point\nThird point",
      "numbered-list": isRtl
        ? "الخطوة الأولى\nالخطوة الثانية\nالخطوة الثالثة"
        : "First step\nSecond step\nThird step",
      callout: isRtl
        ? "ملاحظة هامة أو قانون أساسي يجب تذكره."
        : "Important note or key rule to remember.",
    };

    const defaultSize: Record<ManualTextBlockType, number> = {
      heading: 26,
      subheading: 20,
      paragraph: 15,
      "bullet-list": 15,
      "numbered-list": 15,
      callout: 15,
    };

    const offsetCount = activePage.textBlocks.length;
    const newId = createCreatorId("txt");
    const newBlock: ManualTextBlock = {
      id: newId,
      type,
      content: defaultText[type],
      x: 52,
      y: Math.min(920, 88 + (offsetCount % 6) * 72),
      width: A4_WIDTH - 104,
      fontSize: defaultSize[type],
      color:
        type === "heading" || type === "subheading"
          ? activeTheme.headingText
          : activeTheme.bodyText,
      align: isRtl ? "right" : "left",
      bold: type === "heading" || type === "subheading",
      zIndex: getNextZIndex(activePage),
    };

    updateActivePage((pg) => ({
      ...pg,
      textBlocks: [...pg.textBlocks, newBlock],
    }));
    setSelected({ kind: "text", id: newId });
  };

  const handleAttachImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setManualError("");
    const fileArr = Array.from(files);
    try {
      const optimizedList = await Promise.all(
        fileArr.map((file) => readAndOptimizeImageFile(file, 1600))
      );
      let lastId = "";
      updateActivePage((pg) => {
        let z = getNextZIndex(pg);
        const existingCount = pg.images.length;
        const additions: ManualImageElement[] = optimizedList.map((img, i) => {
          const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
          const initW = Math.min(340, Math.max(180, Math.round(img.naturalWidth > 600 ? 300 : 240)));
          const initH = Math.max(90, Math.min(460, Math.round(initW / Math.max(0.25, aspect))));
          const id = createCreatorId("img");
          lastId = id;
          return {
            id,
            name: img.name,
            dataUrl: img.dataUrl,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            x: Math.max(48, Math.min(A4_WIDTH - initW - 48, Math.round((A4_WIDTH - initW) / 2 + ((existingCount + i) % 3 - 1) * 24))),
            y: Math.min(700, 260 + ((existingCount + i) % 4) * 56),
            width: initW,
            height: initH,
            borderRadius: 10,
            showBorder: true,
            showShadow: true,
            caption: "",
            lockAspect: true,
            zIndex: z++,
          };
        });
        return {
          ...pg,
          images: [...pg.images, ...additions],
        };
      });
      if (lastId) setSelected({ kind: "image", id: lastId });
      setToastMsg(
        optimizedList.length === 1
          ? "تمت إضافة الصورة! اسحبها أو اسحب زواياها لوضعها وتغيير حجمها بحرية."
          : `تمت إضافة ${optimizedList.length} صور! اسحب كل صورة لوضعها في مكانها الدقيق.`
      );
    } catch {
      setManualError("تعذر قراءة إحدى الصور المحددة. يرجى اختيار صور بصيغة JPG أو PNG أو WEBP.");
    }
  };

  const handleUpdateImage = (id: string, patch: Partial<ManualImageElement>) => {
    setManualResult(null);
    setManualDoc((prev) => ({
      ...prev,
      pages: prev.pages.map((pg, idx) =>
        idx !== activePageIdx
          ? pg
          : {
              ...pg,
              images: pg.images.map((im) => (im.id === id ? { ...im, ...patch } : im)),
            }
      ),
    }));
  };

  const handleUpdateText = (id: string, patch: Partial<ManualTextBlock>) => {
    setManualResult(null);
    setManualDoc((prev) => ({
      ...prev,
      pages: prev.pages.map((pg, idx) =>
        idx !== activePageIdx
          ? pg
          : {
              ...pg,
              textBlocks: pg.textBlocks.map((tb) => (tb.id === id ? { ...tb, ...patch } : tb)),
            }
      ),
    }));
  };

  const handleDeleteSelected = () => {
    if (!selected) return;
    if (selected.kind === "image") {
      updateActivePage((pg) => ({
        ...pg,
        images: pg.images.filter((im) => im.id !== selected.id),
      }));
    } else {
      updateActivePage((pg) => ({
        ...pg,
        textBlocks: pg.textBlocks.filter((tb) => tb.id !== selected.id),
      }));
    }
    setSelected(null);
  };

  const handleDuplicateSelected = () => {
    if (!selected) return;
    if (selected.kind === "image" && selectedImage) {
      const id = createCreatorId("img");
      updateActivePage((pg) => ({
        ...pg,
        images: [
          ...pg.images,
          {
            ...selectedImage,
            id,
            x: Math.min(A4_WIDTH - 80, selectedImage.x + 24),
            y: Math.min(900, selectedImage.y + 24),
            zIndex: getNextZIndex(pg),
          },
        ],
      }));
      setSelected({ kind: "image", id });
    } else if (selected.kind === "text" && selectedText) {
      const id = createCreatorId("txt");
      updateActivePage((pg) => ({
        ...pg,
        textBlocks: [
          ...pg.textBlocks,
          {
            ...selectedText,
            id,
            x: Math.min(A4_WIDTH - 120, selectedText.x + 16),
            y: Math.min(980, selectedText.y + 32),
            zIndex: getNextZIndex(pg),
          },
        ],
      }));
      setSelected({ kind: "text", id });
    }
  };

  const handleLayerShift = (delta: "front" | "back") => {
    if (!selected) return;
    updateActivePage((pg) => {
      const allZ = [...pg.textBlocks.map((t) => t.zIndex), ...pg.images.map((i) => i.zIndex)];
      const maxZ = allZ.length > 0 ? Math.max(...allZ) : 1;
      const minZ = allZ.length > 0 ? Math.min(...allZ) : 1;
      const nextZ = delta === "front" ? maxZ + 1 : Math.max(0, minZ - 1);
      if (selected.kind === "image") {
        return {
          ...pg,
          images: pg.images.map((i) => (i.id === selected.id ? { ...i, zIndex: nextZ } : i)),
        };
      }
      return {
        ...pg,
        textBlocks: pg.textBlocks.map((t) => (t.id === selected.id ? { ...t, zIndex: nextZ } : t)),
      };
    });
  };

  const handleAddManualPage = () => {
    const newPg: ManualPdfPage = {
      id: createCreatorId("pg"),
      textBlocks: [],
      images: [],
    };
    setManualResult(null);
    setManualDoc((prev) => ({
      ...prev,
      pages: [...prev.pages, newPg],
    }));
    setActivePageIdx(manualDoc.pages.length);
    setSelected(null);
  };

  const handleDeleteManualPage = (idx: number) => {
    if (manualDoc.pages.length <= 1) return;
    setManualResult(null);
    setManualDoc((prev) => ({
      ...prev,
      pages: prev.pages.filter((_, i) => i !== idx),
    }));
    setActivePageIdx((prev) => Math.max(0, Math.min(manualDoc.pages.length - 2, prev === idx ? idx - 1 : prev)));
    setSelected(null);
  };

  const handleGenerateManualPdf = async () => {
    if (manualBusy) return;
    setManualError("");
    setManualBusy(true);
    setManualProgress({ pct: 10, label: "جاري تحضير الخطوط العربية وتخطيط الصفحات..." });
    try {
      const res = await generateManualPdfBlob(manualDoc, (pct, label) => {
        setManualProgress({ pct, label });
      });
      setManualResult(res);
      setManualPreviewIdx(0);
      setToastMsg(`تم توليد ملف PDF مطابق تماماً لتصميمك (${res.pageCount} صفحة)!`);
    } catch (err) {
      setManualError(
        err instanceof Error ? err.message : "تعذر توليد ملف PDF. حاول مرة أخرى."
      );
    } finally {
      setManualBusy(false);
    }
  };

  const handleGenerateAiPdf = async () => {
    if (aiBusy) return;
    const trimmedTopic = aiTopic.trim();
    if (!trimmedTopic) {
      setAiError("يرجى كتابة موضوع البحث أو الدرس أو الملف المطلوب أولاً.");
      return;
    }
    setAiError("");
    setAiResult(null);
    setAiDocData(null);
    setAiBusy(true);
    setAiProgress({ pct: 5, label: "بدء التحضير..." });

    try {
      const clampedPages = Math.max(1, Math.min(20, Math.round(aiTargetPages || 4)));
      const doc = await generateAiPdfDocument({
        topic: trimmedTopic,
        details: aiDetails,
        audience: aiAudience,
        targetPages: clampedPages,
        includeImages: aiIncludeImages,
        themeId: aiThemeId,
        onProgress: (pct, label) => setAiProgress({ pct, label }),
      });
      setAiDocData(doc);
      const rendered = await generateAiPdfBlob(doc, (pct, label) => {
        setAiProgress({ pct: Math.max(85, Math.min(100, pct)), label });
      });
      setAiResult(rendered);
      setAiPreviewIdx(0);
      setAiPreviewZoom(100);
      setAiShowSettings(false);
      const imgCount = doc.sections.filter((s) => Boolean(s.image)).length;
      setToastMsg(
        doc.includeImages && imgCount > 0
          ? `تم توليد ملف PDF احترافي (${rendered.pageCount} صفحة) مع ${imgCount} صور توضيحية حقيقية!`
          : `تم توليد ملف PDF احترافي (${rendered.pageCount} صفحة) جاهز للمعاينة والتنزيل!`
      );
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : "حدث خطأ أثناء توليد ملف PDF بالذكاء الاصطناعي. حاول مرة أخرى."
      );
    } finally {
      setAiBusy(false);
    }
  };

  const handleOpenInEditor = async (result: GeneratedPdfResult, title: string) => {
    if (openingInEditor) return;
    setOpeningInEditor(true);
    try {
      const nbId = await openGeneratedPdfInEditor(result.blob, title);
      onClose();
      router.push(`/notebook/${nbId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "تعذر فتح الملف داخل المحرر.";
      if (mode === "manual") setManualError(msg);
      else setAiError(msg);
    } finally {
      setOpeningInEditor(false);
    }
  };

  if (!open) return null;

  return (
    <div
      data-testid="pdf-generator-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-generator-title"
      dir="rtl"
      className="fixed inset-0 z-[130] bg-[#0b0f1c] flex flex-col w-screen h-[100dvh] overflow-hidden"
    >
      <div
        className="w-full h-full bg-[#0b0f1c] text-white flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Gradient Bar */}
        <div className="h-1 w-full bg-gradient-to-r from-fuchsia-500 via-violet-500 to-sky-500 shrink-0" />

        {/* Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/8 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-[#0d1222]/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-fuchsia-500/30 to-violet-500/20 border border-fuchsia-400/35 flex items-center justify-center text-fuchsia-300 shrink-0">
              <Wand2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="pdf-generator-title"
                className="font-extrabold text-sm sm:text-base text-white truncate"
              >
                مولّد ملفات PDF الاحترافي — Zorvia PDF Studio
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                دعم كامل للغة العربية (RTL) والخطوط المتصلة · تنزيل فوري أو فتح مباشر داخل المحرر
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="وضع توليد PDF"
              className="flex items-center p-1 rounded-2xl bg-white/[0.05] border border-white/10"
            >
              <button
                type="button"
                role="tab"
                data-testid="pdf-gen-tab-manual"
                aria-selected={mode === "manual"}
                onClick={() => setMode("manual")}
                className={`h-9 px-3 sm:px-4 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                  mode === "manual"
                    ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-lg shadow-violet-600/25"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Move className="w-3.5 h-3.5" />
                <span>توليد PDF يدوياً</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="pdf-gen-tab-ai"
                aria-selected={mode === "ai"}
                onClick={() => setMode("ai")}
                className={`h-9 px-3 sm:px-4 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                  mode === "ai"
                    ? "bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-lg shadow-sky-500/25"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>بالذكاء الاصطناعي</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/16 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Toast Notification */}
        {toastMsg && (
          <div className="mx-4 sm:mx-6 mt-2 rounded-xl bg-emerald-500/18 border border-emerald-400/35 px-3.5 py-2 text-emerald-200 text-xs font-bold flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* =====================================================================
            MODE 1: MANUAL PDF CREATOR + INTERACTIVE PAGE LAYOUT CANVAS
           ===================================================================== */}
        {mode === "manual" && (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Sidebar Controls & Inspector */}
            <div className="w-full lg:w-[370px] xl:w-[400px] border-b lg:border-b-0 lg:border-l border-white/8 bg-[#0e1424] overflow-y-auto p-3.5 sm:p-4 space-y-3.5 shrink-0 max-h-[44dvh] lg:max-h-none">
              {/* Document Meta */}
              <div className="rounded-2xl bg-white/[0.03] border border-white/8 p-3 space-y-2.5">
                <label className="block text-[11px] font-bold text-slate-300">
                  اسم ملف الـ PDF
                </label>
                <input
                  type="text"
                  value={manualDoc.docTitle}
                  onChange={(e) => {
                    setManualResult(null);
                    setManualDoc((p) => ({ ...p, docTitle: e.target.value }));
                  }}
                  placeholder="مثال: ملخص الفصل الأول"
                  className="w-full h-9 px-3 rounded-xl bg-black/45 border border-white/12 focus:border-violet-400 text-xs text-white outline-none"
                />

                {/* Theme Swatches */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] font-bold text-slate-300">التصميم:</span>
                  <div className="flex items-center gap-1.5">
                    {PDF_THEMES.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        title={th.labelAr}
                        onClick={() => {
                          setManualResult(null);
                          setManualDoc((p) => ({ ...p, themeId: th.id }));
                        }}
                        style={{ background: th.swatch }}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          manualDoc.themeId === th.id
                            ? "ring-2 ring-white ring-offset-2 ring-offset-[#0e1424] scale-110"
                            : "opacity-75 hover:opacity-100"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Compact Toggles */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setManualDoc((p) => ({ ...p, dir: p.dir === "rtl" ? "ltr" : "rtl" }))}
                    className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-[10.5px] font-bold text-slate-200 cursor-pointer"
                  >
                    {manualDoc.dir === "rtl" ? "الاتجاه: عربي RTL" : "Direction: LTR"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualDoc((p) => ({ ...p, showHeader: !p.showHeader }))}
                    className={`h-7 px-2.5 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                      manualDoc.showHeader
                        ? "bg-violet-500/25 text-violet-200 border border-violet-400/40"
                        : "bg-white/6 text-slate-400"
                    }`}
                  >
                    رأس الصفحة
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setManualDoc((p) => ({ ...p, showPageNumbers: !p.showPageNumbers }))
                    }
                    className={`h-7 px-2.5 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                      manualDoc.showPageNumbers
                        ? "bg-violet-500/25 text-violet-200 border border-violet-400/40"
                        : "bg-white/6 text-slate-400"
                    }`}
                  >
                    ترقيم الصفحات
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGuides((v) => !v)}
                    className={`h-7 px-2.5 rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer ${
                      showGuides
                        ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/35"
                        : "bg-white/6 text-slate-400"
                    }`}
                  >
                    <Grid3x3 className="w-3 h-3" />
                    <span>الهوامش</span>
                  </button>
                </div>
              </div>

              {/* Add Content Elements */}
              <div className="rounded-2xl bg-white/[0.03] border border-white/8 p-3 space-y-2.5">
                <div className="text-[11px] font-extrabold text-slate-200">
                  إضافة عناصر إلى الصفحة الحالية ({activePageIdx + 1})
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddTextBlock("heading")}
                    className="h-10 rounded-xl bg-white/6 hover:bg-white/12 border border-white/8 text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <Heading1 className="w-3.5 h-3.5 text-fuchsia-300" />
                    <span>عنوان رئيسي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddTextBlock("subheading")}
                    className="h-10 rounded-xl bg-white/6 hover:bg-white/12 border border-white/8 text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <Heading2 className="w-3.5 h-3.5 text-violet-300" />
                    <span>عنوان فرعي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddTextBlock("paragraph")}
                    className="h-10 rounded-xl bg-white/6 hover:bg-white/12 border border-white/8 text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <Type className="w-3.5 h-3.5 text-sky-300" />
                    <span>فقرة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddTextBlock("bullet-list")}
                    className="h-10 rounded-xl bg-white/6 hover:bg-white/12 border border-white/8 text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <List className="w-3.5 h-3.5 text-emerald-300" />
                    <span>قائمة نقطية</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddTextBlock("numbered-list")}
                    className="h-10 rounded-xl bg-white/6 hover:bg-white/12 border border-white/8 text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <ListOrdered className="w-3.5 h-3.5 text-teal-300" />
                    <span>قائمة مرقمة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddTextBlock("callout")}
                    className="h-10 rounded-xl bg-white/6 hover:bg-white/12 border border-white/8 text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <StickyNote className="w-3.5 h-3.5 text-amber-300" />
                    <span>صندوق ملاحظة</span>
                  </button>
                </div>

                {/* Attach Images Button (direct clickable label for Android WebView compatibility) */}
                <label className="relative w-full h-11 rounded-xl bg-gradient-to-r from-amber-500/20 to-fuchsia-500/20 hover:from-amber-500/30 hover:to-fuchsia-500/30 border border-dashed border-amber-400/50 text-amber-200 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all">
                  <input
                    ref={imageInputRef}
                    data-testid="manual-pdf-image-input"
                    type="file"
                    accept="image/*"
                    multiple
                    onClick={(e) => {
                      e.currentTarget.value = "";
                    }}
                    onChange={(e) => {
                      void handleAttachImages(e.currentTarget.files);
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <ImagePlus className="w-4 h-4 pointer-events-none" />
                  <span className="pointer-events-none">إرفاق صور من جهازك (بالترتيب)</span>
                </label>
              </div>

              {/* Selected Text Block Inspector */}
              {selectedText && (
                <div className="rounded-2xl bg-sky-500/[0.08] border border-sky-400/35 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-sky-300">
                      تنسيق النص المحدد
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="تقديم للأمام"
                        onClick={() => handleLayerShift("front")}
                        className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="إرسال للخلف"
                        onClick={() => handleLayerShift("back")}
                        className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="تكرار"
                        onClick={handleDuplicateSelected}
                        className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="حذف"
                        onClick={handleDeleteSelected}
                        className="w-7 h-7 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={selectedText.type === "heading" ? 2 : 4}
                    value={selectedText.content}
                    onChange={(e) => handleUpdateText(selectedText.id, { content: e.target.value })}
                    placeholder={
                      selectedText.type === "bullet-list" || selectedText.type === "numbered-list"
                        ? "اكتب كل عنصر في سطر مستقل..."
                        : "اكتب النص هنا..."
                    }
                    className="w-full p-2.5 rounded-xl bg-black/50 border border-white/15 focus:border-sky-400 text-xs text-white outline-none leading-relaxed resize-y"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {(["right", "center", "left"] as const).map((al) => (
                        <button
                          key={al}
                          type="button"
                          onClick={() => handleUpdateText(selectedText.id, { align: al })}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                            selectedText.align === al
                              ? "bg-sky-500 text-slate-950"
                              : "bg-white/8 text-slate-300 hover:bg-white/16"
                          }`}
                        >
                          {al === "right" ? (
                            <AlignRight className="w-3.5 h-3.5" />
                          ) : al === "center" ? (
                            <AlignCenter className="w-3.5 h-3.5" />
                          ) : (
                            <AlignLeft className="w-3.5 h-3.5" />
                          )}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateText(selectedText.id, { bold: !selectedText.bold })
                        }
                        className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                          selectedText.bold
                            ? "bg-sky-500 text-slate-950"
                            : "bg-white/8 text-slate-300 hover:bg-white/16"
                        }`}
                      >
                        <Bold className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <select
                      value={selectedText.type}
                      onChange={(e) =>
                        handleUpdateText(selectedText.id, {
                          type: e.target.value as ManualTextBlockType,
                        })
                      }
                      className="h-8 px-2 rounded-lg bg-black/55 border border-white/15 text-[11px] font-bold text-white outline-none"
                    >
                      <option value="heading">عنوان رئيسي</option>
                      <option value="subheading">عنوان فرعي</option>
                      <option value="paragraph">فقرة</option>
                      <option value="bullet-list">قائمة نقطية</option>
                      <option value="numbered-list">قائمة مرقمة</option>
                      <option value="callout">صندوق ملاحظة</option>
                    </select>
                  </div>

                  {/* Font size */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] font-bold text-slate-300 shrink-0">
                      حجم الخط: {selectedText.fontSize}px
                    </span>
                    <input
                      type="range"
                      min={11}
                      max={42}
                      value={selectedText.fontSize}
                      onChange={(e) =>
                        handleUpdateText(selectedText.id, { fontSize: Number(e.target.value) })
                      }
                      className="flex-1 accent-sky-400"
                    />
                  </div>

                  {/* Colors */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {TEXT_COLOR_SWATCHES.map((clr) => (
                      <button
                        key={clr}
                        type="button"
                        onClick={() => handleUpdateText(selectedText.id, { color: clr })}
                        style={{ backgroundColor: clr }}
                        className={`w-5 h-5 rounded-full border border-white/30 cursor-pointer ${
                          selectedText.color === clr ? "ring-2 ring-sky-400 scale-110" : ""
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Selected Image Inspector */}
              {selectedImage && (
                <div className="rounded-2xl bg-violet-500/[0.1] border border-violet-400/35 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-violet-300 truncate">
                      إعدادات الصورة: {selectedImage.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="تقديم للأمام"
                        onClick={() => handleLayerShift("front")}
                        className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="إرسال للخلف"
                        onClick={() => handleLayerShift("back")}
                        className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="تكرار"
                        onClick={handleDuplicateSelected}
                        className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="حذف الصورة"
                        onClick={handleDeleteSelected}
                        className="w-7 h-7 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Size slider & Lock Aspect */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-300">
                      <span>العرض: {Math.round(selectedImage.width)} px</span>
                      <span>الارتفاع: {Math.round(selectedImage.height)} px</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={A4_WIDTH - 40}
                      value={selectedImage.width}
                      onChange={(e) => {
                        const nextW = Number(e.target.value);
                        const ratio =
                          selectedImage.naturalHeight / Math.max(1, selectedImage.naturalWidth);
                        handleUpdateImage(selectedImage.id, {
                          width: nextW,
                          height: selectedImage.lockAspect
                            ? Math.max(48, Math.round(nextW * ratio))
                            : selectedImage.height,
                        });
                      }}
                      className="w-full accent-violet-400"
                    />
                  </div>

                  {/* Caption */}
                  <input
                    type="text"
                    value={selectedImage.caption || ""}
                    onChange={(e) =>
                      handleUpdateImage(selectedImage.id, { caption: e.target.value })
                    }
                    placeholder="تعليق أسفل الصورة (اختياري)..."
                    className="w-full h-8 px-2.5 rounded-lg bg-black/50 border border-white/15 text-[11px] text-white outline-none"
                  />

                  {/* Quick toggles */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateImage(selectedImage.id, {
                          lockAspect: !selectedImage.lockAspect,
                        })
                      }
                      className={`h-7 px-2.5 rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer ${
                        selectedImage.lockAspect
                          ? "bg-violet-500/30 text-violet-100 border border-violet-400/40"
                          : "bg-white/8 text-slate-300"
                      }`}
                    >
                      {selectedImage.lockAspect ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                      <span>قفل النسبة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateImage(selectedImage.id, {
                          x: Math.round((A4_WIDTH - selectedImage.width) / 2),
                        })
                      }
                      className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/16 text-[10.5px] font-bold text-slate-200 cursor-pointer"
                    >
                      توسيط أفقياً
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateImage(selectedImage.id, {
                          showBorder: !selectedImage.showBorder,
                        })
                      }
                      className={`h-7 px-2 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                        selectedImage.showBorder
                          ? "bg-emerald-500/25 text-emerald-200"
                          : "bg-white/8 text-slate-400"
                      }`}
                    >
                      إطار
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateImage(selectedImage.id, {
                          showShadow: !selectedImage.showShadow,
                        })
                      }
                      className={`h-7 px-2 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                        selectedImage.showShadow
                          ? "bg-emerald-500/25 text-emerald-200"
                          : "bg-white/8 text-slate-400"
                      }`}
                    >
                      ظل
                    </button>
                  </div>

                  {/* Border Radius */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] font-bold text-slate-300 shrink-0">
                      تدوير الحواف: {selectedImage.borderRadius}px
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={selectedImage.borderRadius}
                      onChange={(e) =>
                        handleUpdateImage(selectedImage.id, {
                          borderRadius: Number(e.target.value),
                        })
                      }
                      className="flex-1 accent-violet-400"
                    />
                  </div>
                </div>
              )}

              {/* Error Alert */}
              {manualError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 p-2.5 text-rose-200 text-[11px] font-bold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{manualError}</span>
                </div>
              )}

              {/* Generate Progress */}
              {manualBusy && (
                <div className="rounded-xl bg-violet-500/15 border border-violet-400/40 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-fuchsia-300" />
                      {manualProgress.label}
                    </span>
                    <span className="font-mono text-fuchsia-300">{manualProgress.pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-black/45 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-fuchsia-400 to-sky-400 transition-all"
                      style={{ width: `${Math.max(5, manualProgress.pct)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Primary Manual Generate Button */}
              <button
                type="button"
                data-testid="manual-generate-pdf-btn"
                disabled={manualBusy}
                onClick={handleGenerateManualPdf}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-fuchsia-600 via-violet-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-lg shadow-violet-600/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                {manualBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                <span>توليد وحفظ PDF</span>
              </button>

              {/* Result Download / Share / Open Actions */}
              {manualResult && (
                <div
                  data-testid="manual-pdf-result"
                  className="rounded-2xl bg-emerald-500/12 border border-emerald-400/40 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      جاهز! ({manualResult.pageCount} صفحة)
                    </span>
                    <span className="text-[10px] font-mono text-emerald-200/80">
                      {(manualResult.blob.size / 1024).toFixed(0)} KB
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="manual-download-pdf-btn"
                    onClick={() => downloadPdfBlob(manualResult.blob, manualResult.fileName)}
                    className="w-full h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>تنزيل وحفظ في الجهاز (PDF)</span>
                  </button>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void shareOrDownloadPdfBlob(
                          manualResult.blob,
                          manualResult.fileName,
                          manualDoc.docTitle
                        )
                      }
                      className="h-9 rounded-xl bg-white/10 hover:bg-white/18 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>مشاركة / حفظ</span>
                    </button>
                    <button
                      type="button"
                      disabled={openingInEditor}
                      onClick={() =>
                        void handleOpenInEditor(manualResult, manualDoc.docTitle || "مستند يدوي")
                      }
                      className="h-9 rounded-xl bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {openingInEditor ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5" />
                      )}
                      <span>فتح في المحرر</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Page Layout Canvas Area */}
            <div className="flex-1 min-h-0 flex flex-col bg-[#080c17] overflow-hidden">
              {/* Top Canvas Page Strip */}
              <div className="px-3 sm:px-5 py-2 border-b border-white/8 flex items-center justify-between gap-2 bg-[#0a0f1d] shrink-0 overflow-x-auto">
                <div className="flex items-center gap-1.5">
                  {manualDoc.pages.map((pg, idx) => (
                    <div key={pg.id} className="flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setActivePageIdx(idx);
                          setSelected(null);
                        }}
                        className={`h-8 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                          idx === activePageIdx
                            ? "bg-violet-600 text-white shadow"
                            : "bg-white/6 text-slate-300 hover:bg-white/12"
                        }`}
                      >
                        <span>صفحة {idx + 1}</span>
                      </button>
                      {manualDoc.pages.length > 1 && idx === activePageIdx && (
                        <button
                          type="button"
                          title="حذف هذه الصفحة"
                          onClick={() => handleDeleteManualPage(idx)}
                          className="mr-1 w-7 h-7 rounded-lg bg-rose-500/18 hover:bg-rose-500/35 text-rose-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    data-testid="manual-add-page-btn"
                    onClick={handleAddManualPage}
                    className="h-8 px-3 rounded-xl bg-emerald-500/18 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>صفحة جديدة</span>
                  </button>
                </div>

                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-slate-400 shrink-0">
                  <Move className="w-3.5 h-3.5 text-violet-400" />
                  اسحب الصور والنصوص بالإصبع أو القلم وضعها بدقة
                </span>
              </div>

              {/* Scrollable Canvas Viewport */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col items-center gap-4">
                <ManualPageLayoutCanvas
                  doc={manualDoc}
                  page={activePage}
                  pageIndex={activePageIdx}
                  totalPages={manualDoc.pages.length}
                  selected={selected}
                  showGuides={showGuides}
                  onSelect={setSelected}
                  onUpdateImage={handleUpdateImage}
                  onUpdateText={handleUpdateText}
                />

                {/* Generated PDF Quick Snapshot Strip */}
                {manualResult && manualResult.previewDataUrls.length > 0 && (
                  <div className="w-full max-w-2xl rounded-2xl bg-white/[0.04] border border-emerald-400/25 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
                      <span className="flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5" />
                        معاينة النسخة النهائية المُولَّدة ({manualResult.pageCount} صفحة)
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={manualPreviewIdx <= 0}
                          onClick={() => setManualPreviewIdx((v) => Math.max(0, v - 1))}
                          className="w-7 h-7 rounded-lg bg-white/10 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <span className="text-[11px] font-mono px-1">
                          {manualPreviewIdx + 1}/{manualResult.previewDataUrls.length}
                        </span>
                        <button
                          type="button"
                          disabled={manualPreviewIdx >= manualResult.previewDataUrls.length - 1}
                          onClick={() =>
                            setManualPreviewIdx((v) =>
                              Math.min(manualResult.previewDataUrls.length - 1, v + 1)
                            )
                          }
                          className="w-7 h-7 rounded-lg bg-white/10 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <img
                      src={manualResult.previewDataUrls[manualPreviewIdx]}
                      alt={`معاينة صفحة ${manualPreviewIdx + 1}`}
                      className="w-full max-w-[340px] mx-auto rounded-lg shadow-xl border border-white/15 bg-white"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            MODE 2: AI SMART PDF GENERATOR
           ===================================================================== */}
        {mode === "ai" && (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Prompt & Options Panel (collapses automatically when PDF is generated for full-screen preview) */}
            {(!aiResult || aiShowSettings) && (
              <div
                className={`w-full ${
                  aiResult ? "lg:w-[400px]" : "lg:w-[460px]"
                } border-b lg:border-b-0 lg:border-l border-white/8 bg-[#0e1424] overflow-y-auto p-4 sm:p-5 space-y-4 shrink-0`}
              >
                <div className="space-y-2">
                  <label
                    htmlFor="ai-pdf-topic"
                    className="block text-xs font-extrabold text-white"
                  >
                    اكتب موضوع الملف أو الدرس أو البحث المطلوب بدقة *
                  </label>
                  <textarea
                    id="ai-pdf-topic"
                    data-testid="ai-pdf-topic-input"
                    rows={3}
                    value={aiTopic}
                    onChange={(e) => {
                      setAiTopic(e.target.value);
                      if (aiError) setAiError("");
                    }}
                    placeholder="اكتب هنا عنوان وموضوع البحث الذي تريده ليقوم الذكاء الاصطناعي بتوليد محتوى علمي أصيل حوله فقط..."
                    className="w-full p-3 rounded-2xl bg-black/50 border border-white/15 focus:border-sky-400 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none leading-relaxed resize-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ai-pdf-details" className="block text-[11px] font-bold text-slate-300">
                    تعليمات أو محاور إضافية (اختياري)
                  </label>
                  <textarea
                    id="ai-pdf-details"
                    rows={2}
                    value={aiDetails}
                    onChange={(e) => setAiDetails(e.target.value)}
                    placeholder="حدد أي نقاط فرعية أو جداول أو معادلات أو أمثلة ترغب في التركيز عليها..."
                    className="w-full p-2.5 rounded-xl bg-black/45 border border-white/12 focus:border-sky-400 text-xs text-white placeholder:text-slate-500 outline-none resize-none"
                  />
                </div>

                {/* PAGE COUNT SELECTOR: Preset Buttons + Custom Numeric Input */}
                <div
                  data-testid="ai-page-count-selector"
                  className="rounded-2xl bg-gradient-to-l from-violet-500/12 to-sky-500/10 border border-violet-400/35 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">
                      عدد ورقات / صفحات الـ PDF
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[10.5px] font-black">
                      {aiTargetPages} {aiTargetPages === 1 ? "صفحة" : aiTargetPages <= 10 ? "صفحات" : "صفحة"} A4
                    </span>
                  </div>

                  {/* Quick Preset Page Count Buttons */}
                  <div className="grid grid-cols-5 gap-1.5">
                    {AI_PAGE_PRESETS.map((num) => (
                      <button
                        key={num}
                        type="button"
                        data-testid={`ai-page-preset-${num}`}
                        onClick={() => setAiTargetPages(num)}
                        className={`h-10 rounded-xl text-xs sm:text-sm font-black border transition-all cursor-pointer ${
                          aiTargetPages === num
                            ? "bg-gradient-to-r from-sky-500 to-indigo-500 border-sky-300 text-white shadow-lg shadow-sky-500/25 scale-[1.03]"
                            : "bg-black/40 border-white/12 text-slate-200 hover:bg-white/10 hover:border-white/25"
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>

                  {/* Custom Page Count Input */}
                  <div className="flex items-center gap-2 pt-0.5">
                    <label
                      htmlFor="ai-custom-pages"
                      className="text-[11px] font-bold text-slate-300 shrink-0"
                    >
                      أو أدخل عدداً مخصصاً (1–20):
                    </label>
                    <input
                      id="ai-custom-pages"
                      data-testid="ai-custom-pages-input"
                      type="number"
                      min={1}
                      max={20}
                      value={aiTargetPages}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (Number.isFinite(val)) {
                          setAiTargetPages(Math.max(1, Math.min(20, val)));
                        } else if (e.target.value === "") {
                          setAiTargetPages(1);
                        }
                      }}
                      className="w-20 h-9 px-2.5 rounded-xl bg-black/55 border border-white/20 focus:border-sky-400 text-center text-sm font-black text-white outline-none"
                    />
                  </div>
                </div>

                {/* CLEAR REQUIRED CHECKBOX / TOGGLE: "إرفاق صور توضيحية من البحث" */}
                <label
                  htmlFor="ai-include-images-toggle"
                  className={`block rounded-2xl border p-3.5 cursor-pointer transition-all select-none ${
                    effectiveAiImages
                      ? "bg-gradient-to-l from-sky-500/18 to-indigo-500/10 border-sky-400/55 shadow-lg shadow-sky-500/10"
                      : "bg-white/[0.03] border-white/12 hover:border-white/25"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      id="ai-include-images-toggle"
                      data-testid="ai-include-images-checkbox"
                      type="checkbox"
                      checked={aiIncludeImages}
                      onChange={(e) => setAiIncludeImages(e.target.checked)}
                      className="mt-0.5 w-5 h-5 accent-sky-500 rounded cursor-pointer shrink-0"
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Images
                          className={`w-4 h-4 shrink-0 ${
                            effectiveAiImages ? "text-sky-300" : "text-slate-400"
                          }`}
                        />
                        <span className="text-xs sm:text-[13px] font-extrabold text-white">
                          إرفاق صور توضيحية من البحث
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-black ${
                            effectiveAiImages
                              ? "bg-sky-500/30 text-sky-200"
                              : "bg-white/10 text-slate-400"
                          }`}
                        >
                          {effectiveAiImages ? "مفعّل" : "نصوص وجداول فقط"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        {effectiveAiImages
                          ? "سيقوم الذكاء الاصطناعي بجلب صور حقيقية مطابقة لموضوعك فقط ووضعها بجانب الفقرات المناسبة داخل صفحات الـ PDF."
                          : "سيتم توليد ملف PDF احترافي كامل بالنصوص والعناوين والجداول والمعادلات والملخصات المنظمة فقط."}
                      </p>
                      {!aiIncludeImages && effectiveAiImages && (
                        <p className="text-[10.5px] font-bold text-amber-300">
                          ✨ تم اكتشاف طلب صور داخل وصفك، لذلك سيتم إرفاق صور توضيحية حقيقية تلقائياً.
                        </p>
                      )}
                    </div>
                  </div>
                </label>

                {/* Level */}
                <div className="space-y-1">
                  <span className="block text-[11px] font-bold text-slate-300">المستوى الأكاديمي</span>
                  <select
                    value={aiAudience}
                    onChange={(e) => setAiAudience(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl bg-black/50 border border-white/12 text-xs text-white font-bold outline-none"
                  >
                    <option value="ابتدائي / إعدادي مبسّط">مبسّط (مدرسي)</option>
                    <option value="ثانوي / جامعي">ثانوي / جامعي</option>
                    <option value="أكاديمي وبحثي متخصص">أكاديمي وبحثي</option>
                    <option value="تقرير احترافي للأعمال">تقرير احترافي</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-bold text-slate-300">نمط التصميم:</span>
                  <div className="flex items-center gap-2">
                    {PDF_THEMES.map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        title={th.labelAr}
                        onClick={() => setAiThemeId(th.id)}
                        style={{ background: th.swatch }}
                        className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                          aiThemeId === th.id
                            ? "ring-2 ring-white ring-offset-2 ring-offset-[#0e1424] scale-110"
                            : "opacity-75 hover:opacity-100"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {aiError && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 p-3 text-rose-200 text-xs font-bold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{aiError}</span>
                  </div>
                )}

                {aiBusy && (
                  <div
                    data-testid="ai-pdf-progress"
                    className="rounded-2xl bg-sky-500/14 border border-sky-400/40 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="flex items-center gap-2 text-white">
                        <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                        <span>{aiProgress.label}</span>
                      </span>
                      <span className="font-mono text-sky-300">{aiProgress.pct}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-black/50 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-sky-400 via-violet-400 to-fuchsia-400 transition-all duration-300"
                        style={{ width: `${Math.max(6, aiProgress.pct)}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  data-testid="ai-generate-pdf-btn"
                  disabled={aiBusy || !aiTopic.trim()}
                  onClick={handleGenerateAiPdf}
                  className="w-full h-12 rounded-2xl bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-600 hover:from-sky-400 hover:to-violet-500 disabled:opacity-45 text-white text-sm font-black shadow-lg shadow-sky-500/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {aiBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : aiResult ? (
                    <RefreshCw className="w-4 h-4" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>
                    {aiResult
                      ? `إعادة توليد الملف (${aiTargetPages} صفحة)`
                      : `توليد ملف PDF (${aiTargetPages} ${aiTargetPages === 1 ? "صفحة" : aiTargetPages <= 10 ? "صفحات" : "صفحة"})`}
                  </span>
                </button>
              </div>
            )}

            {/* Live Full-Screen AI PDF Result & Page Preview Panel */}
            <div className="flex-1 min-h-0 flex flex-col bg-[#080c17] overflow-hidden">
              {!aiResult ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
                  <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-sky-500/20 to-violet-500/20 border border-sky-400/25 flex items-center justify-center text-sky-300 shadow-inner">
                    <FilePlus2 className="w-9 h-9" />
                  </div>
                  <div className="space-y-1.5 max-w-md">
                    <h3 className="text-base sm:text-lg font-extrabold text-white">
                      جاهز لإعداد ملف PDF احترافي بملء الشاشة
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-400 leading-relaxed">
                      اكتب موضوعك بدقة، ثم اختر{" "}
                      <strong className="text-sky-300">عدد ورقات / صفحات الـ PDF</strong> المطلوبة،
                      وسيقوم المحرك بتوليد صفحات كاملة ومنسقة وعرضها لك بوضوح كامل على الشاشة.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-xl w-full pt-2">
                    <div className="rounded-2xl bg-white/[0.03] border border-white/8 p-3 text-right">
                      <div className="text-xs font-extrabold text-white">التزام 100% بالموضوع</div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5">
                        بدون أمثلة جاهزة أو محتوى عشوائي
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/[0.03] border border-white/8 p-3 text-right">
                      <div className="text-xs font-extrabold text-white">تحكم كامل بعدد الصفحات</div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5">
                        اختر 2، 4، 6، 8، 10 أو أي رقم مخصص
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/[0.03] border border-white/8 p-3 text-right">
                      <div className="text-xs font-extrabold text-white">معاينة كاملة وتنزيل فوري</div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5">
                        عرض واضح بملء الشاشة وفتح بالمحرر
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  {/* Top Full-Screen Result Action Bar */}
                  <div
                    data-testid="ai-pdf-result-bar"
                    className="px-4 sm:px-6 py-3 border-b border-white/10 bg-[#0c1324] flex flex-wrap items-center justify-between gap-2.5 shrink-0"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setAiShowSettings((v) => !v)}
                        className="h-9 px-3 rounded-xl bg-white/8 hover:bg-white/16 border border-white/12 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{aiShowSettings ? "إخفاء الإعدادات" : "تعديل / توليد جديد"}</span>
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs sm:text-sm font-extrabold text-white truncate max-w-[280px] sm:max-w-[380px]">
                            {aiDocData?.title || aiResult.fileName}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                            {aiResult.pageCount} صفحة
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                            {aiDocData?.includeImages
                              ? `${aiDocData.sections.filter((s) => Boolean(s.image)).length} صور توضيحية`
                              : "نصوص وجداول فقط"}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-slate-400 mt-0.5">
                          الحجم: {(aiResult.blob.size / 1024).toFixed(0)} KB · معاينة كاملة بدقة عالية
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Zoom Controls */}
                      <div className="hidden sm:flex items-center gap-1 bg-white/[0.06] border border-white/10 rounded-xl p-1">
                        <button
                          type="button"
                          onClick={() => setAiPreviewZoom((z) => Math.max(60, z - 15))}
                          className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                          title="تصغير"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[11px] font-mono font-bold px-1.5 text-slate-200 min-w-[44px] text-center">
                          {aiPreviewZoom}%
                        </span>
                        <button
                          type="button"
                          onClick={() => setAiPreviewZoom((z) => Math.min(180, z + 15))}
                          className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
                          title="تكبير"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        data-testid="ai-download-pdf-btn"
                        onClick={() => downloadPdfBlob(aiResult.blob, aiResult.fileName)}
                        className="h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>تنزيل PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void shareOrDownloadPdfBlob(
                            aiResult.blob,
                            aiResult.fileName,
                            aiDocData?.title
                          )
                        }
                        className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>مشاركة</span>
                      </button>
                      <button
                        type="button"
                        disabled={openingInEditor}
                        onClick={() =>
                          void handleOpenInEditor(aiResult, aiDocData?.title || "بحث ذكي")
                        }
                        className="h-10 px-3.5 rounded-xl bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {openingInEditor ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <BookOpen className="w-3.5 h-3.5" />
                        )}
                        <span>فتح في المحرر</span>
                      </button>
                    </div>
                  </div>

                  {/* Full-Screen Page Navigation + Preview */}
                  <div className="flex-1 overflow-auto p-4 sm:p-6 flex flex-col items-center gap-4">
                    {aiResult.previewDataUrls.length > 0 && (
                      <>
                        <div className="flex items-center gap-2 bg-white/[0.06] border border-white/10 rounded-full px-3 py-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={aiPreviewIdx <= 0}
                            onClick={() => setAiPreviewIdx((v) => Math.max(0, v - 1))}
                            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <span className="text-xs font-extrabold text-slate-100 px-3">
                            صفحة {aiPreviewIdx + 1} من {aiResult.previewDataUrls.length}
                          </span>
                          <button
                            type="button"
                            disabled={aiPreviewIdx >= aiResult.previewDataUrls.length - 1}
                            onClick={() =>
                              setAiPreviewIdx((v) =>
                                Math.min(aiResult.previewDataUrls.length - 1, v + 1)
                              )
                            }
                            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="w-full flex justify-center">
                          <img
                            src={aiResult.previewDataUrls[aiPreviewIdx]}
                            alt={`صفحة ${aiPreviewIdx + 1}`}
                            style={{ width: `${Math.round(740 * (aiPreviewZoom / 100))}px` }}
                            className="max-w-full rounded-xl shadow-[0_24px_70px_rgba(0,0,0,0.65)] border border-white/15 bg-white transition-all"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Sticky Bottom Thumbnail Strip for ALL Generated Pages */}
                  {aiResult.previewDataUrls.length > 1 && (
                    <div className="px-4 py-2.5 border-t border-white/10 bg-[#0b1120] flex items-center justify-center gap-2 overflow-x-auto shrink-0">
                      {aiResult.previewDataUrls.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setAiPreviewIdx(idx)}
                          className={`relative rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-all ${
                            idx === aiPreviewIdx
                              ? "border-sky-400 scale-105 shadow-lg shadow-sky-500/20"
                              : "border-white/15 opacity-70 hover:opacity-100"
                          }`}
                        >
                          <img
                            src={url}
                            alt={`مصغر ${idx + 1}`}
                            className="w-12 h-16 sm:w-14 sm:h-[74px] object-cover bg-white"
                          />
                          <span className="absolute bottom-0 inset-x-0 bg-slate-950/75 text-[9px] font-bold text-white text-center py-0.5">
                            {idx + 1}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

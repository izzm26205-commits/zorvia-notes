"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookMarked,
  Check,
  Eraser,
  FileText,
  GraduationCap,
  ImagePlus,
  Loader2,
  MousePointer,
  Pause,
  PenTool,
  Play,
  Presentation,
  RefreshCw,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import {
  generateWhiteboardLesson,
  getTracksForStage,
  STAGE_LEVELS,
  stopTeacherVoice,
  TeacherSpeechController,
  type AcademicTrackId,
  type LessonPlan,
  type LessonScene,
  type SpeechSegmentInput,
  type StageLevelId,
  type VoicePlaybackMode,
  type WhiteboardPageContext,
} from "@/lib/ai/zorviaMultiAiEngine";
import {
  WhiteboardSceneStage,
  type StudentDrawTool,
} from "@/components/editor/WhiteboardSceneStage";

export interface AiInteractiveWhiteboardModalProps {
  open: boolean;
  onClose: () => void;
  pageContext?: WhiteboardPageContext;
  onSaveSummaryToNotebook?: (plan: LessonPlan) => Promise<void> | void;
}

const CHALK_COLORS = ["#38bdf8", "#fbbf24", "#34d399", "#fb7185", "#ffffff"];
const SPEED_OPTIONS = [0.8, 1.0, 1.25] as const;

const QUICK_PROMPTS: Record<StageLevelId, string[]> = {
  primary: ["جدول الضرب والقسمة المطولة", "عملية البناء الضوئي في النبات", "الجملة الاسمية والفعلية"],
  prep: ["نظرية فيثاغورس وتطبيقاتها", "التركيب الذري والتوزيع الإلكتروني", "قوانين الحركة والسرعة"],
  secondary: ["اشتقاق الدوال المثلثية", "قانون أوم للدوائر المغلقة", "الخلية الجلفانية والأكسدة والاختزال"],
  university: ["تحويل لابلاس وحل المعادلات التفاضلية", "تعقيد الخوارزميات Big-O", "آلية عمل الإنزيمات والحركية الكيميائية"],
};

function compressImageToDataUrl(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة."));
    reader.onload = () => {
      const src = String(reader.result || "");
      const img = new window.Image();
      img.onerror = () => reject(new Error("ملف الصورة غير صالح."));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function buildContextPreview(ctx?: WhiteboardPageContext): string {
  if (!ctx) return "";
  const parts: string[] = [];
  if (ctx.notebookTitle) parts.push(`الدفتر: ${ctx.notebookTitle}`);
  if (ctx.subjectTag) parts.push(`المادة: ${ctx.subjectTag}`);
  if (ctx.pageNumber) parts.push(`صفحة رقم: ${ctx.pageNumber}`);
  if (ctx.textContent?.trim()) parts.push(ctx.textContent.trim());
  if (ctx.textBoxesText?.length) parts.push(ctx.textBoxesText.join("\n"));
  if (ctx.stampsText?.length) parts.push(ctx.stampsText.join("\n"));
  return parts.join("\n").trim();
}

function buildSegmentsForScene(scene: LessonScene, language: "ar" | "en"): SpeechSegmentInput[] {
  const isAr = language === "ar";
  const segments: SpeechSegmentInput[] = [
    {
      id: `${scene.id}_title`,
      text: isAr
        ? `المشهد ${scene.index + 1}: ${scene.title}`
        : `Scene ${scene.index + 1}: ${scene.title}`,
      boardItemIndex: null,
    },
  ];

  scene.boardItems.forEach((item, idx) => {
    segments.push({
      id: item.id,
      text: item.speechCue || scene.narration,
      boardItemIndex: idx,
    });
  });

  return segments;
}

function VoiceEqualizer({ active, paused }: { active: boolean; paused: boolean }) {
  const isAnimating = active && !paused;
  return (
    <div
      aria-label={isAnimating ? "المعلم يتحدث الآن" : "الصوت متوقف مؤقتاً"}
      className="flex items-end gap-0.5 h-5 px-2 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/30"
    >
      {[0, 1, 2, 3, 4].map((bar) => (
        <span
          key={bar}
          className={`w-1 rounded-full transition-all ${
            isAnimating ? "bg-emerald-400 animate-pulse" : "bg-slate-500/60"
          }`}
          style={{
            height: isAnimating ? `${8 + ((bar * 5) % 10)}px` : "4px",
            animationDelay: `${bar * 120}ms`,
            animationDuration: "650ms",
          }}
        />
      ))}
    </div>
  );
}

export function AiInteractiveWhiteboardModal({
  open,
  onClose,
  pageContext,
  onSaveSummaryToNotebook,
}: AiInteractiveWhiteboardModalProps) {
  // Setup Inputs
  const [stageLevel, setStageLevel] = useState<StageLevelId>("secondary");
  const [track, setTrack] = useState<AcademicTrackId>("sci_bio");
  const [prompt, setPrompt] = useState("");
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [importedPageText, setImportedPageText] = useState<string>("");

  // Generation & Playback State
  const [viewMode, setViewMode] = useState<"setup" | "loading" | "error" | "teaching">("setup");
  const [loadingText, setLoadingText] = useState("جاري تحليل السؤال وتجهيز مشاهد السبورة...");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [lessonPlan, setLessonPlan] = useState<LessonPlan | null>(null);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [activeItemIndex, setActiveItemIndex] = useState<number | null>(null);
  const [activeSubtitle, setActiveSubtitle] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [rate, setRate] = useState<number>(1.0);
  const [voiceMode, setVoiceMode] = useState<VoicePlaybackMode>("native");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  // Student Board Interaction & Save State
  const [drawTool, setDrawTool] = useState<StudentDrawTool>("none");
  const [penColor, setPenColor] = useState<string>("#38bdf8");
  const [clearSignal, setClearSignal] = useState(0);
  const [savingNotebook, setSavingNotebook] = useState(false);
  const [savedToNotebook, setSavedToNotebook] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const speechCtrlRef = useRef<TeacherSpeechController | null>(null);
  const lessonPlanRef = useRef<LessonPlan | null>(null);
  const sceneIdxRef = useRef(0);
  const rateRef = useRef(1.0);
  const requestAbortRef = useRef(false);

  useEffect(() => {
    lessonPlanRef.current = lessonPlan;
  }, [lessonPlan]);

  useEffect(() => {
    sceneIdxRef.current = sceneIdx;
  }, [sceneIdx]);

  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  const availableTracks = useMemo(() => getTracksForStage(stageLevel), [stageLevel]);

  const handleStageChange = (nextStage: StageLevelId) => {
    setStageLevel(nextStage);
    const tracks = getTracksForStage(nextStage);
    if (!tracks.some((t) => t.id === track)) {
      const stageInfo = STAGE_LEVELS.find((s) => s.id === nextStage);
      setTrack(stageInfo?.defaultTrack || tracks[0]?.id || "general");
    }
  };

  const stopAllTeachingAudio = useCallback(() => {
    speechCtrlRef.current?.stop();
    stopTeacherVoice();
    setIsSpeaking(false);
    setIsPlaying(false);
    setIsPaused(false);
  }, []);

  const handleSafeExit = useCallback(() => {
    requestAbortRef.current = true;
    stopAllTeachingAudio();
    onClose();
  }, [onClose, stopAllTeachingAudio]);

  const startScenePlaybackRef = useRef<((plan: LessonPlan, targetIdx: number) => void) | null>(null);

  // Cleanup when modal closes or unmounts
  useEffect(() => {
    if (!open) {
      speechCtrlRef.current?.stop();
      stopTeacherVoice();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleSafeExit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      speechCtrlRef.current?.stop();
      stopTeacherVoice();
    };
  }, [open, handleSafeExit]);

  const startScenePlayback = useCallback(
    (plan: LessonPlan, targetIdx: number) => {
      const sc = plan.scenes[targetIdx];
      if (!sc) return;

      speechCtrlRef.current?.stop();
      setSceneIdx(targetIdx);
      sceneIdxRef.current = targetIdx;
      setRevealedCount(0);
      setActiveItemIndex(null);
      setActiveSubtitle(sc.title);
      setIsPlaying(true);
      setIsPaused(false);
      setVoiceNotice(null);

      const segments = buildSegmentsForScene(sc, plan.language);

      const ctrl = new TeacherSpeechController({
        onSegmentStart: (segIndex, boardItemIdx) => {
          const seg = segments[segIndex];
          if (seg) setActiveSubtitle(seg.text);
          if (boardItemIdx !== null) {
            setRevealedCount((prev) => Math.max(prev, boardItemIdx + 1));
            setActiveItemIndex(boardItemIdx);
          } else {
            setActiveItemIndex(null);
          }
        },
        onSpeakingChange: (speaking) => {
          setIsSpeaking(speaking);
        },
        onModeChange: (mode) => {
          setVoiceMode(mode);
        },
        onErrorNotice: (msg) => {
          setVoiceNotice(msg);
        },
        onComplete: () => {
          setActiveItemIndex(null);
          setRevealedCount(sc.boardItems.length);
          const currentPlan = lessonPlanRef.current;
          const nextIdx = sceneIdxRef.current + 1;
          if (currentPlan && nextIdx < currentPlan.scenes.length) {
            startScenePlaybackRef.current?.(currentPlan, nextIdx);
          } else {
            setIsPlaying(false);
            setIsPaused(false);
            setIsSpeaking(false);
          }
        },
      });

      speechCtrlRef.current = ctrl;
      ctrl.start(segments, rateRef.current);
    },
    []
  );

  useEffect(() => {
    startScenePlaybackRef.current = startScenePlayback;
  }, [startScenePlayback]);

  const handleStartLesson = async () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt && !attachedImage && !importedPageText.trim()) {
      setErrorMsg("يرجى كتابة السؤال أو اسم الدرس، أو إرفاق صورة كتاب، أو استيراد سياق الصفحة.");
      setViewMode("error");
      return;
    }

    requestAbortRef.current = false;
    stopAllTeachingAudio();
    setSavedToNotebook(false);
    setClearSignal((c) => c + 1);
    setErrorMsg("");
    setViewMode("loading");
    setLoadingText("جاري تحليل السؤال والسياق الأكاديمي...");

    try {
      const plan = await generateWhiteboardLesson({
        topic: cleanPrompt,
        stageLevel,
        track,
        imageDataUrl: attachedImage || undefined,
        pageContextText: importedPageText || undefined,
        onProgress: (msg) => {
          if (!requestAbortRef.current) setLoadingText(msg);
        },
      });

      if (requestAbortRef.current) return;

      setLessonPlan(plan);
      lessonPlanRef.current = plan;
      setViewMode("teaching");
      startScenePlayback(plan, 0);
    } catch (err) {
      if (requestAbortRef.current) return;
      const message =
        err instanceof Error
          ? err.message
          : "تعذر تجهيز الدرس التفاعلي. يرجى التحقق من الاتصال وإعادة المحاولة.";
      setErrorMsg(message);
      setViewMode("error");
    }
  };

  const handleTogglePlayPause = () => {
    if (!lessonPlan) return;
    if (!isPlaying) {
      // Finished or stopped -> replay current scene
      startScenePlayback(lessonPlan, sceneIdx);
      return;
    }
    if (isPaused) {
      setIsPaused(false);
      speechCtrlRef.current?.resume();
    } else {
      setIsPaused(true);
      speechCtrlRef.current?.pause();
    }
  };

  const handleCycleSpeed = () => {
    const idx = SPEED_OPTIONS.findIndex((s) => Math.abs(s - rate) < 0.05);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setRate(next);
    rateRef.current = next;
    speechCtrlRef.current?.setRate(next);
  };

  const handleImportCurrentPage = () => {
    const extracted = buildContextPreview(pageContext);
    if (!extracted) {
      setErrorMsg("الصفحة الحالية لا تحتوي على نصوص أو بطاقات بعد — يمكنك كتابة السؤال أو إرفاق صورة.");
      return;
    }
    setImportedPageText(extracted);
    if (!prompt.trim() && pageContext?.notebookTitle) {
      setPrompt(`اشرح محتوى صفحة ${pageContext.pageNumber || 1} من دفتر "${pageContext.notebookTitle}"`);
    }
  };

  const handleImageFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 1024);
      setAttachedImage(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "تعذر تحميل الصورة.");
    }
  };

  const handleSaveToNotebook = async () => {
    if (!lessonPlan || !onSaveSummaryToNotebook || savingNotebook) return;
    setSavingNotebook(true);
    try {
      await onSaveSummaryToNotebook(lessonPlan);
      setSavedToNotebook(true);
    } finally {
      setSavingNotebook(false);
    }
  };

  if (!open) return null;

  const activeScene = lessonPlan?.scenes[sceneIdx] || lessonPlan?.scenes[0] || null;
  const hasPageContext = Boolean(buildContextPreview(pageContext));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="السبورة التفاعلية بالذكاء الاصطناعي"
      dir="rtl"
      className="fixed inset-0 z-[130] bg-[#060c10] text-slate-100 flex flex-col h-[100dvh] w-full overflow-hidden select-none"
    >
      {/* Hidden File Input for Textbook / Whiteboard Image */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageFileSelected}
      />

      {/* Top Full-Screen Teaching Header */}
      <header className="shrink-0 px-3 sm:px-5 py-2.5 bg-[#0a1319]/95 border-b border-emerald-500/20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center shrink-0">
            <Presentation className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h2 className="font-extrabold text-xs sm:text-sm text-white truncate">
              {viewMode === "teaching" && lessonPlan
                ? lessonPlan.lessonTitle
                : "المعلم الذكي — السبورة التفاعلية"}
            </h2>
            <p className="text-[10.5px] text-slate-400 truncate">
              {viewMode === "teaching" && lessonPlan
                ? `${lessonPlan.stageLabel} · ${lessonPlan.trackLabel}`
                : "شرح صوتي بشري متزامن مع الرسم التدريجي للسبورة"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {viewMode === "teaching" && (
            <>
              <VoiceEqualizer active={isSpeaking} paused={isPaused} />
              <button
                type="button"
                onClick={() => {
                  stopAllTeachingAudio();
                  setViewMode("setup");
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-bold text-sky-200 cursor-pointer"
              >
                درس جديد
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="whiteboard-exit-button"
            onClick={handleSafeExit}
            className="px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
          >
            <X className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>
      </header>

      {/* Non-blocking Voice Notice Banner (if fallback/notice occurs) */}
      {viewMode === "teaching" && voiceNotice && (
        <div className="shrink-0 bg-amber-500/15 border-b border-amber-400/30 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200">
          <div className="flex items-center gap-2">
            <Volume2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>{voiceNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => speechCtrlRef.current?.retryVoice()}
            className="px-2.5 py-0.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 font-bold text-amber-100 cursor-pointer"
          >
            إعادة تشغيل الصوت
          </button>
        </div>
      )}

      {/* MAIN BODY AREA */}
      <main className="flex-1 min-h-0 flex flex-col p-2.5 sm:p-4 overflow-hidden">
        {/* 1) SETUP VIEW */}
        {viewMode === "setup" && (
          <div className="flex-1 overflow-y-auto flex items-start sm:items-center justify-center py-2">
            <div className="w-full max-w-3xl rounded-3xl bg-[#0c161d] border border-emerald-500/25 p-4 sm:p-6 shadow-2xl space-y-5">
              {/* Step 1: Stage & Track */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-emerald-300">
                  <GraduationCap className="w-4 h-4" />
                  <span>1. اختر مرحلتك الدراسية والقسم / التخصص</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STAGE_LEVELS.map((st) => {
                    const selected = stageLevel === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleStageChange(st.id)}
                        className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                          selected
                            ? "bg-emerald-500/20 border-emerald-400 text-white shadow"
                            : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]"
                        }`}
                      >
                        <div className="text-xs font-extrabold">{st.shortAr}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                          {st.labelAr}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {availableTracks.map((tr) => {
                    const active = track === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => setTrack(tr.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          active
                            ? "bg-sky-500/20 border-sky-400 text-sky-200"
                            : "bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]"
                        }`}
                      >
                        {tr.labelAr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Question / Image / Page Context */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-sky-300">
                    2. اكتب السؤال أو اسم الدرس (أو أرفق صورة / استورد سياق الصفحة)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-slate-100 flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-amber-300" />
                      <span>إرفاق صورة كتاب</span>
                    </button>
                    {hasPageContext && (
                      <button
                        type="button"
                        onClick={handleImportCurrentPage}
                        className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-[11px] font-bold text-sky-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>استيراد سياق الصفحة</span>
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={3}
                  placeholder="مثال: اشرح نظرية فيثاغورس مع مثال محلول، أو اكتب نص المسألة التي تريد حلها خطوة بخطوة..."
                  className="w-full rounded-2xl bg-[#070d12] border border-white/15 focus:border-emerald-400 outline-none p-3.5 text-xs sm:text-sm text-white placeholder:text-slate-500 leading-relaxed resize-none"
                />

                {/* Quick Example Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] text-slate-400">أمثلة سريعة:</span>
                  {QUICK_PROMPTS[stageLevel].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setPrompt(q)}
                      className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-emerald-500/15 border border-white/10 text-[10.5px] text-slate-300 hover:text-emerald-200 cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {/* Attachments Preview */}
                {(attachedImage || importedPageText) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {attachedImage && (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/35">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={attachedImage}
                          alt="صفحة كتاب مرفقة"
                          className="w-9 h-9 rounded-lg object-cover border border-white/20"
                        />
                        <span className="text-[11px] font-bold text-amber-200">تم إرفاق صورة</span>
                        <button
                          type="button"
                          onClick={() => setAttachedImage(null)}
                          className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                          aria-label="إزالة الصورة"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    {importedPageText && (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-sky-500/10 border border-sky-400/35">
                        <FileText className="w-4 h-4 text-sky-300" />
                        <span className="text-[11px] font-bold text-sky-200">
                          تم استيراد سياق الصفحة ({pageContext?.pageNumber || 1})
                        </span>
                        <button
                          type="button"
                          onClick={() => setImportedPageText("")}
                          className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                          aria-label="إزالة السياق"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Step 3: Start CTA */}
              <button
                type="button"
                data-testid="start-interactive-whiteboard-btn"
                onClick={handleStartLesson}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-600 hover:brightness-110 text-slate-950 font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl cursor-pointer transition-all"
              >
                <Sparkles className="w-5 h-5" />
                <span>ابدأ الشرح التفاعلي بالصوت والسبورة</span>
              </button>
            </div>
          </div>
        )}

        {/* 2) LOADING VIEW */}
        {viewMode === "loading" && (
          <div className="flex-1 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-[#0c161d] border border-emerald-400/30 p-6 sm:p-8 text-center space-y-4 shadow-2xl">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-white">
                  يستعد المعلم الذكي لبدء الدرس...
                </h3>
                <p className="text-xs sm:text-sm text-emerald-300 font-medium">{loadingText}</p>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 animate-pulse" />
              </div>
              <button
                type="button"
                onClick={() => {
                  requestAbortRef.current = true;
                  setViewMode("setup");
                }}
                className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-300 cursor-pointer"
              >
                إلغاء والعودة
              </button>
            </div>
          </div>
        )}

        {/* 3) ERROR VIEW (No blank screens, no fake AI results) */}
        {viewMode === "error" && (
          <div className="flex-1 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-[#0c161d] border border-rose-500/40 p-6 text-center space-y-4 shadow-2xl">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-rose-400" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-white">تعذر إتمام تجهيز الدرس</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{errorMsg}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleStartLesson}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>إعادة المحاولة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("setup")}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer"
                >
                  تعديل السؤال
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 4) FULL-SCREEN TEACHING BOARD */}
        {viewMode === "teaching" && lessonPlan && activeScene && (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            {/* Scene Timeline Progress Bar (Scene 1 / N) */}
            <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {lessonPlan.scenes.map((sc, idx) => {
                const isCurrent = idx === sceneIdx;
                const isVisited = idx < sceneIdx;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => startScenePlayback(lessonPlan, idx)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      isCurrent
                        ? "bg-emerald-500/20 border-emerald-400 text-white shadow"
                        : isVisited
                          ? "bg-white/10 border-white/15 text-emerald-200"
                          : "bg-white/[0.04] border-white/10 text-slate-400 hover:bg-white/10"
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full text-[10px] font-black flex items-center justify-center text-slate-950"
                      style={{ backgroundColor: isCurrent ? sc.accent : "#94a3b8" }}
                    >
                      {idx + 1}
                    </span>
                    <span className="max-w-[140px] truncate">{sc.title}</span>
                  </button>
                );
              })}
            </div>

            {/* Progressive Whiteboard + Student Drawing Canvas */}
            <WhiteboardSceneStage
              scene={activeScene}
              totalScenes={lessonPlan.scenes.length}
              language={lessonPlan.language}
              revealedCount={revealedCount}
              activeItemIndex={activeItemIndex}
              activeSubtitle={activeSubtitle}
              drawTool={drawTool}
              penColor={penColor}
              clearSignal={clearSignal}
            />

            {/* Bottom Controls Dock: Playback + Student Chalk Tools + Save Summary */}
            <footer className="shrink-0 rounded-2xl bg-[#0a1319] border border-white/15 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              {/* Student Drawing Tools */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrawTool("none")}
                  title="وضع التصفح والتمرير"
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border cursor-pointer ${
                    drawTool === "none"
                      ? "bg-sky-500/20 border-sky-400 text-sky-200"
                      : "bg-white/5 border-white/10 text-slate-300"
                  }`}
                >
                  <MousePointer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">تصفح</span>
                </button>

                {CHALK_COLORS.map((c) => {
                  const selected = drawTool === "pen" && penColor === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setPenColor(c);
                        setDrawTool("pen");
                      }}
                      title="قلم الطالب"
                      style={{ backgroundColor: c }}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                        selected ? "border-white scale-115 ring-2 ring-emerald-400" : "border-white/30"
                      }`}
                    />
                  );
                })}

                <button
                  type="button"
                  onClick={() => setDrawTool("pen")}
                  title="قلم السبورة"
                  className={`p-1.5 rounded-xl border cursor-pointer ${
                    drawTool === "pen"
                      ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                      : "bg-white/5 border-white/10 text-slate-300"
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setDrawTool((prev) => (prev === "eraser" ? "none" : "eraser"))}
                  title="ممحاة الطالب"
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1 cursor-pointer ${
                    drawTool === "eraser"
                      ? "bg-rose-600/80 border-rose-400 text-white"
                      : "bg-white/5 border-white/10 text-slate-300"
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">ممحاة</span>
                </button>

                <button
                  type="button"
                  onClick={() => setClearSignal((c) => c + 1)}
                  title="مسح رسومات الطالب"
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">مسح الرسم</span>
                </button>
              </div>

              {/* Playback Controls */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={sceneIdx <= 0}
                  onClick={() => startScenePlayback(lessonPlan, sceneIdx - 1)}
                  title="المشهد السابق"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  data-testid="whiteboard-play-pause-btn"
                  onClick={handleTogglePlayPause}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center gap-1.5 cursor-pointer"
                >
                  {isPlaying && !isPaused ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>إيقاف مؤقت</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>{isPaused ? "استئناف" : "تشغيل"}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => startScenePlayback(lessonPlan, sceneIdx)}
                  title="إعادة شرح المشهد الحالي"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/15 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={sceneIdx + 1 >= lessonPlan.scenes.length}
                  onClick={() => startScenePlayback(lessonPlan, sceneIdx + 1)}
                  title="المشهد التالي"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  data-testid="whiteboard-speed-btn"
                  onClick={handleCycleSpeed}
                  title="سرعة الشرح"
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-mono font-extrabold bg-amber-500/20 text-amber-300 border border-amber-400/40 cursor-pointer"
                >
                  {rate}x
                </button>

                {onSaveSummaryToNotebook && (
                  <button
                    type="button"
                    disabled={savingNotebook}
                    onClick={handleSaveToNotebook}
                    className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
                      savedToNotebook
                        ? "bg-emerald-500/25 border border-emerald-400 text-emerald-200"
                        : "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                    }`}
                  >
                    {savingNotebook ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : savedToNotebook ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <BookMarked className="w-3.5 h-3.5" />
                    )}
                    <span>{savedToNotebook ? "تم الحفظ في الدفتر" : "حفظ ملخص الدرس في الدفتر"}</span>
                  </button>
                )}
              </div>

              {/* Subtle Voice Mode Indicator */}
              <div className="hidden xl:flex items-center gap-1.5 text-[10px] text-slate-400">
                <span>
                  {voiceMode === "native"
                    ? "صوت المعلم النشط"
                    : voiceMode === "network"
                      ? "صوت سحابي"
                      : "مزامنة مرئية"}
                </span>
              </div>
            </footer>
          </div>
        )}
      </main>
    </div>
  );
}

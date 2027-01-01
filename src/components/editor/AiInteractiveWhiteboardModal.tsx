"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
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
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  ACADEMIC_TRACKS,
  generateWhiteboardLesson,
  getTracksForStage,
  STAGE_LEVELS,
  stopTeacherVoice,
  TeacherSpeechController,
  unlockTeacherAudio,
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
  initialPrompt?: string;
  onSaveSummaryToNotebook?: (plan: LessonPlan) => Promise<void> | void;
}

const CHALK_COLORS = ["#f8fafc", "#fbbf24", "#38bdf8", "#34d399", "#fb7185"];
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
        ? `الخطوة ${scene.index + 1}: ${scene.title}`
        : `Step ${scene.index + 1}: ${scene.title}`,
      boardItemIndex: null,
    },
  ];

  scene.boardItems.forEach((item, idx) => {
    let fallbackText = "";
    switch (item.kind) {
      case "concept":
        fallbackText = `${item.title}. ${item.body}`;
        break;
      case "formula":
        fallbackText = `${item.label}. ${item.formula}`;
        break;
      case "step":
        fallbackText = `${item.title}: ${item.content}`;
        break;
      case "comparison":
        fallbackText = `${item.title}`;
        break;
      case "diagram":
        fallbackText = `${item.title}. ${item.caption}`;
        break;
      case "summary":
        fallbackText = `${item.title}. ${item.goldenRule}`;
        break;
    }

    segments.push({
      id: item.id,
      text: (item.speechCue || fallbackText || scene.narration).trim(),
      boardItemIndex: idx,
    });
  });

  if (segments.length === 1 && scene.narration.trim()) {
    segments.push({
      id: `${scene.id}_narration`,
      text: scene.narration.trim(),
      boardItemIndex: 0,
    });
  }

  return segments;
}

function VoiceEqualizer({
  active,
  paused,
  muted,
}: {
  active: boolean;
  paused: boolean;
  muted: boolean;
}) {
  const isAnimating = active && !paused && !muted;
  const barHeights = [10, 18, 13, 20, 12];
  return (
    <div
      aria-label={
        muted
          ? "الصوت مكتوم"
          : isAnimating
            ? "المعلم يتحدث الآن"
            : "الصوت متوقف مؤقتاً"
      }
      className={`flex items-center gap-[3px] h-7 px-2.5 rounded-full border transition-colors ${
        muted
          ? "bg-amber-500/12 border-amber-400/40"
          : isAnimating
            ? "bg-emerald-500/14 border-emerald-400/45"
            : "bg-white/[0.04] border-white/12"
      }`}
    >
      {barHeights.map((h, i) => (
        <span
          key={i}
          className={`w-[3px] rounded-full transition-colors ${
            muted
              ? "bg-amber-300/75"
              : isAnimating
                ? "bg-[#34d399]"
                : "bg-slate-400/60"
          }`}
          style={{
            height: `${isAnimating ? h : 5}px`,
            transformOrigin: "center",
            animation: isAnimating
              ? `wbEqWave ${680 + i * 90}ms ease-in-out ${i * 100}ms infinite`
              : "none",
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
  initialPrompt,
  onSaveSummaryToNotebook,
}: AiInteractiveWhiteboardModalProps) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  // Setup Inputs
  const [stageLevel, setStageLevel] = useState<StageLevelId>("secondary");
  const [track, setTrack] = useState<AcademicTrackId>("sci_bio");
  const [showAllTracks, setShowAllTracks] = useState(false);
  const [prompt, setPrompt] = useState(() => initialPrompt?.trim() || "");
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [importedPageText, setImportedPageText] = useState<string>("");
  const [setupHint, setSetupHint] = useState<string>("");

  // Generation & Playback State
  const [viewMode, setViewMode] = useState<"setup" | "loading" | "error" | "teaching">("setup");
  const [loadingText, setLoadingText] = useState("جاري تحليل السؤال وتجهيز مشاهد السبورة...");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [lessonPlan, setLessonPlan] = useState<LessonPlan | null>(null);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [titleRevealed, setTitleRevealed] = useState(true);
  const [isTitleActive, setIsTitleActive] = useState(true);
  const [revealedCount, setRevealedCount] = useState(0);
  const [activeItemIndex, setActiveItemIndex] = useState<number | null>(null);
  const [activeSubtitle, setActiveSubtitle] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [rate, setRate] = useState<number>(1.0);
  const [muted, setMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [voiceMode, setVoiceMode] = useState<VoicePlaybackMode>("native");

  // Student Board Interaction & Save State
  const [drawTool, setDrawTool] = useState<StudentDrawTool>("none");
  const [penColor, setPenColor] = useState<string>("#38bdf8");
  const [clearSignal, setClearSignal] = useState(0);
  const [undoSignal, setUndoSignal] = useState(0);
  const [savingNotebook, setSavingNotebook] = useState(false);
  const [savedToNotebook, setSavedToNotebook] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const speechCtrlRef = useRef<TeacherSpeechController | null>(null);
  const lessonPlanRef = useRef<LessonPlan | null>(null);
  const sceneIdxRef = useRef(0);
  const rateRef = useRef(1.0);
  const mutedRef = useRef(false);
  const requestAbortRef = useRef(false);
  const nextSceneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startScenePlaybackRef = useRef<((plan: LessonPlan, targetIdx: number) => void) | null>(null);

  useEffect(() => {
    lessonPlanRef.current = lessonPlan;
  }, [lessonPlan]);

  useEffect(() => {
    sceneIdxRef.current = sceneIdx;
  }, [sceneIdx]);

  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const availableTracks = useMemo(
    () => (showAllTracks ? ACADEMIC_TRACKS : getTracksForStage(stageLevel)),
    [showAllTracks, stageLevel]
  );

  const handleStageChange = (nextStage: StageLevelId) => {
    setStageLevel(nextStage);
    const tracks = getTracksForStage(nextStage);
    if (!showAllTracks && !tracks.some((t) => t.id === track)) {
      const stageInfo = STAGE_LEVELS.find((s) => s.id === nextStage);
      setTrack(stageInfo?.defaultTrack || tracks[0]?.id || "general");
    }
  };

  const stopAllTeachingAudio = useCallback(() => {
    if (nextSceneTimerRef.current) {
      clearTimeout(nextSceneTimerRef.current);
      nextSceneTimerRef.current = null;
    }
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

  const startScenePlayback = useCallback((plan: LessonPlan, targetIdx: number) => {
    const sc = plan.scenes[targetIdx];
    if (!sc) return;

    if (nextSceneTimerRef.current) {
      clearTimeout(nextSceneTimerRef.current);
      nextSceneTimerRef.current = null;
    }
    speechCtrlRef.current?.stop();
    setSceneIdx(targetIdx);
    sceneIdxRef.current = targetIdx;
    setTitleRevealed(true);
    setIsTitleActive(true);
    setRevealedCount(0);
    setActiveItemIndex(null);
    setActiveSubtitle(sc.title);
    setIsPlaying(true);
    setIsPaused(false);
    setAudioBlocked(false);

    const segments = buildSegmentsForScene(sc, plan.language);

    const ctrl = new TeacherSpeechController({
      onSegmentStart: (segIndex, boardItemIdx) => {
        const seg = segments[segIndex];
        if (seg) setActiveSubtitle(seg.text);
        if (boardItemIdx !== null) {
          setIsTitleActive(false);
          setRevealedCount((prev) => Math.max(prev, boardItemIdx + 1));
          setActiveItemIndex(boardItemIdx);
        } else {
          setTitleRevealed(true);
          setIsTitleActive(true);
          setActiveItemIndex(null);
        }
      },
      onSpeakingChange: (speaking) => {
        setIsSpeaking(speaking);
      },
      onModeChange: (mode) => {
        setVoiceMode(mode);
      },
      onAudioBlocked: (blocked) => {
        setAudioBlocked(blocked);
      },
      onComplete: () => {
        setIsTitleActive(false);
        setActiveItemIndex(null);
        setRevealedCount(sc.boardItems.length);
        const currentPlan = lessonPlanRef.current;
        const nextIdx = sceneIdxRef.current + 1;
        if (currentPlan && nextIdx < currentPlan.scenes.length) {
          if (nextSceneTimerRef.current) {
            clearTimeout(nextSceneTimerRef.current);
          }
          nextSceneTimerRef.current = setTimeout(() => {
            nextSceneTimerRef.current = null;
            if (!requestAbortRef.current && lessonPlanRef.current) {
              startScenePlaybackRef.current?.(lessonPlanRef.current, nextIdx);
            }
          }, 420);
        } else {
          setIsPlaying(false);
          setIsPaused(false);
          setIsSpeaking(false);
        }
      },
    });

    speechCtrlRef.current = ctrl;
    ctrl.start(segments, rateRef.current, mutedRef.current);
  }, []);

  useEffect(() => {
    startScenePlaybackRef.current = startScenePlayback;
  }, [startScenePlayback]);

  const handleTogglePlayPause = useCallback(() => {
    if (!lessonPlan) return;
    unlockTeacherAudio();
    if (!isPlaying) {
      const targetIdx =
        sceneIdx >= lessonPlan.scenes.length - 1 && revealedCount >= (lessonPlan.scenes[sceneIdx]?.boardItems.length ?? 0)
          ? 0
          : sceneIdx;
      startScenePlayback(lessonPlan, targetIdx);
      return;
    }
    if (isPaused) {
      setIsPaused(false);
      speechCtrlRef.current?.resume();
    } else {
      if (nextSceneTimerRef.current) {
        clearTimeout(nextSceneTimerRef.current);
        nextSceneTimerRef.current = null;
      }
      setIsPaused(true);
      speechCtrlRef.current?.pause();
    }
  }, [isPaused, isPlaying, lessonPlan, revealedCount, sceneIdx, startScenePlayback]);

  const handleSelectSpeed = (nextSpeed: number) => {
    setRate(nextSpeed);
    rateRef.current = nextSpeed;
    speechCtrlRef.current?.setRate(nextSpeed);
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    mutedRef.current = nextMuted;
    if (!nextMuted) {
      unlockTeacherAudio();
      setAudioBlocked(false);
    }
    speechCtrlRef.current?.setMuted(nextMuted);
  };

  const handleEnableAudio = () => {
    unlockTeacherAudio();
    setMuted(false);
    mutedRef.current = false;
    setAudioBlocked(false);
    if (speechCtrlRef.current && isPlaying && !isPaused) {
      speechCtrlRef.current.retryVoice();
    } else if (lessonPlan && !isPlaying) {
      startScenePlayback(lessonPlan, sceneIdx);
    }
  };

  const handleJumpToItem = (itemIdx: number) => {
    if (!lessonPlan) return;
    const sc = lessonPlan.scenes[sceneIdx];
    if (!sc) return;
    unlockTeacherAudio();
    setIsTitleActive(false);
    setRevealedCount((prev) => Math.max(prev, itemIdx + 1));
    setActiveItemIndex(itemIdx);
    if (speechCtrlRef.current && isPlaying) {
      setIsPaused(false);
      // segment 0 is title, board items start at segment index 1
      speechCtrlRef.current.jumpToSegment(itemIdx + 1);
    } else {
      setActiveSubtitle(sc.boardItems[itemIdx]?.speechCue || sc.narration);
    }
  };

  // Cleanup & keyboard shortcuts when open
  useEffect(() => {
    if (!open) {
      if (nextSceneTimerRef.current) {
        clearTimeout(nextSceneTimerRef.current);
        nextSceneTimerRef.current = null;
      }
      speechCtrlRef.current?.stop();
      stopTeacherVoice();
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        handleSafeExit();
        return;
      }

      if (viewMode !== "teaching" || isTyping || !lessonPlanRef.current) return;

      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        handleTogglePlayPause();
      } else if (e.key === "ArrowRight" && sceneIdxRef.current > 0) {
        startScenePlaybackRef.current?.(lessonPlanRef.current, sceneIdxRef.current - 1);
      } else if (
        e.key === "ArrowLeft" &&
        sceneIdxRef.current + 1 < lessonPlanRef.current.scenes.length
      ) {
        startScenePlaybackRef.current?.(lessonPlanRef.current, sceneIdxRef.current + 1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (nextSceneTimerRef.current) {
        clearTimeout(nextSceneTimerRef.current);
        nextSceneTimerRef.current = null;
      }
      speechCtrlRef.current?.stop();
      stopTeacherVoice();
    };
  }, [open, viewMode, handleSafeExit, handleTogglePlayPause]);

  const handleStartLesson = async () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt && !attachedImage && !importedPageText.trim()) {
      setSetupHint("اكتب السؤال أو اسم الدرس، أو ارفع صورة صفحة كتاب، أو استورد نص الصفحة الحالية.");
      return;
    }

    // Unlock WebView/Browser audio inside the direct user tap gesture
    unlockTeacherAudio();

    setSetupHint("");
    requestAbortRef.current = false;
    stopAllTeachingAudio();
    setSavedToNotebook(false);
    setDrawTool("none");
    setErrorMsg("");
    setAudioBlocked(false);
    setViewMode("loading");
    setLoadingText("جاري تحليل السؤال وتجهيز خطة الشرح التفاعلي...");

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

  const handleImportCurrentPage = () => {
    const extracted = buildContextPreview(pageContext);
    if (!extracted) {
      setSetupHint("الصفحة الحالية لا تحتوي على نصوص بعد — يمكنك كتابة السؤال أو رفع صورة كتاب.");
      return;
    }
    setSetupHint("");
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
      setSetupHint("");
    } catch (err) {
      setSetupHint(err instanceof Error ? err.message : "تعذر تحميل الصورة.");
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

  if (!open || !mounted) return null;

  const activeScene = lessonPlan?.scenes[sceneIdx] || lessonPlan?.scenes[0] || null;
  const hasPageContext = Boolean(buildContextPreview(pageContext));
  const showAudioBanner = viewMode === "teaching" && (muted || audioBlocked);

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="السبورة التفاعلية بالذكاء الاصطناعي"
      dir="rtl"
      data-testid="ai-whiteboard-fullscreen"
      className="fixed inset-0 z-[140] bg-[#071318] text-[#f8fafc] flex flex-col h-[100dvh] w-full overflow-hidden select-none"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
        backgroundImage:
          "radial-gradient(circle at 12% 0%, rgba(56,189,248,0.12) 0%, transparent 40%), radial-gradient(circle at 88% 100%, rgba(52,211,153,0.10) 0%, transparent 42%)",
      }}
    >
      {/* Hidden File Input for Textbook / Problem Image */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageFileSelected}
      />

      {/* TOP BAR */}
      <header className="shrink-0 px-3 sm:px-5 py-2.5 bg-[#051015]/95 border-b border-sky-400/20 flex items-center justify-between gap-2 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-sky-400/20 to-emerald-400/20 border border-sky-400/40 flex items-center justify-center shrink-0 shadow-[0_0_20px_-6px_rgba(56,189,248,0.45)]">
            <Presentation className="w-5 h-5 text-[#38bdf8]" />
          </div>
          <div className="min-w-0">
            <h2 className="font-black text-xs sm:text-sm md:text-base text-[#fbbf24] truncate">
              {viewMode === "teaching" && lessonPlan
                ? lessonPlan.lessonTitle
                : "السبورة التفاعلية بالذكاء الاصطناعي"}
            </h2>
            <p className="text-[10.5px] sm:text-[11px] text-slate-300/90 truncate">
              {viewMode === "teaching" && lessonPlan
                ? `${lessonPlan.stageLabel} · ${lessonPlan.trackLabel}${
                    lessonPlan.activeModels.length > 0
                      ? ` · ${lessonPlan.activeModels[0]}`
                      : ""
                  } · ${
                    voiceMode === "network"
                      ? "صوت بشري سحابي"
                      : voiceMode === "muted"
                        ? "صوت مكتوم"
                        : voiceMode === "visual-sync"
                          ? "وضع مرئي متزامن"
                          : "صوت المعلم النشط"
                  }`
                : "شرح تفاعلي ذكي خطوة بخطوة بالصوت والسبورة"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {viewMode === "teaching" && (
            <>
              <VoiceEqualizer active={isSpeaking} paused={isPaused} muted={muted} />
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? "تشغيل الصوت" : "كتم الصوت"}
                title={muted ? "تشغيل الصوت" : "كتم الصوت"}
                className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                  muted
                    ? "bg-amber-500/20 border-amber-400/55 text-[#fde68a]"
                    : "bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-[#7dd3fc]"
                }`}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAllTeachingAudio();
                  setViewMode("setup");
                }}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[11px] sm:text-xs font-bold text-[#7dd3fc] cursor-pointer"
              >
                درس جديد
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="whiteboard-exit-button"
            onClick={handleSafeExit}
            className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-rose-500/90 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">خروج</span>
          </button>
        </div>
      </header>

      {/* NON-BLOCKING MUTED / AUTOPLAY AUDIO BANNER */}
      {showAudioBanner && (
        <div className="shrink-0 bg-amber-500/12 border-b border-amber-400/30 px-3 sm:px-5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-[#fef3c7]">
          <div className="flex items-center gap-2 min-w-0">
            <VolumeX className="w-4 h-4 text-[#fbbf24] shrink-0" />
            <span className="leading-snug">
              {muted
                ? "تم كتم صوت المعلم — اضغط «تفعيل الصوت» للاستماع للشرح."
                : "اضغط «تفعيل الصوت» للسماح بتشغيل صوت المعلم بالتزامن مع السبورة."}
            </span>
          </div>
          <button
            type="button"
            onClick={handleEnableAudio}
            className="px-3 py-1 rounded-lg bg-[#fbbf24] hover:brightness-110 text-[#071318] font-black text-[11px] cursor-pointer shrink-0"
          >
            تفعيل الصوت
          </button>
        </div>
      )}

      {/* MAIN BODY */}
      <main className="flex-1 min-h-0 flex flex-col p-2.5 sm:p-4 overflow-hidden">
        {/* 1) ELEGANT KNOWUNITY / GPA4AI STYLE SETUP SCREEN */}
        {viewMode === "setup" && (
          <div className="flex-1 overflow-y-auto flex items-start sm:items-center justify-center py-2 sm:py-4">
            <div className="w-full max-w-3xl rounded-3xl bg-[#0a1b22]/95 border border-sky-400/30 p-4 sm:p-7 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85),0_0_40px_-14px_rgba(56,189,248,0.28)] space-y-5">
              {/* Calm Welcome Title */}
              <div className="text-center space-y-1.5">
                <h1 className="text-lg sm:text-2xl font-black text-[#fbbf24] tracking-tight">
                  حوّل أي درس أو مسألة إلى شرح حيّ على السبورة
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
                  يُقسّم المعلم الذكي درسك إلى مشاهد منظمة تُرسم وتُشرح بالصوت خطوة بخطوة مع قوانين وأمثلة واضحة.
                </p>
              </div>

              {/* 1. Stage Selection */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#fbbf24]">
                  <GraduationCap className="w-4 h-4 text-[#fbbf24]" />
                  <span>1. اختر المرحلة الدراسية</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STAGE_LEVELS.map((st) => {
                    const selected = stageLevel === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleStageChange(st.id)}
                        className={`p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                          selected
                            ? "bg-sky-400/18 border-[#38bdf8] text-[#f8fafc] shadow-[0_0_20px_-6px_rgba(56,189,248,0.45)]"
                            : "bg-[#071318]/80 border-white/10 text-slate-300 hover:border-white/25 hover:bg-white/[0.04]"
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
              </div>

              {/* 2. Section / Track Selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-[#7dd3fc]">
                    2. القسم / التخصص
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllTracks((v) => !v)}
                    className="text-[11px] font-bold text-[#34d399] hover:underline cursor-pointer"
                  >
                    {showAllTracks ? "عرض تخصصات المرحلة فقط" : "عرض جميع التخصصات"}
                  </button>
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
                            ? "bg-emerald-400/18 border-[#34d399] text-[#6ee7b7] shadow-[0_0_16px_-6px_rgba(52,211,153,0.45)]"
                            : "bg-[#071318]/75 border-white/10 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        {tr.labelAr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Question / Lesson / Image / Context */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-[#f8fafc]">
                    3. اكتب السؤال أو اسم الدرس أو المسألة
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-amber-400/35 text-[11px] font-bold text-[#fde68a] flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-[#fbbf24]" />
                      <span>رفع صورة صفحة كتاب</span>
                    </button>
                    {hasPageContext && (
                      <button
                        type="button"
                        onClick={handleImportCurrentPage}
                        className="px-3 py-1.5 rounded-xl bg-sky-400/14 hover:bg-sky-400/24 border border-[#38bdf8]/40 text-[11px] font-bold text-[#7dd3fc] flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#38bdf8]" />
                        <span>استيراد نص الصفحة الحالية</span>
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (setupHint) setSetupHint("");
                  }}
                  rows={3}
                  placeholder="مثال: اشرح نظرية فيثاغورس مع مثال محلول، أو اكتب نص المسألة التي تريد فهمها خطوة بخطوة..."
                  className="w-full rounded-2xl bg-[#051015] border border-sky-400/25 focus:border-[#38bdf8] outline-none p-3.5 text-xs sm:text-sm text-[#f8fafc] placeholder:text-slate-500 leading-relaxed resize-none select-text transition-colors"
                />

                {/* Inline gentle validation hint */}
                {setupHint && (
                  <p className="text-[11.5px] font-bold text-[#fde68a] bg-amber-500/10 border border-amber-400/35 rounded-xl px-3 py-2">
                    {setupHint}
                  </p>
                )}

                {/* Quick Examples */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] text-slate-400 font-semibold">أمثلة مقترحة:</span>
                  {QUICK_PROMPTS[stageLevel].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setPrompt(q);
                        setSetupHint("");
                      }}
                      className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-sky-400/14 border border-white/10 hover:border-sky-400/35 text-[10.5px] text-slate-300 hover:text-[#7dd3fc] cursor-pointer transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {/* Attachments Preview */}
                {(attachedImage || importedPageText) && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {attachedImage && (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-amber-400/12 border border-[#fbbf24]/40">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={attachedImage}
                          alt="صورة صفحة كتاب مرفقة"
                          className="w-9 h-9 rounded-lg object-cover border border-white/20"
                        />
                        <span className="text-[11px] font-bold text-[#fde68a]">تم إرفاق الصورة</span>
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
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-sky-400/12 border border-[#38bdf8]/40">
                        <FileText className="w-4 h-4 text-[#38bdf8]" />
                        <span className="text-[11px] font-bold text-[#7dd3fc]">
                          تم استيراد نص الصفحة ({pageContext?.pageNumber || 1})
                        </span>
                        <button
                          type="button"
                          onClick={() => setImportedPageText("")}
                          className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                          aria-label="إزالة النص المستورد"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 4. Prominent Primary CTA */}
              <button
                type="button"
                data-testid="start-interactive-whiteboard-btn"
                onClick={handleStartLesson}
                className="w-full py-3.5 sm:py-4 rounded-2xl bg-gradient-to-l from-[#34d399] via-[#2dd4bf] to-[#38bdf8] hover:brightness-108 active:scale-[0.99] text-[#051218] font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-[0_14px_34px_-10px_rgba(52,211,153,0.55)] cursor-pointer transition-all"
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
            <div className="w-full max-w-md rounded-3xl bg-[#0a1b22] border border-sky-400/35 p-6 sm:p-8 text-center space-y-4 shadow-2xl">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-400/12 border border-[#38bdf8]/45 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-[#38bdf8] animate-spin" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base sm:text-lg font-black text-[#fbbf24]">
                  يُجهّز المعلم الذكي السبورة الآن...
                </h3>
                <p className="text-xs sm:text-sm text-[#6ee7b7] font-medium">{loadingText}</p>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-2/3 rounded-full bg-gradient-to-l from-[#34d399] to-[#38bdf8] animate-pulse" />
              </div>
              <button
                type="button"
                onClick={() => {
                  requestAbortRef.current = true;
                  setViewMode("setup");
                }}
                className="px-4 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-bold text-slate-300 cursor-pointer"
              >
                إلغاء والعودة
              </button>
            </div>
          </div>
        )}

        {/* 3) ERROR VIEW */}
        {viewMode === "error" && (
          <div className="flex-1 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-[#0a1b22] border border-rose-500/45 p-6 text-center space-y-4 shadow-2xl">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/40 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-rose-400" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-black text-[#f8fafc]">تعذر تجهيز الدرس حالياً</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{errorMsg}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleStartLesson}
                  className="px-4 py-2 rounded-xl bg-[#34d399] hover:brightness-110 text-[#051218] text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>إعادة المحاولة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("setup")}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/16 text-[#f8fafc] text-xs font-bold cursor-pointer"
                >
                  تعديل السؤال
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 4) FULL-SCREEN INTERACTIVE TEACHING BOARD */}
        {viewMode === "teaching" && lessonPlan && activeScene && (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5">
            {/* Interactive Scene Timeline Strip */}
            <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {lessonPlan.scenes.map((sc, idx) => {
                const isCurrent = idx === sceneIdx;
                const isVisited = idx < sceneIdx;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      unlockTeacherAudio();
                      startScenePlayback(lessonPlan, idx);
                    }}
                    className={`shrink-0 px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-2 transition-all cursor-pointer ${
                      isCurrent
                        ? "bg-sky-400/18 border-[#38bdf8] text-[#f8fafc] shadow-[0_0_16px_-6px_rgba(56,189,248,0.5)]"
                        : isVisited
                          ? "bg-emerald-500/12 border-[#34d399]/40 text-[#6ee7b7]"
                          : "bg-[#0a1b22]/80 border-white/10 text-slate-300 hover:bg-white/[0.06]"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? "bg-[#fbbf24] text-[#071318]"
                          : isVisited
                            ? "bg-[#34d399] text-[#071318]"
                            : "bg-white/15 text-slate-200"
                      }`}
                    >
                      {isVisited ? "✓" : idx + 1}
                    </span>
                    <span className="max-w-[140px] truncate">{sc.title}</span>
                  </button>
                );
              })}
            </div>

            {/* Smartboard Stage with Progressive Reveal & Student Ink */}
            <WhiteboardSceneStage
              scene={activeScene}
              totalScenes={lessonPlan.scenes.length}
              language={lessonPlan.language}
              titleRevealed={titleRevealed}
              isTitleActive={isTitleActive}
              revealedCount={revealedCount}
              activeItemIndex={activeItemIndex}
              activeSubtitle={activeSubtitle}
              isSpeaking={isSpeaking}
              isPaused={isPaused}
              drawTool={drawTool}
              penColor={penColor}
              clearSignal={clearSignal}
              undoSignal={undoSignal}
              onRevealAll={() => setRevealedCount(activeScene.boardItems.length)}
              onJumpToItem={handleJumpToItem}
            />

            {/* Bottom Learner Controls Dock */}
            <footer className="shrink-0 rounded-2xl bg-[#051015]/95 border border-sky-400/20 px-2.5 sm:px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 backdrop-blur-md">
              {/* Student Drawing Tools */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrawTool("none")}
                  title="وضع التمرير والتصفح"
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                    drawTool === "none"
                      ? "bg-sky-400/20 border-[#38bdf8] text-[#7dd3fc]"
                      : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09]"
                  }`}
                >
                  <MousePointer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">تصفح</span>
                </button>

                <div className="flex items-center gap-1 px-1">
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
                        aria-label={`قلم لون ${c}`}
                        title="قلم الطالب"
                        style={{ backgroundColor: c }}
                        className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 cursor-pointer transition-transform ${
                          selected
                            ? "border-white scale-115 ring-2 ring-[#34d399]"
                            : "border-white/30"
                        }`}
                      />
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setDrawTool("pen")}
                  title="قلم السبورة"
                  aria-label="قلم السبورة"
                  className={`p-1.5 rounded-xl border cursor-pointer ${
                    drawTool === "pen"
                      ? "bg-emerald-500/20 border-[#34d399] text-[#6ee7b7]"
                      : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09]"
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDrawTool((prev) => (prev === "eraser" ? "none" : "eraser"))
                  }
                  title="ممحاة الطالب"
                  aria-label="ممحاة الطالب"
                  className={`px-2 py-1.5 rounded-xl text-[11px] font-bold border flex items-center gap-1 cursor-pointer ${
                    drawTool === "eraser"
                      ? "bg-rose-500/85 border-rose-400 text-white"
                      : "bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.09]"
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">ممحاة</span>
                </button>

                <button
                  type="button"
                  onClick={() => setUndoSignal((u) => u + 1)}
                  title="تراجع عن آخر خط"
                  aria-label="تراجع عن آخر خط"
                  className="p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setClearSignal((c) => c + 1)}
                  title="مسح رسومات المشهد الحالي"
                  aria-label="مسح رسومات المشهد الحالي"
                  className="px-2 py-1.5 rounded-xl text-[11px] font-bold bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">مسح</span>
                </button>
              </div>

              {/* Playback + Speed Controls */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={sceneIdx <= 0}
                  onClick={() => {
                    unlockTeacherAudio();
                    startScenePlayback(lessonPlan, sceneIdx - 1);
                  }}
                  title="المشهد السابق"
                  aria-label="المشهد السابق"
                  className="px-2 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] disabled:opacity-35 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" />
                  <span className="hidden lg:inline">السابق</span>
                </button>

                <button
                  type="button"
                  data-testid="whiteboard-play-pause-btn"
                  onClick={handleTogglePlayPause}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-[#38bdf8] hover:brightness-110 text-[#051218] flex items-center gap-1.5 cursor-pointer shadow"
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
                  onClick={() => {
                    unlockTeacherAudio();
                    startScenePlayback(lessonPlan, sceneIdx);
                  }}
                  title="إعادة شرح المشهد الحالي"
                  aria-label="إعادة شرح المشهد الحالي"
                  className="px-2 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">إعادة</span>
                </button>

                <button
                  type="button"
                  disabled={sceneIdx + 1 >= lessonPlan.scenes.length}
                  onClick={() => {
                    unlockTeacherAudio();
                    startScenePlayback(lessonPlan, sceneIdx + 1);
                  }}
                  title="المشهد التالي"
                  aria-label="المشهد التالي"
                  className="px-2 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] disabled:opacity-35 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <span className="hidden lg:inline">التالي</span>
                  <SkipBack className="w-4 h-4" />
                </button>

                {/* Explicit Segmented Voice Speed Control */}
                <div
                  role="group"
                  aria-label="سرعة صوت المعلم"
                  data-testid="whiteboard-speed-control"
                  className="inline-flex items-center rounded-xl bg-[#0a1b22] border border-amber-400/35 p-0.5"
                >
                  {SPEED_OPTIONS.map((spd) => {
                    const active = Math.abs(rate - spd) < 0.05;
                    return (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => handleSelectSpeed(spd)}
                        className={`px-2 py-1 rounded-lg text-[10.5px] font-mono font-extrabold cursor-pointer transition-colors ${
                          active
                            ? "bg-[#fbbf24] text-[#071318]"
                            : "text-[#fde68a]/80 hover:text-[#fde68a]"
                        }`}
                      >
                        {spd === 1 ? "1.0x" : `${spd}x`}
                      </button>
                    );
                  })}
                </div>

                {onSaveSummaryToNotebook && (
                  <button
                    type="button"
                    disabled={savingNotebook}
                    onClick={handleSaveToNotebook}
                    className={`px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
                      savedToNotebook
                        ? "bg-emerald-500/22 border border-[#34d399] text-[#6ee7b7]"
                        : "bg-[#34d399] hover:brightness-110 text-[#051218]"
                    }`}
                  >
                    {savingNotebook ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : savedToNotebook ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <BookMarked className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {savedToNotebook ? "تم الحفظ في الدفتر" : "حفظ ملخص الدرس في الدفتر"}
                    </span>
                  </button>
                )}
              </div>
            </footer>
          </div>
        )}
      </main>
    </div>
  );

  return createPortal(content, document.body);
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Gauge,
  Globe2,
  GraduationCap,
  Languages,
  Loader2,
  Lock,
  MessageSquareText,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  X,
} from "lucide-react";
import {
  QUIZ_DIFFICULTY_LEVELS,
  QUIZ_MIN_QUESTIONS,
  QUIZ_TRACK_GROUPS,
  PROFESSIONAL_TRACK_OPTION,
  clampQuestionCount,
  computeQuizDuration,
  findTrackById,
  getDifficultyById,
  getMaxQuestionsForTrack,
  type CurriculumLanguageId,
  type QuizDifficultyId,
  type QuizSetupBlueprint,
  type QuizTrackGroupId,
  type WorkSessionTypeId,
} from "@/lib/quiz/testYourselfConfig";
import {
  computeOptimalBatchSize,
  generatePracticalAdviceSession,
  generateTestYourselfQuiz,
  type PracticalAdviceSessionData,
  type QuizGenerationProgress,
  type QuizSessionData,
} from "@/lib/ai/testYourselfGenerator";
import {
  PracticalAdviceRunner,
  TestYourselfExamRunner,
} from "@/components/quiz/TestYourselfExamRunner";
import {
  OWNER_STATE_EVENT,
  readLocalCloudState,
} from "@/lib/analytics/ownerTelemetry";
import { isVerifiedOwnerProfile } from "@/lib/subscriptions/ownerAccess";
import {
  TEST_YOURSELF_QUOTA_EVENT,
  consumeQuizQuota,
  formatNextResetHint,
  formatQuizQuotaLabel,
  getQuizQuotaStatus,
} from "@/lib/subscriptions/testYourselfQuota";
import { useAppStore } from "@/store/useAppStore";

export interface TestYourselfContext {
  notebookTitle?: string;
  subjectTag?: string;
  pageNumber?: number;
}

export interface TestYourselfModalProps {
  open: boolean;
  onClose: () => void;
  onOpenPlans?: () => void;
  context?: TestYourselfContext;
}

const DEFAULT_EXPANDED: Record<Exclude<QuizTrackGroupId, "professional">, boolean> = {
  primary: false,
  prep: false,
  secondary: true,
  university: false,
};

export function TestYourselfModal({
  open,
  onClose,
  onOpenPlans,
  context,
}: TestYourselfModalProps) {
  const locale = useAppStore((s) => s.locale);
  const userProfile = useAppStore((s) => s.userProfile);
  const isAr = locale === "ar";

  const [selectedTrackId, setSelectedTrackId] = useState<string>("secondary-3");
  const [expandedGroups, setExpandedGroups] =
    useState<Record<Exclude<QuizTrackGroupId, "professional">, boolean>>(
      DEFAULT_EXPANDED
    );
  const [uniSearch, setUniSearch] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [workField, setWorkField] = useState("");
  const [workSessionType, setWorkSessionType] =
    useState<WorkSessionTypeId>("professional_quiz");
  const [curriculumLang, setCurriculumLang] =
    useState<CurriculumLanguageId>("arabic");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState<QuizDifficultyId>("medium");
  const [questionCount, setQuestionCount] = useState<number>(30);
  const [countInputDraft, setCountInputDraft] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [readyBlueprint, setReadyBlueprint] =
    useState<QuizSetupBlueprint | null>(null);
  const [quotaTick, setQuotaTick] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] =
    useState<QuizGenerationProgress | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [activeQuizSession, setActiveQuizSession] =
    useState<QuizSessionData | null>(null);
  const [activeAdviceSession, setActiveAdviceSession] =
    useState<PracticalAdviceSessionData | null>(null);
  const [elapsedGenSeconds, setElapsedGenSeconds] = useState(0);

  const topicRef = useRef<HTMLTextAreaElement | null>(null);
  const workFieldRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const blueprintRef = useRef<HTMLElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const generationStartedAtRef = useRef<number | null>(null);
  const quotaConsumedRef = useRef<boolean>(false);

  // Single accurate elapsed-seconds timer while loading overlay is active
  useEffect(() => {
    if (!isGenerating) {
      generationStartedAtRef.current = null;
      return;
    }
    if (generationStartedAtRef.current === null) {
      generationStartedAtRef.current = Date.now();
    }
    const startMs = generationStartedAtRef.current;
    const syncElapsed = () => {
      setElapsedGenSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    syncElapsed();
    const timer = window.setInterval(syncElapsed, 250);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  const resetTransientState = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    generationStartedAtRef.current = null;
    quotaConsumedRef.current = false;
    setIsGenerating(false);
    setElapsedGenSeconds(0);
    setGenerationProgress(null);
    setGenerationError(null);
    setValidationError(null);
    setActiveQuizSession(null);
    setActiveAdviceSession(null);
    setCountInputDraft(null);
  };

  const handleCloseModal = () => {
    resetTransientState();
    onClose();
  };

  // Abort any in-flight generation when modal closes or unmounts (no synchronous setState)
  useEffect(() => {
    if (!open) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Scroll reliably to confirmation card whenever blueprint is rendered
  useEffect(() => {
    if (!readyBlueprint) return;
    const raf = window.requestAnimationFrame(() => {
      blueprintRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [readyBlueprint]);

  // Listen to live quota & owner config updates
  useEffect(() => {
    if (!open) return;
    const onRefresh = () => setQuotaTick((t) => t + 1);
    window.addEventListener(TEST_YOURSELF_QUOTA_EVENT, onRefresh);
    window.addEventListener(OWNER_STATE_EVENT, onRefresh);
    return () => {
      window.removeEventListener(TEST_YOURSELF_QUOTA_EVENT, onRefresh);
      window.removeEventListener(OWNER_STATE_EVENT, onRefresh);
    };
  }, [open]);

  // Lock body scroll & handle Escape while full-screen modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !activeQuizSession && !activeAdviceSession && !isGenerating) {
        abortControllerRef.current?.abort();
        abortControllerRef.current = null;
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, activeQuizSession, activeAdviceSession, isGenerating]);

  const isOwner = isVerifiedOwnerProfile(userProfile);
  const cloudConfig = useMemo(() => {
    void quotaTick;
    return readLocalCloudState().config;
  }, [quotaTick]);

  const quotaStatus = useMemo(() => {
    void quotaTick;
    return getQuizQuotaStatus({
      userEmail: userProfile?.email,
      planType: userProfile?.plan_type ?? "FREE",
      isOwner,
      freeVipEvent: cloudConfig.freeVipEvent,
      freeWeeklyLimit: cloudConfig.freeWeeklyQuizzes,
      vipWeeklyLimit: cloudConfig.vipWeeklyQuizzes,
    });
  }, [
    quotaTick,
    userProfile?.email,
    userProfile?.plan_type,
    isOwner,
    cloudConfig.freeVipEvent,
    cloudConfig.freeWeeklyQuizzes,
    cloudConfig.vipWeeklyQuizzes,
  ]);

  const selectedTrack = useMemo(
    () => findTrackById(selectedTrackId),
    [selectedTrackId]
  );
  const isProfessional = selectedTrack.id === PROFESSIONAL_TRACK_OPTION.id;
  const isUniversity = selectedTrack.group === "university";
  const isAdviceMode = isProfessional && workSessionType === "practical_advice";
  const maxQuestions = getMaxQuestionsForTrack(isProfessional);
  const safeQuestionCount = clampQuestionCount(questionCount, isProfessional);
  const difficultyMeta = useMemo(
    () => getDifficultyById(difficulty),
    [difficulty]
  );
  const duration = useMemo(
    () => computeQuizDuration(safeQuestionCount, difficulty),
    [safeQuestionCount, difficulty]
  );

  const presets = useMemo(
    () =>
      isProfessional
        ? [10, 25, 50, 75, 100, 150]
        : [10, 25, 50, 100, 150, 200, 300],
    [isProfessional]
  );

  const handleSelectTrack = (trackId: string) => {
    const next = findTrackById(trackId);
    setSelectedTrackId(next.id);
    setValidationError(null);
    setReadyBlueprint(null);
    if (next.group !== "professional") {
      setExpandedGroups((prev) => ({ ...prev, [next.group]: true }));
    }
    const nextMax = getMaxQuestionsForTrack(next.group === "professional");
    setQuestionCount((cur) => Math.min(nextMax, Math.max(QUIZ_MIN_QUESTIONS, cur)));
    setCountInputDraft(null);
  };

  const handleToggleGroup = (groupId: Exclude<QuizTrackGroupId, "professional">) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleQuestionCountChange = (value: number) => {
    if (!Number.isFinite(value)) return;
    setCountInputDraft(null);
    setQuestionCount(clampQuestionCount(value, isProfessional));
  };

  const handleCancelGeneration = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsGenerating(false);
    setGenerationProgress(null);
  };

  const handleStartExam = async () => {
    setValidationError(null);
    setGenerationError(null);

    if (!quotaStatus.canStart) {
      setValidationError(
        isAr
          ? `لقد استهلكت حصتك الأسبوعية (${quotaStatus.weeklyLimit} اختبارات). قم بالترقية للحصول على عدد أكبر أو اختبارات بلا حدود.`
          : `You have reached your weekly limit (${quotaStatus.weeklyLimit} quizzes). Upgrade for more or unlimited quizzes.`
      );
      return;
    }

    if (isProfessional && !workField.trim()) {
      setValidationError(
        isAr
          ? "يرجى كتابة مجال عملك أو وظيفتك أولاً داخل صندوق «مجال العمل»."
          : "Please enter your job or work field in the Work Field box first."
      );
      workFieldRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      workFieldRef.current?.focus();
      return;
    }

    if (!topic.trim()) {
      setValidationError(
        isAr
          ? isAdviceMode
            ? "يرجى كتابة الموقف أو المهارة أو الموضوع الذي تريد نصائح وشرحاً عملياً حوله."
            : "يرجى كتابة اسم الدرس أو الفصل أو الموضوع بدقة حتى لا يتم توليد أسئلة عشوائية."
          : "Please enter the exact lesson, chapter, or topic before continuing."
      );
      topicRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      topicRef.current?.focus();
      return;
    }

    const blueprint: QuizSetupBlueprint = {
      trackId: selectedTrack.id,
      trackGroup: selectedTrack.group,
      trackLabelAr: selectedTrack.labelAr,
      trackLabelEn: selectedTrack.labelEn,
      isProfessional,
      specialization: isUniversity ? specialization.trim() : "",
      workField: isProfessional ? workField.trim() : "",
      workSessionType: isProfessional ? workSessionType : "professional_quiz",
      curriculumLanguage: curriculumLang,
      topic: topic.trim(),
      difficulty,
      questionCount: safeQuestionCount,
      durationSeconds: duration.totalSeconds,
      durationClock: duration.clockText,
      strictScopeOnly: true,
      createdAt: Date.now(),
    };

    abortControllerRef.current?.abort();
    const ctrl = new AbortController();
    abortControllerRef.current = ctrl;
    generationStartedAtRef.current = Date.now();
    quotaConsumedRef.current = false;

    setReadyBlueprint(null);
    setElapsedGenSeconds(0);
    setIsGenerating(true);
    setGenerationProgress({
      phase: "preparing",
      batchIndex: 0,
      totalBatches: Math.ceil(blueprint.questionCount / computeOptimalBatchSize(blueprint.questionCount)),
      generatedCount: 0,
      targetCount: blueprint.questionCount,
      duplicatesFiltered: 0,
      visualsAttached: 0,
      percent: 4,
      statusLabelAr: `جارٍ إطلاق التوليد المتوازي عبر 4 موديلات لتجهيز ${blueprint.questionCount}/${blueprint.questionCount} سؤالاً دفعة واحدة...`,
      statusLabelEn: `Launching 4-model parallel burst to generate ${blueprint.questionCount}/${blueprint.questionCount} questions at once...`,
      activeModels: [],
    });

    const deductQuotaOnce = () => {
      if (quotaConsumedRef.current) return;
      quotaConsumedRef.current = true;
      consumeQuizQuota({
        userEmail: userProfile?.email,
        planType: userProfile?.plan_type ?? "FREE",
        isOwner,
        freeVipEvent: cloudConfig.freeVipEvent,
        freeWeeklyLimit: cloudConfig.freeWeeklyQuizzes,
        vipWeeklyLimit: cloudConfig.vipWeeklyQuizzes,
      });
      setQuotaTick((t) => t + 1);
    };

    try {
      if (blueprint.isProfessional && blueprint.workSessionType === "practical_advice") {
        const advice = await generatePracticalAdviceSession({
          blueprint,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return;

        deductQuotaOnce();
        setActiveAdviceSession(advice);
        setIsGenerating(false);
        return;
      }

      const finalSession = await generateTestYourselfQuiz({
        blueprint,
        signal: ctrl.signal,
        onProgress: (prog) => {
          if (!ctrl.signal.aborted) {
            setGenerationProgress(prog);
          }
        },
      });
      if (ctrl.signal.aborted) return;

      // Deduct weekly quota strictly once when the FULL exam (e.g. 50/50 or 300/300) is ready
      deductQuotaOnce();
      setActiveQuizSession(finalSession);
      setIsGenerating(false);
    } catch (err) {
      if (ctrl.signal.aborted) return;
      // Only show error banner if the exam hasn't launched yet
      if (!quotaConsumedRef.current) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : isAr
              ? "حدث خطأ أثناء توليد الأسئلة. لم يتم خصم أي اختبار من رصيدك."
              : "Failed to generate questions. No weekly quota was deducted.";
        setGenerationError(msg);
        setIsGenerating(false);
        setGenerationProgress(null);
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0;
        }
      }
    } finally {
      if (abortControllerRef.current === ctrl) {
        abortControllerRef.current = null;
      }
    }
  };

  if (!open) return null;

  // Render live Full-Screen Interactive Exam Runner once generated
  if (activeQuizSession) {
    return (
      <TestYourselfExamRunner
        key={activeQuizSession.generatedAt}
        session={activeQuizSession}
        locale={locale}
        onExit={() => {
          handleCloseModal();
        }}
        onNewExam={() => {
          abortControllerRef.current?.abort();
          abortControllerRef.current = null;
          quotaConsumedRef.current = false;
          setActiveQuizSession(null);
          setReadyBlueprint(null);
          setGenerationProgress(null);
          setGenerationError(null);
        }}
      />
    );
  }

  // Render Practical Advice Runner for working professionals
  if (activeAdviceSession) {
    return (
      <PracticalAdviceRunner
        data={activeAdviceSession}
        locale={locale}
        onClose={() => {
          handleCloseModal();
        }}
        onNewSession={() => {
          setActiveAdviceSession(null);
          setReadyBlueprint(null);
          setGenerationError(null);
        }}
      />
    );
  }

  const filteredUniSearch = uniSearch.trim().toLowerCase();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? "اختبر نفسك" : "Test Yourself"}
      data-testid="test-yourself-fullscreen"
      dir={isAr ? "rtl" : "ltr"}
      className="fixed inset-0 z-[120] w-full max-w-[100vw] h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
    >
      {/* Subtle Cosmic Backdrop matching app identity */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-60"
        style={{
          background:
            "radial-gradient(circle at 12% 8%, rgba(16, 185, 129, 0.14), transparent 36%), radial-gradient(circle at 88% 12%, rgba(124, 58, 237, 0.18), transparent 40%), radial-gradient(circle at 50% 95%, rgba(14, 165, 233, 0.12), transparent 42%)",
        }}
      />

      {/* Sticky Full-Screen Header */}
      <header className="relative z-20 shrink-0 h-16 sm:h-[68px] px-4 sm:px-6 border-b border-[var(--border-glass)] bg-[var(--bg-sidebar)] backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/18 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                {isAr ? "اختبر نفسك" : "Test Yourself"}
              </h1>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-500/15 border border-violet-500/30 text-violet-600 dark:text-violet-300">
                {isAr ? "المرحلة 3 من 3 · تصحيح وشرح تفصيلي" : "Phase 3 of 3 · Full Review"}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
              {isAr
                ? "اضبط مرحلتك الدراسية أو مجال عملك، لغة المنهج، الموضوع الدقيق، مستوى الصعوبة وعدد الأسئلة"
                : "Configure your stage or career field, curriculum language, exact topic, difficulty, and exam timer"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Live Weekly Quota Indicator */}
          <button
            type="button"
            data-testid="quiz-quota-badge"
            onClick={() => onOpenPlans?.()}
            className={`hidden md:flex items-center gap-2 h-9 px-3 rounded-full border text-xs font-bold transition cursor-pointer ${
              quotaStatus.isUnlimited
                ? "bg-amber-500/14 border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                : quotaStatus.canStart
                  ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/18"
                  : "bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300 hover:bg-rose-500/22"
            }`}
            title={
              quotaStatus.isUnlimited
                ? isAr
                  ? "باقتك تمنحك اختبارات بلا حدود"
                  : "Unlimited weekly quizzes"
                : formatNextResetHint(quotaStatus.resetsAtMs, locale)
            }
          >
            {quotaStatus.isUnlimited ? (
              <Crown className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{formatQuizQuotaLabel(quotaStatus, locale)}</span>
          </button>

          <button
            type="button"
            data-testid="test-yourself-close-btn"
            onClick={handleCloseModal}
            aria-label={isAr ? "إغلاق اختبر نفسك" : "Close Test Yourself"}
            className="h-10 px-3 sm:px-4 rounded-xl zorvia-glass hover:border-rose-400/50 text-[var(--text-primary)] flex items-center gap-1.5 text-xs font-bold cursor-pointer transition"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">{isAr ? "إغلاق" : "Close"}</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable Setup Body */}
      <div
        ref={scrollContainerRef}
        className="relative z-10 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="max-w-5xl mx-auto w-full px-3.5 sm:px-6 py-5 sm:py-7 space-y-5 sm:space-y-6 pb-28 [padding-bottom:calc(7rem+env(safe-area-inset-bottom,0px))] sm:pb-12">
          {/* Mobile Quota Bar */}
          <div className="md:hidden flex items-center justify-between gap-2 rounded-2xl zorvia-glass px-3.5 py-2.5 text-xs">
            <span className="flex items-center gap-1.5 font-bold text-[var(--text-secondary)]">
              <Crown className="w-4 h-4 text-amber-500 shrink-0" />
              {isAr ? "رصيدك الأسبوعي:" : "Weekly quota:"}
              <strong className="text-[var(--text-primary)]">
                {formatQuizQuotaLabel(quotaStatus, locale)}
              </strong>
            </span>
            {!quotaStatus.isUnlimited && onOpenPlans && (
              <button
                type="button"
                onClick={onOpenPlans}
                className="text-[11px] font-bold text-violet-600 dark:text-violet-300 underline cursor-pointer"
              >
                {isAr ? "ترقية الباقة" : "Upgrade"}
              </button>
            )}
          </div>

          {/* Ready Blueprint Confirmation View (Phase 1 Completed Configuration) */}
          {readyBlueprint && (
            <section
              ref={blueprintRef}
              data-testid="quiz-blueprint-confirmation"
              className="zorvia-glass rounded-3xl p-5 sm:p-6 border border-emerald-500/45 bg-emerald-500/[0.06] space-y-5 animate-fade-in-up scroll-mt-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
                      {isAr
                        ? readyBlueprint.isProfessional &&
                          readyBlueprint.workSessionType === "practical_advice"
                          ? "تم تجهيز إعدادات جلسة النصائح والشرح العملي بنجاح"
                          : "تم تجهيز خطة الاختبار الاحترافي بنجاح"
                        : "Your session blueprint is validated and ready"}
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                      {isAr
                        ? "اكتملت المرحلة الأولى (واجهة الإعداد الشاملة وتطبيق حدود الباقات). في المرحلة القادمة (2 من 3) سيتم توليد الأسئلة والتايمر الحي تلقائياً من هذه الإعدادات — ولم يتم خصم أي اختبار من رصيدك الأسبوعي الآن."
                        : "Phase 1 setup & quota validation succeeded. Live AI question generation launches in Phase 2 using this exact blueprint — no weekly quota was deducted."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReadyBlueprint(null)}
                  className="px-3.5 py-2 rounded-xl zorvia-glass text-xs font-bold hover:border-violet-400/60 cursor-pointer"
                >
                  {isAr ? "تعديل الإعدادات" : "Edit Setup"}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div className="rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3.5 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">
                    {isAr ? "المرحلة / المسار" : "Track"}
                  </div>
                  <div className="font-bold text-[var(--text-primary)]">
                    {isAr ? readyBlueprint.trackLabelAr : readyBlueprint.trackLabelEn}
                  </div>
                  {readyBlueprint.specialization && (
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-300">
                      {isAr ? "التخصص: " : "Major: "}
                      {readyBlueprint.specialization}
                    </div>
                  )}
                  {readyBlueprint.workField && (
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-300">
                      {isAr ? "مجال العمل: " : "Field: "}
                      {readyBlueprint.workField}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3.5 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">
                    {isAr ? "نوع التعليم ولغة المنهج" : "Curriculum Language"}
                  </div>
                  <div className="font-bold text-[var(--text-primary)]">
                    {readyBlueprint.curriculumLanguage === "arabic"
                      ? isAr
                        ? "تعليم عربي"
                        : "Arabic Curriculum"
                      : isAr
                        ? "تعليم لغات (أجنبي)"
                        : "Foreign / Languages Curriculum"}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {readyBlueprint.isProfessional
                      ? readyBlueprint.workSessionType === "practical_advice"
                        ? isAr
                          ? "جلسة نصائح وشرح عملي متخصص"
                          : "Practical Advice & Coaching"
                        : isAr
                          ? "اختبار تفاعلي احترافي في مجاله"
                          : "Professional Interactive Quiz"
                      : isAr
                        ? "اختبار أكاديمي مطابق للمنهج"
                        : "Curriculum-aligned Quiz"}
                  </div>
                </div>

                <div className="rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3.5 space-y-1">
                  <div className="text-[var(--text-muted)] font-semibold">
                    {isAr ? "الصعوبة والوقت التلقائي" : "Difficulty & Timer"}
                  </div>
                  <div className="font-bold text-[var(--text-primary)]">
                    {isAr
                      ? getDifficultyById(readyBlueprint.difficulty).labelAr
                      : getDifficultyById(readyBlueprint.difficulty).labelEn}{" "}
                    ·{" "}
                    <span dir="ltr" className="font-mono text-emerald-600 dark:text-emerald-300">
                      {readyBlueprint.durationClock}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {isAr
                      ? `${readyBlueprint.questionCount} سؤالاً غير مكرر · نطاق صارم`
                      : `${readyBlueprint.questionCount} unique questions · strict scope`}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3.5 space-y-1">
                <div className="text-[11px] text-[var(--text-muted)] font-semibold">
                  {isAr ? "الموضوع / الدرس المحدد بدقة:" : "Exact Topic:"}
                </div>
                <div className="text-sm font-bold text-[var(--text-primary)] whitespace-pre-wrap">
                  {readyBlueprint.topic}
                </div>
              </div>
            </section>
          )}

          {/* Generation Error Banner (zero quota deducted) */}
          {generationError && (
            <div
              role="alert"
              data-testid="quiz-generation-error"
              className="rounded-2xl border border-amber-500/50 bg-amber-500/12 px-4 py-3.5 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-100 flex flex-wrap items-center justify-between gap-3"
            >
              <span dir="auto" className="flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <span dir="auto">{generationError}</span>
              </span>
              <button
                type="button"
                onClick={() => void handleStartExam()}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold shrink-0 cursor-pointer"
              >
                {isAr ? "إعادة المحاولة" : "Retry"}
              </button>
            </div>
          )}

          {/* Validation Error Banner */}
          {validationError && (
            <div
              role="alert"
              data-testid="quiz-validation-error"
              className="rounded-2xl border border-rose-500/45 bg-rose-500/12 px-4 py-3 text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-200 flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {validationError}
              </span>
              {!quotaStatus.canStart && onOpenPlans && (
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-extrabold shrink-0 cursor-pointer hover:bg-amber-400"
                >
                  {isAr ? "عرض الباقات" : "View Plans"}
                </button>
              )}
            </div>
          )}

          {/* SECTION 1: Academic Stage / Track (Comprehensive Vertical List) */}
          <section
            data-testid="quiz-section-track"
            className="zorvia-glass rounded-3xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-violet-500/18 text-violet-600 dark:text-violet-300 text-xs font-extrabold flex items-center justify-center">
                    1
                  </span>
                  <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-violet-500" />
                    {isAr
                      ? "أولاً: المرحلة الدراسية / المسار"
                      : "First: Academic Stage / Career Track"}
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {isAr
                    ? "قائمة طولية شاملة لكل الصفوف الدراسية وجميع الكليات الجامعية أو مسار العمل الحر"
                    : "Complete vertical list covering all school grades, university faculties, or working professionals"}
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                {isAr ? `الاختيار الحالي: ${selectedTrack.labelAr}` : `Selected: ${selectedTrack.labelEn}`}
              </div>
            </div>

            {/* Vertical List of Academic Groups */}
            <div className="space-y-3">
              {QUIZ_TRACK_GROUPS.map((group) => {
                const isExpanded = expandedGroups[group.id as Exclude<QuizTrackGroupId, "professional">];
                const hasSelectedInGroup = selectedTrack.group === group.id;
                const isUniGroup = group.id === "university";
                const visibleOptions = isUniGroup && filteredUniSearch
                  ? group.options.filter(
                      (o) =>
                        o.labelAr.toLowerCase().includes(filteredUniSearch) ||
                        o.labelEn.toLowerCase().includes(filteredUniSearch) ||
                        (o.subLabelAr?.toLowerCase().includes(filteredUniSearch) ?? false) ||
                        (o.subLabelEn?.toLowerCase().includes(filteredUniSearch) ?? false)
                    )
                  : group.options;

                return (
                  <div
                    key={group.id}
                    className={`rounded-2xl border transition-colors ${
                      hasSelectedInGroup
                        ? "border-violet-500/55 bg-violet-500/[0.06]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)]/70"
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`track-group-toggle-${group.id}`}
                      onClick={() =>
                        handleToggleGroup(
                          group.id as Exclude<QuizTrackGroupId, "professional">
                        )
                      }
                      aria-expanded={isExpanded}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-[var(--text-primary)]">
                            {isAr ? group.titleAr : group.titleEn}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                            {isAr ? group.badgeAr : group.badgeEn}
                          </span>
                          {hasSelectedInGroup && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/18 text-emerald-700 dark:text-emerald-300">
                              {isAr ? "مختار" : "Active"}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {isAr ? group.descriptionAr : group.descriptionEn}
                        </p>
                      </div>
                      <span className="w-8 h-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--text-secondary)]">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-[var(--border-subtle)]">
                        {isUniGroup && (
                          <div className="relative pt-1">
                            <Search className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3 mt-0.5 pointer-events-none" />
                            <input
                              type="text"
                              data-testid="university-search-input"
                              value={uniSearch}
                              onChange={(e) => setUniSearch(e.target.value)}
                              placeholder={
                                isAr
                                  ? "ابحث في الكليات والتخصصات (مثال: طب، هندسة، حاسبات، حقوق)..."
                                  : "Search faculties (e.g. Medicine, Engineering, Law)..."
                              }
                              className="w-full h-10 rounded-xl zorvia-input ps-9 pe-3 text-xs sm:text-sm"
                            />
                          </div>
                        )}

                        {/* Pure Vertical List of Grades / Faculties */}
                        <div
                          className={`flex flex-col gap-1.5 ${
                            isUniGroup ? "max-h-[360px] overflow-y-auto pe-1" : ""
                          }`}
                        >
                          {visibleOptions.map((opt) => {
                            const active = selectedTrackId === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid={`track-option-${opt.id}`}
                                onClick={() => handleSelectTrack(opt.id)}
                                className={`w-full px-3.5 py-2.5 rounded-xl border text-start flex items-center justify-between gap-3 transition cursor-pointer ${
                                  active
                                    ? "bg-violet-600/20 border-violet-500/80 text-[var(--text-primary)]"
                                    : "bg-[var(--bg-surface)]/75 border-[var(--border-subtle)] hover:border-violet-400/50 text-[var(--text-primary)]"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs sm:text-sm font-bold">
                                    {isAr ? opt.labelAr : opt.labelEn}
                                  </div>
                                  {(opt.subLabelAr || opt.subLabelEn) && (
                                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                                      {isAr ? opt.subLabelAr : opt.subLabelEn}
                                    </div>
                                  )}
                                </div>
                                <span
                                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition ${
                                    active
                                      ? "bg-violet-600 border-violet-500 text-white"
                                      : "border-[var(--border-glass)]"
                                  }`}
                                >
                                  {active && <Check className="w-3.5 h-3.5" />}
                                </span>
                              </button>
                            );
                          })}
                          {isUniGroup && visibleOptions.length === 0 && (
                            <div className="text-center py-4 text-xs text-[var(--text-muted)]">
                              {isAr
                                ? "لا توجد كلية مطابقة للبحث — يمكنك اختيار «كليات أخرى / تخصص جامعي آخر» وكتابة تخصصك بدقة."
                                : "No matching faculty — select 'Other Faculty' and type your exact major."}
                            </div>
                          )}
                        </div>

                        {/* Exact Specialization Input for University Track */}
                        {isUniGroup && isUniversity && (
                          <div className="pt-2 space-y-1.5 border-t border-[var(--border-subtle)]">
                            <label
                              htmlFor="uni-specialization-input"
                              className="block text-xs font-bold text-emerald-700 dark:text-emerald-300"
                            >
                              {isAr
                                ? "التخصص الدقيق أو القسم (اختياري — يُوصى به لمطابقة أدق للأسئلة)"
                                : "Exact Department / Specialization (recommended for higher accuracy)"}
                            </label>
                            <input
                              id="uni-specialization-input"
                              data-testid="university-specialization-input"
                              type="text"
                              value={specialization}
                              onChange={(e) => setSpecialization(e.target.value)}
                              placeholder={
                                isAr
                                  ? "مثال: هندسة مدنية، باطنة وجراحة، علوم حاسب - شبكات، محاسبة، قانون جنائي..."
                                  : "e.g. Civil Engineering, Software Engineering, Accounting, Criminal Law..."
                              }
                              className="w-full h-11 rounded-xl zorvia-input px-3.5 text-xs sm:text-sm"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Special Option: Finished Studying & Working Now */}
              <div
                className={`rounded-2xl border transition-all ${
                  isProfessional
                    ? "border-emerald-500/75 bg-emerald-500/[0.08]"
                    : "border-emerald-500/35 bg-emerald-500/[0.03] hover:border-emerald-400/65"
                }`}
              >
                <button
                  type="button"
                  data-testid="track-professional-btn"
                  onClick={() => handleSelectTrack(PROFESSIONAL_TRACK_OPTION.id)}
                  className="w-full px-4 py-4 flex items-center justify-between gap-3 text-start cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isProfessional
                          ? "bg-emerald-500 text-white"
                          : "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300"
                      }`}
                    >
                      <Briefcase className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[var(--text-primary)]">
                          {isAr
                            ? PROFESSIONAL_TRACK_OPTION.labelAr
                            : PROFESSIONAL_TRACK_OPTION.labelEn}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/18 text-emerald-700 dark:text-emerald-300">
                          {isAr ? "خيار خاص · حتى 150 سؤالاً" : "Special · up to 150 Qs"}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {isAr
                          ? PROFESSIONAL_TRACK_OPTION.subLabelAr
                          : PROFESSIONAL_TRACK_OPTION.subLabelEn}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                      isProfessional
                        ? "bg-emerald-500 border-emerald-400 text-white"
                        : "border-emerald-500/45"
                    }`}
                  >
                    {isProfessional && <Check className="w-4 h-4" />}
                  </span>
                </button>

                {isProfessional && (
                  <div
                    data-testid="professional-panel"
                    className="px-4 pb-4 pt-3 border-t border-emerald-500/25 space-y-4"
                  >
                    {/* Open Free-Text Work Field Input (NO restricted options) */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="work-field-input"
                        className="block text-xs sm:text-sm font-extrabold text-[var(--text-primary)]"
                      >
                        {isAr ? "مجال العمل *" : "Work Field *"}
                      </label>
                      <input
                        ref={workFieldRef}
                        id="work-field-input"
                        data-testid="work-field-input"
                        type="text"
                        value={workField}
                        onChange={(e) => {
                          setWorkField(e.target.value);
                          setValidationError(null);
                        }}
                        placeholder={
                          isAr
                            ? "اكتب وظيفتك ومجال عملك بحرية (مثال: محاسب مالي، مهندس برمجيات، طبيب طوارئ، مدرس فيزياء، مدير مبيعات...)"
                            : "Type your job and career field freely (e.g. Financial Accountant, Software Engineer, ER Doctor...)"
                        }
                        className="w-full h-12 rounded-xl zorvia-input px-4 text-sm font-medium"
                      />
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {isAr
                          ? "حقل نصي مفتوح بالكامل بدون قوائم مقيدة لتحديد تخصصك المهني الدقيق."
                          : "Completely open free-text field with no restricted dropdown options."}
                      </p>
                    </div>

                    {/* Session Type Choice */}
                    <div className="space-y-2">
                      <div className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                        {isAr ? "نوع الجلسة:" : "Session Type:"}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          data-testid="session-type-quiz"
                          onClick={() => setWorkSessionType("professional_quiz")}
                          className={`p-3.5 rounded-2xl border text-start transition cursor-pointer flex items-start gap-3 ${
                            workSessionType === "professional_quiz"
                              ? "border-emerald-500/80 bg-emerald-500/16"
                              : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 hover:border-emerald-400/50"
                          }`}
                        >
                          <Target className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                              {isAr
                                ? "اختبار تفاعلي احترافي في مجاله"
                                : "Professional Interactive Quiz"}
                            </div>
                            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                              {isAr
                                ? "حتى 150 سؤالاً متنوعاً غير مكرر بنظام الاختيارات الصعبة المتشابهة الشبيهة بالامتحانات المهنية."
                                : "Up to 150 diverse, non-repeating items with close distractors modeled after professional exams."}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          data-testid="session-type-advice"
                          onClick={() => setWorkSessionType("practical_advice")}
                          className={`p-3.5 rounded-2xl border text-start transition cursor-pointer flex items-start gap-3 ${
                            workSessionType === "practical_advice"
                              ? "border-sky-500/80 bg-sky-500/16"
                              : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 hover:border-sky-400/50"
                          }`}
                        >
                          <MessageSquareText className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                              {isAr
                                ? "نصائح وشرح عملي متخصص في مجاله"
                                : "Specialized Practical Advice & Explanation"}
                            </div>
                            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                              {isAr
                                ? "جلسة توجيه وشرح تطبيقي عميق مصممة حول تحديات ومهارات مجال عملك اليومي."
                                : "Deep applied guidance and structured explanations tailored to your day-to-day work."}
                            </p>
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* SECTION 2: Curriculum Type & Language */}
          <section
            data-testid="quiz-section-curriculum"
            className="zorvia-glass rounded-3xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-sky-500/18 text-sky-600 dark:text-sky-300 text-xs font-extrabold flex items-center justify-center">
                2
              </span>
              <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                <Languages className="w-4 h-4 text-sky-500" />
                {isAr
                  ? "ثانياً: نوع التعليم ولغة المنهج"
                  : "Second: Education Type & Curriculum Language"}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="curriculum-arabic-btn"
                onClick={() => setCurriculumLang("arabic")}
                className={`p-4 rounded-2xl border text-start transition cursor-pointer flex items-center justify-between gap-3 ${
                  curriculumLang === "arabic"
                    ? "border-sky-500/80 bg-sky-500/15"
                    : "border-[var(--border-subtle)] bg-[var(--bg-input)]/70 hover:border-sky-400/50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/18 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-[var(--text-primary)]">
                      {isAr ? "تعليم عربي" : "Arabic Education"}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {isAr
                        ? "أسئلة ومصطلحات مطابقة تماماً للمناهج العربية"
                        : "Questions and terminology matching Arabic curricula"}
                    </div>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                    curriculumLang === "arabic"
                      ? "bg-sky-500 border-sky-400 text-white"
                      : "border-[var(--border-glass)]"
                  }`}
                >
                  {curriculumLang === "arabic" && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>

              <button
                type="button"
                data-testid="curriculum-foreign-btn"
                onClick={() => setCurriculumLang("foreign")}
                className={`p-4 rounded-2xl border text-start transition cursor-pointer flex items-center justify-between gap-3 ${
                  curriculumLang === "foreign"
                    ? "border-violet-500/80 bg-violet-500/15"
                    : "border-[var(--border-subtle)] bg-[var(--bg-input)]/70 hover:border-violet-400/50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-violet-500/18 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
                    <Globe2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-[var(--text-primary)]">
                      {isAr ? "تعليم لغات (أجنبي)" : "Languages / Foreign Education"}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {isAr
                        ? "مصطلحات علمية وأسئلة مطابقة لمدارس وجامعات اللغات"
                        : "Scientific terms matching international / language programs"}
                    </div>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                    curriculumLang === "foreign"
                      ? "bg-violet-600 border-violet-400 text-white"
                      : "border-[var(--border-glass)]"
                  }`}
                >
                  {curriculumLang === "foreign" && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>
            </div>
          </section>

          {/* SECTION 3: Exact Topic / Lesson Input */}
          <section
            data-testid="quiz-section-topic"
            className="zorvia-glass rounded-3xl p-4 sm:p-6 space-y-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-amber-500/18 text-amber-600 dark:text-amber-300 text-xs font-extrabold flex items-center justify-center">
                    3
                  </span>
                  <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    {isAr
                      ? isAdviceMode
                        ? "ثالثاً: الموضوع أو التحدي المطلوب نصائح وشرحاً حوله"
                        : "ثالثاً: الموضوع أو الدرس المطلوب الاختبار فيه"
                      : isAdviceMode
                        ? "Third: Exact Topic or Challenge for Practical Advice"
                        : "Third: Exact Lesson, Chapter, or Topic"}
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {isAr
                    ? "اكتب عنوان الدرس أو الفصل أو النقاط المحددة بدقة كاملة."
                    : "Write the exact lesson, chapter, or concepts you want to be tested on."}
                </p>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                {isAr
                  ? "يُمنع توليد أسئلة عشوائية خارج ما تكتبه"
                  : "Strict scope: no random off-topic questions"}
              </span>
            </div>

            <textarea
              ref={topicRef}
              data-testid="quiz-topic-input"
              rows={3}
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                setValidationError(null);
              }}
              placeholder={
                isProfessional
                  ? isAdviceMode
                    ? isAr
                      ? "مثال: كيفية إعداد التقارير المالية الشهرية بسرعة ودقة واكتشاف فروقات الموازنة..."
                      : "e.g. How to prepare accurate monthly financial reports and reconcile variance..."
                    : isAr
                      ? "مثال: معايير المحاسبة الدولية IFRS 15 للاعتراف بالإيرادات وحالات التطبيق العملية..."
                      : "e.g. IFRS 15 revenue recognition standards and practical edge cases..."
                  : isAr
                    ? "مثال: الفصل الثاني - قانون أوم للدوائر المغلقة وتوصيل المقاومات على التوالي والتوازي..."
                    : "e.g. Chapter 2 — Ohm's law for closed circuits and series/parallel resistors..."
              }
              className="w-full rounded-2xl zorvia-input px-4 py-3 text-sm leading-relaxed resize-y min-h-[96px]"
            />

            {context?.notebookTitle && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const suggested = context.subjectTag
                      ? `${context.notebookTitle} (${context.subjectTag})`
                      : context.notebookTitle ?? "";
                    setTopic(suggested);
                    setValidationError(null);
                  }}
                  className="px-3 py-1.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-glass)] hover:border-violet-400/65 text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-semibold transition cursor-pointer"
                >
                  {isAr
                    ? `استخدام عنوان الدفتر المفتوح: «${context.notebookTitle}»`
                    : `Use open notebook title: "${context.notebookTitle}"`}
                </button>
              </div>
            )}
          </section>

          {/* SECTION 4: 5 Progressive Difficulty Levels */}
          <section
            data-testid="quiz-section-difficulty"
            className="zorvia-glass rounded-3xl p-4 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-rose-500/18 text-rose-600 dark:text-rose-300 text-xs font-extrabold flex items-center justify-center">
                  4
                </span>
                <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-rose-500" />
                  {isAr
                    ? "رابعاً: مستوى الصعوبة (5 مستويات متدرجة)"
                    : "Fourth: Difficulty Level (5 Progressive Tiers)"}
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {isAr
                  ? "يؤثر مستوى الصعوبة مباشرة في عمق الأسئلة ومعامل الوقت المحسوب تلقائياً لكل سؤال في حدود منهج مرحلتك"
                  : "Difficulty directly controls question depth and the automatic per-question exam timer"}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {QUIZ_DIFFICULTY_LEVELS.map((lvl) => {
                const active = difficulty === lvl.id;
                const minsPerQ = lvl.secondsPerQuestion / 60;
                const perQText = isAr
                  ? lvl.secondsPerQuestion < 60
                    ? `${lvl.secondsPerQuestion} ث / سؤال`
                    : Number.isInteger(minsPerQ)
                      ? `${minsPerQ} د / سؤال`
                      : `${minsPerQ.toFixed(1)} د / سؤال`
                  : lvl.secondsPerQuestion < 60
                    ? `${lvl.secondsPerQuestion}s / Q`
                    : Number.isInteger(minsPerQ)
                      ? `${minsPerQ} min / Q`
                      : `${minsPerQ.toFixed(1)} min / Q`;

                return (
                  <button
                    key={lvl.id}
                    type="button"
                    data-testid={`difficulty-btn-${lvl.id}`}
                    onClick={() => setDifficulty(lvl.id)}
                    className={`p-3.5 rounded-2xl border text-start flex flex-col justify-between gap-2.5 transition cursor-pointer ${
                      active
                        ? lvl.selectedBorderClass
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)]/70 hover:border-[var(--border-glass-hover)]"
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[var(--text-primary)]">
                          {isAr ? lvl.labelAr : lvl.labelEn}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black font-mono ${lvl.accentClass}`}
                        >
                          {isAr ? lvl.badgeAr : lvl.badgeEn}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                        {isAr ? lvl.descriptionAr : lvl.descriptionEn}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-bold text-[var(--text-muted)]">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {perQText}
                      </span>
                      {active && (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* SECTION 5: Question Count & Realistic Auto-Calculated Timer */}
          <section
            data-testid="quiz-section-count-timer"
            className="zorvia-glass rounded-3xl p-4 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-emerald-500/18 text-emerald-600 dark:text-emerald-300 text-xs font-extrabold flex items-center justify-center">
                    5
                  </span>
                  <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                    <Timer className="w-4 h-4 text-emerald-500" />
                    {isAr
                      ? "خامساً: عدد الأسئلة والوقت المحسوب تلقائياً"
                      : "Fifth: Question Count & Auto-Calculated Exam Timer"}
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {isProfessional
                    ? isAr
                      ? "مسار العمل الاحترافي: من 10 أسئلة (حد أدنى) حتى 150 سؤالاً (حد أقصى) متنوعة وغير مكررة"
                      : "Working professionals track: 10 min to 150 max diverse, non-repeating questions"
                    : isAr
                      ? "مسار الطلاب: من 10 أسئلة (حد أدنى) حتى 300 سؤال (حد أقصى)"
                      : "Student track: 10 min to 300 max questions"}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-500/14 border border-emerald-500/30 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 font-mono">
                {isAr
                  ? `${QUIZ_MIN_QUESTIONS} — ${maxQuestions} سؤالاً`
                  : `${QUIZ_MIN_QUESTIONS} — ${maxQuestions} Qs`}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Count Controls */}
              <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-input)]/80 border border-[var(--border-subtle)] p-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[var(--text-secondary)]">
                      {isAr ? "عدد الأسئلة المختار" : "Selected Questions"}
                    </div>
                    <div className="text-2xl font-black text-[var(--text-primary)] font-mono mt-0.5">
                      {safeQuestionCount}{" "}
                      <span className="text-xs font-bold text-[var(--text-muted)]">
                        {isAr ? "سؤال" : "questions"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="question-count-minus"
                      onClick={() => handleQuestionCountChange(safeQuestionCount - 5)}
                      disabled={safeQuestionCount <= QUIZ_MIN_QUESTIONS}
                      aria-label={isAr ? "تقليل الأسئلة" : "Decrease questions"}
                      className="w-10 h-10 rounded-xl zorvia-glass flex items-center justify-center cursor-pointer disabled:opacity-40"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      data-testid="question-count-input"
                      min={QUIZ_MIN_QUESTIONS}
                      max={maxQuestions}
                      value={countInputDraft ?? String(safeQuestionCount)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setCountInputDraft(raw);
                        if (raw.trim() === "") return;
                        const num = Number(raw);
                        if (
                          Number.isFinite(num) &&
                          num >= QUIZ_MIN_QUESTIONS &&
                          num <= maxQuestions
                        ) {
                          setQuestionCount(Math.round(num));
                        }
                      }}
                      onBlur={() => {
                        if (countInputDraft === null) return;
                        const num = Number(countInputDraft);
                        if (countInputDraft.trim() === "" || !Number.isFinite(num)) {
                          setQuestionCount(QUIZ_MIN_QUESTIONS);
                        } else {
                          setQuestionCount(clampQuestionCount(num, isProfessional));
                        }
                        setCountInputDraft(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-20 h-10 rounded-xl zorvia-input text-center font-mono font-extrabold text-sm"
                    />
                    <button
                      type="button"
                      data-testid="question-count-plus"
                      onClick={() => handleQuestionCountChange(safeQuestionCount + 5)}
                      disabled={safeQuestionCount >= maxQuestions}
                      aria-label={isAr ? "زيادة الأسئلة" : "Increase questions"}
                      className="w-10 h-10 rounded-xl zorvia-glass flex items-center justify-center cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Range Slider */}
                <div className="space-y-1.5">
                  <input
                    type="range"
                    data-testid="question-count-slider"
                    min={QUIZ_MIN_QUESTIONS}
                    max={maxQuestions}
                    step={5}
                    value={safeQuestionCount}
                    onChange={(e) => handleQuestionCountChange(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer h-2 rounded-lg"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-[var(--text-muted)]">
                    <span>{QUIZ_MIN_QUESTIONS}</span>
                    <span>{Math.round(maxQuestions / 2)}</span>
                    <span>{maxQuestions}</span>
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap gap-2">
                  {presets.map((n) => (
                    <button
                      key={n}
                      type="button"
                      data-testid={`question-preset-${n}`}
                      onClick={() => handleQuestionCountChange(n)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold font-mono border transition cursor-pointer ${
                        safeQuestionCount === n
                          ? "bg-emerald-500 text-white border-emerald-400"
                          : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-emerald-400/60"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Realistic Auto-Calculated Timer Panel */}
              <div
                data-testid="quiz-timer-display"
                className="lg:col-span-5 rounded-2xl border border-emerald-500/35 bg-gradient-to-b from-emerald-500/[0.12] to-transparent p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Timer className="w-4 h-4" />
                    {isAr
                      ? isAdviceMode
                        ? "المدة المقترحة للجلسة"
                        : "التايمر المحسوب تلقائياً"
                      : "Auto-Calculated Timer"}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    {isAr ? difficultyMeta.labelAr : difficultyMeta.labelEn} (
                    {isAr ? difficultyMeta.badgeAr : difficultyMeta.badgeEn})
                  </span>
                </div>

                <div className="text-center py-2">
                  <div
                    dir="ltr"
                    data-testid="quiz-timer-clock"
                    className="text-4xl sm:text-[42px] font-black font-mono tracking-wider text-[var(--text-primary)] tabular-nums"
                  >
                    {duration.clockText}
                  </div>
                  <div
                    data-testid="quiz-timer-human"
                    className="text-sm font-bold text-emerald-700 dark:text-emerald-300 mt-1"
                  >
                    {isAr ? duration.humanTextAr : duration.humanTextEn}
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--bg-surface)]/80 border border-[var(--border-subtle)] px-3 py-2 text-[11px] text-[var(--text-secondary)] text-center font-medium">
                  {isAr
                    ? `${safeQuestionCount} سؤال × ${difficultyMeta.badgeAr.replace(" / سؤال", "")} (${difficultyMeta.secondsPerQuestion} ثانية) = ${duration.humanTextAr}`
                    : `${safeQuestionCount} Qs × ${difficultyMeta.badgeEn.replace("/Q", "")} (${difficultyMeta.secondsPerQuestion}s) = ${duration.humanTextEn}`}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Persistent Sticky Bottom Action Bar (Android nav-bar & safe-area safe) */}
      <footer className="relative z-20 shrink-0 border-t border-[var(--border-glass)] bg-[var(--bg-sidebar)] backdrop-blur-xl px-3 sm:px-6 pt-3 pb-[max(4rem,calc(1.25rem+env(safe-area-inset-bottom,0px)))] sm:py-3.5 overflow-x-hidden">
        <div className="max-w-5xl mx-auto w-full flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold text-[var(--text-secondary)] min-w-0 max-w-full">
            <span className="px-2.5 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[var(--text-primary)] truncate max-w-[165px] sm:max-w-[220px]">
              {isAr ? selectedTrack.labelAr : selectedTrack.labelEn}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] shrink-0">
              {curriculumLang === "arabic"
                ? isAr
                  ? "عربي"
                  : "AR"
                : isAr
                  ? "لغات"
                  : "EN/Lang"}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] shrink-0">
              {isAr ? difficultyMeta.labelAr : difficultyMeta.labelEn}
            </span>
            <span
              dir="ltr"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/14 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-mono shrink-0"
            >
              {safeQuestionCount}Q · {duration.clockText}
            </span>
          </div>

          <button
            type="button"
            data-testid="quiz-start-exam-btn"
            disabled={isGenerating}
            onClick={() => void handleStartExam()}
            className="zorvia-btn-primary h-11 px-5 sm:px-6 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer shrink-0 w-full sm:w-auto justify-center disabled:opacity-60"
          >
            {isGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Target className="w-4 h-4" />
            )}
            <span>
              {isAr
                ? isAdviceMode
                  ? "ابدأ جلسة النصائح والشرح الآن"
                  : "ابدأ الاختبار الآن"
                : isAdviceMode
                  ? "Start Advice Session"
                  : "Start Exam Now"}
            </span>
          </button>
        </div>
      </footer>

      {/* Live Multi-Model Parallel Burst Generation Progress Overlay */}
      {isGenerating && generationProgress && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="quiz-generating-overlay"
          className="fixed inset-0 z-[140] bg-[var(--bg-canvas)]/95 backdrop-blur-xl flex items-center justify-center p-4"
        >
          <div className="zorvia-glass rounded-3xl max-w-lg w-full p-6 sm:p-7 space-y-5 border border-violet-500/45 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-violet-600/20 border border-violet-400/40 text-violet-400 flex items-center justify-center shrink-0">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-black text-[var(--text-primary)]">
                    {isAr
                      ? "توليد متوازي فائق السرعة"
                      : "Multi-Model Parallel Burst"}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {topic.trim()}
                  </p>
                </div>
              </div>
              <span
                data-testid="quiz-generation-elapsed"
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-mono font-bold text-emerald-500 tabular-nums"
              >
                <Clock className="w-3.5 h-3.5" />
                {elapsedGenSeconds}{isAr ? " ث" : "s"}
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold gap-2">
                <span className="text-[var(--text-secondary)] truncate">
                  {isAr ? generationProgress.statusLabelAr : generationProgress.statusLabelEn}
                </span>
                <span className="font-mono text-emerald-500 shrink-0 ms-2">
                  {generationProgress.percent}%
                </span>
              </div>
              <div className="w-full h-3 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-sky-500 to-violet-500 transition-all duration-300"
                  style={{ width: `${Math.max(4, generationProgress.percent)}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3">
                <div className="text-lg font-black font-mono text-emerald-500">
                  {generationProgress.generatedCount}/{generationProgress.targetCount}
                </div>
                <div className="text-[10px] font-semibold text-[var(--text-muted)] mt-0.5">
                  {isAr ? "أسئلة فريدة" : "Unique Qs"}
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3">
                <div className="text-lg font-black font-mono text-violet-400">
                  {generationProgress.duplicatesFiltered}
                </div>
                <div className="text-[10px] font-semibold text-[var(--text-muted)] mt-0.5">
                  {isAr ? "تكرارات مرفوضة" : "Dupes Blocked"}
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3">
                <div className="text-lg font-black font-mono text-sky-400">
                  {generationProgress.visualsAttached}
                </div>
                <div className="text-[10px] font-semibold text-[var(--text-muted)] mt-0.5">
                  {isAr ? "مخططات SVG وصور" : "SVG & Visuals"}
                </div>
              </div>
            </div>

            {generationProgress.activeModels.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {generationProgress.activeModels.slice(0, 6).map((modelName) => (
                  <span
                    key={modelName}
                    dir="ltr"
                    className="px-2 py-0.5 rounded-full bg-violet-500/12 border border-violet-500/30 text-[10px] font-mono font-bold text-violet-600 dark:text-violet-300"
                  >
                    {modelName}
                  </span>
                ))}
              </div>
            )}

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-200 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? "سيفتح الامتحان بالعدد الكامل فور اكتمال جميع الدفعات المتوازية — ولا يُخصم رصيد إلا بعد الجاهزية التامة."
                  : "The exam launches with the full count once all parallel batches finish — quota is deducted only when ready."}
              </span>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                data-testid="quiz-cancel-generation-btn"
                onClick={handleCancelGeneration}
                className="h-9 px-4 rounded-xl zorvia-glass hover:border-rose-400/50 text-xs font-bold cursor-pointer"
              >
                {isAr ? "إلغاء التوليد" : "Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

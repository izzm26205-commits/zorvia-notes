"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Grid3X3,
  Image as ImageIcon,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
  Timer,
  X,
} from "lucide-react";
import type {
  PracticalAdviceSessionData,
  QuizSessionData,
} from "@/lib/ai/testYourselfGenerator";
import { getDifficultyById } from "@/lib/quiz/testYourselfConfig";
import {
  DiagramSvgCard,
  QuestionVisualCard,
  formatCountdownClock,
} from "@/components/quiz/TestYourselfShared";
import {
  TestYourselfResultsScreen,
  type ExamSubmissionReason,
} from "@/components/quiz/TestYourselfResultsScreen";

export interface TestYourselfExamRunnerProps {
  session: QuizSessionData;
  /** UI locale ("ar" | "en") */
  locale: "ar" | "en";
  /** Optional override for testing/custom timers (seconds). Defaults to session.blueprint.durationSeconds */
  durationSecondsOverride?: number;
  onExit: () => void;
  onNewExam: () => void;
}

type PaletteFilter = "all" | "answered" | "unanswered" | "flagged";

const OPTION_LETTERS_AR = ["أ", "ب", "ج", "د"] as const;
const OPTION_LETTERS_EN = ["A", "B", "C", "D"] as const;

export function TestYourselfExamRunner({
  session,
  locale,
  durationSecondsOverride,
  onExit,
  onNewExam,
}: TestYourselfExamRunnerProps) {
  const isUiAr = locale === "ar";
  const isCurriculumAr = session.blueprint.curriculumLanguage === "arabic";
  const optionLetters = isCurriculumAr ? OPTION_LETTERS_AR : OPTION_LETTERS_EN;
  const totalQuestions = session.questions.length;
  const initialDurationSeconds = Math.max(
    1,
    Math.round(durationSecondsOverride ?? session.blueprint.durationSeconds)
  );
  const diffMeta = getDifficultyById(session.blueprint.difficulty);

  // Accurate deadline-based timer so background tab throttling never drifts
  const startedAtRef = useRef<number>(0);
  const deadlineMsRef = useRef<number>(0);
  const autoSubmittedRef = useRef<boolean>(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(() => new Set());
  const [remainingSeconds, setRemainingSeconds] = useState(initialDurationSeconds);
  const [isLocked, setIsLocked] = useState(false);
  const [submissionReason, setSubmissionReason] = useState<ExamSubmissionReason | null>(null);
  const [finalElapsedSeconds, setFinalElapsedSeconds] = useState<number | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [paletteExpanded, setPaletteExpanded] = useState(false);
  const [paletteFilter, setPaletteFilter] = useState<PaletteFilter>("all");
  const [zoomedVisual, setZoomedVisual] = useState<{
    src: string;
    caption: string;
    credit: string;
  } | null>(null);

  const questionAreaRef = useRef<HTMLDivElement | null>(null);

  const finalizeExam = useCallback(
    (reason: ExamSubmissionReason) => {
      if (autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      setIsLocked(true);
      setSubmissionReason(reason);
      const elapsed =
        reason === "timeout"
          ? initialDurationSeconds
          : startedAtRef.current > 0
            ? Math.min(
                initialDurationSeconds,
                Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
              )
            : Math.max(1, initialDurationSeconds);
      setFinalElapsedSeconds(elapsed);
      setConfirmSubmitOpen(false);
      setConfirmExitOpen(false);
      if (reason === "timeout") {
        setRemainingSeconds(0);
      }
    },
    [initialDurationSeconds]
  );

  // Precise countdown tick using Date.now() delta (initialized inside effect for React purity)
  useEffect(() => {
    if (isLocked) return;
    if (startedAtRef.current === 0 || deadlineMsRef.current === 0) {
      startedAtRef.current = Date.now();
      deadlineMsRef.current = startedAtRef.current + initialDurationSeconds * 1000;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((deadlineMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(rem);
      if (rem <= 0) {
        finalizeExam("timeout");
      }
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [isLocked, initialDurationSeconds, finalizeExam]);

  // Reset scroll to top when moving to another question
  useEffect(() => {
    if (questionAreaRef.current) {
      questionAreaRef.current.scrollTop = 0;
    }
  }, [currentIndex, isLocked]);

  const currentQuestion = session.questions[currentIndex] ?? session.questions[0];

  const handleSelectOption = useCallback(
    (questionId: string, optionIdx: number) => {
      // Strictly ignore any change once exam is locked or timer reached 00:00
      if (
        isLocked ||
        autoSubmittedRef.current ||
        (deadlineMsRef.current > 0 && Date.now() >= deadlineMsRef.current)
      ) {
        return;
      }
      setAnswers((prev) => ({
        ...prev,
        [questionId]: optionIdx,
      }));
    },
    [isLocked]
  );

  const handleToggleFlag = useCallback(
    (questionId: string) => {
      if (isLocked) return;
      setFlaggedIds((prev) => {
        const next = new Set(prev);
        if (next.has(questionId)) next.delete(questionId);
        else next.add(questionId);
        return next;
      });
    },
    [isLocked]
  );

  // Keyboard shortcuts during live exam
  useEffect(() => {
    if (isLocked || confirmSubmitOpen || confirmExitOpen || zoomedVisual) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "ArrowRight") {
        setCurrentIndex((i) =>
          isUiAr ? Math.max(0, i - 1) : Math.min(totalQuestions - 1, i + 1)
        );
      } else if (e.key === "ArrowLeft") {
        setCurrentIndex((i) =>
          isUiAr ? Math.min(totalQuestions - 1, i + 1) : Math.max(0, i - 1)
        );
      } else if (["1", "2", "3", "4"].includes(e.key) && currentQuestion) {
        handleSelectOption(currentQuestion.id, Number(e.key) - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isLocked,
    confirmSubmitOpen,
    confirmExitOpen,
    zoomedVisual,
    isUiAr,
    totalQuestions,
    currentQuestion,
    handleSelectOption,
  ]);

  const answeredCount = useMemo(
    () =>
      session.questions.reduce(
        (acc, q) => (typeof answers[q.id] === "number" ? acc + 1 : acc),
        0
      ),
    [session.questions, answers]
  );
  const unansweredCount = totalQuestions - answeredCount;
  const isLastMinute = !isLocked && remainingSeconds > 0 && remainingSeconds <= 60;

  const filteredPaletteQuestions = useMemo(() => {
    return session.questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        const isAns = typeof answers[q.id] === "number";
        if (paletteFilter === "answered") return isAns;
        if (paletteFilter === "unanswered") return !isAns;
        if (paletteFilter === "flagged") return flaggedIds.has(q.id);
        return true;
      });
  }, [session.questions, answers, flaggedIds, paletteFilter]);

  const elapsedSeconds = useMemo(() => {
    if (submissionReason === "timeout") {
      return initialDurationSeconds;
    }
    if (finalElapsedSeconds !== null) {
      return finalElapsedSeconds;
    }
    return Math.max(0, initialDurationSeconds - remainingSeconds);
  }, [submissionReason, finalElapsedSeconds, initialDurationSeconds, remainingSeconds]);

  // Immediately render the full-screen Results & Detailed Review Screen once locked
  if (isLocked) {
    return (
      <TestYourselfResultsScreen
        session={session}
        answers={answers}
        locale={locale}
        submissionReason={submissionReason ?? "manual"}
        elapsedSeconds={elapsedSeconds}
        totalDurationSeconds={initialDurationSeconds}
        onNewExam={onNewExam}
        onExit={onExit}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isUiAr ? "شاشة الامتحان التفاعلي" : "Interactive Exam Runner"}
      data-testid="test-yourself-exam-runner"
      dir={isUiAr ? "rtl" : "ltr"}
      className="fixed inset-0 z-[130] w-full max-w-[100vw] h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
    >
      {/* Subtle Cosmic Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-60"
        style={{
          background:
            "radial-gradient(circle at 15% 10%, rgba(16, 185, 129, 0.14), transparent 36%), radial-gradient(circle at 85% 10%, rgba(124, 58, 237, 0.18), transparent 40%), radial-gradient(circle at 50% 92%, rgba(14, 165, 233, 0.12), transparent 42%)",
        }}
      />

      {/* Sticky Top Exam Header */}
      <header className="relative z-20 shrink-0 min-h-[68px] px-3 sm:px-6 py-2.5 border-b border-[var(--border-glass)] bg-[var(--bg-sidebar)] backdrop-blur-xl flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
              isLocked
                ? "bg-violet-500/20 border-violet-400/40 text-violet-300"
                : isLastMinute
                  ? "bg-rose-500/20 border-rose-400/50 text-rose-400 animate-pulse"
                  : "bg-emerald-500/18 border-emerald-500/35 text-emerald-500"
            }`}
          >
            {isLocked ? <Lock className="w-5 h-5" /> : <Timer className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-extrabold truncate max-w-[200px] sm:max-w-[340px]">
                {session.blueprint.topic}
              </h1>
              <span className="hidden md:inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                {isUiAr ? diffMeta.labelAr : diffMeta.labelEn}
              </span>
            </div>
            <div className="text-[11px] font-semibold text-[var(--text-secondary)] flex flex-wrap items-center gap-2">
              <span data-testid="exam-answered-counter">
                {isUiAr
                  ? `تمت الإجابة: ${answeredCount} / ${totalQuestions}`
                  : `Answered: ${answeredCount} / ${totalQuestions}`}
              </span>
              {session.isStreaming && (
                <span
                  data-testid="exam-background-streaming-badge"
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/35 text-violet-700 dark:text-violet-200 text-[10px] sm:text-[11px] font-bold"
                >
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                  <span>
                    {isUiAr
                      ? `جاري استكمال الأسئلة في الخلفية: ${totalQuestions}/${session.targetCount ?? session.blueprint.questionCount}`
                      : `Loading more in background: ${totalQuestions}/${session.targetCount ?? session.blueprint.questionCount}`}
                  </span>
                </span>
              )}
              {session.visualsCount > 0 && (
                <span className="hidden sm:inline-flex items-center gap-1 text-sky-400">
                  <ImageIcon className="w-3 h-3" />
                  {isUiAr ? `${session.visualsCount} صور/مخططات` : `${session.visualsCount} visuals`}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Accurate Countdown Timer Badge */}
          <div
            data-testid="exam-countdown-timer"
            data-last-minute={isLastMinute ? "true" : "false"}
            data-locked={isLocked ? "true" : "false"}
            className={`h-10 sm:h-11 px-3 sm:px-4 rounded-2xl border flex items-center gap-2 font-mono font-black text-base sm:text-lg tabular-nums transition-colors ${
              isLocked
                ? "bg-violet-500/15 border-violet-500/40 text-violet-300"
                : isLastMinute
                  ? "bg-rose-500/20 border-rose-500/80 text-rose-500 dark:text-rose-300 animate-pulse shadow-[0_0_24px_-6px_rgba(244,63,94,0.75)]"
                  : "bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span dir="ltr" data-testid="exam-timer-text">
              {formatCountdownClock(remainingSeconds)}
            </span>
          </div>

          {!isLocked && (
            <button
              type="button"
              data-testid="exam-submit-trigger-btn"
              onClick={() => setConfirmSubmitOpen(true)}
              className="h-10 sm:h-11 px-3.5 sm:px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition shadow-lg shadow-emerald-950/30"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isUiAr ? "إنهاء وتسليم الامتحان" : "Submit Exam"}
              </span>
              <span className="sm:hidden">{isUiAr ? "تسليم" : "Submit"}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="exam-exit-btn"
            onClick={() => (isLocked ? onExit() : setConfirmExitOpen(true))}
            aria-label={isUiAr ? "خروج" : "Exit"}
            className="h-10 sm:h-11 px-3 rounded-2xl zorvia-glass hover:border-rose-400/50 text-[var(--text-primary)] flex items-center gap-1 text-xs font-bold cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area: Live Exam */}
      <div
        ref={questionAreaRef}
        className="relative z-10 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 space-y-4 pb-28 [padding-bottom:calc(7rem+env(safe-area-inset-bottom,0px))] sm:pb-10">
            {/* Grounding info note when verified topic reference was used */}
            {(isUiAr ? session.groundingNoteAr : session.groundingNoteEn) && (
              <div className="rounded-2xl border border-sky-500/35 bg-sky-500/10 px-4 py-2.5 text-xs font-semibold text-sky-700 dark:text-sky-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{isUiAr ? session.groundingNoteAr : session.groundingNoteEn}</span>
              </div>
            )}

            {/* Quick Question Number Strip */}
            <section
              data-testid="exam-question-palette"
              className="zorvia-glass rounded-2xl p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: "all", labelAr: `الكل (${totalQuestions})`, labelEn: `All (${totalQuestions})` },
                      { id: "answered", labelAr: `المحلولة (${answeredCount})`, labelEn: `Answered (${answeredCount})` },
                      { id: "unanswered", labelAr: `غير المحلولة (${unansweredCount})`, labelEn: `Blank (${unansweredCount})` },
                      { id: "flagged", labelAr: `للمراجعة (${flaggedIds.size})`, labelEn: `Flagged (${flaggedIds.size})` },
                    ] as Array<{ id: PaletteFilter; labelAr: string; labelEn: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPaletteFilter(f.id)}
                      className={`px-2.5 py-1 rounded-full font-bold text-[11px] border cursor-pointer transition ${
                        paletteFilter === f.id
                          ? "bg-violet-600 text-white border-violet-500"
                          : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-violet-400/50"
                      }`}
                    >
                      {isUiAr ? f.labelAr : f.labelEn}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPaletteExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  {paletteExpanded
                    ? isUiAr
                      ? "شريط مدمج"
                      : "Compact"
                    : isUiAr
                      ? "عرض الكل"
                      : "Grid View"}
                </button>
              </div>

              <div
                className={
                  paletteExpanded
                    ? "grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 lg:grid-cols-15 gap-1.5 max-h-[220px] overflow-y-auto pe-1"
                    : "flex items-center gap-1.5 overflow-x-auto pb-1"
                }
              >
                {filteredPaletteQuestions.map(({ q, idx }) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = typeof answers[q.id] === "number";
                  const isFlagged = flaggedIds.has(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      data-testid={`exam-nav-q-${idx + 1}`}
                      onClick={() => setCurrentIndex(idx)}
                      className={`relative min-w-[38px] h-9 px-2 rounded-xl text-xs font-mono font-extrabold border flex items-center justify-center shrink-0 transition cursor-pointer ${
                        isCurrent
                          ? "bg-violet-600 text-white border-violet-300 shadow-[0_0_16px_-4px_rgba(139,92,246,0.9)]"
                          : isAnswered
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 border-emerald-500/55"
                            : "bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-violet-400/60"
                      }`}
                    >
                      <span>{idx + 1}</span>
                      {isFlagged && (
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full bg-amber-400 absolute -top-0.5 -end-0.5 border border-[var(--bg-canvas)]"
                        />
                      )}
                    </button>
                  );
                })}
                {filteredPaletteQuestions.length === 0 && (
                  <span className="text-[11px] text-[var(--text-muted)] py-1 px-2">
                    {isUiAr ? "لا توجد أسئلة ضمن هذا الفلتر." : "No questions match this filter."}
                  </span>
                )}
              </div>
            </section>

            {/* Active Question Card */}
            {currentQuestion && (
              <section
                data-testid="exam-active-question-card"
                dir={isCurriculumAr ? "rtl" : "ltr"}
                className="zorvia-glass rounded-3xl p-4 sm:p-6 lg:p-7 space-y-5"
              >
                {/* Question Meta Header */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      data-testid="exam-question-number-badge"
                      className="px-3 py-1 rounded-full bg-violet-600/20 border border-violet-500/45 text-violet-700 dark:text-violet-200 text-xs font-extrabold font-mono"
                    >
                      {isUiAr
                        ? `سؤال ${currentIndex + 1} من ${totalQuestions}`
                        : `Question ${currentIndex + 1} / ${totalQuestions}`}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-secondary)]">
                      {currentQuestion.conceptTag}
                    </span>
                    {typeof answers[currentQuestion.id] === "number" && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isUiAr ? "تمت الإجابة" : "Answered"}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="exam-flag-btn"
                    onClick={() => handleToggleFlag(currentQuestion.id)}
                    className={`h-8 px-3 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                      flaggedIds.has(currentQuestion.id)
                        ? "bg-amber-500/20 border-amber-400/70 text-amber-700 dark:text-amber-200"
                        : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-amber-400/50"
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>
                      {flaggedIds.has(currentQuestion.id)
                        ? isUiAr
                          ? "مميز للمراجعة"
                          : "Flagged"
                        : isUiAr
                          ? "تمييز للمراجعة"
                          : "Flag"}
                    </span>
                  </button>
                </div>

                {/* Question Text + Optional Side-by-Side Inline SVG Diagram or Smart Illustration */}
                <div
                  className={
                    currentQuestion.diagramSvg || currentQuestion.visual
                      ? "grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
                      : ""
                  }
                >
                  <div
                    className={
                      currentQuestion.diagramSvg || currentQuestion.visual
                        ? "lg:col-span-7 space-y-2"
                        : "space-y-2"
                    }
                  >
                    <h2
                      data-testid="exam-question-text"
                      className="text-base sm:text-lg lg:text-[21px] font-extrabold leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap"
                    >
                      {currentQuestion.question}
                    </h2>
                  </div>

                  {currentQuestion.diagramSvg ? (
                    <div className="lg:col-span-5">
                      <DiagramSvgCard
                        key={`${currentQuestion.id}-svg`}
                        diagramSvg={currentQuestion.diagramSvg}
                        conceptTag={currentQuestion.conceptTag}
                        isAr={isCurriculumAr}
                        onZoom={(src, caption, credit) =>
                          setZoomedVisual({ src, caption, credit })
                        }
                      />
                    </div>
                  ) : currentQuestion.visual ? (
                    <div className="lg:col-span-5">
                      <QuestionVisualCard
                        key={currentQuestion.id}
                        visual={currentQuestion.visual}
                        question={currentQuestion}
                        isAr={isCurriculumAr}
                        onZoom={(src, caption, credit) =>
                          setZoomedVisual({ src, caption, credit })
                        }
                      />
                    </div>
                  ) : null}
                </div>

                {/* 4 Organized Options (أ، ب، ج، د) with Clear ✅ Checkboxes */}
                <div
                  role="radiogroup"
                  aria-label={isUiAr ? "اختيارات الإجابة" : "Answer choices"}
                  className="space-y-3 pt-1"
                >
                  {currentQuestion.options.map((optionText, optIdx) => {
                    const selected = answers[currentQuestion.id] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-testid={`exam-option-${optIdx}`}
                        data-selected={selected ? "true" : "false"}
                        onClick={() => handleSelectOption(currentQuestion.id, optIdx)}
                        className={`w-full p-3.5 sm:p-4 rounded-2xl border-2 text-start flex items-center gap-3.5 transition-all cursor-pointer ${
                          selected
                            ? "border-emerald-500 bg-emerald-500/[0.14] shadow-[0_0_24px_-10px_rgba(16,185,129,0.65)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-input)]/75 hover:border-violet-400/65 hover:bg-[var(--bg-surface-hover)]"
                        }`}
                      >
                        {/* Explicit Checkbox beside every option displaying crisp check when selected */}
                        <span
                          aria-hidden="true"
                          data-testid={`exam-option-checkbox-${optIdx}`}
                          className={`w-8 h-8 rounded-xl border-2 flex items-center justify-center shrink-0 transition-all text-base font-black ${
                            selected
                              ? "bg-emerald-500 border-emerald-200 text-white shadow-sm"
                              : "bg-[var(--bg-surface)] border-[var(--border-glass)] text-transparent"
                          }`}
                        >
                          {selected ? (
                            <Check className="w-5 h-5 stroke-[3.5] text-white" />
                          ) : null}
                        </span>

                        {/* Letter Pill (أ، ب، ج، د / A, B, C, D) */}
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-sm font-black border ${
                            selected
                              ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-700 dark:text-emerald-200"
                              : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {optionLetters[optIdx]}
                        </span>

                        {/* Option Body */}
                        <span className="flex-1 text-sm sm:text-base font-bold text-[var(--text-primary)] leading-snug">
                          {optionText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
      </div>

      {/* Sticky Bottom Navigation Bar (only while exam is live) */}
      {!isLocked && (
        <footer className="relative z-20 shrink-0 border-t border-[var(--border-glass)] bg-[var(--bg-sidebar)] backdrop-blur-xl px-3 sm:px-6 pt-3 pb-[max(3.5rem,calc(0.85rem+env(safe-area-inset-bottom,0px)))] sm:py-3">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
            <button
              type="button"
              data-testid="exam-prev-btn"
              disabled={currentIndex <= 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="h-11 px-4 sm:px-5 rounded-2xl zorvia-glass text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              {isUiAr ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
              <span>{isUiAr ? "السؤال السابق" : "Previous"}</span>
            </button>

            <div className="hidden sm:flex flex-col items-center gap-1 flex-1 max-w-[300px]">
              <div className="w-full h-2 rounded-full bg-[var(--bg-input)] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-violet-500 transition-all duration-200"
                  style={{
                    width: `${Math.round((answeredCount / Math.max(1, totalQuestions)) * 100)}%`,
                  }}
                />
              </div>
              <span className="text-[11px] font-bold text-[var(--text-muted)] font-mono">
                {answeredCount} / {totalQuestions} ({Math.round((answeredCount / Math.max(1, totalQuestions)) * 100)}%)
              </span>
            </div>

            {currentIndex < totalQuestions - 1 ? (
              <button
                type="button"
                data-testid="exam-next-btn"
                onClick={() => setCurrentIndex((i) => Math.min(totalQuestions - 1, i + 1))}
                className="h-11 px-4 sm:px-5 rounded-2xl zorvia-btn-primary text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <span>{isUiAr ? "السؤال التالي" : "Next"}</span>
                {isUiAr ? (
                  <ChevronLeft className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
            ) : session.isStreaming ? (
              <button
                type="button"
                disabled
                data-testid="exam-waiting-next-btn"
                className="h-11 px-4 sm:px-5 rounded-2xl zorvia-glass border border-violet-500/40 text-violet-600 dark:text-violet-300 text-xs sm:text-sm font-extrabold flex items-center gap-2 opacity-85 cursor-wait"
              >
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{isUiAr ? "جاري تجهيز السؤال التالي..." : "Loading next..."}</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="exam-finish-last-btn"
                onClick={() => setConfirmSubmitOpen(true)}
                className="h-11 px-4 sm:px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{isUiAr ? "تسليم الامتحان" : "Submit Exam"}</span>
              </button>
            )}
          </div>
        </footer>
      )}

      {/* Submit Confirmation Modal */}
      {confirmSubmitOpen && !isLocked && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="exam-confirm-submit-modal"
          className="fixed inset-0 z-[150] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="zorvia-glass rounded-3xl max-w-md w-full p-6 space-y-4 border border-[var(--border-glass-hover)]">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                  {isUiAr ? "تأكيد إنهاء وتسليم الامتحان" : "Confirm Exam Submission"}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {isUiAr
                    ? "بعد التسليم سيتم إغلاق الامتحان وتجميد جميع إجاباتك فوراً والانتقال إلى شاشة التصحيح والنتيجة."
                    : "Once submitted, the exam locks immediately and transitions to the graded results screen."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/30 p-2.5">
                <div className="font-black font-mono text-lg text-emerald-500">{answeredCount}</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {isUiAr ? "محلول" : "Answered"}
                </div>
              </div>
              <div className="rounded-xl bg-amber-500/12 border border-amber-500/30 p-2.5">
                <div className="font-black font-mono text-lg text-amber-500">{unansweredCount}</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {isUiAr ? "بدون إجابة" : "Blank"}
                </div>
              </div>
              <div className="rounded-xl bg-violet-500/12 border border-violet-500/30 p-2.5">
                <div dir="ltr" className="font-black font-mono text-base text-violet-400 pt-0.5">
                  {formatCountdownClock(remainingSeconds)}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {isUiAr ? "الوقت المتبقي" : "Time Left"}
                </div>
              </div>
            </div>

            {unansweredCount > 0 && (
              <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {isUiAr
                    ? unansweredCount === 1
                      ? "لديك سؤال واحد لم تُجب عنه بعد — يمكنك العودة لتعديله قبل التسليم."
                      : unansweredCount === 2
                        ? "لديك سؤالان لم تُجب عنهما بعد — يمكنك العودة لتعديلهما قبل التسليم."
                        : unansweredCount <= 10
                          ? `لديك ${unansweredCount} أسئلة لم تُجب عنها بعد — يمكنك العودة لتعديلها قبل التسليم.`
                          : `لديك ${unansweredCount} سؤالاً لم تُجب عنها بعد — يمكنك العودة لتعديلها قبل التسليم.`
                    : unansweredCount === 1
                      ? "You still have 1 unanswered question."
                      : `You still have ${unansweredCount} unanswered questions.`}
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="exam-cancel-submit-btn"
                onClick={() => setConfirmSubmitOpen(false)}
                className="h-10 px-4 rounded-xl zorvia-glass text-xs font-bold cursor-pointer"
              >
                {isUiAr ? "العودة للامتحان" : "Back to Exam"}
              </button>
              <button
                type="button"
                data-testid="exam-confirm-submit-btn"
                onClick={() => finalizeExam("manual")}
                className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
              >
                {isUiAr ? "نعم، تسليم الآن" : "Yes, Submit Now"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {confirmExitOpen && !isLocked && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[150] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="zorvia-glass rounded-3xl max-w-sm w-full p-6 space-y-4 border border-rose-500/40">
            <h3 className="text-base font-extrabold text-[var(--text-primary)]">
              {isUiAr ? "مغادرة الامتحان الحالي؟" : "Leave Active Exam?"}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {isUiAr
                ? "إذا خرجت الآن فلن يتم حفظ تقدمك الحالي في هذا الامتحان. هل تريد تسليمه وتصحيحه بدلاً من ذلك؟"
                : "Exiting now discards your live progress. Would you prefer to submit and grade it instead?"}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="h-9 px-3.5 rounded-xl zorvia-glass text-xs font-bold cursor-pointer"
              >
                {isUiAr ? "متابعة الحل" : "Stay"}
              </button>
              <button
                type="button"
                onClick={onExit}
                className="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
              >
                {isUiAr ? "خروج" : "Leave"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image / Diagram Zoom Lightbox */}
      {zoomedVisual && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomedVisual(null)}
          className="fixed inset-0 z-[160] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl w-full rounded-3xl overflow-hidden bg-slate-950 border border-white/15 cursor-default"
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">{zoomedVisual.caption}</div>
                <div className="text-[11px] text-slate-400 truncate">{zoomedVisual.credit}</div>
              </div>
              <button
                type="button"
                onClick={() => setZoomedVisual(null)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center max-h-[78vh] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomedVisual.src}
                alt={zoomedVisual.caption}
                className="max-w-full max-h-[72vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Full-screen Practical Advice viewer for professionals choosing "practical_advice".
 */
export function PracticalAdviceRunner({
  data,
  locale,
  onClose,
  onNewSession,
}: {
  data: PracticalAdviceSessionData;
  locale: "ar" | "en";
  onClose: () => void;
  onNewSession: () => void;
}) {
  const isAr = locale === "ar";
  return (
    <div
      role="dialog"
      aria-modal="true"
      dir={isAr ? "rtl" : "ltr"}
      className="fixed inset-0 z-[130] w-full max-w-[100vw] h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
    >
      <header className="shrink-0 h-16 px-4 sm:px-6 border-b border-[var(--border-glass)] bg-[var(--bg-sidebar)] backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-extrabold truncate">{data.headline}</h1>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">
            {data.blueprint.workField}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onNewSession}
            className="h-9 px-3.5 rounded-xl zorvia-btn-primary text-xs font-bold cursor-pointer"
          >
            {isAr ? "جلسة جديدة" : "New Session"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 rounded-xl zorvia-glass text-xs font-bold cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-4xl mx-auto space-y-4 pb-28 [padding-bottom:calc(7rem+env(safe-area-inset-bottom,0px))] sm:pb-10">
          {data.sections.map((sec, i) => (
            <section key={i} className="zorvia-glass rounded-3xl p-5 space-y-3">
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                {i + 1}. {sec.title}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{sec.summary}</p>
              {sec.actionSteps.length > 0 && (
                <ul className="space-y-1.5 text-sm">
                  {sec.actionSteps.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{st}</span>
                    </li>
                  ))}
                </ul>
              )}
              {sec.pitfallToAvoid && (
                <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-200">
                  <strong>{isAr ? "تجنّب هذا الخطأ: " : "Pitfall to avoid: "}</strong>
                  {sec.pitfallToAvoid}
                </div>
              )}
            </section>
          ))}

          {data.goldenChecklist.length > 0 && (
            <section className="zorvia-glass rounded-3xl p-5 border border-emerald-500/40 bg-emerald-500/[0.06] space-y-2.5">
              <h3 className="text-sm font-extrabold text-emerald-600 dark:text-emerald-300">
                {isAr ? "قائمة التحقق الذهبية" : "Golden Checklist"}
              </h3>
              <ul className="space-y-1.5 text-sm">
                {data.goldenChecklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Grid3X3,
  Image as ImageIcon,
  Lock,
  Maximize2,
  RotateCcw,
  Send,
  ShieldCheck,
  Timer,
  X,
  XCircle,
} from "lucide-react";
import type {
  GeneratedQuizQuestion,
  PracticalAdviceSessionData,
  QuizSessionData,
} from "@/lib/ai/testYourselfGenerator";
import {
  generateSmartSvgDiagram,
  type QuestionVisualAsset,
} from "@/lib/ai/testYourselfVisuals";
import { getDifficultyById } from "@/lib/quiz/testYourselfConfig";

export interface TestYourselfExamRunnerProps {
  session: QuizSessionData;
  /** UI locale ("ar" | "en") */
  locale: "ar" | "en";
  /** Optional override for testing/custom timers (seconds). Defaults to session.blueprint.durationSeconds */
  durationSecondsOverride?: number;
  onExit: () => void;
  onNewExam: () => void;
}

type SubmissionReason = "manual" | "timeout";
type PaletteFilter = "all" | "answered" | "unanswered" | "flagged";
type ReviewFilter = "all" | "wrong" | "unanswered" | "correct";

const OPTION_LETTERS_AR = ["أ", "ب", "ج", "د"] as const;
const OPTION_LETTERS_EN = ["A", "B", "C", "D"] as const;

export function formatCountdownClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

function svgToDataUri(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

function QuestionVisualCard({
  visual,
  question,
  isAr,
  onZoom,
}: {
  visual: QuestionVisualAsset;
  question: GeneratedQuizQuestion;
  isAr: boolean;
  onZoom: (src: string, caption: string, credit: string) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const fallbackSvgUri = useMemo(() => {
    const svg =
      visual.svgMarkup ??
      generateSmartSvgDiagram(
        {
          kind:
            visual.kind === "photo" || visual.kind === "map"
              ? "diagram"
              : visual.kind,
          title: visual.caption || question.conceptTag,
          labels: [question.conceptTag],
        },
        isAr
      );
    return svgToDataUri(svg);
  }, [visual.svgMarkup, visual.kind, visual.caption, question.conceptTag, isAr]);

  const activeSrc =
    visual.imageUrl && !imgFailed ? visual.imageUrl : fallbackSvgUri;

  return (
    <figure
      data-testid="exam-question-visual"
      className="rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-input)]/80 overflow-hidden flex flex-col"
    >
      <div className="relative bg-slate-950/90 aspect-[16/10] flex items-center justify-center overflow-hidden group">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={activeSrc}
          alt={visual.alt || visual.caption}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
        />
        <button
          type="button"
          onClick={() => onZoom(activeSrc, visual.caption, visual.credit)}
          aria-label={isAr ? "تكبير الشكل التوضيحي" : "Zoom figure"}
          className="absolute bottom-2.5 end-2.5 h-8 px-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-white text-[11px] font-bold flex items-center gap-1.5 hover:bg-violet-600/90 transition cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>{isAr ? "تكبير" : "Zoom"}</span>
        </button>
      </div>
      <figcaption className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] flex items-start justify-between gap-2 text-[11px]">
        <div className="min-w-0">
          <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate">{visual.caption}</span>
          </div>
          <div className="text-[10px] text-[var(--text-muted)] mt-0.5 truncate">
            {imgFailed
              ? isAr
                ? "مخطط علمي مولّد ذكياً · Zorvia"
                : "Smart Educational Diagram · Zorvia"
              : visual.credit}
          </div>
        </div>
      </figcaption>
    </figure>
  );
}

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
  const startedAtRef = useRef<number>(Date.now());
  const deadlineMsRef = useRef<number>(startedAtRef.current + initialDurationSeconds * 1000);
  const autoSubmittedRef = useRef<boolean>(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(() => new Set());
  const [remainingSeconds, setRemainingSeconds] = useState(initialDurationSeconds);
  const [isLocked, setIsLocked] = useState(false);
  const [submissionReason, setSubmissionReason] = useState<SubmissionReason | null>(null);
  const [submittedAtMs, setSubmittedAtMs] = useState<number | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [paletteExpanded, setPaletteExpanded] = useState(false);
  const [paletteFilter, setPaletteFilter] = useState<PaletteFilter>("all");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [zoomedVisual, setZoomedVisual] = useState<{
    src: string;
    caption: string;
    credit: string;
  } | null>(null);

  const questionAreaRef = useRef<HTMLDivElement | null>(null);

  const finalizeExam = useCallback((reason: SubmissionReason) => {
    if (autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    setIsLocked(true);
    setSubmissionReason(reason);
    setSubmittedAtMs(Date.now());
    setConfirmSubmitOpen(false);
    setConfirmExitOpen(false);
    if (reason === "timeout") {
      setRemainingSeconds(0);
    }
  }, []);

  // Precise countdown tick using Date.now() delta
  useEffect(() => {
    if (isLocked) return;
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
  }, [isLocked, finalizeExam]);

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
      if (isLocked || autoSubmittedRef.current || Date.now() >= deadlineMsRef.current) {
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

  const grading = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    const rows = session.questions.map((q) => {
      const chosen = answers[q.id];
      const hasAnswer = typeof chosen === "number";
      const isCorrect = hasAnswer && chosen === q.correctIndex;
      if (!hasAnswer) blank += 1;
      else if (isCorrect) correct += 1;
      else wrong += 1;
      return { question: q, chosen: hasAnswer ? chosen : null, isCorrect };
    });
    const pct = totalQuestions > 0 ? Math.round((correct / totalQuestions) * 100) : 0;
    const elapsedSeconds = submittedAtMs
      ? Math.min(
          initialDurationSeconds,
          Math.max(1, Math.round((submittedAtMs - startedAtRef.current) / 1000))
        )
      : initialDurationSeconds - remainingSeconds;
    return { correct, wrong, blank, pct, rows, elapsedSeconds };
  }, [session.questions, answers, totalQuestions, submittedAtMs, initialDurationSeconds, remainingSeconds]);

  const filteredReviewRows = useMemo(() => {
    if (reviewFilter === "correct") return grading.rows.filter((r) => r.isCorrect);
    if (reviewFilter === "wrong") return grading.rows.filter((r) => r.chosen !== null && !r.isCorrect);
    if (reviewFilter === "unanswered") return grading.rows.filter((r) => r.chosen === null);
    return grading.rows;
  }, [grading.rows, reviewFilter]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isUiAr ? "شاشة الامتحان التفاعلي" : "Interactive Exam Runner"}
      data-testid="test-yourself-exam-runner"
      dir={isUiAr ? "rtl" : "ltr"}
      className="fixed inset-0 z-[130] w-screen h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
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
            <div className="text-[11px] font-semibold text-[var(--text-secondary)] flex items-center gap-2">
              <span data-testid="exam-answered-counter">
                {isUiAr
                  ? `تمت الإجابة: ${answeredCount} / ${totalQuestions}`
                  : `Answered: ${answeredCount} / ${totalQuestions}`}
              </span>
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

      {/* Main Content Area: Live Exam OR Locked Auto-Graded Result View */}
      <div
        ref={questionAreaRef}
        className="relative z-10 flex-1 overflow-y-auto overscroll-contain"
      >
        {!isLocked ? (
          <div className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 space-y-4 pb-10">
            {/* Grounding info note when verified topic reference was used */}
            {session.groundingNoteAr && (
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

                {/* Question Text + Optional Side-by-Side Smart Illustration */}
                <div
                  className={
                    currentQuestion.visual
                      ? "grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
                      : ""
                  }
                >
                  <div className={currentQuestion.visual ? "lg:col-span-7 space-y-2" : "space-y-2"}>
                    <h2
                      data-testid="exam-question-text"
                      className="text-base sm:text-lg lg:text-[21px] font-extrabold leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap"
                    >
                      {currentQuestion.question}
                    </h2>
                  </div>

                  {currentQuestion.visual && (
                    <div className="lg:col-span-5">
                      <QuestionVisualCard
                        visual={currentQuestion.visual}
                        question={currentQuestion}
                        isAr={isCurriculumAr}
                        onZoom={(src, caption, credit) =>
                          setZoomedVisual({ src, caption, credit })
                        }
                      />
                    </div>
                  )}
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
                        {/* Explicit Checkbox beside every option displaying ✅ when selected */}
                        <span
                          aria-hidden="true"
                          data-testid={`exam-option-checkbox-${optIdx}`}
                          className={`w-8 h-8 rounded-xl border-2 flex items-center justify-center shrink-0 transition-all text-base font-black ${
                            selected
                              ? "bg-emerald-500 border-emerald-300 text-white shadow-sm"
                              : "bg-[var(--bg-surface)] border-[var(--border-glass)] text-transparent"
                          }`}
                        >
                          {selected ? "✅" : ""}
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
        ) : (
          /* LOCKED AUTO-GRADED RESULT & READ-ONLY REVIEW SCREEN */
          <div
            data-testid="exam-result-view"
            className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-5 sm:py-7 space-y-5 pb-12"
          >
            {/* Lock / Timeout Banner */}
            <div
              data-testid="exam-lock-banner"
              className={`rounded-3xl p-5 sm:p-6 border flex flex-wrap items-center justify-between gap-4 ${
                submissionReason === "timeout"
                  ? "border-rose-500/60 bg-rose-500/12"
                  : "border-emerald-500/50 bg-emerald-500/10"
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                    submissionReason === "timeout"
                      ? "bg-rose-500/20 text-rose-500"
                      : "bg-emerald-500/20 text-emerald-500"
                  }`}
                >
                  {submissionReason === "timeout" ? (
                    <Lock className="w-6 h-6" />
                  ) : (
                    <Award className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg sm:text-xl font-black text-[var(--text-primary)]">
                    {submissionReason === "timeout"
                      ? isUiAr
                        ? "انتهى الوقت (00:00) — تم إغلاق الامتحان وتجميد الإجابات تلقائياً"
                        : "Time is up (00:00) — Exam auto-locked and answers frozen"
                      : isUiAr
                        ? "تم تسليم الامتحان وتجميد الإجابات بنجاح"
                        : "Exam submitted & answers locked"}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    {isUiAr
                      ? "تم تصحيح إجاباتك تلقائياً بناءً على نموذج الإجابة الرسمي. لا يُسمح بأي تعديل إضافي بعد الإغلاق."
                      : "Your answers have been automatically graded and locked in read-only mode."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="exam-new-quiz-btn"
                  onClick={onNewExam}
                  className="h-10 px-4 rounded-2xl zorvia-btn-primary text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {isUiAr ? "امتحان جديد" : "New Exam"}
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="h-10 px-4 rounded-2xl zorvia-glass text-xs font-bold cursor-pointer"
                >
                  {isUiAr ? "إغلاق" : "Close"}
                </button>
              </div>
            </div>

            {/* Score Summary KPI Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="zorvia-glass rounded-2xl p-4 text-center col-span-2 sm:col-span-1 border-violet-500/45">
                <div className="text-[11px] font-bold text-[var(--text-muted)]">
                  {isUiAr ? "النسبة النهائية" : "Final Score"}
                </div>
                <div
                  data-testid="exam-score-percent"
                  className="text-3xl font-black font-mono text-violet-600 dark:text-violet-300 mt-1"
                >
                  {grading.pct}%
                </div>
                <div className="text-xs font-bold text-[var(--text-secondary)] mt-0.5 font-mono">
                  {grading.correct} / {totalQuestions}
                </div>
              </div>
              <div className="zorvia-glass rounded-2xl p-4 text-center">
                <div className="text-[11px] font-bold text-[var(--text-muted)]">
                  {isUiAr ? "إجابات صحيحة" : "Correct"}
                </div>
                <div className="text-2xl font-black font-mono text-emerald-500 mt-1">
                  {grading.correct}
                </div>
              </div>
              <div className="zorvia-glass rounded-2xl p-4 text-center">
                <div className="text-[11px] font-bold text-[var(--text-muted)]">
                  {isUiAr ? "إجابات خاطئة" : "Wrong"}
                </div>
                <div className="text-2xl font-black font-mono text-rose-500 mt-1">
                  {grading.wrong}
                </div>
              </div>
              <div className="zorvia-glass rounded-2xl p-4 text-center">
                <div className="text-[11px] font-bold text-[var(--text-muted)]">
                  {isUiAr ? "بدون إجابة" : "Unanswered"}
                </div>
                <div className="text-2xl font-black font-mono text-amber-500 mt-1">
                  {grading.blank}
                </div>
              </div>
              <div className="zorvia-glass rounded-2xl p-4 text-center">
                <div className="text-[11px] font-bold text-[var(--text-muted)]">
                  {isUiAr ? "الزمن المستغرق" : "Time Used"}
                </div>
                <div
                  dir="ltr"
                  className="text-xl font-black font-mono text-sky-400 mt-1.5"
                >
                  {formatCountdownClock(grading.elapsedSeconds)}
                </div>
              </div>
            </div>

            {/* Review Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", labelAr: `مراجعة الكل (${totalQuestions})`, labelEn: `All (${totalQuestions})` },
                  { id: "wrong", labelAr: `الأخطاء فقط (${grading.wrong})`, labelEn: `Wrong (${grading.wrong})` },
                  { id: "unanswered", labelAr: `المتروكة (${grading.blank})`, labelEn: `Blank (${grading.blank})` },
                  { id: "correct", labelAr: `الصحيحة (${grading.correct})`, labelEn: `Correct (${grading.correct})` },
                ] as Array<{ id: ReviewFilter; labelAr: string; labelEn: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReviewFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition ${
                    reviewFilter === f.id
                      ? "bg-violet-600 text-white border-violet-400"
                      : "zorvia-glass text-[var(--text-secondary)]"
                  }`}
                >
                  {isUiAr ? f.labelAr : f.labelEn}
                </button>
              ))}
            </div>

            {/* Locked Read-Only Review List */}
            <div className="space-y-3.5">
              {filteredReviewRows.map(({ question: q, chosen, isCorrect }) => (
                <article
                  key={q.id}
                  dir={isCurriculumAr ? "rtl" : "ltr"}
                  className={`zorvia-glass rounded-3xl p-4 sm:p-5 space-y-3 border ${
                    chosen === null
                      ? "border-amber-500/35"
                      : isCorrect
                        ? "border-emerald-500/40"
                        : "border-rose-500/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-input)] text-xs font-mono font-extrabold">
                        #{q.index}
                      </span>
                      <span className="text-[11px] font-bold text-[var(--text-muted)]">
                        {q.conceptTag}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                        chosen === null
                          ? "bg-amber-500/18 text-amber-600 dark:text-amber-300"
                          : isCorrect
                            ? "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300"
                            : "bg-rose-500/18 text-rose-600 dark:text-rose-300"
                      }`}
                    >
                      {chosen === null ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {isUiAr ? "بدون إجابة" : "Unanswered"}
                        </>
                      ) : isCorrect ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isUiAr ? "إجابة صحيحة" : "Correct"}
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          {isUiAr ? "إجابة خاطئة" : "Incorrect"}
                        </>
                      )}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                    {q.question}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, idx) => {
                      const isUserPick = chosen === idx;
                      const isRightOpt = q.correctIndex === idx;
                      return (
                        <div
                          key={idx}
                          className={`p-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
                            isRightOpt
                              ? "border-emerald-500/70 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200"
                              : isUserPick && !isRightOpt
                                ? "border-rose-500/70 bg-rose-500/15 text-rose-700 dark:text-rose-200"
                                : "border-[var(--border-subtle)] bg-[var(--bg-input)]/60 text-[var(--text-secondary)]"
                          }`}
                        >
                          <span className="font-black shrink-0">{optionLetters[idx]}.</span>
                          <span className="flex-1">{opt}</span>
                          {isRightOpt && <Check className="w-4 h-4 shrink-0 text-emerald-400" />}
                          {isUserPick && !isRightOpt && <X className="w-4 h-4 shrink-0 text-rose-400" />}
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                    <strong className="text-[var(--text-primary)]">
                      {isUiAr ? "الشرح: " : "Explanation: "}
                    </strong>
                    {q.explanation}
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Navigation Bar (only while exam is live) */}
      {!isLocked && (
        <footer className="relative z-20 shrink-0 border-t border-[var(--border-glass)] bg-[var(--bg-sidebar)] backdrop-blur-xl px-3 sm:px-6 py-3">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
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
                    ? `لديك ${unansweredCount} أسئلة لم تُجب عنها بعد — يمكنك العودة لتعديلها قبل التسليم.`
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
      className="fixed inset-0 z-[130] w-screen h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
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
        <div className="max-w-4xl mx-auto space-y-4 pb-10">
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

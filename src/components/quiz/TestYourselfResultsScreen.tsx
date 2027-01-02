"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  Home,
  Lightbulb,
  ListChecks,
  Lock,
  RotateCcw,
  Sparkles,
  Target,
  X,
  XCircle,
} from "lucide-react";
import {
  cleanLatexToReadableMath,
  sanitizeBoardText,
} from "@/lib/ai/responseSanitizer";
import type {
  GeneratedQuizQuestion,
  QuizSessionData,
} from "@/lib/ai/testYourselfGenerator";
import { getDifficultyById } from "@/lib/quiz/testYourselfConfig";
import {
  DiagramSvgCard,
  QuestionVisualCard,
  formatCountdownClock,
} from "@/components/quiz/TestYourselfShared";

export type ExamSubmissionReason = "manual" | "timeout";
export type ResultsReviewFilter = "all" | "wrong" | "correct";
export type ResultsViewMode = "summary" | "review";

export interface GradedQuestionRow {
  question: GeneratedQuizQuestion;
  chosen: number | null;
  isCorrect: boolean;
  isUnanswered: boolean;
}

export interface ExamGradingSummary {
  total: number;
  correct: number;
  wrongOnly: number;
  unanswered: number;
  /** Combined wrong + unanswered count (all missed questions) */
  missedTotal: number;
  /** Exact percentage rounded to 1 decimal only when needed (e.g., 85 or 66.7) */
  exactPercent: number;
  percentDisplay: string;
  elapsedSeconds: number;
  totalDurationSeconds: number;
  rows: GradedQuestionRow[];
}

export interface TestYourselfResultsScreenProps {
  session: QuizSessionData;
  answers: Record<string, number>;
  locale: "ar" | "en";
  submissionReason: ExamSubmissionReason;
  elapsedSeconds: number;
  totalDurationSeconds: number;
  onNewExam: () => void;
  onExit: () => void;
}

const OPTION_LETTERS_AR = ["أ", "ب", "ج", "د"] as const;
const OPTION_LETTERS_EN = ["A", "B", "C", "D"] as const;

export function computeExamGrading(params: {
  questions: GeneratedQuizQuestion[];
  answers: Record<string, number>;
  elapsedSeconds: number;
  totalDurationSeconds: number;
}): ExamGradingSummary {
  const { questions, answers, elapsedSeconds, totalDurationSeconds } = params;
  let correct = 0;
  let wrongOnly = 0;
  let unanswered = 0;

  const rows: GradedQuestionRow[] = questions.map((q) => {
    const rawChosen = answers[q.id];
    const hasAnswer =
      typeof rawChosen === "number" &&
      Number.isInteger(rawChosen) &&
      rawChosen >= 0 &&
      rawChosen < q.options.length;
    const isCorrect = hasAnswer && rawChosen === q.correctIndex;
    if (!hasAnswer) {
      unanswered += 1;
    } else if (isCorrect) {
      correct += 1;
    } else {
      wrongOnly += 1;
    }
    return {
      question: q,
      chosen: hasAnswer ? rawChosen : null,
      isCorrect,
      isUnanswered: !hasAnswer,
    };
  });

  const total = questions.length;
  const rawPct = total > 0 ? (correct / total) * 100 : 0;
  const exactPercent = Math.round(rawPct * 10) / 10;
  const percentDisplay = Number.isInteger(exactPercent)
    ? `${exactPercent}%`
    : `${exactPercent.toFixed(1)}%`;

  const safeTotalDur = Math.max(1, Math.round(totalDurationSeconds));
  const safeElapsed = Math.min(safeTotalDur, Math.max(1, Math.round(elapsedSeconds)));

  return {
    total,
    correct,
    wrongOnly,
    unanswered,
    missedTotal: wrongOnly + unanswered,
    exactPercent,
    percentDisplay,
    elapsedSeconds: safeElapsed,
    totalDurationSeconds: safeTotalDur,
    rows,
  };
}

function cleanDisplayText(raw: string | undefined): string {
  if (!raw) return "";
  return sanitizeBoardText(cleanLatexToReadableMath(raw))
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function getScoreTier(pct: number) {
  if (pct >= 90) {
    return {
      gradeAr: "ممتاز · إتقان استثنائي",
      gradeEn: "Excellent · Mastery",
      messageAr:
        "أداء رائع ومشرّف للغاية! استيعابك للموضوع متين جداً — حافظ على هذا المستوى وواصل التميز.",
      messageEn:
        "Outstanding performance! You demonstrated deep mastery of this topic. Keep up the brilliant work!",
      strokeColor: "#10b981",
      badgeClass:
        "bg-emerald-500/18 border-emerald-500/45 text-emerald-700 dark:text-emerald-200",
      textClass: "text-emerald-600 dark:text-emerald-300",
    };
  }
  if (pct >= 80) {
    return {
      gradeAr: "جيد جداً · أداء متميز",
      gradeEn: "Very Good · Strong",
      messageAr:
        "نتيجة قوية جداً! أنت على بُعد خطوات قليلة من الدرجة النهائية — راجع الأخطاء البسيطة لتصل إلى 100%.",
      messageEn:
        "Very strong result! You are close to a perfect score — review the few missed items to hit 100%.",
      strokeColor: "#22c55e",
      badgeClass:
        "bg-emerald-500/16 border-emerald-500/40 text-emerald-700 dark:text-emerald-200",
      textClass: "text-emerald-600 dark:text-emerald-300",
    };
  }
  if (pct >= 70) {
    return {
      gradeAr: "جيد · في المسار الصحيح",
      gradeEn: "Good · Solid Progress",
      messageAr:
        "أداء جيد ومبشر! ركّز على قراءة الشرح التفصيلي للأسئلة الخاطئة لتثبيت القواعد الأساسية بشكل أقوى.",
      messageEn:
        "Solid progress! Study the detailed explanations for missed questions to lock in every core rule.",
      strokeColor: "#0ea5e9",
      badgeClass:
        "bg-sky-500/16 border-sky-500/40 text-sky-700 dark:text-sky-200",
      textClass: "text-sky-600 dark:text-sky-300",
    };
  }
  if (pct >= 50) {
    return {
      gradeAr: "مقبول · يحتاج مزيداً من المراجعة",
      gradeEn: "Fair · Keep Practicing",
      messageAr:
        "بداية موفقة! راجع الشرح التفصيلي لكل سؤال خاطئ أو متروك ثم أعد الاختبار لترفع نتيجتك بشكل ملحوظ.",
      messageEn:
        "Good effort! Go through each detailed explanation carefully, then retake a fresh exam to boost your score.",
      strokeColor: "#f59e0b",
      badgeClass:
        "bg-amber-500/18 border-amber-500/45 text-amber-700 dark:text-amber-200",
      textClass: "text-amber-600 dark:text-amber-300",
    };
  }
  return {
    gradeAr: "تحتاج لتأسيس ومراجعة شاملة",
    gradeEn: "Needs Focused Review",
    messageAr:
      "لا تيأس أبداً — الأخطاء هي أفضل معلم! افتح مراجعة الإجابات الآن واقرأ القواعد العلمية خطوة بخطوة ثم جرّب مجدداً.",
    messageEn:
      "Don't give up — every mistake builds clarity! Review the step-by-step explanations now and try again.",
    strokeColor: "#f43f5e",
    badgeClass:
      "bg-rose-500/16 border-rose-500/45 text-rose-700 dark:text-rose-200",
    textClass: "text-rose-600 dark:text-rose-300",
  };
}

function formatDurationHuman(seconds: number, isAr: boolean): string {
  const safe = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (isAr) {
    const parts: string[] = [];
    if (hrs > 0) parts.push(`${hrs} س`);
    if (mins > 0) parts.push(`${mins} د`);
    if (secs > 0 || parts.length === 0) parts.push(`${secs} ث`);
    return parts.join(" و ");
  }
  const parts: string[] = [];
  if (hrs > 0) parts.push(`${hrs}h`);
  if (mins > 0) parts.push(`${mins}m`);
  if (secs > 0 || parts.length === 0) parts.push(`${secs}s`);
  return parts.join(" ");
}

function buildDetailedExplanation(params: {
  row: GradedQuestionRow;
  optionLetters: readonly string[];
  topic: string;
  isCurriculumAr: boolean;
}): {
  briefCorrectText: string;
  whyWrongText: string;
  whyCorrectText: string;
  ruleOrStepsLines: string[];
} {
  const { row, optionLetters, topic, isCurriculumAr } = params;
  const q = row.question;
  const rightLetter = optionLetters[q.correctIndex] ?? "";
  const rightOptionText = cleanDisplayText(q.options[q.correctIndex]);
  const cleanExp = cleanDisplayText(q.explanation);
  const cleanBrief = cleanDisplayText(q.briefConfirmation);
  const cleanRule = cleanDisplayText(q.scientificRule);
  const cleanConcept = cleanDisplayText(q.conceptTag);

  const briefCorrectText =
    cleanBrief ||
    cleanExp ||
    (isCurriculumAr
      ? `إجابتك «${rightOptionText}» صحيحة 100% ومطابقة لمفهوم «${cleanConcept}».`
      : `Your choice "${rightOptionText}" is 100% correct and aligns with "${cleanConcept}".`);

  // Section 1: Why the student's chosen option is wrong (or unanswered)
  let whyWrongText = "";
  if (row.isUnanswered) {
    whyWrongText = isCurriculumAr
      ? `تم ترك هذا السؤال بدون اختيار إجابة قبل تسليم الامتحان أو انتهاء الوقت، لذلك احتُسب ضمن الأسئلة غير المحلولة وفقدت درجته. احرص دائماً على التحقق من شريط الأسئلة غير المحلولة قبل التسليم.`
      : `This question was left unanswered before submission/timeout, so it counted as incorrect. Always check the blank-questions filter before submitting.`;
  } else if (row.chosen !== null) {
    const wrongLetter = optionLetters[row.chosen] ?? "";
    const wrongOptionText = cleanDisplayText(q.options[row.chosen]);
    const aiNote = cleanDisplayText(q.wrongOptionNotes?.[row.chosen]);
    if (aiNote) {
      whyWrongText = isCurriculumAr
        ? `اختيارك (${wrongLetter}) «${wrongOptionText}» غير صحيح: ${aiNote}`
        : `Your choice (${wrongLetter}) "${wrongOptionText}" is incorrect: ${aiNote}`;
    } else {
      whyWrongText = isCurriculumAr
        ? `اختيارك (${wrongLetter}) «${wrongOptionText}» لا يحقق المعنى أو العلاقة العلمية المطلوبة في السؤال ضمن مفهوم «${cleanConcept}»، لأن الشرط الصحيح يؤدي مباشرةً إلى (${rightLetter}) «${rightOptionText}» وليس إلى هذا البديل.`
        : `Your choice (${wrongLetter}) "${wrongOptionText}" does not satisfy the scientific condition tested in "${cleanConcept}". Applying the correct relationship leads to (${rightLetter}) "${rightOptionText}" instead.`;
    }
  }

  // Section 2: What is the correct answer and why it is right
  const whyCorrectText = cleanExp
    ? isCurriculumAr
      ? `الإجابة الصحيحة هي (${rightLetter}) «${rightOptionText}». ${cleanExp}`
      : `The correct answer is (${rightLetter}) "${rightOptionText}". ${cleanExp}`
    : isCurriculumAr
      ? `الإجابة الصحيحة هي (${rightLetter}) «${rightOptionText}» لأنها الخيار الوحيد الذي يتطابق بدقة مع الحقائق العلمية لموضوع «${topic}» ومفهوم «${cleanConcept}».`
      : `The correct answer is (${rightLetter}) "${rightOptionText}" because it is the only option matching the verified principles of "${topic}" and "${cleanConcept}".`;

  // Section 3: Core scientific rule, law, or full math/chemistry solution steps
  let ruleLines: string[] = [];
  if (cleanRule) {
    ruleLines = cleanRule
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
  } else {
    const fallbackSentences = cleanExp
      .split(/(?<=[.!?؟])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 12);

    if (fallbackSentences.length > 0) {
      ruleLines = isCurriculumAr
        ? [
            `المفهوم الأساسي المرتبط بالسؤال: ${cleanConcept} — ضمن موضوع «${cleanDisplayText(topic)}».`,
            ...fallbackSentences.slice(0, 3),
            `الخلاصة المعتمدة للتطبيق: اربط معطيات السؤال مباشرةً بالقاعدة أعلاه للوصول إلى (${rightLetter}) «${rightOptionText}».`,
          ]
        : [
            `Core concept tested: ${cleanConcept} — within "${cleanDisplayText(topic)}".`,
            ...fallbackSentences.slice(0, 3),
            `Key takeaway: connect the question data directly to this rule to arrive at (${rightLetter}) "${rightOptionText}".`,
          ];
    } else {
      ruleLines = isCurriculumAr
        ? [
            `المفهوم الأساسي: ${cleanConcept} (ضمن ${cleanDisplayText(topic)}).`,
            `النتيجة العلمية المعتمدة: ${rightOptionText}.`,
          ]
        : [
            `Core concept: ${cleanConcept} (within ${cleanDisplayText(topic)}).`,
            `Verified conclusion: ${rightOptionText}.`,
          ];
    }
  }

  return {
    briefCorrectText,
    whyWrongText,
    whyCorrectText,
    ruleOrStepsLines: ruleLines,
  };
}

function CircularScoreRing({
  percent,
  percentDisplay,
  strokeColor,
  correctLabel,
  isAr,
}: {
  percent: number;
  percentDisplay: string;
  strokeColor: string;
  correctLabel: string;
  isAr: boolean;
}) {
  const size = 188;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={isAr ? `النسبة المئوية ${percentDisplay}` : `Score ${percentDisplay}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 drop-shadow-[0_0_24px_rgba(124,58,237,0.18)]"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        <span
          dir="ltr"
          data-testid="exam-score-percent"
          className="text-4xl font-black font-mono tracking-tight text-[var(--text-primary)] tabular-nums leading-none"
        >
          {percentDisplay}
        </span>
        <span className="mt-1.5 text-xs font-extrabold text-[var(--text-secondary)] font-mono">
          {correctLabel}
        </span>
      </div>
    </div>
  );
}

export function TestYourselfResultsScreen({
  session,
  answers,
  locale,
  submissionReason,
  elapsedSeconds,
  totalDurationSeconds,
  onNewExam,
  onExit,
}: TestYourselfResultsScreenProps) {
  const isUiAr = locale === "ar";
  const isCurriculumAr = session.blueprint.curriculumLanguage === "arabic";
  const optionLetters = isCurriculumAr ? OPTION_LETTERS_AR : OPTION_LETTERS_EN;
  const diffMeta = getDifficultyById(session.blueprint.difficulty);

  const [viewMode, setViewMode] = useState<ResultsViewMode>("summary");
  const [reviewFilter, setReviewFilter] = useState<ResultsReviewFilter>("all");
  const [zoomedVisual, setZoomedVisual] = useState<{
    src: string;
    caption: string;
    credit: string;
  } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const grading = useMemo(
    () =>
      computeExamGrading({
        questions: session.questions,
        answers,
        elapsedSeconds,
        totalDurationSeconds,
      }),
    [session.questions, answers, elapsedSeconds, totalDurationSeconds]
  );

  const tier = useMemo(
    () => getScoreTier(grading.exactPercent),
    [grading.exactPercent]
  );

  const filteredRows = useMemo(() => {
    if (reviewFilter === "correct") {
      return grading.rows.filter((r) => r.isCorrect);
    }
    if (reviewFilter === "wrong") {
      return grading.rows.filter((r) => !r.isCorrect);
    }
    return grading.rows;
  }, [grading.rows, reviewFilter]);

  const timeUsedPercent = Math.min(
    100,
    Math.max(2, Math.round((grading.elapsedSeconds / grading.totalDurationSeconds) * 100))
  );
  const correctBarPct =
    grading.total > 0 ? (grading.correct / grading.total) * 100 : 0;
  const wrongOnlyBarPct =
    grading.total > 0 ? (grading.wrongOnly / grading.total) * 100 : 0;
  const blankBarPct =
    grading.total > 0 ? (grading.unanswered / grading.total) * 100 : 0;

  const openReview = (filter: ResultsReviewFilter = "all", targetQuestionId?: string) => {
    setReviewFilter(filter);
    setViewMode("review");
    window.requestAnimationFrame(() => {
      if (targetQuestionId) {
        const el = document.getElementById(`review-card-${targetQuestionId}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
      }
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    });
  };

  const backToSummary = () => {
    setViewMode("summary");
    window.requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isUiAr ? "نتيجة الامتحان والمراجعة التفصيلية" : "Exam Results & Detailed Review"}
      data-testid="exam-result-view"
      dir={isUiAr ? "rtl" : "ltr"}
      className="fixed inset-0 z-[130] w-full max-w-[100vw] h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
    >
      {/* Ambient Cosmic Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-65"
        style={{
          background:
            "radial-gradient(circle at 12% 10%, rgba(16, 185, 129, 0.16), transparent 36%), radial-gradient(circle at 86% 12%, rgba(124, 58, 237, 0.2), transparent 40%), radial-gradient(circle at 50% 92%, rgba(14, 165, 233, 0.12), transparent 42%)",
        }}
      />

      {/* Sticky Top Header */}
      <header className="relative z-20 shrink-0 min-h-[68px] px-3 sm:px-6 py-2.5 border-b border-[var(--border-glass)] bg-[var(--bg-sidebar)] backdrop-blur-xl flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
              submissionReason === "timeout"
                ? "bg-rose-500/18 border-rose-400/50 text-rose-500 dark:text-rose-300"
                : "bg-emerald-500/18 border-emerald-500/40 text-emerald-600 dark:text-emerald-300"
            }`}
          >
            {submissionReason === "timeout" ? (
              <Lock className="w-5 h-5" />
            ) : (
              <Award className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-extrabold truncate max-w-[200px] sm:max-w-[360px]">
                {viewMode === "summary"
                  ? isUiAr
                    ? "تقرير النتيجة النهائية"
                    : "Final Results Report"
                  : isUiAr
                    ? "مراجعة الإجابات والشرح التفصيلي"
                    : "Answers Review & Detailed Explanations"}
              </h1>
              <span className="hidden md:inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                {isUiAr ? diffMeta.labelAr : diffMeta.labelEn}
              </span>
            </div>
            <div className="text-[11px] font-semibold text-[var(--text-secondary)] truncate max-w-[240px] sm:max-w-[420px]">
              {session.blueprint.topic}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {viewMode === "review" ? (
            <button
              type="button"
              data-testid="results-back-to-summary-btn"
              onClick={backToSummary}
              className="h-10 px-3 sm:px-4 rounded-2xl zorvia-glass hover:border-violet-400/60 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              {isUiAr ? (
                <ArrowRight className="w-3.5 h-3.5" />
              ) : (
                <ArrowLeft className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {isUiAr ? "ملخص النتيجة" : "Score Summary"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openReview("all")}
              className="h-10 px-3 sm:px-4 rounded-2xl zorvia-glass hover:border-emerald-400/60 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              <ListChecks className="w-4 h-4 text-emerald-500" />
              <span className="hidden sm:inline">
                {isUiAr ? "المراجعة التفصيلية" : "Review Answers"}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="results-home-header-btn"
            onClick={onExit}
            aria-label={isUiAr ? "العودة للرئيسية" : "Back to Home"}
            className="h-10 px-3 rounded-2xl zorvia-glass hover:border-rose-400/50 text-[var(--text-primary)] flex items-center gap-1.5 text-xs font-bold cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Scrollable Body */}
      <div
        ref={scrollContainerRef}
        className="relative z-10 flex-1 overflow-y-auto overscroll-contain"
      >
        {viewMode === "summary" ? (
          <div
            data-testid="results-summary-view"
            className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-5 sm:py-8 space-y-5 pb-28 [padding-bottom:calc(7rem+env(safe-area-inset-bottom,0px))] sm:pb-12"
          >
            {/* Lock / Submission Status Banner */}
            <div
              data-testid="exam-lock-banner"
              className={`rounded-3xl p-4 sm:p-5 border flex flex-wrap items-center justify-between gap-3 ${
                submissionReason === "timeout"
                  ? "border-rose-500/55 bg-rose-500/12"
                  : "border-emerald-500/45 bg-emerald-500/10"
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    submissionReason === "timeout"
                      ? "bg-rose-500/20 text-rose-500"
                      : "bg-emerald-500/20 text-emerald-500"
                  }`}
                >
                  {submissionReason === "timeout" ? (
                    <Lock className="w-5 h-5" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-0.5">
                  <div className="text-sm sm:text-base font-black text-[var(--text-primary)]">
                    {submissionReason === "timeout"
                      ? isUiAr
                        ? "انتهى الوقت (00:00) — تم تسليم الامتحان وتجميد الإجابات تلقائياً"
                        : "Time is up (00:00) — Exam auto-submitted & locked"
                      : isUiAr
                        ? "تم تسليم الامتحان وتصحيحه آلياً بدقة 100%"
                        : "Exam submitted & auto-graded with 100% accuracy"}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {isUiAr
                      ? "جميع الإجابات مجمّدة في وضع القراءة فقط. استعرض درجتك الكاملة أو افتح المراجعة والشرح التفصيلي لكل سؤال."
                      : "Answers are locked in read-only mode. Explore your full report or inspect detailed explanations for every question."}
                  </p>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full border text-xs font-extrabold ${tier.badgeClass}`}
              >
                {isUiAr ? tier.gradeAr : tier.gradeEn}
              </span>
            </div>

            {/* Hero Results Card with Animated Circular Progress Ring */}
            <section className="zorvia-glass rounded-3xl p-5 sm:p-8 border border-[var(--border-glass-hover)]">
              <div className="flex flex-col md:flex-row items-center gap-6 md:gap-9">
                <CircularScoreRing
                  percent={grading.exactPercent}
                  percentDisplay={grading.percentDisplay}
                  strokeColor={tier.strokeColor}
                  correctLabel={
                    isUiAr
                      ? `${grading.correct} من ${grading.total}`
                      : `${grading.correct} / ${grading.total}`
                  }
                  isAr={isUiAr}
                />

                <div className="flex-1 text-center md:text-start space-y-4 min-w-0 w-full">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/35 text-violet-700 dark:text-violet-200 text-xs font-extrabold">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{isUiAr ? "الدرجة النهائية" : "Final Score"}</span>
                    </div>
                    <h2
                      data-testid="exam-final-score-headline"
                      className="text-3xl sm:text-4xl font-black text-[var(--text-primary)] tracking-tight"
                    >
                      {isUiAr
                        ? `${grading.correct} من ${grading.total}`
                        : `${grading.correct} out of ${grading.total}`}
                    </h2>
                    <p
                      data-testid="exam-encouragement-message"
                      className="text-sm sm:text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-2xl"
                    >
                      {isUiAr ? tier.messageAr : tier.messageEn}
                    </p>
                  </div>

                  {/* Segmented Visual Accuracy Bar */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[var(--text-muted)]">
                      <span>
                        {isUiAr ? "توزيع الإجابات" : "Answer Breakdown"}
                      </span>
                      <span dir="ltr" className="font-mono">
                        ✅ {grading.correct} &nbsp;|&nbsp; ❌ {grading.missedTotal}
                      </span>
                    </div>
                    <div className="w-full h-3.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] overflow-hidden flex">
                      {correctBarPct > 0 && (
                        <div
                          className="h-full bg-emerald-500 transition-all duration-700"
                          style={{ width: `${correctBarPct}%` }}
                          title={isUiAr ? `صحيح: ${grading.correct}` : `Correct: ${grading.correct}`}
                        />
                      )}
                      {wrongOnlyBarPct > 0 && (
                        <div
                          className="h-full bg-rose-500 transition-all duration-700"
                          style={{ width: `${wrongOnlyBarPct}%` }}
                          title={isUiAr ? `خطأ: ${grading.wrongOnly}` : `Wrong: ${grading.wrongOnly}`}
                        />
                      )}
                      {blankBarPct > 0 && (
                        <div
                          className="h-full bg-rose-400/65 transition-all duration-700"
                          style={{ width: `${blankBarPct}%` }}
                          title={
                            isUiAr
                              ? `غير محلول: ${grading.unanswered}`
                              : `Unanswered: ${grading.unanswered}`
                          }
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 4 Key Result KPI Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Correct Answers (Green ✅) */}
              <div
                data-testid="results-kpi-correct"
                className="zorvia-glass rounded-2xl p-4 sm:p-5 border border-emerald-500/45 bg-emerald-500/[0.07] space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  <span>{isUiAr ? "الإجابات الصحيحة" : "Correct Answers"}</span>
                  <span className="text-base" aria-hidden="true">✅</span>
                </div>
                <div
                  data-testid="results-correct-count"
                  className="text-3xl font-black font-mono text-emerald-600 dark:text-emerald-400 tabular-nums"
                >
                  {grading.correct}
                </div>
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {isUiAr
                    ? `بنسبة ${grading.percentDisplay} من إجمالي الأسئلة`
                    : `${grading.percentDisplay} of all questions`}
                </div>
              </div>

              {/* Wrong & Unanswered (Red ❌) */}
              <div
                data-testid="results-kpi-wrong"
                className="zorvia-glass rounded-2xl p-4 sm:p-5 border border-rose-500/45 bg-rose-500/[0.07] space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-extrabold text-rose-700 dark:text-rose-300">
                  <span>
                    {isUiAr
                      ? "الخاطئة وغير المحلولة"
                      : "Wrong & Unanswered"}
                  </span>
                  <span className="text-base" aria-hidden="true">❌</span>
                </div>
                <div
                  data-testid="results-wrong-count"
                  className="text-3xl font-black font-mono text-rose-600 dark:text-rose-400 tabular-nums"
                >
                  {grading.missedTotal}
                </div>
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {grading.unanswered > 0
                    ? isUiAr
                      ? `${grading.wrongOnly} خاطئة · ${grading.unanswered} غير محلولة`
                      : `${grading.wrongOnly} wrong · ${grading.unanswered} blank`
                    : isUiAr
                      ? `${grading.wrongOnly} إجابة خاطئة · لا توجد أسئلة متروكة`
                      : `${grading.wrongOnly} wrong · 0 unanswered`}
                </div>
              </div>

              {/* Actual Time Spent vs Total Time */}
              <div
                data-testid="results-kpi-time"
                className="zorvia-glass rounded-2xl p-4 sm:p-5 border border-sky-500/40 bg-sky-500/[0.06] space-y-2"
              >
                <div className="flex items-center justify-between text-xs font-extrabold text-sky-700 dark:text-sky-300">
                  <span>{isUiAr ? "الوقت الفعلي المستغرق" : "Time Used"}</span>
                  <Clock className="w-4 h-4 shrink-0" />
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span
                    dir="ltr"
                    data-testid="results-elapsed-time"
                    className="text-2xl font-black font-mono text-sky-600 dark:text-sky-300 tabular-nums"
                  >
                    {formatCountdownClock(grading.elapsedSeconds)}
                  </span>
                  <span className="text-xs font-bold text-[var(--text-muted)]">
                    {isUiAr ? "من" : "of"}{" "}
                    <span dir="ltr" className="font-mono">
                      {formatCountdownClock(grading.totalDurationSeconds)}
                    </span>
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="w-full h-1.5 rounded-full bg-[var(--bg-input)] overflow-hidden">
                    <div
                      className="h-full bg-sky-500 rounded-full"
                      style={{ width: `${timeUsedPercent}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    {isUiAr
                      ? formatDurationHuman(grading.elapsedSeconds, true)
                      : `${formatDurationHuman(grading.elapsedSeconds, false)} (${timeUsedPercent}%)`}
                  </div>
                </div>
              </div>

              {/* Final Score & Stage */}
              <div className="zorvia-glass rounded-2xl p-4 sm:p-5 border border-violet-500/40 bg-violet-500/[0.06] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-extrabold text-violet-700 dark:text-violet-300">
                  <span>{isUiAr ? "التقييم والمرحلة" : "Stage & Level"}</span>
                  <Target className="w-4 h-4 shrink-0" />
                </div>
                <div className="text-2xl font-black font-mono text-violet-600 dark:text-violet-300 tabular-nums">
                  {grading.percentDisplay}
                </div>
                <div className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">
                  {isUiAr
                    ? `${session.blueprint.trackLabelAr} · ${diffMeta.labelAr}`
                    : `${session.blueprint.trackLabelEn} · ${diffMeta.labelEn}`}
                </div>
              </div>
            </section>

            {/* Primary Action Buttons */}
            <section className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
              <button
                type="button"
                data-testid="results-open-review-btn"
                onClick={() => openReview("all")}
                className="zorvia-btn-primary h-12 px-6 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-violet-950/35"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>
                  {isUiAr
                    ? "مراجعة الإجابات والشرح التفصيلي"
                    : "Review Answers & Detailed Explanations"}
                </span>
              </button>

              <button
                type="button"
                data-testid="exam-new-quiz-btn"
                onClick={onNewExam}
                className="h-12 px-5 rounded-2xl zorvia-glass border border-emerald-500/45 hover:bg-emerald-500/14 text-emerald-700 dark:text-emerald-200 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>{isUiAr ? "إعادة اختبار جديد" : "Start New Exam"}</span>
              </button>

              <button
                type="button"
                data-testid="results-back-home-btn"
                onClick={onExit}
                className="h-12 px-5 rounded-2xl zorvia-glass hover:border-[var(--border-glass-hover)] text-[var(--text-primary)] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>{isUiAr ? "العودة للرئيسية" : "Back to Home"}</span>
              </button>
            </section>

            {/* Quick Interactive Question Status Map */}
            <section className="zorvia-glass rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)] flex items-center gap-2">
                  <Eye className="w-4 h-4 text-violet-500" />
                  {isUiAr
                    ? "خريطة سريعة لإجاباتك (اضغط على أي سؤال لفتح شرحه)"
                    : "Quick Question Map (click any number to jump to its explanation)"}
                </h3>
                {grading.missedTotal > 0 && (
                  <button
                    type="button"
                    data-testid="results-quick-wrong-review-btn"
                    onClick={() => openReview("wrong")}
                    className="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-200 text-xs font-extrabold cursor-pointer hover:bg-rose-500/22 transition"
                  >
                    {isUiAr
                      ? `مراجعة الأخطاء فقط (${grading.missedTotal}) ❌`
                      : `Review Missed Only (${grading.missedTotal}) ❌`}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-10 md:grid-cols-12 gap-2">
                {grading.rows.map((row) => (
                  <button
                    key={row.question.id}
                    type="button"
                    data-testid={`results-map-q-${row.question.index}`}
                    onClick={() => openReview("all", row.question.id)}
                    className={`h-10 rounded-xl border text-xs font-mono font-black flex items-center justify-center gap-1 cursor-pointer transition hover:scale-[1.03] ${
                      row.isCorrect
                        ? "bg-emerald-500/16 border-emerald-500/50 text-emerald-700 dark:text-emerald-200"
                        : "bg-rose-500/16 border-rose-500/50 text-rose-700 dark:text-rose-200"
                    }`}
                  >
                    <span>{row.question.index}</span>
                    <span className="text-[11px]" aria-hidden="true">
                      {row.isCorrect ? "✅" : "❌"}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : (
          /* FULL REVIEW & DETAILED EXPLANATIONS VIEW */
          <div
            data-testid="results-review-view"
            className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 space-y-5 pb-28 [padding-bottom:calc(7rem+env(safe-area-inset-bottom,0px))] sm:pb-14"
          >
            {/* Compact Sticky-like Summary Strip + Filter Bar */}
            <section className="zorvia-glass rounded-3xl p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm font-extrabold">
                  <span className="px-3 py-1 rounded-full bg-violet-500/18 border border-violet-500/40 text-violet-700 dark:text-violet-200 font-mono">
                    {isUiAr
                      ? `الدرجة: ${grading.correct} / ${grading.total} (${grading.percentDisplay})`
                      : `Score: ${grading.correct} / ${grading.total} (${grading.percentDisplay})`}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-mono">
                    ✅ {grading.correct}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-mono">
                    ❌ {grading.missedTotal}
                  </span>
                  <span
                    dir="ltr"
                    className="px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-500/35 text-sky-700 dark:text-sky-300 font-mono"
                  >
                    {formatCountdownClock(grading.elapsedSeconds)} /{" "}
                    {formatCountdownClock(grading.totalDurationSeconds)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onNewExam}
                    className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isUiAr ? "إعادة اختبار جديد" : "New Exam"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="h-9 px-3 rounded-xl zorvia-glass text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>{isUiAr ? "الرئيسية" : "Home"}</span>
                  </button>
                </div>
              </div>

              {/* Filter Pills: عرض الكل / الأسئلة الخاطئة فقط / الأسئلة الصحيحة فقط */}
              <div
                role="tablist"
                aria-label={isUiAr ? "تصفية أسئلة المراجعة" : "Filter review questions"}
                className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]"
              >
                {(
                  [
                    {
                      id: "all" as ResultsReviewFilter,
                      labelAr: `عرض الكل (${grading.total})`,
                      labelEn: `Show All (${grading.total})`,
                      testId: "review-filter-all",
                      activeClass: "bg-violet-600 text-white border-violet-400",
                    },
                    {
                      id: "wrong" as ResultsReviewFilter,
                      labelAr: `الأسئلة الخاطئة فقط (${grading.missedTotal})`,
                      labelEn: `Wrong & Unanswered (${grading.missedTotal})`,
                      testId: "review-filter-wrong",
                      activeClass: "bg-rose-600 text-white border-rose-400",
                    },
                    {
                      id: "correct" as ResultsReviewFilter,
                      labelAr: `الأسئلة الصحيحة فقط (${grading.correct})`,
                      labelEn: `Correct Only (${grading.correct})`,
                      testId: "review-filter-correct",
                      activeClass: "bg-emerald-600 text-white border-emerald-400",
                    },
                  ]
                ).map((f) => {
                  const active = reviewFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={f.testId}
                      onClick={() => setReviewFilter(f.id)}
                      className={`px-3.5 py-2 rounded-full text-xs font-extrabold border cursor-pointer transition ${
                        active
                          ? f.activeClass
                          : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-violet-400/55"
                      }`}
                    >
                      {isUiAr ? f.labelAr : f.labelEn}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Empty Filter State */}
            {filteredRows.length === 0 ? (
              <div className="zorvia-glass rounded-3xl p-8 text-center space-y-3">
                <div className="text-3xl" aria-hidden="true">
                  {reviewFilter === "wrong" ? "🎉" : "📚"}
                </div>
                <p className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                  {reviewFilter === "wrong"
                    ? isUiAr
                      ? "رائع جداً! لا توجد أي إجابات خاطئة أو متروكة في هذا الامتحان."
                      : "Amazing! Zero wrong or unanswered questions in this exam."
                    : isUiAr
                      ? "لا توجد إجابات صحيحة بعد — تصفّح الشرح التفصيلي في قائمة «عرض الكل»."
                      : "No correct answers yet — explore detailed explanations under Show All."}
                </p>
                <button
                  type="button"
                  onClick={() => setReviewFilter("all")}
                  className="h-10 px-4 rounded-xl zorvia-btn-primary text-xs font-extrabold cursor-pointer"
                >
                  {isUiAr ? "عرض جميع الأسئلة" : "Show All Questions"}
                </button>
              </div>
            ) : (
              /* Ordered Question Review Cards */
              <div className="space-y-4">
                {filteredRows.map((row) => {
                  const q = row.question;
                  const detailed = buildDetailedExplanation({
                    row,
                    optionLetters,
                    topic: session.blueprint.topic,
                    isCurriculumAr,
                  });
                  const statusType = row.isCorrect
                    ? "correct"
                    : row.isUnanswered
                      ? "unanswered"
                      : "wrong";

                  return (
                    <article
                      key={q.id}
                      id={`review-card-${q.id}`}
                      data-testid={`review-question-card-${q.index}`}
                      data-status={statusType}
                      dir={isCurriculumAr ? "rtl" : "ltr"}
                      className={`zorvia-glass rounded-3xl p-4 sm:p-6 space-y-4 border-2 ${
                        row.isCorrect
                          ? "border-emerald-500/45"
                          : "border-rose-500/45"
                      }`}
                    >
                      {/* Question Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-3 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-mono font-black">
                            {isCurriculumAr ? `سؤال ${q.index}` : `Q${q.index}`}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-[var(--bg-input)] text-[11px] font-bold text-[var(--text-secondary)]">
                            {cleanDisplayText(q.conceptTag)}
                          </span>
                        </div>

                        <span
                          data-testid={`review-status-badge-${q.index}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${
                            row.isCorrect
                              ? "bg-emerald-500/18 border-emerald-500/45 text-emerald-700 dark:text-emerald-200"
                              : "bg-rose-500/18 border-rose-500/45 text-rose-700 dark:text-rose-200"
                          }`}
                        >
                          {row.isCorrect ? (
                            <>
                              <span aria-hidden="true">✅</span>
                              <span>{isUiAr ? "إجابة صحيحة" : "Correct"}</span>
                            </>
                          ) : row.isUnanswered ? (
                            <>
                              <span aria-hidden="true">❌</span>
                              <span>
                                {isUiAr ? "غير محلول (متروك)" : "Unanswered"}
                              </span>
                            </>
                          ) : (
                            <>
                              <span aria-hidden="true">❌</span>
                              <span>{isUiAr ? "إجابة خاطئة" : "Incorrect"}</span>
                            </>
                          )}
                        </span>
                      </div>

                      {/* Question Text + Optional Inline SVG Diagram or Visual */}
                      <div
                        className={
                          q.diagramSvg || q.visual
                            ? "grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
                            : ""
                        }
                      >
                        <h3
                          className={`${
                            q.diagramSvg || q.visual ? "lg:col-span-7" : ""
                          } text-sm sm:text-base lg:text-lg font-extrabold text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap`}
                        >
                          {cleanDisplayText(q.question)}
                        </h3>
                        {q.diagramSvg ? (
                          <div className="lg:col-span-5">
                            <DiagramSvgCard
                              key={`${q.id}-svg`}
                              diagramSvg={q.diagramSvg}
                              conceptTag={cleanDisplayText(q.conceptTag)}
                              isAr={isCurriculumAr}
                              onZoom={(src, caption, credit) =>
                                setZoomedVisual({ src, caption, credit })
                              }
                            />
                          </div>
                        ) : q.visual ? (
                          <div className="lg:col-span-5">
                            <QuestionVisualCard
                              key={q.id}
                              visual={q.visual}
                              question={q}
                              isAr={isCurriculumAr}
                              onZoom={(src, caption, credit) =>
                                setZoomedVisual({ src, caption, credit })
                              }
                            />
                          </div>
                        ) : null}
                      </div>

                      {/* Unanswered Notice */}
                      {row.isUnanswered && (
                        <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-center gap-2">
                          <XCircle className="w-4 h-4 shrink-0" />
                          <span>
                            {isCurriculumAr
                              ? "لم تختر إجابة لهذا السؤال — الإجابة الصحيحة موضحة باللون الأخضر ✅ أدناه."
                              : "No answer was selected for this question — the correct choice is highlighted in green ✅ below."}
                          </span>
                        </div>
                      )}

                      {/* 4 Answer Options with Explicit ✅ / ❌ Indicators */}
                      <div className="space-y-2.5">
                        {q.options.map((opt, idx) => {
                          const isUserPick = row.chosen === idx;
                          const isRightOpt = q.correctIndex === idx;
                          const isWrongPick = isUserPick && !isRightOpt;

                          return (
                            <div
                              key={idx}
                              data-testid={`review-q-${q.index}-opt-${idx}`}
                              data-mark={
                                isRightOpt ? "correct" : isWrongPick ? "wrong" : "neutral"
                              }
                              className={`p-3 sm:p-3.5 rounded-2xl border-2 flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs sm:text-sm font-bold ${
                                isRightOpt
                                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-100"
                                  : isWrongPick
                                    ? "border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-100"
                                    : "border-[var(--border-subtle)] bg-[var(--bg-input)]/65 text-[var(--text-secondary)]"
                              }`}
                            >
                              {/* Mark slot: ✅ green / ❌ red / neutral */}
                              <span
                                aria-hidden="true"
                                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-sm font-black border ${
                                  isRightOpt
                                    ? "bg-emerald-500 border-emerald-300 text-white"
                                    : isWrongPick
                                      ? "bg-rose-500 border-rose-300 text-white"
                                      : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-transparent"
                                }`}
                              >
                                {isRightOpt ? "✅" : isWrongPick ? "❌" : ""}
                              </span>

                              {/* Option Letter */}
                              <span
                                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-black border ${
                                  isRightOpt
                                    ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-700 dark:text-emerald-200"
                                    : isWrongPick
                                      ? "bg-rose-500/20 border-rose-400/60 text-rose-700 dark:text-rose-200"
                                      : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)]"
                                }`}
                              >
                                {optionLetters[idx]}
                              </span>

                              {/* Option Text */}
                              <span className="flex-1 leading-snug">
                                {cleanDisplayText(opt)}
                              </span>

                              {/* Explicit User / Correct Tag */}
                              {isRightOpt && isUserPick && (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-800 dark:text-emerald-100 text-[10px] font-black shrink-0">
                                  {isCurriculumAr ? "إجابتك الصحيحة ✅" : "Your Answer ✅"}
                                </span>
                              )}
                              {isRightOpt && !isUserPick && (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-800 dark:text-emerald-100 text-[10px] font-black shrink-0">
                                  {isCurriculumAr ? "الإجابة الصحيحة ✅" : "Correct Answer ✅"}
                                </span>
                              )}
                              {isWrongPick && (
                                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/25 text-rose-800 dark:text-rose-100 text-[10px] font-black shrink-0">
                                  {isCurriculumAr ? "إجابتك (خطأ) ❌" : "Your Choice ❌"}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Explanation Box: Concise Confirmation for Correct OR Full 3-Part Card for Wrong/Blank */}
                      {row.isCorrect ? (
                        <div
                          data-testid={`review-brief-explanation-${q.index}`}
                          className="rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.09] px-4 py-3.5 text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed flex items-start gap-2.5"
                        >
                          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <div className="font-extrabold text-emerald-700 dark:text-emerald-300">
                              {isCurriculumAr
                                ? "توضيح موجز لتأكيد المعلومة:"
                                : "Quick Confirmation:"}
                            </div>
                            <p className="text-[var(--text-secondary)] whitespace-pre-wrap">
                              {detailed.briefCorrectText}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div
                          data-testid={`review-detailed-explanation-${q.index}`}
                          className="rounded-2xl border border-violet-500/40 bg-violet-500/[0.06] overflow-hidden"
                        >
                          <div className="px-4 py-2.5 bg-violet-500/15 border-b border-violet-500/25 flex items-center gap-2 text-xs sm:text-sm font-black text-violet-700 dark:text-violet-200">
                            <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />
                            <span>
                              {isCurriculumAr
                                ? "الشرح التفصيلي"
                                : "Detailed Explanation"}
                            </span>
                          </div>

                          <div className="p-4 space-y-3.5 text-xs sm:text-sm leading-relaxed">
                            {/* 1. Why the student's answer is wrong */}
                            <div className="rounded-xl bg-rose-500/[0.09] border border-rose-500/30 p-3 space-y-1">
                              <div className="font-extrabold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                                <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                                  1
                                </span>
                                <span>
                                  {row.isUnanswered
                                    ? isCurriculumAr
                                      ? "لماذا لم تُحتسب درجة هذا السؤال؟"
                                      : "Why was this question missed?"
                                    : isCurriculumAr
                                      ? "لماذا إجابة الطالب خاطئة؟"
                                      : "Why is your answer incorrect?"}
                                </span>
                              </div>
                              <p className="text-[var(--text-primary)]/90 ps-6 whitespace-pre-wrap">
                                {detailed.whyWrongText}
                              </p>
                            </div>

                            {/* 2. What is the correct answer and why */}
                            <div className="rounded-xl bg-emerald-500/[0.09] border border-emerald-500/30 p-3 space-y-1">
                              <div className="font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                                <span className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                                  2
                                </span>
                                <span>
                                  {isCurriculumAr
                                    ? "ما هي الإجابة الصحيحة ولماذا هي الصواب؟"
                                    : "What is the correct answer and why?"}
                                </span>
                              </div>
                              <p className="text-[var(--text-primary)]/90 ps-6 whitespace-pre-wrap">
                                {detailed.whyCorrectText}
                              </p>
                            </div>

                            {/* 3. Scientific Rule / Law / Full Solution Steps */}
                            <div className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-glass)] p-3 space-y-1.5">
                              <div className="font-extrabold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                                <span className="w-5 h-5 rounded-full bg-sky-500 text-white text-[11px] font-black flex items-center justify-center shrink-0">
                                  3
                                </span>
                                <span>
                                  {isCurriculumAr
                                    ? "القاعدة العلمية / القانون وخطوات الحل الكاملة:"
                                    : "Scientific Rule / Law & Step-by-Step Solution:"}
                                </span>
                              </div>
                              <div className="ps-6 space-y-1.5 text-[var(--text-primary)] font-medium">
                                {detailed.ruleOrStepsLines.map((line, lIdx) => (
                                  <p
                                    key={lIdx}
                                    className="whitespace-pre-wrap leading-relaxed"
                                  >
                                    {line}
                                  </p>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {/* Footer Action Buttons at End of Review */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={backToSummary}
                className="h-11 px-5 rounded-2xl zorvia-glass text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                {isUiAr ? (
                  <ArrowRight className="w-4 h-4" />
                ) : (
                  <ArrowLeft className="w-4 h-4" />
                )}
                <span>{isUiAr ? "العودة لملخص النتيجة" : "Back to Score Summary"}</span>
              </button>
              <button
                type="button"
                onClick={onNewExam}
                className="h-11 px-5 rounded-2xl zorvia-btn-primary text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isUiAr ? "إعادة اختبار جديد" : "Start New Exam"}</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className="h-11 px-5 rounded-2xl zorvia-glass text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>{isUiAr ? "العودة للرئيسية" : "Back to Home"}</span>
              </button>
            </div>
          </div>
        )}
      </div>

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
                <div className="text-sm font-bold text-white truncate">
                  {zoomedVisual.caption}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {zoomedVisual.credit}
                </div>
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

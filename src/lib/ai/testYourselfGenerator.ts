import {
  cleanLatexToReadableMath,
  sanitizeBoardText,
} from "@/lib/ai/responseSanitizer";
import {
  resolveQuestionVisualAsset,
  type QuestionVisualAsset,
  type QuestionVisualKind,
} from "@/lib/ai/testYourselfVisuals";
import {
  type QuizDifficultyId,
  type QuizSetupBlueprint,
} from "@/lib/quiz/testYourselfConfig";

export type { QuestionVisualAsset, QuestionVisualKind } from "@/lib/ai/testYourselfVisuals";

export interface GeneratedQuizQuestion {
  id: string;
  /** 1-based order number shown in exam runner */
  index: number;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  /** Structured scientific rule, formula, or step-by-step derivation */
  scientificRule?: string;
  /** Per-option note explaining why each distractor is wrong (aligned with options after shuffle) */
  wrongOptionNotes?: string[];
  /** Brief confirmation line shown when student answers correctly */
  briefConfirmation?: string;
  conceptTag: string;
  fingerprint: string;
  difficulty: QuizDifficultyId;
  visual?: QuestionVisualAsset;
  source: "ai";
}

export interface QuizGenerationProgress {
  phase: "preparing" | "generating" | "waiting" | "visuals" | "done";
  batchIndex: number;
  totalBatches: number;
  generatedCount: number;
  targetCount: number;
  duplicatesFiltered: number;
  visualsAttached: number;
  percent: number;
  statusLabelAr: string;
  statusLabelEn: string;
  activeModels: string[];
}

export interface QuizSessionData {
  blueprint: QuizSetupBlueprint;
  questions: GeneratedQuizQuestion[];
  activeModels: string[];
  generatedAt: number;
  duplicatesFiltered: number;
  visualsCount: number;
  groundingNoteAr?: string;
  groundingNoteEn?: string;
  /** True while remaining questions are still being streamed in the background */
  isStreaming?: boolean;
  /** Total requested question count (used for background progress indicator e.g. 45/300) */
  targetCount?: number;
  /** Background generation status after instant exam launch */
  backgroundStatus?: "idle" | "generating" | "done" | "paused";
}

export interface PracticalAdviceSection {
  title: string;
  summary: string;
  actionSteps: string[];
  pitfallToAvoid: string;
}

export interface PracticalAdviceSessionData {
  blueprint: QuizSetupBlueprint;
  headline: string;
  sections: PracticalAdviceSection[];
  goldenChecklist: string[];
  activeModels: string[];
  generatedAt: number;
}

interface RawAiQuestion {
  question?: unknown;
  options?: unknown;
  correctIndex?: unknown;
  explanation?: unknown;
  scientificRule?: unknown;
  wrongOptionNotes?: unknown;
  briefConfirmation?: unknown;
  conceptTag?: unknown;
  needsVisual?: unknown;
  visualKind?: unknown;
  visualQuery?: unknown;
  visualCaption?: unknown;
  diagramLabels?: unknown;
  diagramValues?: unknown;
  equation?: unknown;
}

interface ApiBatchResponse {
  questions?: RawAiQuestion[];
  modelUsed?: string;
  provider?: string;
  error?: string;
  retryAfterSec?: number;
  retryable?: boolean;
}

interface ApiAdviceResponse {
  advice?: Record<string, unknown>;
  modelUsed?: string;
  provider?: string;
  error?: string;
  retryAfterSec?: number;
}

interface DedupEntry {
  fingerprint: string;
  normalizedStem: string;
  stemTokens: Set<string>;
  conceptKey: string;
}

const AR_STOPWORDS = new Set([
  "في", "من", "على", "إلى", "الى", "عن", "مع", "هذا", "هذه", "ذلك", "تلك", "التي", "الذي",
  "الذين", "ما", "هو", "هي", "هم", "أن", "إن", "كان", "كانت", "قد", "لا", "لم", "لن", "أو",
  "او", "ثم", "بل", "كل", "بين", "عند", "بعد", "قبل", "حول", "أي", "اي", "وفق", "حسب", "إذا",
  "اذا", "كما", "لكن", "وذلك", "حيث", "غير", "دون", "خلال", "يمكن", "يتم", "تكون", "يكون",
  "السؤال", "التالي", "التالية", "الصحيح", "الصحيحة", "الخيار", "العبارة", "الآتي", "الاتي",
  "ماذا", "كيف", "لماذا", "أين", "اين", "متى", "كم", "يُعد", "يعد", "تُعد", "تعد",
]);

const EN_STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "have", "has",
  "had", "not", "but", "what", "which", "who", "whom", "when", "where", "why", "how", "can",
  "could", "would", "should", "will", "shall", "into", "onto", "about", "above", "below",
  "between", "during", "before", "after", "following", "correct", "statement", "option",
  "question", "true", "false", "most", "best", "likely", "according", "does", "did", "its",
]);

const BANNED_BOILERPLATE_RE =
  /في\s+إطار\s+موضوع|أي\s+مصطلح\s+أو\s+مفهوم\s+يكمل\s+العبارة|يكمل\s+العبارة\s+العلمية\s+التالية|within\s+["«][^"»]+["»],?\s+which\s+term\s+accurately\s+completes/i;

export function normalizeTextForFingerprint(raw: string): string {
  return String(raw ?? "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripArabicCommonPrefix(token: string): string {
  if (token.length > 5 && /^(?:لل|وال|بال|كال|فال)/.test(token)) {
    return token.slice(token.startsWith("لل") ? 2 : 3);
  }
  if (token.length > 4 && token.startsWith("ال")) {
    return token.slice(2);
  }
  return token;
}

function extractTokenSet(raw: string): Set<string> {
  const norm = normalizeTextForFingerprint(raw);
  const tokens = norm
    .split(" ")
    .map((t) => stripArabicCommonPrefix(t))
    .filter((t) => t.length >= 2 && !AR_STOPWORDS.has(t) && !EN_STOPWORDS.has(t));
  return new Set(tokens);
}

/** Deterministic FNV-1a style hash for question text fingerprinting */
export function computeQuestionFingerprint(rawStem: string): string {
  const normalized = normalizeTextForFingerprint(rawStem);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fp_${(h1 >>> 0).toString(16).padStart(8, "0")}_${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const tk of a) {
    if (b.has(tk)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

function isDuplicateQuestion(
  stem: string,
  conceptTag: string,
  entries: DedupEntry[]
): { duplicate: boolean; fingerprint: string; entry: DedupEntry } {
  const normalizedStem = normalizeTextForFingerprint(stem);
  const fingerprint = computeQuestionFingerprint(stem);
  const stemTokens = extractTokenSet(stem);
  const conceptKey = normalizeTextForFingerprint(conceptTag);

  const entry: DedupEntry = {
    fingerprint,
    normalizedStem,
    stemTokens,
    conceptKey,
  };

  for (const existing of entries) {
    if (existing.fingerprint === fingerprint || existing.normalizedStem === normalizedStem) {
      return { duplicate: true, fingerprint, entry };
    }
    const stemSim = jaccardSimilarity(stemTokens, existing.stemTokens);
    if (stemSim >= 0.72) {
      return { duplicate: true, fingerprint, entry };
    }
    if (
      conceptKey.length >= 4 &&
      existing.conceptKey === conceptKey &&
      stemSim >= 0.52
    ) {
      return { duplicate: true, fingerprint, entry };
    }
  }

  return { duplicate: false, fingerprint, entry };
}

function cleanQuizText(raw: unknown): string {
  const str = String(raw ?? "").trim();
  if (!str) return "";
  return sanitizeBoardText(cleanLatexToReadableMath(str))
    .replace(/\s+/g, " ")
    .trim();
}

function cleanMultilineQuizText(raw: unknown): string {
  const str = String(raw ?? "").trim();
  if (!str) return "";
  return sanitizeBoardText(cleanLatexToReadableMath(str))
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

function stripOptionPrefix(raw: string): string {
  return raw
    .replace(/^\s*(?:[أبجدهـABCD]|[1-4])\s*[.)\-–—:]\s*/i, "")
    .trim();
}

function normalizeVisualKind(raw: unknown): QuestionVisualKind {
  const val = String(raw ?? "none").trim().toLowerCase();
  const allowed: QuestionVisualKind[] = [
    "none",
    "photo",
    "diagram",
    "chart",
    "map",
    "anatomy",
    "circuit",
    "geometry",
    "wave",
    "atom",
    "cycle",
    "flow",
  ];
  return (allowed.find((k) => k === val) ?? "none") as QuestionVisualKind;
}

function seededShuffleOptions(
  options: [string, string, string, string],
  correctIndex: number,
  seed: number,
  wrongNotes?: string[]
): {
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  wrongOptionNotes?: string[];
} {
  const tagged = options.map((text, idx) => ({
    text,
    isCorrect: idx === correctIndex,
    wrongNote: wrongNotes?.[idx] ?? "",
  }));
  let s = (seed * 1664525 + 1013904223) >>> 0;
  for (let i = tagged.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = tagged[i];
    tagged[i] = tagged[j];
    tagged[j] = tmp;
  }
  const newCorrect = tagged.findIndex((t) => t.isCorrect);
  const alignedNotes = tagged.map((t) => t.wrongNote);
  return {
    options: [
      tagged[0].text,
      tagged[1].text,
      tagged[2].text,
      tagged[3].text,
    ],
    correctIndex: (newCorrect >= 0 && newCorrect <= 3 ? newCorrect : 0) as 0 | 1 | 2 | 3,
    wrongOptionNotes: alignedNotes.some((n) => n.length > 0) ? alignedNotes : undefined,
  };
}

function parseCorrectIndex(rawIdxRaw: unknown): 0 | 1 | 2 | 3 | null {
  if (typeof rawIdxRaw === "number" && Number.isInteger(rawIdxRaw) && rawIdxRaw >= 0 && rawIdxRaw <= 3) {
    return rawIdxRaw as 0 | 1 | 2 | 3;
  }
  if (typeof rawIdxRaw === "string") {
    const trimmedIdx = rawIdxRaw.trim().toUpperCase();
    const map: Record<string, 0 | 1 | 2 | 3> = {
      "0": 0,
      "1": 1,
      "2": 2,
      "3": 3,
      A: 0,
      B: 1,
      C: 2,
      D: 3,
      "أ": 0,
      "ا": 0,
      "ب": 1,
      "ج": 2,
      "د": 3,
    };
    if (trimmedIdx in map) return map[trimmedIdx];
  }
  return null;
}

/** Computes balanced batch size strictly within 10–15 questions per AI call */
export function computeOptimalBatchSize(targetCount: number): number {
  if (targetCount <= 15) return Math.max(10, targetCount);
  if (targetCount <= 30) return Math.ceil(targetCount / 2); // e.g., 20 -> 10, 30 -> 15
  if (targetCount <= 55) return Math.ceil(targetCount / Math.ceil(targetCount / 13)); // e.g., 50 -> 13 (4 batches)
  return 15;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function waitWithProgressCountdown(params: {
  seconds: number;
  baseProgress: Omit<QuizGenerationProgress, "phase" | "statusLabelAr" | "statusLabelEn">;
  reasonAr: string;
  reasonEn: string;
  signal?: AbortSignal;
  onProgress?: (progress: QuizGenerationProgress) => void;
}): Promise<void> {
  const totalSec = Math.max(1, Math.min(60, Math.round(params.seconds)));
  for (let rem = totalSec; rem > 0; rem -= 1) {
    if (params.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    params.onProgress?.({
      ...params.baseProgress,
      phase: "waiting",
      statusLabelAr: `${params.reasonAr} (${rem} ث)...`,
      statusLabelEn: `${params.reasonEn} (${rem}s)...`,
    });
    await sleepWithAbort(1000, params.signal);
  }
}

async function requestAiBatchFromServer(params: {
  blueprint: QuizSetupBlueprint;
  needed: number;
  batchIndex: number;
  totalBatches: number;
  preferredModel?: string;
  previousQuestions: Array<{ question: string; conceptTag: string }>;
  signal?: AbortSignal;
}): Promise<{
  ok: boolean;
  questions: RawAiQuestion[];
  modelUsed: string;
  status: number;
  retryAfterSec?: number;
  error?: string;
}> {
  const ctrl = new AbortController();
  const onExternalAbort = () => ctrl.abort();
  params.signal?.addEventListener("abort", onExternalAbort, { once: true });
  const timer = setTimeout(() => ctrl.abort(), 58000);

  try {
    const res = await fetch("/api/ai/test-yourself", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        mode: "quiz",
        blueprint: params.blueprint,
        needed: params.needed,
        batchIndex: params.batchIndex,
        totalBatches: params.totalBatches,
        preferredModel: params.preferredModel,
        previousQuestions: params.previousQuestions,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as ApiBatchResponse;

    if (!res.ok) {
      return {
        ok: false,
        questions: [],
        modelUsed: "",
        status: res.status,
        retryAfterSec: typeof data.retryAfterSec === "number" ? data.retryAfterSec : undefined,
        error: data.error || `HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      questions: Array.isArray(data.questions) ? data.questions : [],
      modelUsed: data.modelUsed || "Zorvia AI",
      status: res.status,
    };
  } catch (err) {
    if (params.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    return {
      ok: false,
      questions: [],
      modelUsed: "",
      status: 0,
      error: err instanceof Error ? err.message : "Network error",
    };
  } finally {
    clearTimeout(timer);
    params.signal?.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * High-Speed Groq Curriculum Question Generator with Instant Start + Background Streaming.
 * - First batch requests 10 questions via `openai/gpt-oss-20b` so the student starts in ~2-4s.
 * - Remaining questions (11..N up to 300) stream automatically in the background in 15-question batches
 *   using `openai/gpt-oss-120b` (with automatic fallback to `openai/gpt-oss-20b` -> `qwen/qwen3.8-27b`).
 * - Passes previous question stems + concept tags to every batch to guarantee zero duplicates.
 */
export async function generateTestYourselfQuiz(params: {
  blueprint: QuizSetupBlueprint;
  signal?: AbortSignal;
  onProgress?: (progress: QuizGenerationProgress) => void;
  onFirstBatchReady?: (session: QuizSessionData) => void;
  onSessionUpdate?: (session: QuizSessionData) => void;
}): Promise<QuizSessionData> {
  const { blueprint, signal, onProgress, onFirstBatchReady, onSessionUpdate } = params;
  const isAr = blueprint.curriculumLanguage === "arabic";
  const targetCount = Math.max(10, Math.min(300, Math.round(blueprint.questionCount)));
  const FIRST_BATCH_SIZE = Math.min(10, targetCount);
  const BG_BATCH_SIZE = 15;
  const remainingAfterFirst = Math.max(0, targetCount - FIRST_BATCH_SIZE);
  const totalBatches = 1 + (remainingAfterFirst > 0 ? Math.ceil(remainingAfterFirst / BG_BATCH_SIZE) : 0);
  const sessionGeneratedAt = Date.now();
  const activeModels = new Set<string>();
  const usedImageUrls = new Set<string>();
  const dedupEntries: DedupEntry[] = [];
  const questions: GeneratedQuizQuestion[] = [];
  let duplicatesFiltered = 0;
  let visualsCount = 0;
  let firstBatchEmitted = false;

  const buildSessionSnapshot = (
    isStreaming: boolean,
    backgroundStatus: "idle" | "generating" | "done" | "paused"
  ): QuizSessionData => {
    const indexedQuestions = questions.map((q, idx) => ({ ...q, index: idx + 1 }));
    return {
      blueprint,
      questions: indexedQuestions,
      activeModels: Array.from(activeModels),
      generatedAt: sessionGeneratedAt,
      duplicatesFiltered,
      visualsCount,
      isStreaming,
      targetCount,
      backgroundStatus,
    };
  };

  const computePercent = (count: number) =>
    Math.min(97, Math.round(6 + (count / Math.max(1, targetCount)) * 88));

  const emitProgress = (
    partial: Omit<QuizGenerationProgress, "percent"> & { percent?: number }
  ) => {
    onProgress?.({
      ...partial,
      percent: partial.percent ?? computePercent(partial.generatedCount),
    });
  };

  emitProgress({
    phase: "preparing",
    batchIndex: 0,
    totalBatches,
    generatedCount: 0,
    targetCount,
    duplicatesFiltered: 0,
    visualsAttached: 0,
    percent: 5,
    statusLabelAr: `جارٍ تجهيز أول ${FIRST_BATCH_SIZE} أسئلة بسرعة فائقة لبدء الامتحان فوراً...`,
    statusLabelEn: `Preparing the first ${FIRST_BATCH_SIZE} questions for instant exam start...`,
    activeModels: [],
  });

  let batchAttemptCount = 0;
  let consecutiveFailures = 0;
  let lastErrorMessage = "";
  const maxTotalAttempts = totalBatches + Math.min(20, Math.max(8, totalBatches * 2));

  while (questions.length < targetCount && batchAttemptCount < maxTotalAttempts) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const isFirstWave = !firstBatchEmitted;
    const remaining = targetCount - questions.length;
    const needed = isFirstWave
      ? Math.min(FIRST_BATCH_SIZE, remaining)
      : Math.min(BG_BATCH_SIZE, remaining);
    const currentBatchIdx = isFirstWave
      ? 0
      : Math.min(
          totalBatches - 1,
          1 + Math.floor(Math.max(0, questions.length - FIRST_BATCH_SIZE) / BG_BATCH_SIZE)
        );
    const preferredModel = isFirstWave ? "openai/gpt-oss-20b" : "openai/gpt-oss-120b";

    emitProgress({
      phase: "generating",
      batchIndex: currentBatchIdx + 1,
      totalBatches,
      generatedCount: questions.length,
      targetCount,
      duplicatesFiltered,
      visualsAttached: visualsCount,
      statusLabelAr: isFirstWave
        ? `جارٍ توليد أول ${needed} أسئلة بسرعة فائقة للبدء الفوري...`
        : `جاري استكمال الأسئلة في الخلفية: ${questions.length}/${targetCount}`,
      statusLabelEn: isFirstWave
        ? `Generating first ${needed} questions for instant start...`
        : `Loading more in background: ${questions.length}/${targetCount}`,
      activeModels: Array.from(activeModels),
    });

    const previousQuestions = questions.map((q) => ({
      question: q.question,
      conceptTag: q.conceptTag,
    }));

    const apiRes = await requestAiBatchFromServer({
      blueprint,
      needed,
      batchIndex: currentBatchIdx,
      totalBatches,
      preferredModel,
      previousQuestions,
      signal,
    });

    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    batchAttemptCount += 1;

    if (!apiRes.ok || apiRes.questions.length === 0) {
      consecutiveFailures += 1;
      lastErrorMessage = apiRes.error || "";

      if (questions.length >= targetCount) break;
      if (consecutiveFailures >= (firstBatchEmitted ? 5 : 4)) break;

      const waitSec =
        apiRes.status === 429
          ? Math.min(45, Math.max(6, apiRes.retryAfterSec ?? 14))
          : Math.min(15, Math.max(4, apiRes.retryAfterSec ?? 5));

      await waitWithProgressCountdown({
        seconds: waitSec,
        baseProgress: {
          batchIndex: currentBatchIdx + 1,
          totalBatches,
          generatedCount: questions.length,
          targetCount,
          duplicatesFiltered,
          visualsAttached: visualsCount,
          percent: computePercent(questions.length),
          activeModels: Array.from(activeModels),
        },
        reasonAr:
          apiRes.status === 429
            ? "بانتظار انتهاء فترة التهدئة المؤقتة لمزود الذكاء الاصطناعي ثم استكمال التوليد تلقائياً"
            : "إعادة المحاولة تلقائياً لضمان توليد جميع الأسئلة بدقة كاملة",
        reasonEn:
          apiRes.status === 429
            ? "Waiting for AI rate-limit cooldown before resuming automatically"
            : "Retrying automatically to ensure full unique question count",
        signal,
        onProgress,
      });
      continue;
    }

    consecutiveFailures = 0;
    if (apiRes.modelUsed) activeModels.add(apiRes.modelUsed);

    const visualPending: Array<{
      q: GeneratedQuizQuestion;
      kind: QuestionVisualKind;
      query: string;
      caption: string;
      labels: string[];
      values: number[];
      equation: string;
    }> = [];

    for (const raw of apiRes.questions) {
      if (questions.length >= targetCount) break;
      const stem = cleanQuizText(raw.question);
      if (stem.length < 10) continue;
      if (BANNED_BOILERPLATE_RE.test(stem)) continue;
      if (/باب\s+الحارة/.test(stem) && !/باب\s+الحارة/.test(blueprint.topic)) continue;

      const rawOpts = Array.isArray(raw.options) ? raw.options : [];
      const cleanedOpts = rawOpts
        .map((o) => stripOptionPrefix(cleanQuizText(o)))
        .filter((o) => o.length > 0);
      const uniqueOpts = new Set(
        cleanedOpts.map((o) => normalizeTextForFingerprint(o))
      );
      if (cleanedOpts.length !== 4 || uniqueOpts.size < 4) continue;

      const conceptTag =
        cleanQuizText(raw.conceptTag) ||
        (isAr ? "مفهوم منهجي" : "Core Concept");

      const dupCheck = isDuplicateQuestion(stem, conceptTag, dedupEntries);
      if (dupCheck.duplicate) {
        duplicatesFiltered += 1;
        continue;
      }

      const safeIdx = parseCorrectIndex(raw.correctIndex);
      if (safeIdx === null) continue;
      const cleanedWrongNotes = Array.isArray(raw.wrongOptionNotes)
        ? raw.wrongOptionNotes.map((n) => cleanQuizText(n))
        : undefined;
      const rawWrongNotes =
        cleanedWrongNotes && cleanedWrongNotes.length === 3
          ? [
              ...cleanedWrongNotes.slice(0, safeIdx),
              "",
              ...cleanedWrongNotes.slice(safeIdx),
            ]
          : cleanedWrongNotes?.slice(0, 4);

      const shuffled = seededShuffleOptions(
        [cleanedOpts[0], cleanedOpts[1], cleanedOpts[2], cleanedOpts[3]],
        safeIdx,
        questions.length + 1 + batchAttemptCount * 7,
        rawWrongNotes
      );

      const rightText = shuffled.options[shuffled.correctIndex];
      const explanation =
        cleanMultilineQuizText(raw.explanation) ||
        (isAr
          ? `الإجابة الصحيحة هي «${rightText}» وفق قواعد المنهج المحدد لموضوع «${blueprint.topic}».`
          : `The correct answer is "${rightText}" according to "${blueprint.topic}".`);

      const scientificRule =
        cleanMultilineQuizText(raw.scientificRule) ||
        cleanMultilineQuizText(raw.equation) ||
        undefined;

      const briefConfirmation = cleanQuizText(raw.briefConfirmation) || undefined;

      const qObj: GeneratedQuizQuestion = {
        id: `q_${questions.length + 1}_${dupCheck.fingerprint.slice(3, 9)}`,
        index: questions.length + 1,
        question: stem,
        options: shuffled.options,
        correctIndex: shuffled.correctIndex,
        explanation,
        scientificRule,
        wrongOptionNotes: shuffled.wrongOptionNotes,
        briefConfirmation,
        conceptTag,
        fingerprint: dupCheck.fingerprint,
        difficulty: blueprint.difficulty,
        source: "ai",
      };

      dedupEntries.push(dupCheck.entry);
      questions.push(qObj);

      // Attach smart visual ONLY when explicitly requested by the AI model
      const aiVisualKind = normalizeVisualKind(raw.visualKind);
      if (Boolean(raw.needsVisual) && aiVisualKind !== "none") {
        const query = cleanQuizText(raw.visualQuery);
        const caption =
          cleanQuizText(raw.visualCaption) ||
          (isAr ? `شكل توضيحي: ${conceptTag}` : `Figure: ${conceptTag}`);
        const labels = Array.isArray(raw.diagramLabels)
          ? raw.diagramLabels.map((l) => cleanQuizText(l)).filter(Boolean).slice(0, 4)
          : [];
        const values = Array.isArray(raw.diagramValues)
          ? raw.diagramValues.map((v) => Number(v)).filter((n) => Number.isFinite(n)).slice(0, 5)
          : [];
        const equation = cleanQuizText(raw.equation);
        visualPending.push({
          q: qObj,
          kind: aiVisualKind,
          query,
          caption,
          labels,
          values,
          equation,
        });
      }
    }

    if (visualPending.length > 0) {
      emitProgress({
        phase: "visuals",
        batchIndex: currentBatchIdx + 1,
        totalBatches,
        generatedCount: questions.length,
        targetCount,
        duplicatesFiltered,
        visualsAttached: visualsCount,
        statusLabelAr: `جارٍ إرفاق المخططات التوضيحية للدفعة ${currentBatchIdx + 1}...`,
        statusLabelEn: `Attaching educational diagrams for batch ${currentBatchIdx + 1}...`,
        activeModels: Array.from(activeModels),
      });

      await Promise.all(
        visualPending.slice(0, 4).map(async (vp) => {
          const asset = await resolveQuestionVisualAsset({
            kind: vp.kind,
            query: vp.query,
            caption: vp.caption,
            questionText: vp.q.question,
            topic: blueprint.topic,
            isAr,
            diagramLabels: vp.labels,
            diagramValues: vp.values,
            equation: vp.equation,
            usedImageUrls,
            signal,
          });
          if (asset) {
            vp.q.visual = asset;
            visualsCount += 1;
          }
        })
      );
    }

    // Instant Start: launch the exam screen immediately once the first batch arrives!
    const stillStreaming = questions.length < targetCount;
    if (!firstBatchEmitted && questions.length > 0) {
      firstBatchEmitted = true;
      onFirstBatchReady?.(
        buildSessionSnapshot(stillStreaming, stillStreaming ? "generating" : "done")
      );
    } else if (firstBatchEmitted) {
      onSessionUpdate?.(
        buildSessionSnapshot(stillStreaming, stillStreaming ? "generating" : "done")
      );
    }
  }

  // Strictly enforce exact order 1..N
  questions.forEach((q, idx) => {
    q.index = idx + 1;
  });

  // If the exam already launched via Instant Start, never throw and disrupt the student.
  if (firstBatchEmitted && questions.length < targetCount) {
    const pausedSnapshot = buildSessionSnapshot(false, "paused");
    onSessionUpdate?.(pausedSnapshot);
    emitProgress({
      phase: "done",
      batchIndex: totalBatches,
      totalBatches,
      generatedCount: questions.length,
      targetCount,
      duplicatesFiltered,
      visualsAttached: visualsCount,
      percent: 100,
      statusLabelAr: `تم تحميل ${questions.length} من ${targetCount} سؤالاً جاهزاً للحل.`,
      statusLabelEn: `Loaded ${questions.length} of ${targetCount} questions ready to solve.`,
      activeModels: Array.from(activeModels),
    });
    return pausedSnapshot;
  }

  if (questions.length < targetCount) {
    if (questions.length === 0) {
      throw new Error(
        isAr
          ? `تعذّر توليد الأسئلة بالذكاء الاصطناعي حالياً${lastErrorMessage ? ` (${lastErrorMessage})` : ""}. لم يتم خصم أي اختبار من رصيدك الأسبوعي — يرجى المحاولة مرة أخرى بعد قليل.`
          : `Could not generate AI exam questions right now${lastErrorMessage ? ` (${lastErrorMessage})` : ""}. Zero weekly quota was deducted — please try again shortly.`
      );
    }
    throw new Error(
      isAr
        ? `تم توليد ${questions.length} من أصل ${targetCount} سؤالاً فقط بسبب ضغط مؤقت على مزود الذكاء الاصطناعي. لضمان دقة العدد 100% لم يتم خصم أي اختبار من رصيدك — يرجى إعادة المحاولة بعد لحظات.`
        : `Only ${questions.length} of ${targetCount} unique questions were generated due to temporary AI rate limits. Zero quota was deducted — please retry shortly.`
    );
  }

  const finalSnapshot = buildSessionSnapshot(false, "done");
  if (firstBatchEmitted) {
    onSessionUpdate?.(finalSnapshot);
  }

  emitProgress({
    phase: "done",
    batchIndex: totalBatches,
    totalBatches,
    generatedCount: questions.length,
    targetCount,
    duplicatesFiltered,
    visualsAttached: visualsCount,
    percent: 100,
    statusLabelAr: `اكتمل توليد ${questions.length} سؤالاً فريداً بالذكاء الاصطناعي بنجاح!`,
    statusLabelEn: `Successfully generated ${questions.length} unique AI questions!`,
    activeModels: Array.from(activeModels),
  });

  return finalSnapshot;
}

/**
 * Specialized Practical Advice & Coaching generator for working professionals
 * routed through the server-side `/api/ai/test-yourself` endpoint.
 */
export async function generatePracticalAdviceSession(params: {
  blueprint: QuizSetupBlueprint;
  signal?: AbortSignal;
}): Promise<PracticalAdviceSessionData> {
  const { blueprint, signal } = params;
  const isAr = blueprint.curriculumLanguage === "arabic";

  try {
    const res = await fetch("/api/ai/test-yourself", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        mode: "advice",
        blueprint,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as ApiAdviceResponse;
      const parsed = data.advice ?? {};
      const sectionsRaw = Array.isArray(parsed.sections) ? parsed.sections : [];
      const sections: PracticalAdviceSection[] = sectionsRaw
        .map((s) => {
          const rec = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
          const steps = Array.isArray(rec.actionSteps)
            ? rec.actionSteps.map((x) => cleanQuizText(x)).filter(Boolean)
            : [];
          return {
            title: cleanQuizText(rec.title) || (isAr ? "توجيه عملي" : "Action Guidance"),
            summary: cleanQuizText(rec.summary),
            actionSteps: steps,
            pitfallToAvoid: cleanQuizText(rec.pitfallToAvoid),
          };
        })
        .filter((s) => s.summary.length > 10 || s.actionSteps.length > 0);

      if (sections.length > 0) {
        return {
          blueprint,
          headline: cleanQuizText(parsed.headline) || blueprint.topic,
          sections,
          goldenChecklist: Array.isArray(parsed.goldenChecklist)
            ? parsed.goldenChecklist.map((x) => cleanQuizText(x)).filter(Boolean)
            : [],
          activeModels: [data.modelUsed || "Zorvia AI"],
          generatedAt: Date.now(),
        };
      }
    }
  } catch (err) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
  }

  throw new Error(
    isAr
      ? "تعذّر توليد جلسة النصائح العملية حالياً. لم يتم خصم أي اختبار من رصيدك الأسبوعي — يرجى المحاولة بعد قليل."
      : "Could not generate the practical advice session right now. No weekly quota was deducted — please try again shortly."
  );
}

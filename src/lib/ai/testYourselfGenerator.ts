import {
  cleanLatexToReadableMath,
  sanitizeBoardText,
} from "@/lib/ai/responseSanitizer";
import {
  resolveQuestionVisualAsset,
  sanitizeDiagramSvg,
  type QuestionVisualAsset,
  type QuestionVisualKind,
} from "@/lib/ai/testYourselfVisuals";
import {
  type QuizDifficultyId,
  type QuizSetupBlueprint,
} from "@/lib/quiz/testYourselfConfig";

export type { QuestionVisualAsset, QuestionVisualKind } from "@/lib/ai/testYourselfVisuals";

export const GROQ_PARALLEL_MODELS = [
  "openai/gpt-oss-20b",
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
] as const;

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
  /** Sanitized inline SVG technical diagram (viewBox="0 0 360 180") */
  diagramSvg?: string;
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
  waveIndex?: number;
  totalWaves?: number;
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
  diagramSvg?: unknown;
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

/** Computes optimal parallel batch size (15 questions per AI call for 30+ exams) */
export function computeOptimalBatchSize(targetCount: number): number {
  if (targetCount <= 15) return Math.max(10, targetCount);
  if (targetCount <= 25) return Math.ceil(targetCount / 2);
  return 15;
}

const PARALLEL_BURST_ANGLES_AR = [
  "مسائل حسابية مركبة متعددة الخطوات بأرقام وقيم حقيقية ومتحقق منها رياضياً",
  "قراءة رسوم بيانية ومنحنيات وحساب الميل أو المساحة تحت المنحنى واستنتاج العلاقات",
  "تحليل دوائر مغلقة ومفاتيح (فتح وغلق المفتاح واحتراق مصباح) أو تغيّر شروط النظام",
  "مقارنات كمية ونسب وتناسبات طردية وعكسية وحالات التغير المزدوج",
  "أفكار امتحانات السنوات السابقة والنماذج الوزارية الاسترشادية وأسئلة التميز",
  "ربط أكثر من قانون أو مبدأ أو معادلة في مسألة واحدة مركبة",
  "استنتاج قيم مجهولة من جداول بيانات أو نتائج تجريبية معملية",
  "اكتشاف الأخطاء الشائعة وأفخاخ الامتحانات والحالات الحدية",
  "تحليل تطبيقات واقعية وهندسية وصناعية مرتبطة مباشرةً بالمنهج",
  "تحويلات الوحدات والمعادلات الرمزية والتعبير الرياضي الدقيق عن الظاهرة",
  "الترتيب الكمي والتنبؤ بسلوك النظام عند تغيير متغيرين في آنٍ واحد",
  "التحليل العكسي للوصول إلى المعطى الناقص أو السبب انطلاقاً من النتيجة النهائية",
];

const PARALLEL_BURST_ANGLES_EN = [
  "multi-step composite numerical problems with realistic verified numbers",
  "reading graphs and curves, calculating slopes/areas, and inferring relationships",
  "analyzing closed circuits and switches (switch open/close, bulb burnout) or dynamic system shifts",
  "quantitative comparisons, ratios, direct/inverse proportions, and dual-variable changes",
  "past official exam papers, ministerial pilot exams, and distinction-level questions",
  "combining two or more laws, formulas, or equations inside one composite problem",
  "inferring unknowns from data tables or experimental lab observations",
  "spotting common misconceptions, exam traps, and boundary/edge cases",
  "applied real-world, engineering, and industrial scenarios within curriculum scope",
  "unit conversions, symbolic equations, and mathematical modeling of phenomena",
  "quantitative ranking and predicting system response under simultaneous parameter shifts",
  "reverse reasoning to deduce missing inputs or causes from a final measured output",
];

function getFocusAngleForBatch(batchIdx: number, isAr: boolean): string {
  const list = isAr ? PARALLEL_BURST_ANGLES_AR : PARALLEL_BURST_ANGLES_EN;
  return list[Math.abs(batchIdx) % list.length];
}

function buildDedupTemplateKey(raw: string): string {
  return normalizeTextForFingerprint(raw)
    .replace(/\b\d+(?:[.,]\d+)?\b/g, "#")
    .replace(/\s+/g, " ")
    .trim();
}

function isDuplicateQuestionEnhanced(
  stem: string,
  conceptTag: string,
  entries: DedupEntry[],
  templateKeys: Set<string>
): { duplicate: boolean; fingerprint: string; entry: DedupEntry; templateKey: string } {
  const base = isDuplicateQuestion(stem, conceptTag, entries);
  const templateKey = buildDedupTemplateKey(stem);
  if (base.duplicate) {
    return { ...base, templateKey };
  }
  if (templateKey.length >= 24 && templateKeys.has(templateKey)) {
    return { ...base, duplicate: true, templateKey };
  }
  return { ...base, templateKey };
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
  focusAngle?: string;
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
        focusAngle: params.focusAngle,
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
 * High-Speed Multi-Model Parallel Burst Curriculum Question Generator.
 * - Splits targetCount (e.g. 50, 100, up to 300) into parallel batches of 15 questions.
 * - Fires up to 4 concurrent requests simultaneously via `Promise.allSettled`,
 *   rotating across the 4 fastest/strongest Groq models:
 *     1) openai/gpt-oss-20b
 *     2) llama-3.3-70b-versatile
 *     3) openai/gpt-oss-120b
 *     4) qwen/qwen3.8-27b
 * - Assigns a distinct sub-angle to every parallel batch + applies instant deduplication.
 * - Attaches sanitized inline `diagramSvg` directly when returned by AI.
 * - Resolves ONLY once ALL requested questions (targetCount/targetCount) are ready!
 */
export async function generateTestYourselfQuiz(params: {
  blueprint: QuizSetupBlueprint;
  signal?: AbortSignal;
  onProgress?: (progress: QuizGenerationProgress) => void;
  onFirstBatchReady?: (session: QuizSessionData) => void;
  onSessionUpdate?: (session: QuizSessionData) => void;
}): Promise<QuizSessionData> {
  const { blueprint, signal, onProgress } = params;
  const isAr = blueprint.curriculumLanguage === "arabic";
  const targetCount = Math.max(10, Math.min(300, Math.round(blueprint.questionCount)));
  const PARALLEL_BATCH_SIZE = computeOptimalBatchSize(targetCount);
  const MAX_CONCURRENCY = 4;
  const totalBatches = Math.ceil(targetCount / PARALLEL_BATCH_SIZE);
  const totalWaves = Math.ceil(totalBatches / MAX_CONCURRENCY);
  const sessionGeneratedAt = Date.now();
  const activeModels = new Set<string>();
  const usedImageUrls = new Set<string>();
  const dedupEntries: DedupEntry[] = [];
  const templateKeys = new Set<string>();
  const questions: GeneratedQuizQuestion[] = [];
  let duplicatesFiltered = 0;
  let visualsCount = 0;

  const buildSessionSnapshot = (): QuizSessionData => {
    const indexedQuestions = questions.map((q, idx) => ({ ...q, index: idx + 1 }));
    return {
      blueprint,
      questions: indexedQuestions,
      activeModels: Array.from(activeModels),
      generatedAt: sessionGeneratedAt,
      duplicatesFiltered,
      visualsCount,
      isStreaming: false,
      targetCount,
      backgroundStatus: "done",
    };
  };

  const computePercent = (count: number) =>
    Math.min(99, Math.round(4 + (count / Math.max(1, targetCount)) * 93));

  const emitProgress = (
    partial: Omit<QuizGenerationProgress, "percent"> & { percent?: number }
  ) => {
    onProgress?.({
      ...partial,
      percent: partial.percent ?? computePercent(partial.generatedCount),
    });
  };

  const ingestQuestions = async (
    rawList: RawAiQuestion[],
    batchAttemptSeed: number
  ): Promise<number> => {
    const visualPending: Array<{
      q: GeneratedQuizQuestion;
      kind: QuestionVisualKind;
      query: string;
      caption: string;
      labels: string[];
      values: number[];
      equation: string;
    }> = [];
    let addedCount = 0;

    for (const raw of rawList) {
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

      const dupCheck = isDuplicateQuestionEnhanced(
        stem,
        conceptTag,
        dedupEntries,
        templateKeys
      );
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
        questions.length + 1 + batchAttemptSeed * 7,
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
      const safeDiagramSvg = sanitizeDiagramSvg(raw.diagramSvg);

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
        diagramSvg: safeDiagramSvg,
        source: "ai",
      };

      dedupEntries.push(dupCheck.entry);
      if (dupCheck.templateKey.length >= 24) {
        templateKeys.add(dupCheck.templateKey);
      }
      questions.push(qObj);
      addedCount += 1;

      if (safeDiagramSvg) {
        visualsCount += 1;
      } else {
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
    }

    if (visualPending.length > 0) {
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

    return addedCount;
  };

  emitProgress({
    phase: "preparing",
    batchIndex: 0,
    totalBatches,
    waveIndex: 0,
    totalWaves,
    generatedCount: 0,
    targetCount,
    duplicatesFiltered: 0,
    visualsAttached: 0,
    percent: 4,
    statusLabelAr: `جارٍ إطلاق التوليد المتوازي عبر 4 موديلات لتجهيز ${targetCount}/${targetCount} سؤالاً دفعة واحدة...`,
    statusLabelEn: `Launching 4-model parallel burst to generate ${targetCount}/${targetCount} questions at once...`,
    activeModels: [],
  });

  let nextGlobalBatchIdx = 0;
  let waveCount = 0;
  let consecutiveEmptyWaves = 0;
  let lastErrorMessage = "";
  const maxWaves = totalWaves + Math.min(8, Math.max(4, totalWaves * 2));

  while (questions.length < targetCount && waveCount < maxWaves) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const remaining = targetCount - questions.length;
    const waveSizes: number[] = [];
    let planned = 0;
    while (planned < remaining && waveSizes.length < MAX_CONCURRENCY) {
      const left = remaining - planned;
      const chunk = Math.min(PARALLEL_BATCH_SIZE, left);
      // Add tiny dedup buffer on the final smaller chunk so wave completes exact count in one shot
      const buffered =
        planned + chunk >= remaining && chunk <= 13
          ? Math.min(PARALLEL_BATCH_SIZE, chunk + 2)
          : chunk;
      waveSizes.push(buffered);
      planned += chunk;
    }

    waveCount += 1;
    const currentWaveNum = Math.min(waveCount, Math.max(totalWaves, waveCount));
    const waveStartBatchIdx = nextGlobalBatchIdx;
    const previousSnapshot = questions.map((q) => ({
      question: q.question,
      conceptTag: q.conceptTag,
    }));

    const plannedDisplayModels = waveSizes.map(
      (_, i) => GROQ_PARALLEL_MODELS[(waveStartBatchIdx + i) % GROQ_PARALLEL_MODELS.length]
    );
    const waveModelsLabel = Array.from(
      new Set(plannedDisplayModels.map((m) => m.split("/").pop() || m))
    ).join(" · ");

    emitProgress({
      phase: "generating",
      batchIndex: Math.min(totalBatches, waveStartBatchIdx + waveSizes.length),
      totalBatches: Math.max(totalBatches, waveStartBatchIdx + waveSizes.length),
      waveIndex: currentWaveNum,
      totalWaves: Math.max(totalWaves, currentWaveNum),
      generatedCount: questions.length,
      targetCount,
      duplicatesFiltered,
      visualsAttached: visualsCount,
      statusLabelAr: `موجة متوازية (${waveSizes.length} طلبات معاً): ${questions.length}/${targetCount} سؤالاً — ${waveModelsLabel}`,
      statusLabelEn: `Parallel burst (${waveSizes.length} concurrent): ${questions.length}/${targetCount} ready — ${waveModelsLabel}`,
      activeModels: Array.from(activeModels),
    });

    let waveAdded = 0;
    let waveRateLimited = false;
    let waveMaxRetryAfter = 0;

    const tasks = waveSizes.map(async (needed, localIdx) => {
      const globalBatchIdx = waveStartBatchIdx + localIdx;
      const preferredModel =
        GROQ_PARALLEL_MODELS[globalBatchIdx % GROQ_PARALLEL_MODELS.length];
      const focusAngle = getFocusAngleForBatch(globalBatchIdx, isAr);

      const res = await requestAiBatchFromServer({
        blueprint,
        needed,
        batchIndex: globalBatchIdx,
        totalBatches: Math.max(totalBatches, waveStartBatchIdx + waveSizes.length),
        preferredModel,
        focusAngle,
        previousQuestions: previousSnapshot,
        signal,
      });

      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

      if (res.ok && res.questions.length > 0) {
        if (res.modelUsed) activeModels.add(res.modelUsed);
        const added = await ingestQuestions(res.questions, globalBatchIdx + 1);
        waveAdded += added;
        emitProgress({
          phase: "generating",
          batchIndex: Math.min(
            Math.max(totalBatches, waveStartBatchIdx + waveSizes.length),
            globalBatchIdx + 1
          ),
          totalBatches: Math.max(totalBatches, waveStartBatchIdx + waveSizes.length),
          waveIndex: currentWaveNum,
          totalWaves: Math.max(totalWaves, currentWaveNum),
          generatedCount: questions.length,
          targetCount,
          duplicatesFiltered,
          visualsAttached: visualsCount,
          statusLabelAr: `جارٍ تجميع الأسئلة الفريدة بالتوازي: ${questions.length}/${targetCount} جاهز`,
          statusLabelEn: `Merging parallel batches: ${questions.length}/${targetCount} ready`,
          activeModels: Array.from(activeModels),
        });
      } else {
        if (res.status === 429) {
          waveRateLimited = true;
          waveMaxRetryAfter = Math.max(waveMaxRetryAfter, res.retryAfterSec ?? 12);
        }
        if (res.error) lastErrorMessage = res.error;
      }

      return res;
    });

    nextGlobalBatchIdx += waveSizes.length;
    const settled = await Promise.allSettled(tasks);

    // Propagate AbortError immediately if user cancelled
    const abortRejection = settled.find(
      (s): s is PromiseRejectedResult =>
        s.status === "rejected" &&
        s.reason instanceof Error &&
        s.reason.name === "AbortError"
    );
    if (abortRejection || signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    if (waveAdded === 0) {
      consecutiveEmptyWaves += 1;
      if (consecutiveEmptyWaves >= 4) break;

      const waitSec = waveRateLimited
        ? Math.min(35, Math.max(5, waveMaxRetryAfter || 10))
        : Math.min(10, Math.max(3, waveMaxRetryAfter || 4));

      await waitWithProgressCountdown({
        seconds: waitSec,
        baseProgress: {
          batchIndex: Math.min(totalBatches, nextGlobalBatchIdx),
          totalBatches: Math.max(totalBatches, nextGlobalBatchIdx),
          waveIndex: currentWaveNum,
          totalWaves: Math.max(totalWaves, currentWaveNum),
          generatedCount: questions.length,
          targetCount,
          duplicatesFiltered,
          visualsAttached: visualsCount,
          percent: computePercent(questions.length),
          activeModels: Array.from(activeModels),
        },
        reasonAr: waveRateLimited
          ? "تهدئة مؤقتة قصيرة لحدود سرعة الموديلات ثم استكمال الدفعات المتوازية"
          : "إعادة إطلاق الدفعة المتوازية لضمان اكتمال العدد الكامل بدقة",
        reasonEn: waveRateLimited
          ? "Short rate-limit cooldown before resuming parallel burst"
          : "Retrying parallel wave to complete the exact question count",
        signal,
        onProgress,
      });
    } else {
      consecutiveEmptyWaves = 0;
    }
  }

  // Strictly enforce exact order 1..N
  questions.forEach((q, idx) => {
    q.index = idx + 1;
  });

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
        ? `تم توليد ${questions.length} من أصل ${targetCount} سؤالاً فقط بسبب ضغط مؤقت على مزود الذكاء الاصطناعي. لضمان دقة العدد الكامل لم يتم خصم أي اختبار من رصيدك — يرجى إعادة المحاولة بعد لحظات.`
        : `Only ${questions.length} of ${targetCount} unique questions were generated due to temporary AI rate limits. Zero quota was deducted — please retry shortly.`
    );
  }

  const finalSnapshot = buildSessionSnapshot();

  emitProgress({
    phase: "done",
    batchIndex: totalBatches,
    totalBatches,
    waveIndex: totalWaves,
    totalWaves,
    generatedCount: questions.length,
    targetCount,
    duplicatesFiltered,
    visualsAttached: visualsCount,
    percent: 100,
    statusLabelAr: `اكتمل توليد ${questions.length}/${targetCount} سؤالاً فريداً بالكامل — جارٍ فتح الامتحان!`,
    statusLabelEn: `Completed all ${questions.length}/${targetCount} unique questions — launching exam!`,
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

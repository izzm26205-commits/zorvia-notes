import {
  cleanLatexToReadableMath,
  repairJsonString,
  sanitizeBoardText,
} from "@/lib/ai/responseSanitizer";
import {
  detectVisualNeedFromText,
  resolveQuestionVisualAsset,
  type QuestionVisualAsset,
  type QuestionVisualKind,
} from "@/lib/ai/testYourselfVisuals";
import { fetchJsonResilient, fetchWithResilience } from "@/lib/net/resilientFetch";
import {
  getDifficultyById,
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
  /** Optional structured scientific rule, formula, or step-by-step derivation */
  scientificRule?: string;
  /** Optional per-option note explaining why each distractor is wrong (aligned with options after shuffle) */
  wrongOptionNotes?: string[];
  /** Optional brief confirmation line shown when student answers correctly */
  briefConfirmation?: string;
  conceptTag: string;
  fingerprint: string;
  difficulty: QuizDifficultyId;
  visual?: QuestionVisualAsset;
  source: "ai" | "wiki_grounded";
}

export interface QuizGenerationProgress {
  phase: "researching" | "generating" | "visuals" | "done";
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
      stemSim >= 0.48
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
  // Deterministic pseudo-random Fisher-Yates shuffle based on question index & seed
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

function buildDifficultyDirective(difficulty: QuizDifficultyId, isProfessional: boolean, isAr: boolean): string {
  if (isAr) {
    if (isProfessional) {
      return "أسئلة مواقف مهنية وتطبيقية دقيقة تحاكي امتحانات الترخيص والترقية الاحترافية، مع 4 اختيارات شديدة التقارب تتطلب تمييزاً دقيقاً وفهماً عملياً عميقاً لمعايير المهنة والحالات الحدية.";
    }
    switch (difficulty) {
      case "easy":
        return "مستوى سهل: أسئلة مباشرة واضحة تختبر تثبيت التعريفات الأساسية والحقائق الرئيسية داخل الموضوع المحدد فقط.";
      case "medium":
        return "مستوى متوسط: أسئلة فهم وتطبيق متوازن شبيهة بأسئلة الامتحانات القياسية مع اختيارات منطقية واضحة.";
      case "hard":
        return "مستوى صعب: أسئلة تحليلية دقيقة ذات اختيارات متقاربة جداً (مُشتتات ذكية) تتطلب استبعاد الأخطاء الشائعة وحسابات أو مقارنات دقيقة.";
      case "complex":
        return "مستوى معقد: أسئلة متعددة الخطوات تربط أكثر من قاعدة أو مفهوم داخل نفس الموضوع المحدد فقط، وتختبر القدرة على التفكيك والتركيب.";
      case "higher_order":
        return "مستوى عليا (Higher-Order Thinking): أسئلة تفكير ناقد عميق، استنتاج، تقييم بدائل، واكتشاف أخطاء وحالات حدية معقدة ضمن حدود المنهج المحدد للمرحلة الدراسية فقط.";
    }
  }

  if (isProfessional) {
    return "Realistic workplace scenarios and licensing-style items with 4 closely matched, plausible distractors testing applied standards, judgment, and edge cases.";
  }
  switch (difficulty) {
    case "easy":
      return "Easy tier: clear direct questions verifying core definitions and fundamental facts strictly inside the requested topic.";
    case "medium":
      return "Medium tier: balanced comprehension and standard exam-style application with plausible distractors.";
    case "hard":
      return "Hard tier: analytical items with very close, tricky distractors requiring careful elimination and precision.";
    case "complex":
      return "Complex tier: multi-step reasoning questions integrating two or more ideas strictly within the exact same topic.";
    case "higher_order":
      return "Higher-Order tier: deep critical thinking, diagnosis, edge-case evaluation, and inference strictly within the selected academic stage scope.";
  }
}

function buildCompactPreviousSummary(existing: GeneratedQuizQuestion[], maxItems = 40): string {
  if (existing.length === 0) return "";
  const recent = existing.slice(-maxItems);
  const olderConcepts =
    existing.length > maxItems
      ? Array.from(
          new Set(
            existing
              .slice(0, existing.length - maxItems)
              .map((q) => q.conceptTag)
              .filter(Boolean)
          )
        ).slice(0, 50)
      : [];

  const lines: string[] = [];
  if (olderConcepts.length > 0) {
    lines.push(`Already covered concepts (DO NOT REPEAT): ${olderConcepts.join(" | ")}`);
  }
  lines.push("Previously generated questions (DO NOT repeat wording, numbers, or idea):");
  recent.forEach((q) => {
    const shortStem = q.question.replace(/\s+/g, " ").slice(0, 88);
    lines.push(`- [${q.conceptTag}] ${shortStem}`);
  });
  return lines.join("\n");
}

function buildBatchSystemPrompt(blueprint: QuizSetupBlueprint): string {
  const isAr = blueprint.curriculumLanguage === "arabic";
  const stageDesc = blueprint.isProfessional
    ? blueprint.workField
      ? `${isAr ? "مسار مهني / يعمل الآن — مجال العمل:" : "Working Professional — Field:"} ${blueprint.workField}`
      : isAr
        ? "مسار مهني / يعمل الآن"
        : "Working Professional"
    : `${isAr ? blueprint.trackLabelAr : blueprint.trackLabelEn}${
        blueprint.specialization ? ` — ${blueprint.specialization}` : ""
      }`;

  const diffMeta = getDifficultyById(blueprint.difficulty);
  const diffDirective = buildDifficultyDirective(
    blueprint.difficulty,
    blueprint.isProfessional,
    isAr
  );

  if (isAr) {
    return `أنت لجنة خبراء واضعي امتحانات رسمية لمنصة Zorvia التعليمية.
مهمتك: توليد دفعة أسئلة اختيار من متعدد (MCQ) بصيغة JSON صالحة 100% فقط (بدون أي نص أو markdown خارج JSON).

القواعد الحديدية الإلزامية:
1. التزام 100% بالموضوع المحدد فقط: «${blueprint.topic}». يُمنع منعاً باتاً أي سؤال عام أو عشوائي خارج هذا الموضوع.
2. المرحلة / المسار: ${stageDesc}.
3. لغة التعليم: تعليم عربي فصيح ودقيق (استخدم المصطلحات المعتمدة في المناهج العربية).
4. مستوى الصعوبة (${diffMeta.labelAr}): ${diffDirective}
5. يُمنع منعاً باتاً تكرار أي سؤال أو فكرة أو نفس صياغة الأرقام المذكورة في قائمة الأسئلة السابقة. يجب أن يختبر كل سؤال زاوية علمية أو تطبيقية جديدة تماماً.
6. كل سؤال يحتوي بالضبط على 4 اختيارات مختلفة وغير مكررة، وإجابة واحدة صحيحة فقط، وشرح موجز واضح سبب صحة الإجابة.
7. المعادلات العلمية والكيميائية والرياضية تُكتب بصيغة الكتب النظيفة بأرقام علوية وسفلية حقيقية (مثل: H₂O، E = mc²، Fe²⁺، Ω، →) ويُمنع تماماً كود LaTeX خام مثل \\text أو \\frac أو الأقواس { } أو علامة ^.
8. الأسئلة المصورة الذكية: إذا كان السؤال يتعلق بدائرة كهربائية أو رسم هندسي أو موجة أو ذرة أو تشريح أو خريطة أو دورة أو منحنى/إحصاء أو مخطط تدفق، فاضبط needsVisual=true وحدد visualKind بدقة واكتب visualQuery بالإنجليزية (2-4 كلمات واضحة للبحث عن صورة حقيقية أو وصف المخطط) و diagramLabels (حتى 4 تسميات قصيرة). غير ذلك اجعل visualKind="none".

المخطط المطلوب حرفياً:
{
  "questions": [
    {
      "question": "نص السؤال واضح ودقيق بدون ترقيم",
      "options": ["الخيار الأول", "الخيار الثاني", "الخيار الثالث", "الخيار الرابع"],
      "correctIndex": 0,
      "explanation": "شرح واضح ومفصل يبين سبب صحة الإجابة الصحيحة",
      "briefConfirmation": "توضيح موجز (جملة واحدة) لتأكيد المعلومة عند الحل الصحيح",
      "scientificRule": "القاعدة العلمية أو القانون أو الخطوات الرياضية/الكيميائية الكاملة للحل بصيغة Unicode نظيفة (كل خطوة في سطر)",
      "wrongOptionNotes": ["", "سبب خطأ الخيار الثاني بإيجاز ودقة", "سبب خطأ الخيار الثالث بإيجاز ودقة", "سبب خطأ الخيار الرابع بإيجاز ودقة"],
      "conceptTag": "عنوان الفكرة الفرعية المختبرة (2-4 كلمات)",
      "needsVisual": false,
      "visualKind": "none",
      "visualQuery": "",
      "visualCaption": "",
      "diagramLabels": [],
      "diagramValues": [],
      "equation": ""
    }
  ]
}
القيم المسموحة لـ visualKind هي: "none" | "photo" | "diagram" | "chart" | "map" | "anatomy" | "circuit" | "geometry" | "wave" | "atom" | "cycle" | "flow".`;
  }

  return `You are an elite official exam committee for the Zorvia education platform.
Task: Generate a batch of multiple-choice questions (MCQs) strictly as valid JSON only (no prose, no markdown outside JSON).

Non-negotiable rules:
1. 100% STRICT TOPIC SCOPE: "${blueprint.topic}". NEVER include generic or off-topic trivia.
2. Academic stage / career track: ${stageDesc}.
3. Curriculum language: International / English terminology matching ${blueprint.curriculumLanguage === "foreign" ? "foreign/languages schools & universities" : "academic standards"}.
4. Difficulty (${diffMeta.labelEn}): ${diffDirective}
5. ZERO DUPLICATION: Never repeat any question stem, numeric setup, or core concept listed in the previously generated summary. Every item must test a genuinely distinct angle.
6. Exactly 4 distinct non-empty options per question, exactly 1 correctIndex (0..3), a clear explanation, briefConfirmation, scientificRule (with clean step-by-step law/derivation), and wrongOptionNotes (empty string for correctIndex, short reason why each wrong option fails).
7. Clean textbook Unicode notation for formulas (e.g., H₂O, E = mc², Fe²⁺, Ω, →). NEVER output raw LaTeX like \\text, \\frac, curly braces { }, or ^.
8. Smart visual questions: if the question genuinely benefits from a figure (circuit, geometry triangle/circle, wave, atom, anatomy, map, cycle, chart, or flow diagram), set needsVisual=true, accurate visualKind, concise visualQuery (2-4 concrete English nouns for image search), visualCaption, and up to 4 short diagramLabels. Otherwise set visualKind="none".

Exact JSON schema:
{
  "questions": [
    {
      "question": "Clear question text without numbering",
      "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
      "correctIndex": 0,
      "explanation": "Clear explanation of why the correct option is right",
      "briefConfirmation": "One-line confirmation shown when student answers correctly",
      "scientificRule": "Core scientific rule, law, or full math/chemistry step-by-step solution in clean Unicode",
      "wrongOptionNotes": ["", "Why option 2 is incorrect", "Why option 3 is incorrect", "Why option 4 is incorrect"],
      "conceptTag": "Short tested sub-concept (2-4 words)",
      "needsVisual": false,
      "visualKind": "none",
      "visualQuery": "",
      "visualCaption": "",
      "diagramLabels": [],
      "diagramValues": [],
      "equation": ""
    }
  ]
}
Allowed visualKind values: "none" | "photo" | "diagram" | "chart" | "map" | "anatomy" | "circuit" | "geometry" | "wave" | "atom" | "cycle" | "flow".`;
}

function buildBatchUserPrompt(params: {
  blueprint: QuizSetupBlueprint;
  needed: number;
  batchIndex: number;
  totalBatches: number;
  previousSummary: string;
  wikiFacts?: string;
}): string {
  const isAr = params.blueprint.curriculumLanguage === "arabic";
  const factsBlock = params.wikiFacts
    ? `\n${isAr ? "مرجع علمي موثق حول الموضوع فقط:" : "Verified topic reference facts:"}\n${params.wikiFacts.slice(0, 1400)}\n`
    : "";
  const prevBlock = params.previousSummary
    ? `\n${params.previousSummary}\n`
    : "";

  if (isAr) {
    return `ولّد الآن بالضبط ${params.needed} أسئلة جديدة وفريدة تماماً (الدفعة ${params.batchIndex + 1} من ${params.totalBatches}) حول هذا الموضوع الحصري:
«${params.blueprint.topic}»
${factsBlock}${prevBlock}
تذكير: أعد JSON فقط بالشكل {"questions": [...]} مع ${params.needed} عناصر فريدة 100%.`;
  }

  return `Generate exactly ${params.needed} brand-new, completely unique questions (Batch ${params.batchIndex + 1} of ${params.totalBatches}) strictly about:
"${params.blueprint.topic}"
${factsBlock}${prevBlock}
Reminder: Return JSON only as {"questions": [...]} with exactly ${params.needed} unique items.`;
}

function extractQuestionsArray(raw: string): RawAiQuestion[] {
  const cleaned = raw
    .replace(/^\uFEFF/, "")
    .replace(/```(?:json)?\s*/gi, "")
    .replace(/```/g, "")
    .trim();
  if (!cleaned) return [];

  const candidates = [cleaned, repairJsonString(cleaned)];
  for (const cand of candidates) {
    try {
      const parsed = JSON.parse(cand) as unknown;
      if (Array.isArray(parsed)) return parsed as RawAiQuestion[];
      if (parsed && typeof parsed === "object") {
        const rec = parsed as Record<string, unknown>;
        if (Array.isArray(rec.questions)) return rec.questions as RawAiQuestion[];
        if (Array.isArray(rec.items)) return rec.items as RawAiQuestion[];
        if (Array.isArray(rec.quiz)) return rec.quiz as RawAiQuestion[];
      }
    } catch {
      // Try next strategy
    }
  }

  // Fallback array extraction if surrounded by stray text
  const arrStart = cleaned.indexOf("[");
  const arrEnd = cleaned.lastIndexOf("]");
  if (arrStart >= 0 && arrEnd > arrStart) {
    try {
      const arr = JSON.parse(cleaned.slice(arrStart, arrEnd + 1).replace(/,\s*([}\]])/g, "$1"));
      if (Array.isArray(arr)) return arr as RawAiQuestion[];
    } catch {
      // Ignore
    }
  }

  return [];
}

async function queryCloudAiForJson(
  userPrompt: string,
  systemPrompt: string,
  signal?: AbortSignal
): Promise<{ text: string; modelUsed: string }> {
  const models = ["openai", "mistral"];
  for (const model of models) {
    if (signal?.aborted) return { text: "", modelUsed: "" };
    try {
      const res = await fetchWithResilience(
        "https://text.pollinations.ai/openai",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({
            model,
            temperature: 0.55,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
          }),
        },
        {
          timeoutMs: 30000,
          retries: 1,
          retryDelayMs: 450,
          retryStatuses: [408, 425, 500, 502, 503, 504],
        }
      );
      if (res.status === 401 || res.status === 403) {
        return { text: "", modelUsed: "" };
      }
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const txt = data?.choices?.[0]?.message?.content;
        if (typeof txt === "string" && txt.trim().length > 30) {
          return { text: txt.trim(), modelUsed: `Pollinations (${model})` };
        }
      }
    } catch {
      if (signal?.aborted) return { text: "", modelUsed: "" };
    }
  }

  // Tertiary plain POST endpoint
  try {
    const res = await fetchWithResilience(
      "https://text.pollinations.ai/",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          model: "openai",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      },
      {
        timeoutMs: 26000,
        retries: 0,
      }
    );
    if (res.ok) {
      const txt = (await res.text()).trim();
      if (txt.length > 30 && !txt.startsWith("<!DOCTYPE") && !txt.startsWith("<html")) {
        return { text: txt, modelUsed: "Pollinations (backup)" };
      }
    }
  } catch {
    // Ignore
  }

  return { text: "", modelUsed: "" };
}

interface WikiTopicResearch {
  title: string;
  englishTitle: string;
  sentences: string[];
  rawSummary: string;
}

const GENERIC_WIKI_WORDS = new Set([
  "عده", "عدد", "طريق", "طرق", "عمل", "اعمال", "شكل", "اشكال", "امر", "امور", "حال", "حاله",
  "حالات", "بعض", "ايضا", "اكثر", "اقل", "اول", "اخر", "ثاني", "ثالث", "عام", "خاص", "كبير",
  "صغير", "جديد", "قديم", "مهم", "اساسي", "اساس", "نوع", "انواع", "جزء", "اجزاء", "قيمه", "مثال",
  "امثله", "واحد", "واحده", "اثنين", "ثلاث", "اليه", "يعني", "تسمي", "يسمي", "الانجليزيه",
  "بالانجليزيه", "فرنسيه", "لاتينيه", "انظر", "راجع", "مقاله", "صفحه", "موضوع", "بحث",
  "اسم", "مبدا", "تعبير", "رمز", "صياغه", "معين", "نفس", "اخري", "اخر", "لاحقا", "مبينه",
  "مبسطه", "بسيطه", "معقده", "ثابته", "متغير", "تغيير", "تتغير", "تعديل", "تعديلها", "تعريف",
  "يمكن", "يلاحظ", "لاحظ", "يعبر", "يقاس", "تقاس", "يرمز", "تشير", "استنتج", "يمر", "المار",
  "المستخدم", "المطبق", "المبنيه", "المعقده", "البسيطه", "الموضحه", "السابقه", "التاليه",
  "طرفي", "طرفيه", "فيها", "منها", "اليها", "عليها", "معها", "عنه", "عنها", "نسبه", "صوره",
  "صورتها", "اللاتيني", "الالماني", "نحو", "حوالي", "خلال", "عندما", "حيثما", "دائما", "يكفيان",
  "سلوكه", "شده", "مقدار", "كميه", "وحده", "تساوي", "يساوي", "يتناسب", "تناسب", "طرديا", "عكسيا",
  "used", "using", "many", "some", "more", "most", "less", "such", "also", "very", "form",
  "type", "case", "part", "example", "called", "known", "well", "first", "second", "other",
  "name", "term", "value", "same", "given", "based", "makes", "means", "shows", "refers",
]);

function extractTopicSubqueries(cleanTopic: string, isAr: boolean): string[] {
  const queries: string[] = [cleanTopic];
  const splitRe = isAr
    ? /\s*(?:،|,|؛|;|\+|\/|–|—|\s-\s|\sو(?=[\u0600-\u06FF]{3,})|\sمع\s|\sأو\s|\sاو\s)\s*/
    : /\s*(?:,|;|\+|\/|–|—|\s-\s|\band\b|\bwith\b|\bor\b)\s*/i;

  const parts = cleanTopic
    .split(splitRe)
    .map((p) => p.trim())
    .filter((p) => p.length >= 4 && p !== cleanTopic);

  for (const part of parts) {
    const meaningful = part
      .split(/\s+/)
      .filter(
        (w) =>
          w.length >= 2 &&
          !AR_STOPWORDS.has(w.toLowerCase()) &&
          !EN_STOPWORDS.has(w.toLowerCase())
      );
    if (meaningful.length >= 1) {
      const compact = meaningful.slice(0, 3).join(" ").trim();
      if (compact.length >= 4) queries.push(compact);
    }
    if (meaningful.length >= 3) {
      const pair = meaningful.slice(0, 2).join(" ").trim();
      if (pair.length >= 4) queries.push(pair);
    }
  }

  const allMeaningful = cleanTopic
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 2 &&
        !AR_STOPWORDS.has(w.toLowerCase()) &&
        !EN_STOPWORDS.has(w.toLowerCase())
    );
  if (allMeaningful.length >= 3) {
    const leadPair = allMeaningful.slice(0, 2).join(" ").trim();
    if (leadPair.length >= 4) queries.push(leadPair);
  }

  return Array.from(new Set(queries)).slice(0, 5);
}

function stripWikiNoise(sentence: string): string {
  return sentence
    .replace(/\((?:ب?الإنجليزية|بالإنجليزية|English|بالفرنسية|الفرنسية|باللاتينية|اللاتينية)[^)]{0,80}\)/gi, "")
    .replace(/\[\d+\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreWikiHit(topic: string, hitTitle: string, hitSnippet: string): number {
  const normTopic = normalizeTextForFingerprint(topic);
  const normTitle = normalizeTextForFingerprint(hitTitle);
  const normSnippet = normalizeTextForFingerprint(hitSnippet);
  const topicTokens = Array.from(extractTokenSet(topic));
  if (topicTokens.length === 0) return -1;

  const titleTokenStr = normTitle
    .split(" ")
    .map((t) => stripArabicCommonPrefix(t))
    .join(" ");
  const snippetTokenStr = normSnippet
    .split(" ")
    .map((t) => stripArabicCommonPrefix(t))
    .join(" ");

  let score = 0;
  // Strong bonus when the article title contains the exact normalized topic or core 2-word phrase
  if (normTitle === normTopic) score += 120;
  else if (normTopic.includes(normTitle) && normTitle.length >= 5) score += 55;
  else if (normTitle.includes(normTopic) && normTopic.length >= 5) score += 65;

  const corePair = topicTokens.slice(0, 2).join(" ");
  if (topicTokens.length >= 2 && (normTitle.includes(corePair) || titleTokenStr.includes(corePair))) {
    score += 75;
  }

  let matchedCount = 0;
  topicTokens.forEach((tk, idx) => {
    const inTitle = normTitle.includes(tk) || titleTokenStr.includes(tk);
    const inSnippet = normSnippet.includes(tk) || snippetTokenStr.includes(tk);
    if (inTitle || inSnippet) matchedCount += 1;
    // Leading topic words (e.g. "قانون أوم" in "قانون أوم للدوائر المغلقة") carry far higher weight
    const leadWeight = idx < 2 ? 2.2 : 1;
    if (inTitle) score += 18 * leadWeight;
    else if (inSnippet) score += 4 * leadWeight;
  });

  const minRequired = topicTokens.length <= 2 ? 1 : Math.min(2, topicTokens.length);
  if (matchedCount < minRequired) return -1;
  return score;
}

async function fetchStrictWikiResearch(
  topic: string,
  isAr: boolean,
  signal?: AbortSignal
): Promise<WikiTopicResearch> {
  const cleanTopic = topic
    .replace(/[؟?!.:،؛()[\]{}"'«»]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  if (cleanTopic.length < 2) {
    return { title: topic, englishTitle: "", sentences: [], rawSummary: "" };
  }

  const primaryHost = isAr ? "ar.wikipedia.org" : "en.wikipedia.org";
  const queries = extractTopicSubqueries(cleanTopic, isAr);

  const searchResponses = await Promise.all(
    queries.map((q) =>
      fetchJsonResilient<{
        query?: { search?: Array<{ title?: string; snippet?: string }> };
      }>(
        `https://${primaryHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          q
        )}&srlimit=5&utf8=1&format=json&origin=*`,
        { signal },
        { timeoutMs: 6500, retries: 0 }
      )
    )
  );

  // Pick top hit per subquery first so multi-part topics pull articles for ALL parts
  const chosenTitles: string[] = [];
  const chosenSet = new Set<string>();
  const dedupHits = new Map<string, { title: string; snippet: string; score: number }>();

  searchResponses.forEach((data, qIdx) => {
    const qText = queries[qIdx] ?? cleanTopic;
    let bestForSubquery: { title: string; score: number } | null = null;
    for (const h of data?.query?.search ?? []) {
      const title = String(h.title ?? "").trim();
      const snippet = String(h.snippet ?? "").replace(/<[^>]+>/g, "").trim();
      if (!title) continue;
      const scSub = scoreWikiHit(qText, title, snippet);
      const scFull = scoreWikiHit(cleanTopic, title, snippet);
      const sc = Math.max(scSub, scFull);
      if (sc < 0) continue;
      const prev = dedupHits.get(title);
      if (!prev || sc > prev.score) {
        dedupHits.set(title, { title, snippet, score: sc });
      }
      if (scSub >= 28 && (!bestForSubquery || scSub > bestForSubquery.score)) {
        bestForSubquery = { title, score: scSub };
      }
    }
    if (bestForSubquery && !chosenSet.has(bestForSubquery.title) && chosenTitles.length < 3) {
      chosenSet.add(bestForSubquery.title);
      chosenTitles.push(bestForSubquery.title);
    }
  });

  const rankedHits = Array.from(dedupHits.values()).sort((a, b) => b.score - a.score);
  if (rankedHits.length === 0) {
    return { title: topic, englishTitle: "", sentences: [], rawSummary: "" };
  }

  for (const h of rankedHits) {
    if (chosenTitles.length >= 3) break;
    if (!chosenSet.has(h.title)) {
      chosenSet.add(h.title);
      chosenTitles.push(h.title);
    }
  }

  const topTitles = chosenTitles.slice(0, 3);
  const bestTitle = topTitles[0];

  const [extractData, langData] = await Promise.all([
    fetchJsonResilient<{
      query?: { pages?: Record<string, { extract?: string; title?: string }> };
    }>(
      `https://${primaryHost}/w/api.php?action=query&titles=${encodeURIComponent(
        topTitles.join("|")
      )}&prop=extracts&explaintext=1&exchars=9000&format=json&origin=*`,
      { signal },
      { timeoutMs: 7000, retries: 0 }
    ),
    isAr
      ? fetchJsonResilient<{
          query?: { pages?: Record<string, { langlinks?: Array<{ "*": string }> }> };
        }>(
          `https://ar.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
            bestTitle
          )}&prop=langlinks&lllang=en&format=json&origin=*`,
          { signal },
          { timeoutMs: 5000, retries: 0 }
        )
      : Promise.resolve(null),
  ]);

  const pages = extractData?.query?.pages ? Object.values(extractData.query.pages) : [];
  // Keep primary article extract first, then secondary tightly relevant articles
  pages.sort((a, b) => {
    const ai = topTitles.indexOf(String(a.title ?? ""));
    const bi = topTitles.indexOf(String(b.title ?? ""));
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  // Interleave sentences across matched articles so multi-part topics get balanced coverage
  const perArticleSentences = pages.map((p) =>
    String(p.extract ?? "")
      .split(/\n+|(?<=[.!?؟])\s+/)
      .map((s) => stripWikiNoise(s.replace(/^=+.*=+$/, "")))
      .filter(
        (s) =>
          s.length >= 34 &&
          s.length <= 240 &&
          !s.startsWith("==") &&
          !/[:：]$/.test(s) &&
          !/^(?:انظر أيضا|انظر أيضاً|مراجع|مصادر|وصلات خارجية|see also|references|external links)/i.test(
            s
          )
      )
  );
  const combinedInterleaved: string[] = [];
  const maxLen = perArticleSentences.reduce((m, arr) => Math.max(m, arr.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const arr of perArticleSentences) {
      if (i < arr.length) combinedInterleaved.push(arr[i]);
    }
  }
  const combinedExtract = combinedInterleaved.join("\n");
  const resolvedTitle = topTitles.length > 1 ? topTitles.slice(0, 2).join(isAr ? " و " : " & ") : bestTitle;
  const englishTitle = langData?.query?.pages
    ? Object.values(langData.query.pages)[0]?.langlinks?.[0]?.["*"] ?? ""
    : isAr
      ? ""
      : bestTitle;

  const snippetSentences = rankedHits
    .map((h) => stripWikiNoise(h.snippet))
    .filter((s) => s.length >= 28);

  const extractSentences = combinedExtract
    .split(/\n+|(?<=[.!?؟])\s+/)
    .map((s) => stripWikiNoise(s.replace(/^=+.*=+$/, "")))
    .filter(
      (s) =>
        s.length >= 34 &&
        s.length <= 240 &&
        !s.startsWith("==") &&
        !/^(?:انظر أيضا|انظر أيضاً|مراجع|مصادر|وصلات خارجية|see also|references|external links)/i.test(
          s
        )
    );

  const uniqueSentences: string[] = [];
  const seenNorm = new Set<string>();
  for (const s of [...extractSentences, ...snippetSentences]) {
    const n = normalizeTextForFingerprint(s);
    if (n.length < 22 || seenNorm.has(n)) continue;
    seenNorm.add(n);
    uniqueSentences.push(s);
    if (uniqueSentences.length >= 100) break;
  }

  return {
    title: resolvedTitle,
    englishTitle,
    sentences: uniqueSentences,
    rawSummary: uniqueSentences.slice(0, 12).join(" "),
  };
}

/**
 * Generates strict, topic-grounded backup MCQs purely from verified Wikipedia
 * sentences of the user's exact topic ONLY when the cloud AI endpoint is unreachable.
 * Guarantees 0 duplicate fingerprints and honest topic relevance.
 */
function buildWikiGroundedBackupBatch(params: {
  blueprint: QuizSetupBlueprint;
  wiki: WikiTopicResearch;
  needed: number;
  existingEntries: DedupEntry[];
  startIdx: number;
}): GeneratedQuizQuestion[] {
  const isAr = params.blueprint.curriculumLanguage === "arabic";
  const out: GeneratedQuizQuestion[] = [];
  if (params.wiki.sentences.length < 3) return out;

  const stripEdgePunctuation = (raw: string): string =>
    raw
      .replace(/^[\s«»"'()[\]{}.,;:!؟?،؛\-–—]+|[\s«»"'()[\]{}.,;:!؟?،؛\-–—]+$/g, "")
      .trim();

  const looksLikeArabicCliticFragment = (word: string): boolean => {
    if (!/[\u0600-\u06FF]/.test(word)) return false;
    // Reject conjunction/preposition-glued verbs or modifiers like واستنتج، ويلاحظ، بالمقاومة، بالرمز، بتغير، لصورتها
    if (/^(?:و|ف)(?:ال|يت|تت|يس|يق|تق|يع|اس|يم|يل|ان|شد|لم|قد|لا)/.test(word)) return true;
    if (/^(?:ب|ل|ك)(?:ال|تغير|صور|تيار|مقاوم|رمز|جهد|فرق)/.test(word)) return true;
    if (/^(?:بال|لل|كال|فال|وال)/.test(word) && word.length >= 6) return true;
    return false;
  };

  const isGoodTerm = (w: string): boolean => {
    const cleaned = stripEdgePunctuation(cleanQuizText(w));
    if (cleaned.length < 4 || cleaned.length > 26) return false;
    if (/[\\{}^_[\]=+<>/*|~`#$@%&،؛,.:;!?؟()"']/.test(cleaned)) return false;
    if (!/\p{L}{3,}/u.test(cleaned)) return false;
    if (looksLikeArabicCliticFragment(cleaned)) return false;
    const k = normalizeTextForFingerprint(cleaned);
    if (k.length < 4) return false;
    const stripped = stripArabicCommonPrefix(k);
    return (
      !AR_STOPWORDS.has(k) &&
      !AR_STOPWORDS.has(stripped) &&
      !EN_STOPWORDS.has(k) &&
      !GENERIC_WIKI_WORDS.has(k) &&
      !GENERIC_WIKI_WORDS.has(stripped)
    );
  };

  const topicTokenSet = extractTokenSet(params.blueprint.topic);
  const scoreScientificTerm = (word: string): number => {
    const norm = normalizeTextForFingerprint(word);
    const stripped = stripArabicCommonPrefix(norm);
    let score = 0;
    if (topicTokenSet.has(norm) || topicTokenSet.has(stripped)) score += 6;
    if (word.startsWith("ال") && word.length >= 6) score += 3;
    if (word.length >= 5 && word.length <= 16) score += 2;
    return score;
  };

  // Extract salient terms across the article to construct plausible close distractors
  const termPool: string[] = [];
  const termSeen = new Set<string>();
  for (const sent of params.wiki.sentences) {
    const words = sent
      .replace(/[«»"'()[\]{}.,;:!؟?،؛]/g, " ")
      .split(/\s+/)
      .map((w) => stripEdgePunctuation(w))
      .filter(isGoodTerm);
    for (const w of words) {
      const k = normalizeTextForFingerprint(w);
      if (!termSeen.has(k)) {
        termSeen.add(k);
        termPool.push(w);
      }
      if (termPool.length >= 220) break;
    }
  }

  const pickDistractors = (
    answer: string,
    maskedNorm: string,
    seed: number
  ): [string, string, string] => {
    const ansKey = normalizeTextForFingerprint(answer);
    const ansStripped = stripArabicCommonPrefix(ansKey);
    const chosen: string[] = [];
    const chosenKeys = new Set<string>([ansKey, ansStripped]);
    const step = Math.max(1, (seed % 7) + 2);
    for (let i = 0; i < termPool.length && chosen.length < 3; i += 1) {
      const cand = stripEdgePunctuation(termPool[(seed + i * step) % termPool.length]);
      if (!cand) continue;
      const ck = normalizeTextForFingerprint(cand);
      const cStripped = stripArabicCommonPrefix(ck);
      if (
        !chosenKeys.has(ck) &&
        !chosenKeys.has(cStripped) &&
        !ck.includes(ansKey) &&
        !ansKey.includes(ck) &&
        !maskedNorm.includes(ck) &&
        Math.abs(cand.length - answer.length) <= 8
      ) {
        chosenKeys.add(ck);
        chosenKeys.add(cStripped);
        chosen.push(cand);
      }
    }
    const genericFallbacks = isAr
      ? ["عامل ثانوي غير مباشر", "مؤشر مستقل عن الموضوع", "حالة استثنائية غير مرتبطة"]
      : ["Unrelated secondary factor", "Independent external variable", "Non-applicable edge case"];
    let fi = 0;
    while (chosen.length < 3) {
      chosen.push(genericFallbacks[fi % genericFallbacks.length]);
      fi += 1;
    }
    return [chosen[0], chosen[1], chosen[2]];
  };

  for (let i = 0; i < params.wiki.sentences.length && out.length < params.needed; i += 1) {
    const sentence = params.wiki.sentences[(params.startIdx + i) % params.wiki.sentences.length];
    if (/[:：]\s*$/.test(sentence)) continue;
    const words = sentence
      .replace(/[«»"'()[\]{}.,;:!؟?،؛]/g, " ")
      .split(/\s+/)
      .map((w) => stripEdgePunctuation(w))
      .filter(isGoodTerm);

    if (words.length < 3) continue;
    // Choose the most scientifically informative term (preferring domain nouns over verbs/fillers)
    const rankedWords = [...words].sort(
      (a, b) => scoreScientificTerm(b) - scoreScientificTerm(a)
    );
    const targetWord = rankedWords[i % Math.min(3, rankedWords.length)];
    const escapedTarget = targetWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const boundaryRe = new RegExp(`(^|[\\s«»"'().,;:!؟?])(${escapedTarget})(?=[\\s«»"'().,;:!؟?]|$)`);
    const maskedSentence = boundaryRe.test(sentence)
      ? sentence.replace(boundaryRe, "$1________")
      : sentence.replace(new RegExp(escapedTarget), "________");
    if (maskedSentence === sentence) continue;

    const stem = isAr
      ? `في إطار موضوع «${params.wiki.title}»، أي مصطلح أو مفهوم يكمل العبارة العلمية التالية بدقة؟\n"${maskedSentence}"`
      : `Within "${params.wiki.title}", which term accurately completes the following statement?\n"${maskedSentence}"`;

    const conceptTag = isAr
      ? `مفهوم ${targetWord}`
      : `Concept: ${targetWord}`;

    const check = isDuplicateQuestion(stem, conceptTag, params.existingEntries);
    if (check.duplicate) continue;

    const distractors = pickDistractors(
      targetWord,
      normalizeTextForFingerprint(maskedSentence),
      params.startIdx + i * 11
    );
    const wrongNotes = [
      "",
      isAr
        ? `المصطلح «${distractors[0]}» يعبّر عن مفهوم مختلف داخل موضوع «${params.wiki.title}» ولا يحقق معنى العبارة المرجعية.`
        : `"${distractors[0]}" refers to a different concept and does not complete the verified statement accurately.`,
      isAr
        ? `المصطلح «${distractors[1]}» غير مطابق للسياق العلمي المذكور في العبارة؛ لذا يؤدي لاختلال التعريف الدقيق.`
        : `"${distractors[1]}" does not match the scientific context of the statement.`,
      isAr
        ? `المصطلح «${distractors[2]}» لا يصف الفكرة المقصودة هنا وفق المرجع العلمي للموضوع.`
        : `"${distractors[2]}" does not represent the intended term in the reference statement.`,
    ];
    const shuffled = seededShuffleOptions(
      [
        cleanQuizText(targetWord),
        cleanQuizText(distractors[0]),
        cleanQuizText(distractors[1]),
        cleanQuizText(distractors[2]),
      ],
      0,
      params.startIdx + i + 17,
      wrongNotes
    );

    if (shuffled.options.some((o) => !o || o.trim().length < 2)) continue;
    const uniqueCleanOpts = new Set(shuffled.options.map((o) => normalizeTextForFingerprint(o)));
    if (uniqueCleanOpts.size < 4) continue;

    const cleanedSentence = cleanQuizText(sentence);

    params.existingEntries.push(check.entry);
    out.push({
      id: `q_${params.startIdx + out.length + 1}_${check.fingerprint.slice(3, 9)}`,
      index: params.startIdx + out.length + 1,
      question: stem,
      options: shuffled.options,
      correctIndex: shuffled.correctIndex,
      explanation: isAr
        ? `المصطلح الدقيق وفق المرجع العلمي للموضوع هو «${targetWord}» لأن العبارة الصحيحة تنص على: ${cleanedSentence}`
        : `The exact term from the verified topic reference is "${targetWord}" because the reference states: ${cleanedSentence}`,
      briefConfirmation: isAr
        ? `أحسنت! «${targetWord}» هو المصطلح الصحيح الذي يكمل الحقيقة العلمية داخل «${params.wiki.title}».`
        : `Correct! "${targetWord}" accurately completes the verified fact in "${params.wiki.title}".`,
      scientificRule: isAr
        ? `القاعدة / النص المرجعي الكامل (${params.wiki.title}):\n${cleanedSentence}`
        : `Verified Reference Rule (${params.wiki.title}):\n${cleanedSentence}`,
      wrongOptionNotes: shuffled.wrongOptionNotes,
      conceptTag,
      fingerprint: check.fingerprint,
      difficulty: params.blueprint.difficulty,
      source: "wiki_grounded",
    });
  }

  return out;
}

/**
 * Main Phase 2 strict question generation engine.
 * - Sequential batches (handles 10 to 300 questions reliably)
 * - Passes previous question summaries + computes exact & semantic fingerprints (0 duplicates)
 * - 100% strict adherence to blueprint.topic, stage/workField, curriculumLanguage, and difficulty
 * - Automatic smart illustrations (Wikimedia/Wikipedia photos or crisp labeled SVG diagrams)
 */
export async function generateTestYourselfQuiz(params: {
  blueprint: QuizSetupBlueprint;
  signal?: AbortSignal;
  onProgress?: (progress: QuizGenerationProgress) => void;
}): Promise<QuizSessionData> {
  const { blueprint, signal, onProgress } = params;
  const isAr = blueprint.curriculumLanguage === "arabic";
  const targetCount = Math.max(10, Math.min(300, Math.round(blueprint.questionCount)));
  const batchSize = targetCount <= 40 ? 10 : 12;
  const totalBatches = Math.ceil(targetCount / batchSize);
  const activeModels = new Set<string>();
  const usedImageUrls = new Set<string>();
  const dedupEntries: DedupEntry[] = [];
  const questions: GeneratedQuizQuestion[] = [];
  let duplicatesFiltered = 0;
  let visualsCount = 0;
  let usedWikiBackup = false;

  const emitProgress = (partial: Omit<QuizGenerationProgress, "percent"> & { percent?: number }) => {
    const pct =
      partial.percent ??
      Math.min(
        98,
        Math.round(8 + (partial.generatedCount / Math.max(1, targetCount)) * 84)
      );
    onProgress?.({
      ...partial,
      percent: pct,
    });
  };

  emitProgress({
    phase: "researching",
    batchIndex: 0,
    totalBatches,
    generatedCount: 0,
    targetCount,
    duplicatesFiltered: 0,
    visualsAttached: 0,
    percent: 6,
    statusLabelAr: `جارٍ فحص نطاق موضوع «${blueprint.topic.slice(0, 40)}» وتجهيز محرك منع التكرار...`,
    statusLabelEn: `Verifying strict topic scope for "${blueprint.topic.slice(0, 40)}"...`,
    activeModels: [],
  });

  const wiki = await fetchStrictWikiResearch(blueprint.topic, isAr, signal);
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (wiki.rawSummary) activeModels.add("Wikipedia Reference");

  const systemPrompt = buildBatchSystemPrompt(blueprint);
  let consecutiveCloudFailures = 0;
  let batchAttemptCount = 0;
  const maxTotalAttempts = totalBatches + Math.min(12, Math.max(3, Math.ceil(totalBatches * 0.8)));

  while (questions.length < targetCount && batchAttemptCount < maxTotalAttempts) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const remaining = targetCount - questions.length;
    const needed = Math.min(batchSize, remaining);
    const currentBatchIdx = Math.min(totalBatches - 1, Math.floor(questions.length / batchSize));

    emitProgress({
      phase: "generating",
      batchIndex: currentBatchIdx + 1,
      totalBatches,
      generatedCount: questions.length,
      targetCount,
      duplicatesFiltered,
      visualsAttached: visualsCount,
      statusLabelAr: `جارٍ توليد الدفعة ${currentBatchIdx + 1} من ${totalBatches} (${questions.length} / ${targetCount} سؤال فريد)...`,
      statusLabelEn: `Generating batch ${currentBatchIdx + 1} of ${totalBatches} (${questions.length} / ${targetCount} unique)...`,
      activeModels: Array.from(activeModels),
    });

    const previousSummary = buildCompactPreviousSummary(questions);
    const userPrompt = buildBatchUserPrompt({
      blueprint,
      needed,
      batchIndex: currentBatchIdx,
      totalBatches,
      previousSummary,
      wikiFacts: wiki.rawSummary,
    });

    let batchAdded = 0;

    if (consecutiveCloudFailures < 2) {
      const aiRes = await queryCloudAiForJson(userPrompt, systemPrompt, signal);
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

      if (aiRes.text) {
        if (aiRes.modelUsed) activeModels.add(aiRes.modelUsed);
        const parsedRaw = extractQuestionsArray(aiRes.text);

        if (parsedRaw.length > 0) {
          consecutiveCloudFailures = 0;
          const visualPending: Array<{
            q: GeneratedQuizQuestion;
            kind: QuestionVisualKind;
            query: string;
            caption: string;
            labels: string[];
            values: number[];
            equation: string;
          }> = [];

          for (const raw of parsedRaw) {
            if (questions.length >= targetCount) break;
            const stem = cleanQuizText(raw.question);
            if (stem.length < 10) continue;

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
              (isAr ? "مفهوم أساسي" : "Core Concept");

            const dupCheck = isDuplicateQuestion(stem, conceptTag, dedupEntries);
            if (dupCheck.duplicate) {
              duplicatesFiltered += 1;
              continue;
            }

            const rawIdxRaw = raw.correctIndex;
            let rawIdx = 0;
            if (typeof rawIdxRaw === "string") {
              const trimmedIdx = rawIdxRaw.trim().toUpperCase();
              const letterMap: Record<string, number> = {
                A: 0, B: 1, C: 2, D: 3,
                "أ": 0, "ا": 0, "ب": 1, "ج": 2, "د": 3,
              };
              rawIdx =
                trimmedIdx in letterMap
                  ? letterMap[trimmedIdx]
                  : trimmedIdx === ""
                    ? 0
                    : Number(trimmedIdx);
            } else if (rawIdxRaw !== null && rawIdxRaw !== undefined) {
              rawIdx = Number(rawIdxRaw);
            }
            const safeIdx = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 3 ? rawIdx : 0;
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

            const explanation =
              cleanMultilineQuizText(raw.explanation) ||
              (isAr
                ? `الإجابة الصحيحة هي «${shuffled.options[shuffled.correctIndex]}» وفق نطاق الموضوع المحدد.`
                : `The correct answer is "${shuffled.options[shuffled.correctIndex]}" strictly within the selected topic.`);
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
            batchAdded += 1;

            // Detect visual need from AI schema OR client-side scientific heuristic
            const aiVisualKind = normalizeVisualKind(raw.visualKind);
            const aiWantsVisual = Boolean(raw.needsVisual) && aiVisualKind !== "none";
            const detected = detectVisualNeedFromText(stem, blueprint.topic);
            const shouldAttachVisual =
              aiWantsVisual ||
              (detected.needsVisual &&
                visualsCount + visualPending.length < Math.max(2, Math.ceil(targetCount * 0.35)));

            if (shouldAttachVisual) {
              const kind = aiWantsVisual ? aiVisualKind : detected.kind;
              const query =
                cleanQuizText(raw.visualQuery) ||
                wiki.englishTitle ||
                detected.queryHint;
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
                kind,
                query,
                caption,
                labels,
                values,
                equation,
              });
            }
          }

          // Resolve visual assets in parallel with cap so generation stays crisp & fast
          if (visualPending.length > 0) {
            emitProgress({
              phase: "visuals",
              batchIndex: currentBatchIdx + 1,
              totalBatches,
              generatedCount: questions.length,
              targetCount,
              duplicatesFiltered,
              visualsAttached: visualsCount,
              statusLabelAr: `جارٍ إرفاق الصور والمخططات التوضيحية للدفعة ${currentBatchIdx + 1}...`,
              statusLabelEn: `Attaching educational visuals for batch ${currentBatchIdx + 1}...`,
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
        } else {
          consecutiveCloudFailures += 1;
        }
      } else {
        consecutiveCloudFailures += 1;
      }
    }

    // Strict topic-grounded Wikipedia backup if cloud AI is rate-limited/unreachable
    if (batchAdded === 0 && consecutiveCloudFailures >= 2 && wiki.sentences.length >= 3) {
      const backupItems = buildWikiGroundedBackupBatch({
        blueprint,
        wiki,
        needed,
        existingEntries: dedupEntries,
        startIdx: questions.length,
      });
      if (backupItems.length > 0) {
        usedWikiBackup = true;
        activeModels.add("Strict Topic Knowledge Engine");
        for (const item of backupItems) {
          questions.push(item);
          batchAdded += 1;
        }

        // Attach matching illustrations/diagrams to up to 3 visual-worthy backup questions
        const detectedTopic = detectVisualNeedFromText(blueprint.topic, wiki.englishTitle);
        const maxBackupVisuals = Math.min(3, Math.max(1, Math.ceil(targetCount * 0.25)));
        const visualTargets = questions
          .filter((q) => !q.visual)
          .filter((q) => detectVisualNeedFromText(q.question, "").needsVisual || detectedTopic.needsVisual)
          .slice(0, Math.max(0, maxBackupVisuals - visualsCount));

        for (const visualTarget of visualTargets) {
          const detectedQ = detectVisualNeedFromText(visualTarget.question, blueprint.topic);
          const kind = detectedQ.needsVisual
            ? detectedQ.kind
            : detectedTopic.needsVisual
              ? detectedTopic.kind
              : "photo";
          const asset = await resolveQuestionVisualAsset({
            kind,
            query: wiki.englishTitle || detectedQ.queryHint || detectedTopic.queryHint || blueprint.topic,
            caption: isAr
              ? `شكل توضيحي: ${visualTarget.conceptTag}`
              : `Figure: ${visualTarget.conceptTag}`,
            questionText: visualTarget.question,
            topic: blueprint.topic,
            isAr,
            usedImageUrls,
            signal,
          });
          if (asset) {
            visualTarget.visual = asset;
            visualsCount += 1;
          }
        }
      } else {
        // No more unique sentences left to extract
        break;
      }
    } else if (batchAdded === 0 && consecutiveCloudFailures >= 2) {
      break;
    }

    batchAttemptCount += 1;
  }

  // Re-index cleanly 1..N
  questions.forEach((q, idx) => {
    q.index = idx + 1;
  });

  if (questions.length < Math.min(5, targetCount)) {
    throw new Error(
      isAr
        ? "تعذّر الوصول إلى محرك توليد الأسئلة السحابي أو العثور على مرجع مطابق بدقة لموضوعك حالياً. لم يتم خصم أي اختبار من رصيدك الأسبوعي — يرجى المحاولة مرة أخرى بعد قليل."
        : "Could not reach the cloud question engine or verify a strict topic reference right now. Zero weekly quota was deducted — please retry shortly."
    );
  }

  // Guarantee a sharp diagram on at least one question if the topic is clearly visual STEM/Geo/Bio
  if (visualsCount === 0 && questions.length > 0) {
    const topicVisual = detectVisualNeedFromText(questions[0].question, blueprint.topic);
    if (topicVisual.needsVisual) {
      const asset = await resolveQuestionVisualAsset({
        kind: topicVisual.kind,
        query: wiki.englishTitle || topicVisual.queryHint,
        caption: isAr ? `مخطط توضيحي: ${blueprint.topic.slice(0, 36)}` : `Diagram: ${blueprint.topic.slice(0, 36)}`,
        questionText: questions[0].question,
        topic: blueprint.topic,
        isAr,
        usedImageUrls,
        signal,
      });
      if (asset) {
        questions[0].visual = asset;
        visualsCount += 1;
      }
    }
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
    statusLabelAr: `اكتمل توليد ${questions.length} سؤالاً فريداً بنجاح!`,
    statusLabelEn: `Successfully generated ${questions.length} unique questions!`,
    activeModels: Array.from(activeModels),
  });

  return {
    blueprint,
    questions,
    activeModels: Array.from(activeModels),
    generatedAt: Date.now(),
    duplicatesFiltered,
    visualsCount,
    groundingNoteAr: usedWikiBackup
      ? "تمت الاستعانة بمرجع علمي موثق ومطابق 100% للموضوع لضمان توليد أسئلة دقيقة بدون انقطاع."
      : undefined,
    groundingNoteEn: usedWikiBackup
      ? "A verified strict topic reference was used to guarantee accurate, uninterrupted questions."
      : undefined,
  };
}

/**
 * Specialized Practical Advice & Coaching generator for working professionals
 * who selected "practical_advice" instead of an interactive quiz.
 */
export async function generatePracticalAdviceSession(params: {
  blueprint: QuizSetupBlueprint;
  signal?: AbortSignal;
}): Promise<PracticalAdviceSessionData> {
  const { blueprint, signal } = params;
  const isAr = blueprint.curriculumLanguage === "arabic";
  const systemPrompt = isAr
    ? `أنت مستشار مهني خبير في مجال «${blueprint.workField}». قدّم نصائح وشرحاً عملياً تطبيقياً مخصصاً بنسبة 100% لطلب المستخدم بصيغة JSON صالحة فقط.`
    : `You are a senior career mentor in "${blueprint.workField}". Return strictly valid JSON containing deep, practical, field-specific advice.`;

  const userPrompt = isAr
    ? `المجال المهني: ${blueprint.workField}
الموضوع أو التحدي المطلوب: ${blueprint.topic}
أعد JSON فقط بالشكل:
{"headline":"عنوان عملي","sections":[{"title":"عنوان الخطوة","summary":"شرح تطبيقي عميق","actionSteps":["خطوة 1","خطوة 2","خطوة 3"],"pitfallToAvoid":"خطأ شائع يجب تجنبه"}],"goldenChecklist":["نقطة تحقق 1","نقطة تحقق 2","نقطة تحقق 3"]}`
    : `Career field: ${blueprint.workField}
Topic/challenge: ${blueprint.topic}
Return JSON only:
{"headline":"Practical title","sections":[{"title":"Section title","summary":"Deep applied explanation","actionSteps":["Step 1","Step 2","Step 3"],"pitfallToAvoid":"Common pitfall to avoid"}],"goldenChecklist":["Check 1","Check 2","Check 3"]}`;

  const aiRes = await queryCloudAiForJson(userPrompt, systemPrompt, signal);
  if (aiRes.text) {
    try {
      const parsed = JSON.parse(repairJsonString(aiRes.text)) as Record<string, unknown>;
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
          activeModels: [aiRes.modelUsed || "Pollinations Cloud AI"],
          generatedAt: Date.now(),
        };
      }
    } catch {
      // Fall through to structured error
    }
  }

  throw new Error(
    isAr
      ? "تعذّر توليد جلسة النصائح العملية حالياً. لم يتم خصم أي اختبار من رصيدك الأسبوعي — يرجى المحاولة بعد قليل."
      : "Could not generate the practical advice session right now. No weekly quota was deducted — please try again shortly."
  );
}

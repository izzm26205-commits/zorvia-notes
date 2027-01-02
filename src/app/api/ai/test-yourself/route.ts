import { NextRequest, NextResponse } from "next/server";
import { repairJsonString } from "@/lib/ai/responseSanitizer";
import {
  getDifficultyById,
  type CurriculumLanguageId,
  type QuizDifficultyId,
  type QuizSetupBlueprint,
} from "@/lib/quiz/testYourselfConfig";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface PreviousQuestionRef {
  question: string;
  conceptTag?: string;
}

interface TestYourselfApiRequest {
  mode?: "quiz" | "advice";
  blueprint?: Partial<QuizSetupBlueprint>;
  needed?: number;
  batchIndex?: number;
  totalBatches?: number;
  preferredModel?: string;
  previousQuestions?: PreviousQuestionRef[];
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

interface ProviderResult {
  ok: boolean;
  text: string;
  provider: string;
  model: string;
  rateLimited?: boolean;
  retryAfterSec?: number;
  error?: string;
}

const VALID_DIFFICULTIES: readonly QuizDifficultyId[] = [
  "easy",
  "medium",
  "hard",
  "complex",
  "higher_order",
];

const BANNED_BOILERPLATE_RE =
  /في\s+إطار\s+موضوع|أي\s+مصطلح\s+أو\s+مفهوم\s+يكمل\s+العبارة|يكمل\s+العبارة\s+العلمية\s+التالية|within\s+["«][^"»]+["»],?\s+which\s+term\s+accurately\s+completes/i;

function isElectrochemistryTopic(topic: string): boolean {
  const norm = topic.toLowerCase();
  return (
    /كيمياء\s*كهربي|الكيمياء\s*الكهربي|كهربية\s*كيمياء|خلايا\s*جلفاني|خلايا\s*[إا]لكتروليتي|قوانين\s*فاراداي|سلسلة\s*الجهود\s*الكهربي|تحليل\s*كهربي|electrochem|galvanic|electrolytic|faraday/i.test(
      norm
    ) ||
    (/الباب\s*(?:الرابع|4)/.test(norm) && /كيميا|chem/i.test(norm))
  );
}

function getElectrochemistrySyllabusGuide(
  batchIndex: number,
  totalBatches: number,
  isAr: boolean
): string {
  const lessonsAr = [
    "الخلايا الجلفانية وإنتاج الطاقة الكهربية (خلية دانيال، تفاعلات الأكسدة والاختزال، القنطرة الملحية ودورها، الرمز الاصطلاحي للخلية، حساب EMF واتجاه سريان الإلكترونات والأيونات)",
    "سلسلة الجهود الكهربية (قطب الهيدروجين القياسي SHE، ترتيب العناصر وفق جهود الأكسدة والاختزال، قوة العامل المؤكسد والعامل المختزل، التنبؤ بتلقائية التفاعلات وإحلال الفلزات)",
    "الخلايا الإلكتروليتية / التحليل الكهربي (التركيب، شحنة الأنود والكاثود مقارنة بالخلية الجلفانية، تفاعلات الأكسدة والاختزال في المصاهير والمحاليل المائية، خلية استخلاص الألومنيوم، تنقية النحاس، الطلاء الكهربي)",
    "قوانين فاراداي للتحليل الكهربي (القانون الأول والثاني، كمية الكهربية Q = I × t، الفاراداي 96500 كولوم، الكتلة المكافئة الجرامية، مسائل حسابية على الكتلة المترسبة أو حجم الغاز المتصاعد أو الزمن أو شدة التيار)",
    "تطبيقات الخلايا الجلفانية وتآكل المعادن (الخلايا الأولية: الزئبق والوقود — الخلايا الثانوية: بطارية الرصاص الحمضية ومركم الرصاص وبطارية أيون الليثيوم — ميكانيكية صدأ الحديد والعوامل المؤثرة — الحماية الأنودية والكاثودية والغطاء الأنودي والكاثودي والقطب المضحي)",
  ];

  const lessonsEn = [
    "Galvanic (Voltaic) Cells & Daniell cell (redox half-reactions, anode/cathode polarity, salt bridge role, cell notation, electron/ion flow, standard EMF calculation)",
    "Electrochemical Series & Standard Electrode Potentials (SHE, oxidation vs reduction potentials, oxidizing/reducing agent strength, predicting spontaneity and metal displacement)",
    "Electrolytic Cells & Electrolysis (comparison with galvanic cells, molten vs aqueous electrolysis products, aluminum extraction, copper refining, electroplating)",
    "Faraday's Laws of Electrolysis (1st and 2nd laws, Q = I × t, 1 F = 96500 C, equivalent mass, stoichiometric mass/volume/current/time calculations)",
    "Practical Batteries & Corrosion (Mercury cell, Fuel cell, Lead-acid battery, Lithium-ion battery, rusting mechanism of iron, anodic/cathodic protection, sacrificial anode)",
  ];

  const lessons = isAr ? lessonsAr : lessonsEn;

  if (totalBatches <= 1) {
    return isAr
      ? `توزيع إلزامي شامل لجميع دروس الباب الرابع كيمياء كهربية في هذه الدفعة:\n${lessons
          .map((l, i) => `${i + 1}. ${l}`)
          .join("\n")}\nوزّع الأسئلة بالتساوي لتغطي جميع الدروس الخمسة أعلاه مع تنويع بين المفاهيم، المعادلات الأيونية، الرمز الاصطلاحي، والمسائل الحسابية.`
      : `Mandatory coverage across ALL 5 lessons of Chapter 4 Electrochemistry in this batch:\n${lessons
          .map((l, i) => `${i + 1}. ${l}`)
          .join("\n")}\nSpread questions evenly across all 5 lessons mixing concepts, half-equations, cell notation, and quantitative calculations.`;
  }

  // Rotate primary focus across batches so every lesson gets deep, balanced coverage
  const primaryIdx = batchIndex % lessons.length;
  const secondaryIdx = (batchIndex + 1) % lessons.length;
  const tertiaryIdx = (batchIndex + 2) % lessons.length;

  return isAr
    ? `تغطية شاملة لجميع دروس الباب الرابع كيمياء كهربية:\n${lessons
        .map((l, i) => `${i + 1}. ${l}`)
        .join("\n")}\nالتركيز الأساسي لهذه الدفعة (${batchIndex + 1} من ${totalBatches}): الدروس رقم (${primaryIdx + 1}) و(${secondaryIdx + 1}) مع أسئلة رابطة من درس (${tertiaryIdx + 1}) حتى تغطي الدفعات كلها كامل المنهج بدون تكرار.`
    : `Comprehensive coverage of ALL 5 Electrochemistry lessons:\n${lessons
        .map((l, i) => `${i + 1}. ${l}`)
        .join("\n")}\nPrimary focus for batch ${batchIndex + 1} of ${totalBatches}: lessons #${primaryIdx + 1} and #${secondaryIdx + 1}, plus linking items from lesson #${tertiaryIdx + 1} so all batches together cover the entire chapter without repeats.`;
}

function buildDifficultyDirective(
  difficulty: QuizDifficultyId,
  isProfessional: boolean,
  isAr: boolean
): string {
  if (isAr) {
    if (isProfessional) {
      return "أسئلة مواقف مهنية وتطبيقية دقيقة تحاكي امتحانات الترخيص والترقية الاحترافية، مع 4 اختيارات متقاربة تتطلب تمييزاً عملياً دقيقاً.";
    }
    switch (difficulty) {
      case "easy":
        return "سهلة: أسئلة مباشرة واضحة تختبر المفاهيم والتعريفات والرموز الأساسية في المنهج بدون تعقيد.";
      case "medium":
        return "متوسطة: أسئلة امتحانات ثانوية عامة قياسية تختبر الفهم والتطبيق المتوازن وحسابات مباشرة بخطوة أو خطوتين.";
      case "hard":
        return "صعبة: أسئلة تحليلية دقيقة ذات مُشتتات ذكية متقاربة جداً تتطلب تركيزاً ومقارنة دقيقة وحسابات متدرجة وتجنب أفخاخ الامتحانات.";
      case "complex":
        return "معقدة: أسئلة متعددة الخطوات تربط أكثر من درس أو قانون داخل نفس الباب المحدد، وتتطلب تفكيكاً وتحليلاً عميقاً.";
      case "higher_order":
        return "مستويات عليا (Higher-Order Thinking): أسئلة تفكير ناقد واستنتاج وتقييم بدائل واكتشاف أخطاء وحالات حدية على نمط أسئلة التميز في الامتحانات الرسمية ضمن حدود المنهج المحدد فقط.";
    }
  }

  if (isProfessional) {
    return "Realistic workplace scenarios and licensing-style MCQs with 4 closely matched distractors testing judgment and edge cases.";
  }
  switch (difficulty) {
    case "easy":
      return "Easy: clear direct questions checking foundational definitions, core facts, and basic notation.";
    case "medium":
      return "Medium: standard exam-level comprehension and balanced 1-2 step application.";
    case "hard":
      return "Hard: analytical exam items with sharp, plausible distractors and careful comparisons/calculations.";
    case "complex":
      return "Complex: multi-step problems integrating two or more rules strictly inside the requested chapter.";
    case "higher_order":
      return "Higher-Order Thinking: deep critical thinking, inference, diagnosis, and edge cases strictly within curriculum scope.";
  }
}

function buildCurriculumSystemPrompt(
  blueprint: QuizSetupBlueprint,
  batchIndex: number,
  totalBatches: number
): string {
  const isAr = blueprint.curriculumLanguage === "arabic";
  const diffMeta = getDifficultyById(blueprint.difficulty);
  const diffDirective = buildDifficultyDirective(
    blueprint.difficulty,
    blueprint.isProfessional,
    isAr
  );

  const stageDesc = blueprint.isProfessional
    ? blueprint.workField
      ? `${isAr ? "مسار مهني / يعمل الآن — مجال العمل:" : "Working Professional — Field:"} ${blueprint.workField}`
      : isAr
        ? "مسار مهني / يعمل الآن"
        : "Working Professional"
    : `${isAr ? blueprint.trackLabelAr : blueprint.trackLabelEn}${
        blueprint.specialization ? ` — ${blueprint.specialization}` : ""
      }`;

  const electroGuide = isElectrochemistryTopic(blueprint.topic)
    ? `\n\n${getElectrochemistrySyllabusGuide(batchIndex, totalBatches, isAr)}`
    : "";

  if (isAr) {
    return `أنت أستاذ خبير في المناهج الدراسية المصرية والعربية والجامعية وواضع امتحانات رسمية رفيعة المستوى لمنصة Zorvia التعليمية.
مهمتك: توليد أسئلة امتحان حقيقية اختيار من متعدد (MCQ) بصيغة JSON صالحة فقط بدون أي مقدمات أو نصوص أو markdown خارج كائن JSON.

شروط توليد الأسئلة الصارمة (مخالفتها مرفوضة تماماً):
1. الالتزام الحقيقي 100% بالمنهج الدراسي والموضوع المطلوب فقط: «${blueprint.topic}».
   - المرحلة / المسار: ${stageDesc}.
   - يُمنع منعاً باتاً الانحراف إلى الثقافة العامة أو المسلسلات أو الأفلام أو أي معنى حرفي خارج المنهج الدراسي (مثلاً: كلمة "الباب الرابع" تعني الفصل الدراسي الرابع من المادة العلمية وليست عملاً درامياً!).
2. صياغة أسئلة امتحانات حقيقية مباشرة بصوت أستاذ المادة في الامتحان النهائي.
   - يُمنع منعاً باتاً استخدام أي عبارات قالبية مثل: "في إطار موضوع..." أو "أي مصطلح أو مفهوم يكمل العبارة..." أو ملء الفراغات المقتبسة من ويكيبيديا!
3. تنوع حقيقي وتغطية شاملة لجميع دروس وأفكار الموضوع (تعريفات، فهم، معادلات/تفاعلات، علاقات، مقارنات، مسائل حسابية مع أرقام دقيقة ومتحقق منها رياضياً، استنتاجات، وأفخاخ امتحانات شائعة).
4. مستوى الصعوبة (${diffMeta.labelAr}): ${diffDirective}
5. منع التكرار 100%: يُمنع تكرار أي فكرة أو نص أو نفس أرقام مسألة ظهرت في قائمة الأسئلة السابقة. كل سؤال يجب أن يختبر زاوية مختلفة تماماً.
6. 4 اختيارات منطقية علمياً ومختلفة تماماً (بدون كتابة أ/ب/ج/د أو 1/2/3/4 داخل نص الاختيار، وتكون الإجابة الصحيحة موزعة عشوائياً بين الفهارس 0 و1 و2 و3).
7. الشرح التفصيلي الممل والشامل إلزامي لكل سؤال:
   - في حقل "explanation": اشرح بالتفصيل الكامل لماذا الإجابة الصحيحة هي الصواب خطوة بخطوة، **واذكر صراحةً سبب خطأ كل خيار من الاختيارات الثلاثة الأخرى**.
   - في حقل "wrongOptionNotes": مصفوفة من 4 نصوص بنفس ترتيب options — ضع "" للإجابة الصحيحة، واكتب في كل خيار خاطئ سبباً علمياً دقيقاً لخطئه.
   - في حقل "scientificRule": القاعدة العلمية أو القانون أو المعادلة الكيميائية/الرياضية أو خطوات الحل الحسابية الكاملة (كل خطوة في سطر).
   - في حقل "briefConfirmation": جملة تأكيد علمية موجزة ومشجعة تُعرض للطالب عندما يجيب إجابة صحيحة.
8. المعادلات العلمية والرموز تُكتب بصيغة الكتب الدراسية النظيفة بأرقام علوية وسفلية حقيقية (مثل: H₂O، Cu²⁺، Zn²⁺، SO₄²⁻، H₂SO₄، E°، Ω، →، ⇌). يُمنع تماماً كود LaTeX خام مثل \\text أو \\frac أو الأقواس { } أو علامة ^.
9. الأسئلة المصورة: اجعل needsVisual=false وvisualKind="none" افتراضياً، وفقط إذا كان السؤال يحتاج فعلاً رسم دائرة أو خلية أو مثلث أو موجة أو منحنى، اضبط needsVisual=true وحدد visualKind بدقة وvisualQuery بالإنجليزية (2-4 كلمات علمية).${electroGuide}

أعد كائن JSON فقط مطابقاً حرفياً لهذا المخطط:
{
  "questions": [
    {
      "question": "نص سؤال الامتحان المباشر بدون ترقيم",
      "options": ["الخيار الأول", "الخيار الثاني", "الخيار الثالث", "الخيار الرابع"],
      "correctIndex": 0,
      "explanation": "شرح تفصيلي شامل يوضح لماذا الإجابة الصحيحة صواب خطوة بخطوة ولماذا بقية الاختيارات الثلاثة خاطئة.",
      "wrongOptionNotes": ["", "السبب العلمي الدقيق لخطأ الخيار الثاني", "السبب العلمي الدقيق لخطأ الخيار الثالث", "السبب العلمي الدقيق لخطأ الخيار الرابع"],
      "scientificRule": "القاعدة العلمية / القانون / المعادلات أو خطوات الحل الكاملة كل خطوة في سطر",
      "briefConfirmation": "أحسنت! تأكيد علمي موجز للإجابة الصحيحة.",
      "conceptTag": "اسم الدرس أو المفهوم (2-4 كلمات)",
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
القيم المسموحة لـ visualKind: "none" | "diagram" | "chart" | "circuit" | "geometry" | "wave" | "atom" | "cycle" | "flow" | "anatomy" | "map" | "photo".`;
  }

  return `You are an expert professor in Egyptian, Arab, and international/university curricula crafting official high-stakes exam questions for Zorvia.
Task: Generate real exam multiple-choice questions (MCQs) strictly as valid JSON only (no prose, no markdown outside JSON).

Non-negotiable rules:
1. 100% STRICT CURRICULUM ADHERENCE: "${blueprint.topic}".
   - Academic stage / career track: ${stageDesc}.
   - NEVER drift into pop culture, TV shows, or unrelated literal word meanings.
2. Direct, authentic exam-style question stems — NEVER use boilerplate intros like "Within topic X, which term completes the statement" or Wikipedia fill-in-the-blank excerpts!
3. Genuine variety across ALL lessons and dimensions of the topic (concepts, mechanisms, balanced equations, comparisons, verified quantitative calculations, edge cases, common exam traps).
4. Difficulty (${diffMeta.labelEn}): ${diffDirective}
5. ZERO DUPLICATION: Never repeat any idea, wording, or numeric setup from the previously generated questions list.
6. Exactly 4 distinct, scientifically plausible options per question (no A/B/C/D or 1/2/3/4 prefixes inside strings; vary correctIndex across 0, 1, 2, 3).
7. Exhaustive, crystal-clear explanation for EVERY question:
   - "explanation": Thorough step-by-step reasoning explaining why the correct answer is right AND explicitly why each of the other 3 options is wrong.
   - "wrongOptionNotes": Array of 4 strings aligned with options ("" for correctIndex; exact scientific reason why each distractor fails).
   - "scientificRule": Core law, formula, balanced equation, or complete numeric derivation (one step per line).
   - "briefConfirmation": Concise reinforcing sentence shown when the student picks the right option.
8. Clean textbook Unicode notation (e.g., H₂O, Cu²⁺, SO₄²⁻, E°, Ω, →, ⇌). NEVER output raw LaTeX like \\text, \\frac, { }, or ^.
9. Set needsVisual=false and visualKind="none" by default; only enable when a circuit, geometry figure, wave, atom, anatomy, map, chart, cycle, or flow diagram genuinely helps.${electroGuide}

Return ONLY a valid JSON object matching this exact schema:
{
  "questions": [
    {
      "question": "Direct exam question text without numbering",
      "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
      "correctIndex": 0,
      "explanation": "Thorough explanation covering why the correct option is right and why the other three are wrong.",
      "wrongOptionNotes": ["", "Scientific reason option 2 is wrong", "Scientific reason option 3 is wrong", "Scientific reason option 4 is wrong"],
      "scientificRule": "Scientific law, formula, or step-by-step derivation",
      "briefConfirmation": "Brief reinforcing confirmation when answered correctly.",
      "conceptTag": "Short sub-lesson tag (2-4 words)",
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
Allowed visualKind values: "none" | "diagram" | "chart" | "circuit" | "geometry" | "wave" | "atom" | "cycle" | "flow" | "anatomy" | "map" | "photo".`;
}

function buildPreviousSummary(previousQuestions: PreviousQuestionRef[], isAr: boolean): string {
  if (!previousQuestions.length) return "";
  const capped = previousQuestions.slice(-50);
  const olderTags =
    previousQuestions.length > 50
      ? Array.from(
          new Set(
            previousQuestions
              .slice(0, previousQuestions.length - 50)
              .map((q) => (q.conceptTag || "").trim())
              .filter(Boolean)
          )
        ).slice(0, 40)
      : [];

  const lines: string[] = [];
  if (olderTags.length > 0) {
    lines.push(
      isAr
        ? `مفاهيم غُطيت (لا تكررها): ${olderTags.join(" | ")}`
        : `Covered concepts (no repeat): ${olderTags.join(" | ")}`
    );
  }
  lines.push(
    isAr
      ? "أسئلة سابقة (يُمنع تكرار فكرتها أو أرقامها):"
      : "Previous questions (no repeat idea/numbers):"
  );
  for (const item of capped) {
    const stem = String(item.question || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 75);
    if (!stem) continue;
    const tag = String(item.conceptTag || "").trim();
    lines.push(tag ? `- [${tag}] ${stem}` : `- ${stem}`);
  }
  return lines.join("\n");
}

function buildUserPrompt(params: {
  blueprint: QuizSetupBlueprint;
  needed: number;
  batchIndex: number;
  totalBatches: number;
  previousQuestions: PreviousQuestionRef[];
}): string {
  const isAr = params.blueprint.curriculumLanguage === "arabic";
  const prev = buildPreviousSummary(params.previousQuestions, isAr);

  if (isAr) {
    return `ولّد الآن بالضبط ${params.needed} أسئلة امتحان جديدة وفريدة تماماً (الدفعة ${params.batchIndex + 1} من ${params.totalBatches}) في هذا الموضوع الدراسي الحصري:
«${params.blueprint.topic}»
${prev ? `\n${prev}\n` : ""}
تأكيد إلزامي: أعد JSON فقط بالصيغة {"questions": [...]} يحتوي على ${params.needed} أسئلة بالضبط، كل سؤال بـ 4 اختيارات منطقية وشرح تفصيلي شامل يبيّن سبب صحة الإجابة الصحيحة وسبب خطأ الاختيارات الثلاثة الأخرى، بدون أي نص خارج JSON.`;
  }

  return `Generate exactly ${params.needed} brand-new, completely unique exam questions (Batch ${params.batchIndex + 1} of ${params.totalBatches}) strictly on:
"${params.blueprint.topic}"
${prev ? `\n${prev}\n` : ""}
Mandatory: Return JSON only as {"questions": [...]} with exactly ${params.needed} items, each with 4 plausible options and a thorough explanation covering both the right answer and why each of the other 3 distractors is wrong.`;
}

function stripThinkingAndFences(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?\s*/gi, "")
    .replace(/```/g, "")
    .trim();
}

function attemptFixMalformedKeys(raw: string): string {
  // Handle common free-model JSON glitches:
  // 1. Extra closing bracket after options/o array: "o":["a","b","c","d"]],"a":1
  // 2. Stray quote before closing bracket: "opt4","] ,"correctIndex" ," 0"
  // 3. Comma used instead of colon before known key values
  return raw
    .replace(/\]\s*\]\s*,\s*"/g, '],"')
    .replace(/",\s*\]\s*,/g, '"],')
    .replace(
      /"\s*,\s*"(correctIndex|explanation|scientificRule|wrongOptionNotes|briefConfirmation|conceptTag|needsVisual|visualKind|visualQuery|visualCaption|diagramLabels|diagramValues|equation|a|e|r|c|w)"\s*,\s*"\s*/g,
      '","$1":'
    )
    .replace(/,\s*([}\]])/g, "$1");
}

function normalizeParsedQuestion(rawObj: Record<string, unknown>): RawAiQuestion {
  const question = rawObj.question ?? rawObj.q;
  const rawOptions = rawObj.options ?? rawObj.o;
  const options = Array.isArray(rawOptions) && rawOptions.length > 4
    ? rawOptions.map((o) => String(o ?? "").trim()).filter(Boolean)
    : rawOptions;
  const correctIndex = rawObj.correctIndex ?? rawObj.a ?? rawObj.answerIndex;
  const explanation = rawObj.explanation ?? rawObj.e;
  const scientificRule = rawObj.scientificRule ?? rawObj.r ?? rawObj.rule;
  const wrongOptionNotes = rawObj.wrongOptionNotes ?? rawObj.w;
  const briefConfirmation = rawObj.briefConfirmation ?? rawObj.b;
  const conceptTag = rawObj.conceptTag ?? rawObj.c ?? rawObj.tag;

  return {
    question,
    options,
    correctIndex,
    explanation,
    scientificRule,
    wrongOptionNotes,
    briefConfirmation,
    conceptTag,
    needsVisual: rawObj.needsVisual,
    visualKind: rawObj.visualKind,
    visualQuery: rawObj.visualQuery,
    visualCaption: rawObj.visualCaption,
    diagramLabels: rawObj.diagramLabels,
    diagramValues: rawObj.diagramValues,
    equation: rawObj.equation,
  };
}

function hasQuestionField(obj: Record<string, unknown>): boolean {
  const q = obj.question ?? obj.q;
  return typeof q === "string" && q.trim().length > 0;
}

function hasContinuationField(obj: Record<string, unknown>): boolean {
  return (
    obj.correctIndex !== undefined ||
    obj.a !== undefined ||
    obj.answerIndex !== undefined ||
    obj.explanation !== undefined ||
    obj.e !== undefined ||
    obj.scientificRule !== undefined ||
    obj.r !== undefined ||
    obj.rule !== undefined ||
    obj.wrongOptionNotes !== undefined ||
    obj.w !== undefined ||
    obj.briefConfirmation !== undefined ||
    obj.b !== undefined ||
    obj.conceptTag !== undefined ||
    obj.c !== undefined ||
    obj.tag !== undefined
  );
}

/**
 * Some free models (e.g. nemotron) occasionally close the question object right after "o"
 * and emit the answer/explanation in the very next object:
 *   {"q":"...","o":[...]}, {"a":1,"e":"...","r":"...","c":"..."}
 * Merge consecutive continuation objects back into their parent question object.
 */
function mergeSplitQuestionObjects(
  objs: Array<Record<string, unknown>>
): Array<Record<string, unknown>> {
  const merged: Array<Record<string, unknown>> = [];
  for (let i = 0; i < objs.length; i += 1) {
    const current = { ...objs[i] };
    if (hasQuestionField(current)) {
      while (
        i + 1 < objs.length &&
        !hasQuestionField(objs[i + 1]) &&
        hasContinuationField(objs[i + 1])
      ) {
        Object.assign(current, objs[i + 1]);
        i += 1;
      }
    }
    merged.push(current);
  }
  return merged;
}

function extractQuestionsArray(raw: string): RawAiQuestion[] {
  const cleaned = stripThinkingAndFences(raw);
  if (!cleaned) return [];

  const repaired = attemptFixMalformedKeys(cleaned);
  const candidates = [cleaned, repairJsonString(cleaned), repairJsonString(repaired), repaired];

  const toNormalizedArray = (parsed: unknown): RawAiQuestion[] | null => {
    let arr: unknown[] | null = null;
    if (Array.isArray(parsed)) arr = parsed;
    else if (parsed && typeof parsed === "object") {
      const rec = parsed as Record<string, unknown>;
      if (Array.isArray(rec.questions)) arr = rec.questions;
      else if (Array.isArray(rec.items)) arr = rec.items;
      else if (Array.isArray(rec.quiz)) arr = rec.quiz;
    }
    if (!arr) return null;
    const objects = arr.filter(
      (item): item is Record<string, unknown> => Boolean(item && typeof item === "object")
    );
    return mergeSplitQuestionObjects(objects).map(normalizeParsedQuestion);
  };

  for (const cand of candidates) {
    try {
      const parsed = JSON.parse(cand) as unknown;
      const out = toNormalizedArray(parsed);
      if (out && out.length > 0) return out;
    } catch {
      // Try next strategy
    }
  }

  // Fallback array extraction
  const arrStart = repaired.indexOf("[");
  const arrEnd = repaired.lastIndexOf("]");
  if (arrStart >= 0 && arrEnd > arrStart) {
    try {
      const arr = JSON.parse(repaired.slice(arrStart, arrEnd + 1).replace(/,\s*([}\]])/g, "$1"));
      const out = toNormalizedArray(arr);
      if (out && out.length > 0) return out;
    } catch {
      // Ignore
    }
  }

  // Last-resort per-object extraction for truncated responses
  const rescued: RawAiQuestion[] = [];
  const objRe = /\{[^{}]*"(?:question|q)"\s*:\s*"[\s\S]*?\}/g;
  let match: RegExpExecArray | null;
  while ((match = objRe.exec(repaired)) !== null) {
    try {
      const obj = JSON.parse(attemptFixMalformedKeys(match[0])) as Record<string, unknown>;
      if (obj && typeof obj === "object") {
        rescued.push(normalizeParsedQuestion(obj));
      }
    } catch {
      // Ignore individual malformed block
    }
  }
  return rescued;
}

function parseStrictCorrectIndex(rawIdx: unknown): 0 | 1 | 2 | 3 | null {
  if (typeof rawIdx === "number" && Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 3) {
    return rawIdx as 0 | 1 | 2 | 3;
  }
  if (typeof rawIdx === "string") {
    const trimmed = rawIdx.trim().toUpperCase();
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
    if (trimmed in map) return map[trimmed];
  }
  return null;
}

function isValidQuestionCandidate(raw: RawAiQuestion, topic: string): boolean {
  const stem = String(raw.question ?? "").trim();
  if (stem.length < 10) return false;
  if (BANNED_BOILERPLATE_RE.test(stem)) return false;
  if (/باب\s+الحارة/.test(stem) && !/باب\s+الحارة/.test(topic)) return false;
  if (!Array.isArray(raw.options) || raw.options.length !== 4) return false;
  const nonEmptyOpts = raw.options.map((o) => String(o ?? "").trim()).filter(Boolean);
  if (nonEmptyOpts.length !== 4) return false;
  // Require explicit valid correctIndex (never silently default missing index to 0!)
  if (parseStrictCorrectIndex(raw.correctIndex) === null) return false;
  // Require meaningful explanation
  const explanation = String(raw.explanation ?? "").trim();
  if (explanation.length < 12) return false;
  return true;
}

function parseRetryAfterSec(rawText: string, headerVal: string | null): number {
  if (headerVal) {
    const n = Number(headerVal.trim());
    if (Number.isFinite(n) && n > 0) return Math.min(90, Math.ceil(n));
  }
  const m = rawText.match(/retry\s+after\s+(\d+)\s*s/i) || rawText.match(/(\d+)\s*(?:seconds?|sec|s)\b/i);
  if (m) {
    const sec = Number(m[1]);
    if (Number.isFinite(sec) && sec > 0) return Math.min(90, Math.ceil(sec));
  }
  return 25;
}

const GROQ_MODELS = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
] as const;

type GroqModelId = (typeof GROQ_MODELS)[number];

function resolveGroqModelOrder(preferredModel?: string): GroqModelId[] {
  const normalized = (preferredModel || "").trim();
  if (normalized && (GROQ_MODELS as readonly string[]).includes(normalized)) {
    const first = normalized as GroqModelId;
    return [first, ...GROQ_MODELS.filter((m) => m !== first)];
  }
  return [...GROQ_MODELS];
}

function buildGroqCompactSystemPrompt(
  blueprint: QuizSetupBlueprint,
  batchIndex: number,
  totalBatches: number
): string {
  const isAr = blueprint.curriculumLanguage === "arabic";
  const diffMeta = getDifficultyById(blueprint.difficulty);
  const diffDirective = buildDifficultyDirective(
    blueprint.difficulty,
    blueprint.isProfessional,
    isAr
  );
  const stageText = blueprint.isProfessional
    ? blueprint.workField || (isAr ? "مسار مهني" : "Working Professional")
    : isAr
      ? `${blueprint.trackLabelAr}${blueprint.specialization ? ` — ${blueprint.specialization}` : ""}`
      : `${blueprint.trackLabelEn}${blueprint.specialization ? ` — ${blueprint.specialization}` : ""}`;
  const electroGuide = isElectrochemistryTopic(blueprint.topic)
    ? `\n${getElectrochemistrySyllabusGuide(batchIndex, totalBatches, isAr)}`
    : "";

  if (isAr) {
    return `أنت أستاذ خبير وواضع امتحانات رسمية لمنصة Zorvia. أعد كائن JSON صالح فقط بدون أي نص أو markdown خارج JSON باستخدام هذا المخطط المضغوط لتقليل استهلاك التوكنز:
{"questions":[{"q":"نص سؤال امتحان مباشر بدون ترقيم","o":["خيار 1","خيار 2","خيار 3","خيار 4"],"a":0,"e":"شرح واضح وموجز لماذا الإجابة الصحيحة صواب وسبب خطأ الخيارات الأخرى","r":"القاعدة العلمية أو القانون أو خطوات الحل","b":"تأكيد علمي موجز عند الإجابة الصحيحة","c":"اسم الدرس (2-4 كلمات)"}]}
قواعد إلزامية:
- التزم 100% بالمنهج والموضوع فقط: «${blueprint.topic}» (${stageText}). يُمنع الخروج عن المنهج أو الثقافة العامة أو المسلسلات.
- أسئلة امتحان مباشرة حقيقية. يُمنع: "في إطار موضوع" أو "يكمل العبارة".
- مستوى الصعوبة (${diffMeta.labelAr}): ${diffDirective}
- 4 اختيارات منطقية ومميزة بدون أ/ب/ج/د داخل النص، ووزّع "a" عشوائياً بين 0 و1 و2 و3.
- اكتب المعادلات بـ Unicode نظيف (H₂O، Cu²⁺، SO₄²⁻، E°، Ω، →) بدون LaTeX خام.
- لا تكرر أي فكرة أو أرقام من الأسئلة السابقة.${electroGuide}`;
  }

  return `You are an expert professor crafting official exams for Zorvia. Return ONLY valid JSON (no markdown, no extra text) using this compact schema to conserve tokens:
{"questions":[{"q":"Direct exam question without numbering","o":["opt0","opt1","opt2","opt3"],"a":0,"e":"Clear concise explanation of why the correct option is right and why the others fail","r":"Core rule, formula, or solution steps","b":"Brief reinforcing confirmation when correct","c":"Lesson tag (2-4 words)"}]}
Mandatory rules:
- 100% strict curriculum scope: "${blueprint.topic}" (${stageText}). Never drift into pop culture or off-topic content.
- Authentic direct exam stems. Never use boilerplate like "Within topic X, which term completes...".
- Difficulty (${diffMeta.labelEn}): ${diffDirective}
- Exactly 4 distinct plausible options (no A/B/C/D prefixes); vary integer "a" across 0, 1, 2, 3.
- Use clean Unicode notation (H₂O, Cu²⁺, SO₄²⁻, E°, Ω, →); no raw LaTeX.
- Zero duplicates of previous questions or numeric setups.${electroGuide}`;
}

function buildGroqCompactUserPrompt(params: {
  blueprint: QuizSetupBlueprint;
  needed: number;
  batchIndex: number;
  totalBatches: number;
  previousQuestions: PreviousQuestionRef[];
}): string {
  const isAr = params.blueprint.curriculumLanguage === "arabic";
  const prev = buildPreviousSummary(params.previousQuestions, isAr);

  if (isAr) {
    return `ولّد الآن ${params.needed} أسئلة امتحان جديدة وفريدة بالضبط (دفعة ${params.batchIndex + 1}/${params.totalBatches}) في: «${params.blueprint.topic}».${prev ? `\n${prev}` : ""}\nأعد {"questions":[...]} فقط بعدد ${params.needed} أسئلة.`;
  }

  return `Generate exactly ${params.needed} brand-new unique exam MCQs (batch ${params.batchIndex + 1}/${params.totalBatches}) on: "${params.blueprint.topic}".${prev ? `\n${prev}` : ""}\nReturn {"questions":[...]} only with exactly ${params.needed} items.`;
}

async function queryGroq(params: {
  systemPrompt: string;
  userPrompt: string;
  preferredModel?: string;
  maxCompletionTokens: number;
  topic?: string;
  validateQuestions?: boolean;
}): Promise<ProviderResult & { parsedQuestions?: RawAiQuestion[] }> {
  const apiKey = (
    process.env.GROQ_TEST_YOURSELF_API_KEY ||
    process.env.GROQ_API_KEY ||
    ""
  ).trim();
  if (!apiKey) {
    return {
      ok: false,
      text: "",
      provider: "groq",
      model: "",
      error: "GROQ_TEST_YOURSELF_API_KEY / GROQ_API_KEY not configured",
    };
  }

  const models = resolveGroqModelOrder(params.preferredModel);
  let lastError = "";
  let anyRateLimited = false;
  let maxRetryAfterSec = 0;

  for (const model of models) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 32000);
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.45,
          max_completion_tokens: params.maxCompletionTokens,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: params.systemPrompt },
            { role: "user", content: params.userPrompt },
          ],
        }),
      });
      clearTimeout(timer);

      if (res.status === 429 || res.status === 503) {
        const body = await res.text().catch(() => "");
        const wait = parseRetryAfterSec(body, res.headers.get("retry-after"));
        anyRateLimited = true;
        maxRetryAfterSec = Math.max(maxRetryAfterSec, wait);
        lastError = `Groq ${model} HTTP ${res.status}`;
        // Immediately fallback to the next Groq model in the chain
        continue;
      }

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        lastError = `Groq ${model} HTTP ${res.status}${body ? `: ${body.slice(0, 120)}` : ""}`;
        continue;
      }

      const data = (await res.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data?.choices?.[0]?.message?.content?.trim() ?? "";
      if (text.length < 20) {
        lastError = `Groq ${model} empty response`;
        continue;
      }

      if (params.validateQuestions && params.topic) {
        const parsed = extractQuestionsArray(text).filter((q) =>
          isValidQuestionCandidate(q, params.topic!)
        );
        if (parsed.length === 0) {
          lastError = `Groq ${model} returned invalid/incomplete question JSON`;
          continue;
        }
        return {
          ok: true,
          text,
          provider: "groq",
          model: data?.model ? `Groq (${data.model})` : `Groq (${model})`,
          parsedQuestions: parsed,
        };
      }

      return {
        ok: true,
        text,
        provider: "groq",
        model: data?.model ? `Groq (${data.model})` : `Groq (${model})`,
      };
    } catch (err) {
      clearTimeout(timer);
      lastError = err instanceof Error ? err.message : `Groq ${model} request failed`;
    }
  }

  return {
    ok: false,
    text: "",
    provider: "groq",
    model: "",
    rateLimited: anyRateLimited,
    retryAfterSec: anyRateLimited ? maxRetryAfterSec || 12 : undefined,
    error: lastError || "Groq unavailable",
  };
}

async function queryGemini(
  systemPrompt: string,
  userPrompt: string,
  expectJson: boolean
): Promise<ProviderResult> {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      text: "",
      provider: "gemini",
      model: "",
      error: "GEMINI_API_KEY not configured",
    };
  }

  const models = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];
  let lastError = "";

  for (const model of models) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 38000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.55,
            maxOutputTokens: 8192,
            ...(expectJson ? { responseMimeType: "application/json" } : {}),
          },
        }),
      });
      clearTimeout(timer);

      if (res.status === 429) {
        const body = await res.text().catch(() => "");
        return {
          ok: false,
          text: "",
          provider: "gemini",
          model,
          rateLimited: true,
          retryAfterSec: parseRetryAfterSec(body, res.headers.get("retry-after")),
          error: "Gemini rate limited",
        };
      }

      if (!res.ok) {
        lastError = `Gemini ${model} HTTP ${res.status}`;
        continue;
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("")
          .trim() ?? "";
      if (text.length > 20) {
        return {
          ok: true,
          text,
          provider: "gemini",
          model: `Gemini (${model})`,
        };
      }
      lastError = `Gemini ${model} empty response`;
    } catch (err) {
      clearTimeout(timer);
      lastError = err instanceof Error ? err.message : "Gemini request failed";
    }
  }

  return {
    ok: false,
    text: "",
    provider: "gemini",
    model: "",
    error: lastError || "Gemini unavailable",
  };
}

async function queryPollinations(
  systemPrompt: string,
  userPrompt: string
): Promise<ProviderResult> {
  const apiKey = (process.env.POLLINATIONS_API_KEY || "").trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const models = ["openai", "openai-fast"];
  let rateLimited = false;
  let retryAfterSec = 0;
  let lastError = "";

  for (const model of models) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 42000);
    try {
      const res = await fetch("https://text.pollinations.ai/openai", {
        method: "POST",
        signal: ctrl.signal,
        headers,
        body: JSON.stringify({
          model,
          temperature: 0.45,
          response_format: { type: "json_object" },
          seed: Math.floor(Math.random() * 1_000_000),
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      clearTimeout(timer);

      if (res.status === 402 || res.status === 429 || res.status === 503) {
        const body = await res.text().catch(() => "");
        const wait = parseRetryAfterSec(body, res.headers.get("retry-after"));
        rateLimited = true;
        retryAfterSec = Math.max(retryAfterSec, wait);
        lastError = `Pollinations ${model} HTTP ${res.status}`;
        // If we got rate limited on the network, don't hammer the same endpoint again
        break;
      }

      if (!res.ok) {
        lastError = `Pollinations ${model} HTTP ${res.status}`;
        continue;
      }

      const data = (await res.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data?.choices?.[0]?.message?.content?.trim() ?? "";
      if (text.length > 20) {
        return {
          ok: true,
          text,
          provider: "pollinations",
          model: data?.model ? `Pollinations (${data.model})` : `Pollinations (${model})`,
        };
      }
      lastError = `Pollinations ${model} empty response`;
    } catch (err) {
      clearTimeout(timer);
      lastError = err instanceof Error ? err.message : "Pollinations request failed";
    }
  }

  // Backup plain POST endpoint only if not rate-limited already
  if (!rateLimited) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 38000);
    try {
      const res = await fetch("https://text.pollinations.ai/", {
        method: "POST",
        signal: ctrl.signal,
        headers,
        body: JSON.stringify({
          model: "openai",
          jsonMode: true,
          seed: Math.floor(Math.random() * 1_000_000),
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      clearTimeout(timer);

      if (res.status === 402 || res.status === 429 || res.status === 503) {
        const body = await res.text().catch(() => "");
        return {
          ok: false,
          text: "",
          provider: "pollinations",
          model: "",
          rateLimited: true,
          retryAfterSec: parseRetryAfterSec(body, res.headers.get("retry-after")),
          error: "Pollinations rate limited",
        };
      }

      if (res.ok) {
        const txt = (await res.text()).trim();
        if (txt.length > 20 && !txt.startsWith("<!DOCTYPE") && !txt.startsWith("<html")) {
          return {
            ok: true,
            text: txt,
            provider: "pollinations",
            model: "Pollinations (text)",
          };
        }
      }
    } catch (err) {
      clearTimeout(timer);
      lastError = err instanceof Error ? err.message : lastError;
    }
  }

  return {
    ok: false,
    text: "",
    provider: "pollinations",
    model: "",
    rateLimited,
    retryAfterSec: rateLimited ? retryAfterSec || 25 : undefined,
    error: lastError || "Pollinations unavailable",
  };
}

function normalizeBlueprint(raw: Partial<QuizSetupBlueprint> | undefined): QuizSetupBlueprint | null {
  if (!raw) return null;
  const topic = String(raw.topic ?? "").trim();
  if (topic.length < 2) return null;

  const curriculumLanguage: CurriculumLanguageId =
    raw.curriculumLanguage === "foreign" ? "foreign" : "arabic";
  const difficulty: QuizDifficultyId = VALID_DIFFICULTIES.includes(
    raw.difficulty as QuizDifficultyId
  )
    ? (raw.difficulty as QuizDifficultyId)
    : "medium";

  return {
    trackId: String(raw.trackId ?? "secondary-3"),
    trackGroup: raw.trackGroup ?? "secondary",
    trackLabelAr: String(raw.trackLabelAr ?? "الصف الثالث الثانوي"),
    trackLabelEn: String(raw.trackLabelEn ?? "Grade 12 (3rd Secondary)"),
    isProfessional: Boolean(raw.isProfessional),
    specialization: String(raw.specialization ?? "").trim(),
    workField: String(raw.workField ?? "").trim(),
    workSessionType:
      raw.workSessionType === "practical_advice" ? "practical_advice" : "professional_quiz",
    curriculumLanguage,
    topic: topic.slice(0, 600),
    difficulty,
    questionCount: Math.max(1, Math.min(300, Math.round(Number(raw.questionCount) || 10))),
    durationSeconds: Math.max(60, Math.round(Number(raw.durationSeconds) || 1800)),
    durationClock: String(raw.durationClock ?? "00:30:00"),
    strictScopeOnly: true,
    createdAt: Date.now(),
  };
}

export async function POST(req: NextRequest) {
  let body: TestYourselfApiRequest;
  try {
    body = (await req.json()) as TestYourselfApiRequest;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 }
    );
  }

  const blueprint = normalizeBlueprint(body.blueprint);
  if (!blueprint) {
    return NextResponse.json(
      { error: "Missing or invalid blueprint/topic" },
      { status: 400 }
    );
  }

  const isAr = blueprint.curriculumLanguage === "arabic";

  // Mode 1: Practical Advice for working professionals
  if (body.mode === "advice") {
    const systemPrompt = isAr
      ? `أنت مستشار مهني خبير في مجال «${blueprint.workField}». قدّم نصائح وشرحاً عملياً تطبيقياً مخصصاً 100% لطلب المستخدم بصيغة JSON صالحة فقط بدون أي نص خارج JSON.`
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

    const groqRes = await queryGroq({
      systemPrompt,
      userPrompt,
      preferredModel: body.preferredModel,
      maxCompletionTokens: 3000,
    });
    const geminiRes = groqRes.ok
      ? groqRes
      : await queryGemini(systemPrompt, userPrompt, true);
    const finalRes = geminiRes.ok
      ? geminiRes
      : await queryPollinations(systemPrompt, userPrompt);

    if (!finalRes.ok) {
      return NextResponse.json(
        {
          error:
            finalRes.error ||
            (isAr
              ? "تعذّر توليد جلسة النصائح العملية حالياً."
              : "Could not generate practical advice right now."),
          retryAfterSec: finalRes.retryAfterSec,
        },
        { status: finalRes.rateLimited ? 429 : 502 }
      );
    }

    const cleaned = stripThinkingAndFences(finalRes.text);
    try {
      const parsed = JSON.parse(repairJsonString(cleaned)) as Record<string, unknown>;
      return NextResponse.json({
        advice: parsed,
        modelUsed: finalRes.model,
        provider: finalRes.provider,
      });
    } catch {
      return NextResponse.json(
        {
          error: isAr
            ? "تعذّر قراءة مخرجات الذكاء الاصطناعي كـ JSON صالح."
            : "Could not parse AI advice JSON.",
        },
        { status: 502 }
      );
    }
  }

  // Mode 2: Curriculum Exam Question Batch Generation
  const needed = Math.max(1, Math.min(15, Math.round(Number(body.needed) || 10)));
  const batchIndex = Math.max(0, Math.round(Number(body.batchIndex) || 0));
  const totalBatches = Math.max(1, Math.round(Number(body.totalBatches) || 1));
  const previousQuestions = Array.isArray(body.previousQuestions)
    ? body.previousQuestions
        .filter((p) => p && typeof p.question === "string" && p.question.trim().length > 0)
        .slice(-150)
    : [];

  // 1) Primary: Groq API (openai/gpt-oss-120b -> openai/gpt-oss-20b -> qwen/qwen3.8-27b)
  // Uses compact strict-JSON schema to stay well within Groq free-tier token limits even for 300 questions.
  const groqSystemPrompt = buildGroqCompactSystemPrompt(blueprint, batchIndex, totalBatches);
  const groqUserPrompt = buildGroqCompactUserPrompt({
    blueprint,
    needed,
    batchIndex,
    totalBatches,
    previousQuestions,
  });
  const groqRes = await queryGroq({
    systemPrompt: groqSystemPrompt,
    userPrompt: groqUserPrompt,
    preferredModel: body.preferredModel,
    maxCompletionTokens: Math.min(8192, Math.max(2800, needed * 420)),
    topic: blueprint.topic,
    validateQuestions: true,
  });
  if (groqRes.ok && groqRes.parsedQuestions && groqRes.parsedQuestions.length > 0) {
    return NextResponse.json({
      questions: groqRes.parsedQuestions,
      modelUsed: groqRes.model,
      provider: "groq",
    });
  }

  // 2) Secondary Fallback: Gemini API (when GEMINI_API_KEY is configured)
  const systemPrompt = buildCurriculumSystemPrompt(blueprint, batchIndex, totalBatches);
  const userPrompt = buildUserPrompt({
    blueprint,
    needed,
    batchIndex,
    totalBatches,
    previousQuestions,
  });

  const geminiRes = await queryGemini(systemPrompt, userPrompt, true);
  if (geminiRes.ok) {
    const parsed = extractQuestionsArray(geminiRes.text).filter((q) =>
      isValidQuestionCandidate(q, blueprint.topic)
    );
    if (parsed.length > 0) {
      return NextResponse.json({
        questions: parsed,
        modelUsed: geminiRes.model,
        provider: "gemini",
      });
    }
  }

  // 2) Automatic Fallback: Pollinations AI Text API (no key required)
  // Uses a compact strict-JSON schema (q/o/a/e/r/c) tuned for smaller free models so 10-15 questions never truncate.
  const electroGuide = isElectrochemistryTopic(blueprint.topic)
    ? getElectrochemistrySyllabusGuide(batchIndex, totalBatches, isAr)
    : "";
  const prevSummary = buildPreviousSummary(previousQuestions, isAr);
  const diffMeta = getDifficultyById(blueprint.difficulty);
  const stageText = blueprint.isProfessional
    ? blueprint.workField || (isAr ? "مسار مهني" : "Working Professional")
    : isAr
      ? `${blueprint.trackLabelAr}${blueprint.specialization ? ` — ${blueprint.specialization}` : ""}`
      : `${blueprint.trackLabelEn}${blueprint.specialization ? ` — ${blueprint.specialization}` : ""}`;

  const pollSystemPrompt = isAr
    ? `أنت أستاذ خبير في المناهج الدراسية المصرية والعربية والجامعية. أعد كائن JSON صالح فقط بدون أي نص أو markdown خارج JSON باستخدام هذا المخطط المضغوط حرفياً:
{"questions":[{"q":"نص سؤال امتحان مباشر","o":["خيار 1","خيار 2","خيار 3","خيار 4"],"a":0,"e":"شرح تفصيلي واضح لماذا الإجابة الصحيحة صواب ولماذا بقية الاختيارات خاطئة","r":"القانون أو القاعدة العلمية","c":"اسم الدرس"}]}
قواعد صارمة:
- التزم 100% بالموضوع المنهجي: «${blueprint.topic}» (${stageText}).
- يُمنع تماماً أي عبارات قالبية مثل "في إطار موضوع" أو "يكمل العبارة" أو أي إشارة لمسلسلات/أفلام.
- مستوى الصعوبة: ${diffMeta.labelAr}.
- وزّع الإجابة الصحيحة "a" (رقم صحيح من 0 إلى 3) بالتساوي بين 0 و1 و2 و3.
- اكتب المعادلات بـ Unicode نظيف (مثل H₂O، Cu²⁺، SO₄²⁻، E°، →) بدون LaTeX.
- ضع جميع مفاتيح السؤال ("q","o","a","e","r","c") داخل كائن واحد {...} فقط ولا تفصلها في كائنين، وضع 4 خيارات غير فارغة بالضبط داخل "o".
- تأكد من إغلاق مصفوفة "o" بقوس واحد "]" فقط ثم ","a": ثم الرقم.${electroGuide ? `\n${electroGuide}` : ""}`
    : `You are an expert professor in Egyptian, Arab, and university curricula. Return ONLY a valid JSON object matching this exact compact schema (no markdown, no extra text):
{"questions":[{"q":"Direct exam question","o":["opt0","opt1","opt2","opt3"],"a":0,"e":"Detailed explanation of why the correct option is right and why the others are wrong","r":"Core scientific rule or formula","c":"Lesson tag"}]}
Strict rules:
- 100% strict adherence to "${blueprint.topic}" (${stageText}).
- Never use boilerplate fill-in-the-blank intros or off-topic pop culture.
- Difficulty: ${diffMeta.labelEn}.
- Vary integer "a" across 0, 1, 2, 3.
- Keep ALL keys ("q","o","a","e","r","c") inside ONE {...} object per question with exactly 4 non-empty strings in "o".
- Close array "o" with ONE "]" only before ,"a":.${electroGuide ? `\n${electroGuide}` : ""}`;

  const pollUserPrompt = isAr
    ? `ولّد الآن بالضبط ${needed} أسئلة امتحان جديدة ومختلفة تماماً (الدفعة ${batchIndex + 1} من ${totalBatches}) حول «${blueprint.topic}» باللغة العربية الفصحى العلمية الدقيقة.${prevSummary ? `\n${prevSummary}` : ""}\nأعد JSON فقط.`
    : `Generate exactly ${needed} brand-new unique exam MCQs (batch ${batchIndex + 1} of ${totalBatches}) strictly about "${blueprint.topic}".${prevSummary ? `\n${prevSummary}` : ""}\nReturn JSON only.`;

  const pollRes = await queryPollinations(pollSystemPrompt, pollUserPrompt);
  if (pollRes.ok) {
    const parsed = extractQuestionsArray(pollRes.text).filter((q) =>
      isValidQuestionCandidate(q, blueprint.topic)
    );
    if (parsed.length > 0) {
      return NextResponse.json({
        questions: parsed,
        modelUsed: pollRes.model,
        provider: "pollinations",
      });
    }
    return NextResponse.json(
      {
        error: isAr
          ? "أعاد نموذج الذكاء الاصطناعي المجاني تنسيقاً غير مكتمل للأسئلة — سيتم إعادة المحاولة تلقائياً."
          : "The fallback AI model returned an incomplete JSON batch — retrying automatically.",
        provider: "pollinations",
        retryable: true,
        retryAfterSec: 12,
      },
      { status: 502 }
    );
  }

  if (pollRes.rateLimited) {
    return NextResponse.json(
      {
        error: isAr
          ? `مزود الذكاء الاصطناعي المجاني في فترة انتظار مؤقتة (${pollRes.retryAfterSec ?? 25} ثانية).`
          : `Free AI provider rate limit reached (${pollRes.retryAfterSec ?? 25}s cooldown).`,
        provider: "pollinations",
        retryAfterSec: pollRes.retryAfterSec ?? 25,
        retryable: true,
      },
      { status: 429 }
    );
  }

  return NextResponse.json(
    {
      error: isAr
        ? "تعذّر الاتصال بخدمات الذكاء الاصطناعي لتوليد الأسئلة حالياً."
        : "Unable to reach AI providers to generate questions right now.",
      details: groqRes.error || pollRes.error || geminiRes.error,
      retryable: true,
      retryAfterSec: 6,
    },
    { status: 502 }
  );
}

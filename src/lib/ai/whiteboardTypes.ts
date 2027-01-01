import {
  repairJsonString,
  sanitizeBoardText,
} from "@/lib/ai/responseSanitizer";

export type StageLevelId = "primary" | "prep" | "secondary" | "university";

export type AcademicTrackId =
  | "general"
  | "languages"
  | "azhar"
  | "sci_bio"
  | "sci_math"
  | "literary"
  | "engineering"
  | "medicine"
  | "cs"
  | "science"
  | "commerce"
  | "law"
  | "arts";

export interface StageLevelOption {
  id: StageLevelId;
  labelAr: string;
  labelEn: string;
  shortAr: string;
  defaultTrack: AcademicTrackId;
}

export interface AcademicTrackOption {
  id: AcademicTrackId;
  labelAr: string;
  labelEn: string;
  stages: StageLevelId[];
}

export const STAGE_LEVELS: StageLevelOption[] = [
  {
    id: "primary",
    labelAr: "المرحلة الابتدائية",
    labelEn: "Primary School",
    shortAr: "ابتدائي",
    defaultTrack: "general",
  },
  {
    id: "prep",
    labelAr: "المرحلة الإعدادية",
    labelEn: "Preparatory / Middle",
    shortAr: "إعدادي",
    defaultTrack: "general",
  },
  {
    id: "secondary",
    labelAr: "ثانوي عام / أزهري",
    labelEn: "Secondary (General / Azhar)",
    shortAr: "ثانوي عام/أزهري",
    defaultTrack: "sci_bio",
  },
  {
    id: "university",
    labelAr: "جامعي / دراسات عليا",
    labelEn: "University & Postgraduate",
    shortAr: "جامعي/دراسات عليا",
    defaultTrack: "engineering",
  },
];

export const ACADEMIC_TRACKS: AcademicTrackOption[] = [
  { id: "sci_bio", labelAr: "علمي علوم", labelEn: "Science (Biology)", stages: ["secondary"] },
  { id: "sci_math", labelAr: "علمي رياضة", labelEn: "Science (Math)", stages: ["secondary"] },
  { id: "literary", labelAr: "أدبي", labelEn: "Literary", stages: ["secondary"] },
  { id: "engineering", labelAr: "هندسة", labelEn: "Engineering", stages: ["university"] },
  { id: "medicine", labelAr: "طب وصيدلة", labelEn: "Medicine & Pharmacy", stages: ["university"] },
  { id: "cs", labelAr: "حاسبات ومعلومات", labelEn: "Computer Science & IT", stages: ["university"] },
  { id: "science", labelAr: "علوم", labelEn: "Pure Sciences", stages: ["university"] },
  { id: "commerce", labelAr: "تجارة", labelEn: "Commerce & Economics", stages: ["university"] },
  { id: "law", labelAr: "حقوق", labelEn: "Law", stages: ["university"] },
  { id: "general", labelAr: "عام", labelEn: "General Curriculum", stages: ["primary", "prep", "secondary", "university"] },
  { id: "languages", labelAr: "لغات وتجريبي", labelEn: "Languages / STEM", stages: ["primary", "prep", "secondary"] },
  { id: "azhar", labelAr: "أزهري / شرعي", labelEn: "Al-Azhar / Sharia", stages: ["primary", "prep", "secondary"] },
  { id: "arts", labelAr: "آداب وتربية", labelEn: "Arts & Education", stages: ["university"] },
];

export function getTracksForStage(stageId: StageLevelId): AcademicTrackOption[] {
  return ACADEMIC_TRACKS.filter((t) => t.stages.includes(stageId));
}

export type DiagramKind =
  | "triangle"
  | "circle"
  | "axes"
  | "flow"
  | "cycle"
  | "atom"
  | "wave"
  | "hierarchy";

export type BoardItem =
  | {
      id: string;
      kind: "concept";
      title: string;
      body: string;
      tag?: string;
      speechCue: string;
    }
  | {
      id: string;
      kind: "formula";
      label: string;
      formula: string;
      variables?: Array<{ symbol: string; meaning: string }>;
      note?: string;
      speechCue: string;
    }
  | {
      id: string;
      kind: "step";
      stepNumber: number;
      title: string;
      content: string;
      math?: string;
      arrowLabel?: string;
      speechCue: string;
    }
  | {
      id: string;
      kind: "comparison";
      title: string;
      leftTitle: string;
      rightTitle: string;
      rows: Array<{ aspect: string; left: string; right: string }>;
      speechCue: string;
    }
  | {
      id: string;
      kind: "diagram";
      title: string;
      diagramType: DiagramKind;
      nodes: Array<{ label: string; value?: string }>;
      caption: string;
      speechCue: string;
    }
  | {
      id: string;
      kind: "summary";
      title: string;
      bullets: string[];
      goldenRule: string;
      speechCue: string;
    };

export type SceneKind = "concept" | "formula" | "steps" | "visual" | "summary";

export interface LessonScene {
  id: string;
  index: number;
  title: string;
  sceneKind: SceneKind;
  accent: string;
  narration: string;
  boardText?: string;
  equations?: string[];
  boardItems: BoardItem[];
}

export interface LessonPlan {
  lessonTitle: string;
  language: "ar" | "en";
  stageLabel: string;
  trackLabel: string;
  activeModels: string[];
  scenes: LessonScene[];
  summaryText: string;
}

export interface WhiteboardPageContext {
  notebookTitle?: string;
  subjectTag?: string;
  pageNumber?: number;
  textContent?: string;
  textBoxesText?: string[];
  stampsText?: string[];
}

const SCENE_ACCENTS = [
  "#38bdf8", // Sky cyan (formulas & core concepts)
  "#fbbf24", // Golden yellow (titles & highlights)
  "#34d399", // Emerald green (results & solutions)
  "#2dd4bf", // Calm teal (visuals & flows)
  "#7dd3fc", // Soft sky (steps)
  "#6ee7b7", // Mint emerald (summary)
];

const VALID_DIAGRAMS = new Set<DiagramKind>([
  "triangle",
  "circle",
  "axes",
  "flow",
  "cycle",
  "atom",
  "wave",
  "hierarchy",
]);

const VALID_SCENE_KINDS = new Set<SceneKind>([
  "concept",
  "formula",
  "steps",
  "visual",
  "summary",
]);

export function detectLessonLanguage(text: string): "ar" | "en" {
  return /[\u0600-\u06FF]/.test(text) ? "ar" : "en";
}

export function buildLessonSystemPrompt(language: "ar" | "en"): string {
  return `You are an elite interactive smartboard teacher (inspired by Knowunity & GPA4AI).
Your task is to break down the student's topic, problem, or textbook image (in math, physics, chemistry, programming, biology, languages, or any academic subject) into a thorough, structured 4 to 8 scene interactive whiteboard lesson depending on the topic's complexity.

LANGUAGE RULE:
- Respond strictly in ${language === "ar" ? "clear, warm, natural Modern Standard Arabic (العربية الفصحى الواضحة والمبسطة)" : "clear, encouraging, crystal-clear English"} for all titles, narrations, explanations, and labels.
- Keep mathematical equations, chemical formulas, code snippets, and scientific symbols in clean standard notation (e.g., E = mc², a² + b² = c², F = m × a, H₂O, O(n log n)).

OUTPUT RULE:
Return ONLY valid JSON (no markdown fences, no commentary) matching this exact schema:
{
  "lessonTitle": "Short clear title of the lesson",
  "scenes": [
    {
      "title": "Clear step/scene title",
      "sceneKind": "concept" | "formula" | "steps" | "visual" | "summary",
      "boardText": "Core structured board text written on the whiteboard for this step",
      "equations": ["Optional equation or formula 1", "Optional equation 2"],
      "narration": "Natural spoken script as a human teacher speaking aloud for this step (2-4 clear, engaging sentences in simple Modern Standard Arabic).",
      "boardItems": [
        {
          "kind": "concept",
          "tag": "Short badge",
          "title": "Concept name",
          "body": "Clear board-ready explanation or definition (1-3 lines)",
          "speechCue": "Exact natural teacher sentence explaining this concept aloud."
        },
        {
          "kind": "formula",
          "label": "Law or equation name",
          "formula": "a² + b² = c²",
          "variables": [{ "symbol": "a, b", "meaning": "Right triangle legs" }],
          "note": "When to apply",
          "speechCue": "Exact spoken explanation of the formula and its variables."
        },
        {
          "kind": "step",
          "stepNumber": 1,
          "title": "Step heading",
          "content": "Clear action in this step",
          "math": "Optional short calculation or code snippet",
          "arrowLabel": "Optional short transition label",
          "speechCue": "Exact spoken explanation of this step."
        },
        {
          "kind": "comparison",
          "title": "Comparison title",
          "leftTitle": "Item A",
          "rightTitle": "Item B",
          "rows": [{ "aspect": "Feature", "left": "Value A", "right": "Value B" }],
          "speechCue": "Spoken comparison walkthrough."
        },
        {
          "kind": "diagram",
          "title": "Diagram title",
          "diagramType": "triangle" | "circle" | "axes" | "flow" | "cycle" | "atom" | "wave" | "hierarchy",
          "nodes": [{ "label": "Label 1", "value": "Detail" }, { "label": "Label 2", "value": "Detail" }, { "label": "Label 3", "value": "Detail" }],
          "caption": "Short visual takeaway",
          "speechCue": "Spoken walkthrough of the diagram."
        },
        {
          "kind": "summary",
          "title": "Quick Revision Summary",
          "bullets": ["Key point 1", "Key point 2", "Key point 3"],
          "goldenRule": "One memorable golden rule to never forget",
          "speechCue": "Encouraging closing summary spoken aloud."
        }
      ]
    }
  ]
}

STRICT QUALITY RULES:
1. Produce 4 to 8 sequential scenes scaled to the complexity of the question (4-5 for simple concepts, 6-8 for complex problems, proofs, or full lessons):
   - Scene 1 ("concept"): Big picture, core definition, and intuition.
   - Scene 2 ("formula" or "visual"): Key laws/rules/equations/syntax or structured diagram/comparison.
   - Middle Scenes ("steps" / "visual"): Detailed worked example(s) with numbered steps, substitutions, code trace, connector arrows, or visual diagrams.
   - Final Scene ("summary"): Clear recap bullets + Golden Rule.
2. Each scene MUST have 2 to 4 boardItems with rich, accurate content tailored to the student's Academic Stage and Track.
3. Every boardItem MUST have a natural, helpful "speechCue" so the teacher's voice and board write each item synchronously.
4. Keep board text crisp, structured, and scannable (definitions, equations, numbered steps, bullets); put the warm conversational explanation in "speechCue" and "narration".
5. NEVER return canned placeholders or vague generic sentences — write real, subject-accurate equations, steps, and worked numbers.`;
}

export function extractJsonFromAiText(raw: string): unknown {
  const cleaned = repairJsonString(raw);

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const slice = repairJsonString(cleaned.slice(start, end + 1));
      return JSON.parse(slice);
    }
    throw new Error("Invalid AI JSON response");
  }
}

function asStr(v: unknown, fallback = ""): string {
  if (typeof v !== "string") return fallback;
  const cleaned = sanitizeBoardText(v);
  return cleaned || fallback;
}

function normalizeBoardItem(raw: unknown, idx: number, sceneIndex: number, isAr: boolean): BoardItem | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = `sc${sceneIndex}_it${idx}`;
  const kind = asStr(item.kind, "concept");
  const defaultCue = isAr ? "دعونا ننتقل إلى هذه النقطة المهمة على السبورة." : "Let us look closely at this key point on the board.";

  if (kind === "formula") {
    const label = asStr(item.label, isAr ? "القانون العلمي" : "Key Formula");
    const formula = asStr(item.formula);
    if (!formula) return null;
    const varsRaw = Array.isArray(item.variables) ? item.variables : [];
    const variables = varsRaw
      .map((v) => {
        if (!v || typeof v !== "object") return null;
        const vr = v as Record<string, unknown>;
        const symbol = asStr(vr.symbol);
        const meaning = asStr(vr.meaning);
        return symbol && meaning ? { symbol, meaning } : null;
      })
      .filter((x): x is { symbol: string; meaning: string } => x !== null)
      .slice(0, 5);
    const note = asStr(item.note);
    return {
      id,
      kind: "formula",
      label,
      formula,
      variables: variables.length ? variables : undefined,
      note: note || undefined,
      speechCue: asStr(item.speechCue, `${label}. ${formula}. ${note}`.trim()),
    };
  }

  if (kind === "step") {
    const stepNumber = typeof item.stepNumber === "number" && item.stepNumber > 0 ? Math.round(item.stepNumber) : idx + 1;
    const title = asStr(item.title, isAr ? `الخطوة ${stepNumber}` : `Step ${stepNumber}`);
    const content = asStr(item.content);
    if (!content) return null;
    const math = asStr(item.math);
    const arrowLabel = asStr(item.arrowLabel);
    return {
      id,
      kind: "step",
      stepNumber,
      title,
      content,
      math: math || undefined,
      arrowLabel: arrowLabel || undefined,
      speechCue: asStr(item.speechCue, `${title}: ${content}`),
    };
  }

  if (kind === "comparison") {
    const title = asStr(item.title, isAr ? "مقارنة توضيحية" : "Comparison");
    const leftTitle = asStr(item.leftTitle, isAr ? "النوع الأول" : "Option A");
    const rightTitle = asStr(item.rightTitle, isAr ? "النوع الثاني" : "Option B");
    const rowsRaw = Array.isArray(item.rows) ? item.rows : [];
    const rows = rowsRaw
      .map((r) => {
        if (!r || typeof r !== "object") return null;
        const rr = r as Record<string, unknown>;
        const aspect = asStr(rr.aspect, isAr ? "وجه المقارنة" : "Aspect");
        const left = asStr(rr.left);
        const right = asStr(rr.right);
        return left || right ? { aspect, left: left || "—", right: right || "—" } : null;
      })
      .filter((x): x is { aspect: string; left: string; right: string } => x !== null)
      .slice(0, 5);
    if (!rows.length) return null;
    return {
      id,
      kind: "comparison",
      title,
      leftTitle,
      rightTitle,
      rows,
      speechCue: asStr(item.speechCue, `${title}: ${leftTitle} / ${rightTitle}`),
    };
  }

  if (kind === "diagram") {
    const title = asStr(item.title, isAr ? "رسم توضيحي" : "Visual Diagram");
    const rawType = asStr(item.diagramType, "flow") as DiagramKind;
    const diagramType: DiagramKind = VALID_DIAGRAMS.has(rawType) ? rawType : "flow";
    const nodesRaw = Array.isArray(item.nodes) ? item.nodes : [];
    const nodes = nodesRaw
      .map((n): { label: string; value?: string } | null => {
        if (!n || typeof n !== "object") return null;
        const nr = n as Record<string, unknown>;
        const label = asStr(nr.label);
        const value = asStr(nr.value);
        return label ? { label, value: value || undefined } : null;
      })
      .filter((x): x is { label: string; value?: string } => x !== null)
      .slice(0, 6);
    const caption = asStr(item.caption, title);
    return {
      id,
      kind: "diagram",
      title,
      diagramType,
      nodes: nodes.length
        ? nodes
        : [
            { label: isAr ? "المعطيات" : "Input" },
            { label: isAr ? "التحليل" : "Process" },
            { label: isAr ? "النتيجة" : "Result" },
          ],
      caption,
      speechCue: asStr(item.speechCue, `${title}. ${caption}`),
    };
  }

  if (kind === "summary") {
    const title = asStr(item.title, isAr ? "الخلاصة والمراجعة" : "Key Summary");
    const bulletsRaw = Array.isArray(item.bullets) ? item.bullets : [];
    const bullets = bulletsRaw
      .map((b) => asStr(b))
      .filter(Boolean)
      .slice(0, 5);
    const goldenRule = asStr(item.goldenRule, bullets[0] || title);
    if (!bullets.length && !goldenRule) return null;
    return {
      id,
      kind: "summary",
      title,
      bullets: bullets.length ? bullets : [goldenRule],
      goldenRule,
      speechCue: asStr(item.speechCue, `${title}. ${goldenRule}`),
    };
  }

  // Default: concept
  const title = asStr(item.title, isAr ? "مفهوم أساسي" : "Core Concept");
  const body = asStr(item.body || item.content);
  if (!body) return null;
  const tag = asStr(item.tag);
  return {
    id,
    kind: "concept",
    title,
    body,
    tag: tag || undefined,
    speechCue: asStr(item.speechCue, `${title}. ${body}` || defaultCue),
  };
}

export function buildNotebookSummaryText(
  lessonTitle: string,
  stageLabel: string,
  trackLabel: string,
  scenes: LessonScene[],
  language: "ar" | "en"
): string {
  const isAr = language === "ar";
  const lines: string[] = [
    `📌 ${lessonTitle}`,
    `${isAr ? "المرحلة والتخصص" : "Stage & Track"}: ${stageLabel} — ${trackLabel}`,
    "────────────────────────",
  ];

  scenes.forEach((sc, i) => {
    lines.push(`\n${i + 1}. ${sc.title}`);
    sc.boardItems.forEach((item) => {
      switch (item.kind) {
        case "concept":
          lines.push(`• ${item.title}: ${item.body}`);
          break;
        case "formula":
          lines.push(`📐 ${item.label}: ${item.formula}`);
          if (item.note) lines.push(`   (${item.note})`);
          break;
        case "step":
          lines.push(`   ${item.stepNumber}) ${item.title}: ${item.content}${item.math ? ` [ ${item.math} ]` : ""}`);
          break;
        case "comparison":
          lines.push(`⚖️ ${item.title} (${item.leftTitle} / ${item.rightTitle}):`);
          item.rows.forEach((r) => lines.push(`   - ${r.aspect}: ${r.left} | ${r.right}`));
          break;
        case "diagram":
          lines.push(`🗺️ ${item.title}: ${item.caption}`);
          break;
        case "summary":
          item.bullets.forEach((b) => lines.push(`✅ ${b}`));
          lines.push(`⭐ ${isAr ? "القاعدة الذهبية" : "Golden Rule"}: ${item.goldenRule}`);
          break;
      }
    });
  });

  return lines.join("\n").trim();
}

export function normalizeLessonPlan(
  parsed: unknown,
  meta: {
    topicFallback: string;
    language: "ar" | "en";
    stageLabel: string;
    trackLabel: string;
    activeModels: string[];
  }
): LessonPlan {
  const isAr = meta.language === "ar";
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Empty lesson object");
  }
  const obj = parsed as Record<string, unknown>;
  const rawScenes = Array.isArray(obj.scenes) ? obj.scenes : [];
  if (rawScenes.length === 0) {
    throw new Error("No scenes returned by AI");
  }

  const lessonTitle = asStr(obj.lessonTitle, meta.topicFallback.slice(0, 72));
  const scenes: LessonScene[] = [];

  rawScenes.slice(0, 8).forEach((rawSc, sIdx) => {
    if (!rawSc || typeof rawSc !== "object") return;
    const sc = rawSc as Record<string, unknown>;
    const rawKind = asStr(sc.sceneKind, "concept") as SceneKind;
    const sceneKind: SceneKind = VALID_SCENE_KINDS.has(rawKind) ? rawKind : "concept";
    const title = asStr(sc.title, isAr ? `الخطوة ${sIdx + 1}` : `Step ${sIdx + 1}`);
    const boardText = asStr(sc.boardText);
    const equations = Array.isArray(sc.equations)
      ? sc.equations.map((eq) => asStr(eq)).filter(Boolean).slice(0, 4)
      : [];
    const rawItems = Array.isArray(sc.boardItems) ? sc.boardItems : [];
    const boardItems = rawItems
      .map((it, itIdx) => normalizeBoardItem(it, itIdx, sIdx, isAr))
      .filter((x): x is BoardItem => x !== null)
      .slice(0, 6);

    if (boardItems.length === 0) {
      if (boardText) {
        boardItems.push({
          id: `sc${sIdx}_it0`,
          kind: "concept",
          title,
          body: boardText,
          speechCue: asStr(sc.narration, boardText),
        });
      }
      equations.forEach((eq, eqIdx) => {
        boardItems.push({
          id: `sc${sIdx}_eq${eqIdx}`,
          kind: "formula",
          label: isAr ? `المعادلة ${eqIdx + 1}` : `Equation ${eqIdx + 1}`,
          formula: eq,
          speechCue: isAr ? `نكتب المعادلة: ${eq}` : `We write the equation: ${eq}`,
        });
      });
    }

    if (boardItems.length === 0) {
      const fallbackText = asStr(sc.narration);
      if (fallbackText) {
        boardItems.push({
          id: `sc${sIdx}_it0`,
          kind: "concept",
          title,
          body: fallbackText,
          speechCue: fallbackText,
        });
      }
    }

    if (boardItems.length === 0) return;

    const narration = asStr(
      sc.narration,
      boardItems.map((b) => b.speechCue).join(" ")
    );

    scenes.push({
      id: `scene_${sIdx + 1}`,
      index: scenes.length,
      title,
      sceneKind,
      accent: SCENE_ACCENTS[scenes.length % SCENE_ACCENTS.length],
      narration,
      boardText: boardText || undefined,
      equations: equations.length > 0 ? equations : undefined,
      boardItems,
    });
  });

  if (scenes.length < 2) {
    throw new Error("Insufficient scenes returned by AI");
  }

  const summaryText = buildNotebookSummaryText(
    lessonTitle,
    meta.stageLabel,
    meta.trackLabel,
    scenes,
    meta.language
  );

  return {
    lessonTitle,
    language: meta.language,
    stageLabel: meta.stageLabel,
    trackLabel: meta.trackLabel,
    activeModels: meta.activeModels,
    scenes,
    summaryText,
  };
}

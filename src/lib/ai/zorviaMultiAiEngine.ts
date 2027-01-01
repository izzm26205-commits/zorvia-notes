export * from "@/lib/ai/whiteboardTypes";
export * from "@/lib/ai/teacherSpeechEngine";
export * from "@/lib/ai/responseSanitizer";

import {
  extractReadableTextFromJsonLike,
  looksLikeRawJson,
  sanitizeAiResponseMarkdown,
  sanitizeBoardText,
} from "@/lib/ai/responseSanitizer";
import { fetchJsonResilient, fetchWithResilience } from "@/lib/net/resilientFetch";
import {
  ACADEMIC_TRACKS,
  buildLessonSystemPrompt,
  buildNotebookSummaryText,
  detectLessonLanguage,
  extractJsonFromAiText,
  normalizeLessonPlan,
  STAGE_LEVELS,
  type AcademicTrackId,
  type BoardItem,
  type LessonPlan,
  type LessonScene,
  type SceneKind,
  type StageLevelId,
} from "@/lib/ai/whiteboardTypes";

export type AcademicStage =
  | "primary"
  | "prep"
  | "secondary"
  | "uni_engineering"
  | "uni_medicine"
  | "uni_cs"
  | "uni_science"
  | "uni_commerce"
  | "uni_arts";

export const ACADEMIC_STAGES: { id: AcademicStage; label: string }[] = [
  { id: "primary", label: "المرحلة الابتدائية" },
  { id: "prep", label: "المرحلة الإعدادية" },
  { id: "secondary", label: "المرحلة الثانوية" },
  { id: "uni_engineering", label: "الجامعة — كلية الهندسة" },
  { id: "uni_medicine", label: "الجامعة — الطب والصيدلة" },
  { id: "uni_cs", label: "الجامعة — الحاسبات والذكاء الاصطناعي" },
  { id: "uni_science", label: "الجامعة — العلوم الأساسية" },
  { id: "uni_commerce", label: "الجامعة — التجارة والاقتصاد" },
  { id: "uni_arts", label: "الجامعة — الآداب والحقوق" },
];

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function buildAcademicTutorSystemPrompt(opts: {
  stageName: string;
  subject?: string;
  mode?: string;
  isAr: boolean;
}): string {
  const modeInstructionsAr: Record<string, string> = {
    solve: "ركز على الحل التفصيلي خطوة بخطوة مع توضيح المعطيات والقانون المستخدم والتعويض ثم التحقق من النتيجة النهائية.",
    explain: "ركز على شرح الدرس بالكامل بأسلوب تدريجي مشوق مع ربط المفاهيم بأمثلة حياتية وتطبيقية محلولة.",
    summary: "ركز على تلخيص أهم المفاهيم والقوانين والنتائج في نقاط منظمة وواضحة دون إخلال بالدقة العلمية.",
    quiz: "أنشئ أسئلة مراجعة متنوعة (اختيار من متعدد، أسئلة فهم، ومسألة تطبيقية) مع نموذج الإجابة والشرح أسفل كل سؤال.",
    mindmap: "نظّم الدرس على هيئة خريطة مفاهيم هرمية واضحة بعناوين رئيسية وفرعية مترابطة مع شرح موجز لكل فرع.",
    translate: "قدم ترجمة أكاديمية دقيقة وصياغة احترافية، مع شرح المصطلحات العلمية المهمة في جدول أو قائمة واضحة.",
  };

  const modeNote = opts.mode && modeInstructionsAr[opts.mode] ? modeInstructionsAr[opts.mode] : modeInstructionsAr.explain;

  if (opts.isAr) {
    return `أنت "معلم Zorvia الأكاديمي الخبير"، أستاذ جامعي وموجه تربوي متخصص في جميع المواد العلمية والهندسية والطبية والبرمجية والرياضية والإنسانية.
المرحلة الدراسية للمستخدم: ${opts.stageName}.
${opts.subject ? `المادة الدراسية: ${opts.subject}.` : ""}

قواعد الإجابة الصارمة:
1. أجب باللغة العربية الفصحى الواضحة والدقيقة (أو بنفس لغة سؤال المستخدم إذا كتب بلغة أخرى).
2. تجنب الإجابات المختصرة أو السطحية؛ قدم شرحاً أكاديمياً مفصلاً ومفهوماً يناسب المرحلة الدراسية.
3. نظّم الإجابة دائماً باستخدام Markdown واضح وفق الهيكل التالي (مع التعديل المناسب حسب نوع الطلب):
   ## مقدمة
   تمهيد واضح يربط السؤال أو المفهوم بالفكرة الأساسية.
   ## الشرح خطوة بخطوة
   خطوات مرقمة ومنطقية ومفصلة (1، 2، 3...).
   ## القوانين أو المعادلات / المصطلحات الأساسية
   اكتب المعادلات أو القوانين أو الشيفرات البرمجية بوضوح داخل سطور مستقلة أو علامات \`...\` مع شرح كل رمز.
   ## مثال تطبيقي محلول
   مثال عملي أو رياضي أو برمجي كامل مع الحل خطوة بخطوة.
   ## خلاصة سريعة
   أهم النقاط التي يجب على الطالب تذكرها.
4. توجيه النمط الحالي: ${modeNote}
5. إذا كان السؤال متابعةً لرسالة سابقة في المحادثة (مثل "اشرح النقطة الثانية أكثر" أو "أعطني مثالاً آخر")، فاعتمد بدقة على سياق الرسائل السابقة وأجب مباشرة دون تكرار ما سبق.
6. قاعدة صارمة للمعادلات العلمية والكيميائية والرياضية: اكتب المعادلات بصيغة الكتب الدراسية النظيفة باستخدام أرقام ورموز علوية وسفلية حقيقية (مثل: H₂O، CO₂، H₂SO₄، Fe²⁺، SO₄²⁻، Cl⁻، E = mc²، 2H₂(g) + O₂(g) → 2H₂O(l)). يُمنع منعاً باتاً استخدام كود LaTeX خام مثل \\text أو ext أو \\ce أو \\mathrm أو الأقواس { } أو علامة ^ أو أي حروف صينية أو رموز غريبة.`;
  }

  return `You are the "Zorvia Expert Academic Tutor", a university-level educator covering sciences, math, engineering, medicine, programming, and humanities.
Student academic stage: ${opts.stageName}.
${opts.subject ? `Subject: ${opts.subject}.` : ""}

Strict guidelines:
1. Respond accurately in the exact same language as the user's question.
2. Provide a thorough, clear, well-structured explanation tailored to the student's stage. Never give overly short canned answers.
3. Structure responses cleanly using Markdown:
   ## Introduction
   ## Step-by-Step Explanation (numbered list)
   ## Key Formulas / Concepts / Code (highlight clearly with inline code or code blocks)
   ## Worked Example
   ## Quick Summary
4. If the user asks a follow-up question referring to earlier messages, rely closely on the conversation history and expand directly on the requested point.
5. STRICT EQUATION RULE: Always write chemical, physical, and mathematical equations using clean textbook Unicode notation (e.g., H₂O, CO₂, H₂SO₄, Fe²⁺, SO₄²⁻, Cl⁻, E = mc², 2H₂(g) + O₂(g) → 2H₂O(l)). NEVER output raw LaTeX like \\text, ext, \\ce, \\mathrm, curly braces { }, caret ^, or any CJK/Chinese characters.`;
}

function cleanSearchQuery(raw: string): string {
  return raw
    .replace(/المطلوب:[^\n]*\n?/g, " ")
    .replace(/المادة:[^\n]*\n?/g, " ")
    .replace(/السؤال أو المحتوى:\s*/g, " ")
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, " ")
    .replace(/[؟?!.:،؛()[\]{}"'«»]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
}

async function queryFreeModel(
  prompt: string,
  model: string,
  systemPrompt?: string,
  imageDataUrl?: string,
  history?: ChatMessage[]
): Promise<{ text: string; rateLimited?: boolean; retryAfterSec?: number }> {
  const userContent: unknown = imageDataUrl
    ? [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ]
    : prompt;

  const recentHistory = Array.isArray(history)
    ? history
        .filter((m) => m && typeof m.content === "string" && m.content.trim().length > 0)
        .slice(-10)
        .map((m) => ({
          role: m.role,
          content: m.content.slice(0, 2200),
        }))
    : [];

  const messages = [
    {
      role: "system",
      content:
        systemPrompt ||
        "You are an expert academic professor covering all school and university curricula. Respond accurately in the exact same language as the user's input, with zero spelling mistakes and clear structured explanations.",
    },
    ...recentHistory,
    { role: "user", content: userContent },
  ];

  try {
    const res = await fetchWithResilience(
      "https://text.pollinations.ai/openai",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages,
          model,
          temperature: 0.4,
        }),
      },
      {
        timeoutMs: 26000,
        retries: 1,
        retryDelayMs: 400,
        // Don't retry 402/429 inside fetch — let the ensemble switch models silently
        retryStatuses: [408, 425, 500, 502, 503, 504],
      }
    );
    if (res.status === 402 || res.status === 429) {
      const errData = await res.json().catch(() => null);
      const msg = String(errData?.error?.message || "");
      const secMatch = msg.match(/(\d+)\s*s/i);
      return {
        text: "",
        rateLimited: true,
        retryAfterSec: secMatch ? Number(secMatch[1]) : 45,
      };
    }
    if (!res.ok) return { text: "" };
    const data = await res.json();
    const txt = data?.choices?.[0]?.message?.content || "";
    return { text: typeof txt === "string" && txt.trim().length > 10 ? txt.trim() : "" };
  } catch {
    return { text: "" };
  }
}

async function queryPollinationsTextEndpoint(
  prompt: string,
  systemPrompt: string,
  history?: ChatMessage[]
): Promise<string> {
  try {
    const recentHistory = Array.isArray(history)
      ? history
          .filter((m) => m && m.content.trim().length > 0)
          .slice(-6)
          .map((m) => ({
            role: m.role,
            content: m.content.slice(0, 1400),
          }))
      : [];

    const res = await fetchWithResilience(
      "https://text.pollinations.ai/",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: systemPrompt },
            ...recentHistory,
            { role: "user", content: prompt },
          ],
          model: "openai",
        }),
      },
      {
        timeoutMs: 24000,
        retries: 1,
        retryDelayMs: 450,
        retryStatuses: [408, 425, 500, 502, 503, 504],
      }
    );
    if (!res.ok) return "";
    const txt = await res.text();
    const trimmed = txt.trim();
    if (trimmed.length > 15 && !trimmed.startsWith("<!DOCTYPE") && !trimmed.startsWith("<html")) {
      return trimmed;
    }
    return "";
  } catch {
    return "";
  }
}

async function fetchWikiSummary(host: string, title: string): Promise<string> {
  const data = await fetchJsonResilient<{ extract?: string }>(
    `https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title.trim())}`,
    {},
    { timeoutMs: 5500, retries: 1, retryDelayMs: 250 }
  );
  return data?.extract ? String(data.extract).trim() : "";
}

async function queryWikiCurriculum(rawTopic: string, isAr: boolean): Promise<{ summary: string; related: string[] }> {
  const query = cleanSearchQuery(rawTopic);
  if (!query || query.length < 2) return { summary: "", related: [] };

  const primaryHost = isAr ? "ar.wikipedia.org" : "en.wikipedia.org";
  const secondaryHost = isAr ? "en.wikipedia.org" : "ar.wikipedia.org";

  const searchHost = async (host: string): Promise<{ summary: string; related: string[] }> => {
    const searchUrl = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=3&utf8=1&format=json&origin=*`;
    const data = await fetchJsonResilient<{
      query?: { search?: Array<{ title?: string; snippet?: string }> };
    }>(searchUrl, {}, { timeoutMs: 5500, retries: 1, retryDelayMs: 250 });

    const hits = data?.query?.search || [];
    if (hits.length === 0) {
      const direct = await fetchWikiSummary(host, query);
      return { summary: direct, related: [] };
    }

    const bestTitle = hits[0]?.title || query;
    const summary = await fetchWikiSummary(host, bestTitle);
    const related = hits
      .slice(1, 3)
      .map((h) => {
        const cleanSnippet = String(h.snippet || "").replace(/<[^>]+>/g, "").trim();
        return h.title ? `**${h.title}**: ${cleanSnippet}` : "";
      })
      .filter(Boolean);

    return { summary, related };
  };

  const first = await searchHost(primaryHost);
  if (first.summary) return first;
  return searchHost(secondaryHost);
}

export async function runMultiModelEnsemble(opts: {
  topic: string;
  stage: AcademicStage;
  localFallback?: string;
  rawQuery?: string;
  subject?: string;
  mode?: string;
  history?: ChatMessage[];
}): Promise<{ answer: string; activeModels: string[]; usedFallback: boolean }> {
  const stageName = ACADEMIC_STAGES.find((s) => s.id === opts.stage)?.label || "المناهج الدراسية";
  const detectText = opts.rawQuery || opts.topic;
  const isAr = /[\u0600-\u06FF]/.test(detectText) || !/[a-zA-Z]{4,}/.test(detectText);
  const systemPrompt = buildAcademicTutorSystemPrompt({
    stageName,
    subject: opts.subject,
    mode: opts.mode,
    isAr,
  });

  const userPrompt = opts.rawQuery
    ? `${opts.subject ? `المادة: ${opts.subject}\n` : ""}المرحلة: ${stageName}\nالسؤال:\n${opts.rawQuery}`
    : opts.topic;

  const wikiQuery = opts.rawQuery || opts.topic;

  // Run primary cloud AI endpoint and wiki knowledge search in parallel
  const [m1, wiki] = await Promise.all([
    queryFreeModel(userPrompt, "openai", systemPrompt, undefined, opts.history),
    queryWikiCurriculum(wikiQuery, isAr),
  ]);

  let cloudAnswer = m1.text;
  const activeModels: string[] = [];

  if (cloudAnswer) {
    activeModels.push("Pollinations Cloud AI");
  } else {
    // Secondary free model attempt on /openai
    const m2 = await queryFreeModel(userPrompt, "mistral", systemPrompt, undefined, opts.history);
    if (m2.text) {
      cloudAnswer = m2.text;
      activeModels.push("Pollinations Cloud AI (Mistral)");
    } else {
      // Tertiary free plain POST endpoint fallback
      const m3 = await queryPollinationsTextEndpoint(userPrompt, systemPrompt, opts.history);
      if (m3) {
        cloudAnswer = m3;
        activeModels.push("Pollinations Cloud AI (Backup)");
      }
    }
  }

  if (cloudAnswer) {
    if (wiki.summary) activeModels.push("Wiki-Knowledge");
    return { answer: sanitizeAiResponseMarkdown(cloudAnswer), activeModels, usedFallback: false };
  }

  // Smart expanded knowledge fallback when cloud AI is unreachable
  if (wiki.summary) {
    activeModels.push("Wiki-Knowledge Search");
    const relatedSection =
      wiki.related.length > 0
        ? `\n\n## مواضيع ومفاهيم مرتبطة\n${wiki.related.map((r, i) => `${i + 1}. ${r}`).join("\n")}`
        : "";
    const answer = isAr
      ? `## مقدمة\nتعذّر الوصول لحظياً إلى محرك الذكاء الاصطناعي السحابي، لذا تم جلب هذه المعلومات الموثقة من البحث المعرفي الموسّع:\n\n## الشرح الأساسي\n${wiki.summary}${relatedSection}\n\n## خلاصة سريعة\nيمكنك إعادة إرسال السؤال بعد لحظات للحصول على شرح تفصيلي وأمثلة محلولة من المعلم الذكي.`
      : `## Overview\nThe cloud AI engine is temporarily unreachable, so this verified summary was retrieved from the expanded knowledge search:\n\n## Core Explanation\n${wiki.summary}${relatedSection}\n\n## Quick Note\nPlease retry in a moment for a full step-by-step explanation and worked examples.`;
    return { answer, activeModels, usedFallback: true };
  }

  const fallbackText =
    opts.localFallback ||
    (isAr
      ? `## تعذّر الاتصال المؤقت\nلم يتمكن المساعد من الوصول إلى محرك الذكاء الاصطناعي السحابي أو البحث المعرفي في هذه اللحظة.\n\n## ماذا يمكنك فعله الآن؟\n1. تأكد من اتصال الإنترنت لديك.\n2. اضغط على زر إعادة المحاولة لإرسال السؤال مجدداً.\n3. جرّب صياغة السؤال بكلمات مفتاحية أوضح.`
      : `## Temporary Connection Issue\nThe assistant could not reach the cloud AI engine or knowledge search right now. Please check your internet connection and try again.`);

  return { answer: fallbackText, activeModels: ["Offline Fallback"], usedFallback: true };
}

const LESSON_ACCENTS = ["#38bdf8", "#fbbf24", "#34d399", "#2dd4bf", "#7dd3fc", "#6ee7b7"];

function parseMarkdownToLessonPlan(
  markdown: string,
  meta: {
    topicFallback: string;
    language: "ar" | "en";
    stageLabel: string;
    trackLabel: string;
    activeModels: string[];
  }
): LessonPlan | null {
  const isAr = meta.language === "ar";
  const rawInput = markdown.replace(/\r/g, "").trim();
  const unwrapped = looksLikeRawJson(rawInput)
    ? extractReadableTextFromJsonLike(rawInput)
    : rawInput;
  const cleaned = sanitizeAiResponseMarkdown(unwrapped);
  if (cleaned.length < 40) return null;

  // Split by markdown headings (## or ###) or bold standalone headings
  const sections: Array<{ title: string; body: string }> = [];
  const lines = cleaned.split("\n");
  let currentTitle = "";
  let currentLines: string[] = [];

  const flush = () => {
    const body = currentLines.join("\n").trim();
    if (body) {
      sections.push({
        title: currentTitle.trim() || (isAr ? `الخطوة ${sections.length + 1}` : `Step ${sections.length + 1}`),
        body,
      });
    }
    currentLines = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      flush();
      currentTitle = headingMatch[1].replace(/\*\*/g, "").trim();
      continue;
    }
    if (trimmed.length > 0 && trimmed.length < 70 && /^\*\*[^*]+\*\*:?$/.test(trimmed)) {
      flush();
      currentTitle = trimmed.replace(/\*\*/g, "").replace(/:$/, "").trim();
      continue;
    }
    currentLines.push(rawLine);
  }
  flush();

  // If no headings were found, chunk paragraphs into 4-6 logical steps
  let workingSections = sections;
  if (workingSections.length < 2) {
    const paragraphs = cleaned
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length > 15);
    if (paragraphs.length < 2) {
      const sentences = cleaned
        .split(/(?<=[.!?؟])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 15);
      const chunkSize = Math.max(2, Math.ceil(sentences.length / 4));
      workingSections = [];
      for (let i = 0; i < sentences.length; i += chunkSize) {
        const chunk = sentences.slice(i, i + chunkSize).join(" ");
        if (chunk) {
          workingSections.push({
            title: isAr
              ? i === 0
                ? "مقدمة ومفهوم أساسي"
                : i + chunkSize >= sentences.length
                  ? "الخلاصة والتطبيق"
                  : `شرح وتوضيح (${workingSections.length + 1})`
              : i === 0
                ? "Core Concept"
                : i + chunkSize >= sentences.length
                  ? "Summary & Takeaway"
                  : `Step ${workingSections.length + 1}`,
            body: chunk,
          });
        }
      }
    } else {
      workingSections = paragraphs.map((p, idx) => ({
        title: isAr
          ? idx === 0
            ? "مقدمة وفكرة الدرس"
            : idx === paragraphs.length - 1
              ? "الخلاصة السريعة"
              : `الخطوة ${idx + 1}`
          : idx === 0
            ? "Introduction"
            : idx === paragraphs.length - 1
              ? "Quick Summary"
              : `Step ${idx + 1}`,
        body: p,
      }));
    }
  }

  if (workingSections.length < 2) return null;

  const limited = workingSections.slice(0, 8);
  const scenes: LessonScene[] = limited.map((sec, sIdx) => {
    const isLast = sIdx === limited.length - 1;
    const isFormulaSection = /قانون|معادل|formula|equation|law|رمز|syntax/i.test(sec.title);
    const isSummarySection = isLast || /خلاص|ملخص|مراجع|summary|recap|takeaway/i.test(sec.title);

    const boardItems: BoardItem[] = [];
    const equations: string[] = [];
    const secLines = sec.body
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    // Extract code blocks / inline equations / numbered steps / bullets
    let inCode = false;
    let codeBuf: string[] = [];
    const bulletLines: string[] = [];
    const stepLines: Array<{ num: number; text: string }> = [];
    const proseLines: string[] = [];

    for (const ln of secLines) {
      if (ln.startsWith("```")) {
        if (inCode) {
          const codeText = codeBuf.join("\n").trim();
          if (codeText) {
            equations.push(codeText);
            boardItems.push({
              id: `sc${sIdx}_eq${boardItems.length}`,
              kind: "formula",
              label: isAr ? "مثال برمجي / معادلة" : "Code / Formula",
              formula: codeText,
              speechCue: isAr
                ? "نلاحظ الصيغة المكتوبة على السبورة خطوة بخطوة."
                : "Notice the expression written on the board step by step.",
            });
          }
          codeBuf = [];
          inCode = false;
        } else {
          inCode = true;
        }
        continue;
      }
      if (inCode) {
        codeBuf.push(ln);
        continue;
      }

      const numMatch = ln.match(/^(\d+)[.)\-]\s+(.+)$/);
      if (numMatch) {
        const cleanStep = sanitizeBoardText(numMatch[2]);
        if (cleanStep) stepLines.push({ num: Number(numMatch[1]), text: cleanStep });
        continue;
      }

      const bulletMatch = ln.match(/^[-*•]\s+(.+)$/);
      if (bulletMatch) {
        const cleanBullet = sanitizeBoardText(bulletMatch[1]);
        if (cleanBullet) bulletLines.push(cleanBullet);
        continue;
      }

      // Standalone equation heuristic
      const cleanLn = sanitizeBoardText(ln);
      if (!cleanLn) continue;
      if (
        cleanLn.length >= 3 &&
        cleanLn.length <= 90 &&
        /[=+\-×÷√²³∑∫→⇒]/.test(cleanLn) &&
        !/[\u0600-\u06FF]{18,}/.test(cleanLn)
      ) {
        equations.push(cleanLn);
        continue;
      }

      proseLines.push(cleanLn);
    }

    if (proseLines.length > 0 && !isSummarySection) {
      const text = proseLines.join(" ").slice(0, 320);
      boardItems.push({
        id: `sc${sIdx}_c${boardItems.length}`,
        kind: "concept",
        tag: isAr ? `الخطوة ${sIdx + 1}` : `Step ${sIdx + 1}`,
        title: sec.title,
        body: text,
        speechCue: text,
      });
    }

    equations.slice(0, 3).forEach((eq) => {
      if (boardItems.length >= 5) return;
      boardItems.push({
        id: `sc${sIdx}_f${boardItems.length}`,
        kind: "formula",
        label: isAr ? "المعادلة / العلاقة" : "Equation / Relation",
        formula: eq,
        speechCue: isAr ? `نكتب على السبورة: ${eq}` : `We write on the board: ${eq}`,
      });
    });

    stepLines.slice(0, 4).forEach((st) => {
      if (boardItems.length >= 5) return;
      const parts = st.text.split(":");
      const stTitle = parts.length > 1 && parts[0].length < 48 ? parts[0].trim() : isAr ? `خطوة ${st.num}` : `Step ${st.num}`;
      const stBody = parts.length > 1 && parts[0].length < 48 ? parts.slice(1).join(":").trim() : st.text;
      boardItems.push({
        id: `sc${sIdx}_s${boardItems.length}`,
        kind: "step",
        stepNumber: st.num,
        title: stTitle,
        content: stBody,
        speechCue: `${stTitle}: ${stBody}`,
      });
    });

    if (isSummarySection) {
      const bullets = [...bulletLines, ...stepLines.map((s) => s.text), ...proseLines]
        .filter((b) => b.length > 4)
        .slice(0, 4);
      if (bullets.length > 0) {
        boardItems.push({
          id: `sc${sIdx}_sum${boardItems.length}`,
          kind: "summary",
          title: sec.title,
          bullets,
          goldenRule: bullets[0],
          speechCue: isAr
            ? `في الخلاصة: ${bullets.join(". ")}`
            : `In summary: ${bullets.join(". ")}`,
        });
      }
    } else if (bulletLines.length > 0) {
      bulletLines.slice(0, 3).forEach((b, bIdx) => {
        if (boardItems.length >= 5) return;
        boardItems.push({
          id: `sc${sIdx}_b${boardItems.length}`,
          kind: "step",
          stepNumber: bIdx + 1,
          title: isAr ? `نقطة ${bIdx + 1}` : `Point ${bIdx + 1}`,
          content: b,
          speechCue: b,
        });
      });
    }

    if (boardItems.length === 0) {
      const plain = sec.body.replace(/[*#`]/g, "").trim().slice(0, 280);
      boardItems.push({
        id: `sc${sIdx}_it0`,
        kind: "concept",
        title: sec.title,
        body: plain,
        speechCue: plain,
      });
    }

    const sceneKind: SceneKind = isSummarySection
      ? "summary"
      : isFormulaSection || equations.length > 0
        ? "formula"
        : stepLines.length > 0
          ? "steps"
          : "concept";

    const narration = boardItems
      .map((it) => it.speechCue)
      .filter(Boolean)
      .join(" ")
      .slice(0, 600);

    return {
      id: `scene_${sIdx + 1}`,
      index: sIdx,
      title: sec.title,
      sceneKind,
      accent: LESSON_ACCENTS[sIdx % LESSON_ACCENTS.length],
      narration: sanitizeBoardText(narration),
      boardText: sanitizeBoardText(sec.body).slice(0, 500) || undefined,
      equations: equations.length > 0 ? equations : undefined,
      boardItems,
    };
  });

  const lessonTitle = meta.topicFallback.slice(0, 72) || scenes[0]?.title || (isAr ? "درس تفاعلي" : "Interactive Lesson");
  return {
    lessonTitle,
    language: meta.language,
    stageLabel: meta.stageLabel,
    trackLabel: meta.trackLabel,
    activeModels: meta.activeModels,
    scenes,
    summaryText: buildNotebookSummaryText(
      lessonTitle,
      meta.stageLabel,
      meta.trackLabel,
      scenes,
      meta.language
    ),
  };
}

function buildWikiStructuredLesson(
  wiki: { summary: string; related: string[] },
  meta: {
    topicFallback: string;
    language: "ar" | "en";
    stageLabel: string;
    trackLabel: string;
  }
): LessonPlan | null {
  if (!wiki.summary || wiki.summary.trim().length < 40) return null;
  const isAr = meta.language === "ar";
  const sentences = wiki.summary
    .split(/(?<=[.!?؟])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);

  const intro = sentences.slice(0, 2).join(" ") || wiki.summary.slice(0, 220);
  const details = sentences.slice(2, 6);
  const scenes: LessonScene[] = [
    {
      id: "scene_1",
      index: 0,
      title: isAr ? "مقدمة وتعريف أساسي" : "Introduction & Definition",
      sceneKind: "concept",
      accent: "#38bdf8",
      narration: intro,
      boardText: intro,
      boardItems: [
        {
          id: "sc0_it0",
          kind: "concept",
          tag: isAr ? "تعريف" : "Definition",
          title: meta.topicFallback.slice(0, 56),
          body: intro,
          speechCue: intro,
        },
      ],
    },
  ];

  if (details.length > 0) {
    scenes.push({
      id: "scene_2",
      index: scenes.length,
      title: isAr ? "تفاصيل ومفاهيم رئيسية" : "Key Details & Concepts",
      sceneKind: "steps",
      accent: "#fbbf24",
      narration: details.join(" "),
      boardText: details.join("\n"),
      boardItems: details.slice(0, 3).map((d, i) => ({
        id: `sc1_st${i}`,
        kind: "step",
        stepNumber: i + 1,
        title: isAr ? `نقطة ${i + 1}` : `Point ${i + 1}`,
        content: d,
        speechCue: d,
      })),
    });
  }

  if (wiki.related.length > 0) {
    const relatedItems = wiki.related.slice(0, 3).map((r, i) => {
      const clean = r.replace(/\*\*/g, "");
      const [label, ...rest] = clean.split(":");
      return {
        id: `sc2_rel${i}`,
        kind: "step" as const,
        stepNumber: i + 1,
        title: (label || (isAr ? "مفهوم مرتبط" : "Related")).trim(),
        content: rest.join(":").trim() || clean,
        speechCue: clean,
      };
    });
    scenes.push({
      id: `scene_${scenes.length + 1}`,
      index: scenes.length,
      title: isAr ? "مفاهيم وموضوعات مرتبطة" : "Related Concepts",
      sceneKind: "visual",
      accent: "#2dd4bf",
      narration: relatedItems.map((it) => it.speechCue).join(" "),
      boardItems: relatedItems,
    });
  }

  const recapBullets = [
    intro.slice(0, 140),
    ...details.slice(0, 2).map((d) => d.slice(0, 140)),
  ].filter(Boolean);

  scenes.push({
    id: `scene_${scenes.length + 1}`,
    index: scenes.length,
    title: isAr ? "الخلاصة السريعة" : "Quick Summary",
    sceneKind: "summary",
    accent: "#34d399",
    narration: isAr
      ? `في خلاصة هذا الدرس: ${recapBullets[0]}. يمكنك إعادة المحاولة بعد لحظات للحصول على شرح أوسع وأمثلة تطبيقية إضافية من المحرك السحابي.`
      : `Quick summary: ${recapBullets[0]}. You can retry in a moment for deeper worked examples from the cloud AI engine.`,
    boardItems: [
      {
        id: `sc_sum_0`,
        kind: "summary",
        title: isAr ? "أهم ما تعلمناه" : "Key Takeaways",
        bullets: recapBullets,
        goldenRule: recapBullets[0],
        speechCue: recapBullets[0],
      },
    ],
  });

  const lessonTitle = meta.topicFallback.slice(0, 72);
  return {
    lessonTitle,
    language: meta.language,
    stageLabel: meta.stageLabel,
    trackLabel: meta.trackLabel,
    activeModels: ["Wiki-Knowledge Search"],
    scenes,
    summaryText: buildNotebookSummaryText(
      lessonTitle,
      meta.stageLabel,
      meta.trackLabel,
      scenes,
      meta.language
    ),
  };
}

export async function generateWhiteboardLesson(opts: {
  topic: string;
  stageLevel: StageLevelId;
  track: AcademicTrackId;
  imageDataUrl?: string;
  pageContextText?: string;
  onProgress?: (stepMessage: string) => void;
}): Promise<LessonPlan> {
  const topic = (opts.topic || "").trim();
  const pageContextText = (opts.pageContextText || "").trim();
  const imageDataUrl =
    typeof opts.imageDataUrl === "string" && opts.imageDataUrl.startsWith("data:image/")
      ? opts.imageDataUrl
      : undefined;

  if (!topic && !imageDataUrl && !pageContextText) {
    throw new Error("يرجى كتابة السؤال أو اسم الدرس أو إرفاق صورة أو استيراد سياق الصفحة.");
  }

  const languageHintText = `${topic} ${pageContextText}`.trim();
  const language = languageHintText ? detectLessonLanguage(languageHintText) : "ar";
  const isAr = language === "ar";
  const stageObj = STAGE_LEVELS.find((s) => s.id === opts.stageLevel) || STAGE_LEVELS[2];
  const trackObj = ACADEMIC_TRACKS.find((t) => t.id === opts.track) || ACADEMIC_TRACKS[0];
  const stageLabel = isAr ? stageObj.labelAr : stageObj.labelEn;
  const trackLabel = isAr ? trackObj.labelAr : trackObj.labelEn;
  const topicFallback = topic || (isAr ? "شرح الصورة المرفقة" : "Textbook Visual Lesson");

  opts.onProgress?.(
    isAr
      ? "جاري تحليل السؤال والبحث عن السياق الأكاديمي..."
      : "Analyzing question and academic context..."
  );

  const systemPrompt = buildLessonSystemPrompt(language);
  const userParts: string[] = [
    `Academic Stage: ${stageLabel}`,
    `Track / Major: ${trackLabel}`,
  ];
  if (topic) userParts.push(`Student Question / Lesson Topic:\n${topic}`);
  if (pageContextText) {
    userParts.push(`Imported Notebook Page Context:\n${pageContextText.slice(0, 1400)}`);
  }
  if (imageDataUrl && !topic) {
    userParts.push(
      isAr
        ? "قم بتحليل صورة صفحة الكتاب أو المسألة المرفقة وشرحها بالكامل في خطوات سبورة متتابعة."
        : "Analyze the attached textbook/whiteboard image and explain it step-by-step in progressive whiteboard scenes."
    );
  } else if (imageDataUrl) {
    userParts.push(
      "An image of the textbook page / problem is also attached. Inspect it carefully and incorporate its content."
    );
  }

  const wikiPromise = topic
    ? queryWikiCurriculum(topic.replace(/[؟?!.]/g, " ").trim(), isAr)
    : Promise.resolve({ summary: "", related: [] as string[] });

  const wiki = await wikiPromise;
  if (wiki.summary) {
    userParts.push(`Curriculum Reference Fact:\n${wiki.summary.slice(0, 500)}`);
  }

  const finalUserPrompt = userParts.join("\n\n");

  const tryParseJsonPlan = (rawText: string, modelTag: string): LessonPlan | null => {
    try {
      const parsed = extractJsonFromAiText(rawText);
      return normalizeLessonPlan(parsed, {
        topicFallback,
        language,
        stageLabel,
        trackLabel,
        activeModels: wiki.summary ? [modelTag, "Wiki-Knowledge"] : [modelTag],
      });
    } catch {
      return null;
    }
  };

  opts.onProgress?.(
    isAr
      ? "جاري إعداد خطة الشرح والمعادلات والخطوات بالذكاء الاصطناعي السحابي..."
      : "Generating step-by-step lesson, formulas, and explanations..."
  );

  let rawCloudFallbackText = "";
  let rawCloudModelTag = "";
  let sawRateLimit = false;
  let retryAfterSec = 45;

  // 1) Primary Cloud AI: Pollinations /openai (openai model)
  const m1 = await queryFreeModel(finalUserPrompt, "openai", systemPrompt, imageDataUrl);
  if (m1.rateLimited) {
    sawRateLimit = true;
    retryAfterSec = m1.retryAfterSec ?? 45;
  }
  if (m1.text) {
    const plan = tryParseJsonPlan(m1.text, "Pollinations Cloud AI");
    if (plan) return plan;
    rawCloudFallbackText = m1.text;
    rawCloudModelTag = "Pollinations Cloud AI";
  }

  // 2) Secondary Cloud AI: Pollinations /openai (mistral model)
  opts.onProgress?.(
    isAr
      ? "جاري توليد الدرس عبر المسار السحابي الاحتياطي..."
      : "Generating lesson via backup cloud AI model..."
  );
  const m2 = await queryFreeModel(finalUserPrompt, "mistral", systemPrompt, imageDataUrl);
  if (m2.rateLimited) {
    sawRateLimit = true;
    retryAfterSec = m2.retryAfterSec ?? retryAfterSec;
  }
  if (m2.text) {
    const plan = tryParseJsonPlan(m2.text, "Pollinations Cloud AI (Mistral)");
    if (plan) return plan;
    if (!rawCloudFallbackText) {
      rawCloudFallbackText = m2.text;
      rawCloudModelTag = "Pollinations Cloud AI (Mistral)";
    }
  }

  // 3) Tertiary Cloud AI: Pollinations plain POST endpoint
  const m3 = await queryPollinationsTextEndpoint(finalUserPrompt, systemPrompt);
  if (m3) {
    const plan = tryParseJsonPlan(m3, "Pollinations Cloud AI (Backup)");
    if (plan) return plan;
    if (!rawCloudFallbackText) {
      rawCloudFallbackText = m3;
      rawCloudModelTag = "Pollinations Cloud AI (Backup)";
    }
  }

  // 4) If any cloud AI model responded with rich Markdown/prose instead of strict JSON, structure it!
  if (rawCloudFallbackText) {
    const mdPlan = parseMarkdownToLessonPlan(rawCloudFallbackText, {
      topicFallback,
      language,
      stageLabel,
      trackLabel,
      activeModels: wiki.summary ? [rawCloudModelTag, "Wiki-Knowledge"] : [rawCloudModelTag],
    });
    if (mdPlan) return mdPlan;
  }

  // 5) Try the full academic tutor ensemble (Markdown mode) and structure it into scenes
  if (topic) {
    const ensemble = await runMultiModelEnsemble({
      topic,
      stage:
        opts.stageLevel === "university"
          ? opts.track === "engineering"
            ? "uni_engineering"
            : opts.track === "medicine"
              ? "uni_medicine"
              : opts.track === "cs"
                ? "uni_cs"
                : opts.track === "science"
                  ? "uni_science"
                  : opts.track === "commerce"
                    ? "uni_commerce"
                    : "uni_arts"
          : opts.stageLevel,
      rawQuery: finalUserPrompt,
      subject: trackLabel,
      mode: "explain",
    });

    if (!ensemble.usedFallback && ensemble.answer) {
      const mdPlan = parseMarkdownToLessonPlan(ensemble.answer, {
        topicFallback,
        language,
        stageLabel,
        trackLabel,
        activeModels: ensemble.activeModels,
      });
      if (mdPlan) return mdPlan;
    }
  }

  // 6) Smart structured Wiki-Knowledge fallback when cloud AI is temporarily unreachable
  const wikiPlan = buildWikiStructuredLesson(wiki, {
    topicFallback,
    language,
    stageLabel,
    trackLabel,
  });
  if (wikiPlan) return wikiPlan;

  if (sawRateLimit) {
    throw new Error(
      isAr
        ? `تم بلوغ الحد المؤقت للطلبات المجانية — يرجى الانتظار ${retryAfterSec} ثانية ثم الضغط على «إعادة المحاولة».`
        : `Temporary free rate limit reached — please wait ${retryAfterSec}s and tap Retry.`
    );
  }

  throw new Error(
    isAr
      ? "تعذر الاتصال بمحرك الذكاء الاصطناعي حالياً. تحقق من اتصال الإنترنت ثم اضغط «إعادة المحاولة»."
      : "Unable to reach the AI lesson engine right now. Please check your connection and tap Retry."
  );
}

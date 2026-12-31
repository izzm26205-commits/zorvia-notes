export * from "@/lib/ai/whiteboardTypes";
export * from "@/lib/ai/teacherSpeechEngine";

import {
  ACADEMIC_TRACKS,
  buildLessonSystemPrompt,
  detectLessonLanguage,
  extractJsonFromAiText,
  normalizeLessonPlan,
  STAGE_LEVELS,
  type AcademicTrackId,
  type LessonPlan,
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
5. إذا كان السؤال متابعةً لرسالة سابقة في المحادثة (مثل "اشرح النقطة الثانية أكثر" أو "أعطني مثالاً آخر")، فاعتمد بدقة على سياق الرسائل السابقة وأجب مباشرة دون تكرار ما سبق.`;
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
4. If the user asks a follow-up question referring to earlier messages, rely closely on the conversation history and expand directly on the requested point.`;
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
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), imageDataUrl ? 28000 : 28000);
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
    const res = await fetch("https://text.pollinations.ai/openai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        messages,
        model,
        temperature: 0.4,
      }),
    });
    clearTimeout(timer);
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
    clearTimeout(timer);
    return { text: "" };
  }
}

async function queryPollinationsTextEndpoint(
  prompt: string,
  systemPrompt: string,
  history?: ChatMessage[]
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 24000);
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

    const res = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        messages: [
          { role: "system", content: systemPrompt },
          ...recentHistory,
          { role: "user", content: prompt },
        ],
        model: "openai",
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return "";
    const txt = await res.text();
    const trimmed = txt.trim();
    if (trimmed.length > 15 && !trimmed.startsWith("<!DOCTYPE") && !trimmed.startsWith("<html")) {
      return trimmed;
    }
    return "";
  } catch {
    clearTimeout(timer);
    return "";
  }
}

async function fetchWikiSummary(host: string, title: string): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(
      `https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title.trim())}`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = await res.json();
    return data?.extract ? String(data.extract).trim() : "";
  } catch {
    clearTimeout(timer);
    return "";
  }
}

async function queryWikiCurriculum(rawTopic: string, isAr: boolean): Promise<{ summary: string; related: string[] }> {
  const query = cleanSearchQuery(rawTopic);
  if (!query || query.length < 2) return { summary: "", related: [] };

  const primaryHost = isAr ? "ar.wikipedia.org" : "en.wikipedia.org";
  const secondaryHost = isAr ? "en.wikipedia.org" : "ar.wikipedia.org";

  const searchHost = async (host: string): Promise<{ summary: string; related: string[] }> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5500);
    try {
      const searchUrl = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        query
      )}&srlimit=3&utf8=1&format=json&origin=*`;
      const res = await fetch(searchUrl, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) {
        const direct = await fetchWikiSummary(host, query);
        return { summary: direct, related: [] };
      }
      const data = await res.json();
      const hits: Array<{ title?: string; snippet?: string }> = data?.query?.search || [];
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
    } catch {
      clearTimeout(timer);
      const direct = await fetchWikiSummary(host, query);
      return { summary: direct, related: [] };
    }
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
    return { answer: cloudAnswer, activeModels, usedFallback: false };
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

  opts.onProgress?.(
    isAr
      ? "جاري تحليل السؤال والسياق الأكاديمي..."
      : "Analyzing question and academic context..."
  );

  const wikiSnippet = topic ? (await queryWikiCurriculum(topic.replace(/[؟?!.]/g, " ").trim(), isAr)).summary : "";

  opts.onProgress?.(
    isAr
      ? "جاري تجهيز مشاهد السبورة التفاعلية والرسوم والمعادلات..."
      : "Designing interactive whiteboard scenes, formulas, and diagrams..."
  );

  const systemPrompt = buildLessonSystemPrompt(language);
  const userParts: string[] = [
    `Academic Stage: ${isAr ? stageObj.labelAr : stageObj.labelEn}`,
    `Track / Major: ${isAr ? trackObj.labelAr : trackObj.labelEn}`,
  ];
  if (topic) userParts.push(`Student Question / Lesson Topic:\n${topic}`);
  if (pageContextText) {
    userParts.push(`Imported Notebook Page Context:\n${pageContextText.slice(0, 1400)}`);
  }
  if (imageDataUrl && !topic) {
    userParts.push(
      isAr
        ? "قم بتحليل صورة صفحة الكتاب أو المسألة المرفقة وشرحها بالكامل في مشاهد سبورة متتابعة."
        : "Analyze the attached textbook/whiteboard image and explain it step-by-step in progressive whiteboard scenes."
    );
  } else if (imageDataUrl) {
    userParts.push(
      "An image of the textbook page / problem is also attached. Inspect it carefully and incorporate its content."
    );
  }
  if (wikiSnippet) {
    userParts.push(`Curriculum Reference Fact:\n${wikiSnippet.slice(0, 500)}`);
  }

  const directRes = await queryFreeModel(
    userParts.join("\n\n"),
    "openai",
    systemPrompt,
    imageDataUrl
  );

  if (directRes.text) {
    try {
      const parsed = extractJsonFromAiText(directRes.text);
      return normalizeLessonPlan(parsed, {
        topicFallback:
          topic || (isAr ? "شرح الصورة المرفقة" : "Textbook Visual Lesson"),
        language,
        stageLabel: isAr ? stageObj.labelAr : stageObj.labelEn,
        trackLabel: isAr ? trackObj.labelAr : trackObj.labelEn,
        activeModels: wikiSnippet
          ? ["Pollinations-Direct", "Wiki-Curriculum"]
          : ["Pollinations-Direct"],
      });
    } catch {
      // Fall through to explicit error
    }
  }

  if (directRes.rateLimited) {
    throw new Error(
      isAr
        ? `تم بلوغ الحد المؤقت للطلبات المجانية — يرجى الانتظار ${directRes.retryAfterSec ?? 45} ثانية ثم الضغط على «إعادة المحاولة».`
        : `Temporary free rate limit reached — please wait ${directRes.retryAfterSec ?? 45}s and tap Retry.`
    );
  }

  throw new Error(
    isAr
      ? "تعذر الاتصال بمحرك الذكاء الاصطناعي حالياً. تحقق من اتصال الإنترنت ثم اضغط «إعادة المحاولة»."
      : "Unable to reach the AI lesson engine right now. Please check your connection and tap Retry."
  );
}

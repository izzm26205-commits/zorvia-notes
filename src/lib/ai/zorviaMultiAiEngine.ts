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

async function queryFreeModel(
  prompt: string,
  model: string,
  systemPrompt?: string,
  imageDataUrl?: string
): Promise<{ text: string; rateLimited?: boolean; retryAfterSec?: number }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), imageDataUrl ? 22000 : 16000);
  const userContent: unknown = imageDataUrl
    ? [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ]
    : prompt;

  try {
    const res = await fetch("https://text.pollinations.ai/openai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        messages: [
          {
            role: "system",
            content:
              systemPrompt ||
              "You are an expert academic professor covering all school and university curricula. Respond accurately in the exact same language as the user's input, with zero spelling mistakes and clear structured explanations.",
          },
          { role: "user", content: userContent },
        ],
        model,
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

async function queryWikiCurriculum(topic: string, isAr: boolean): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const host = isAr ? "ar.wikipedia.org" : "en.wikipedia.org";
    const res = await fetch(
      `https://${host}/api/rest_v1/page/summary/${encodeURIComponent(topic.slice(0, 60))}`,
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

export async function runMultiModelEnsemble(opts: {
  topic: string;
  stage: AcademicStage;
  localFallback: string;
}): Promise<{ answer: string; activeModels: string[] }> {
  const stageName = ACADEMIC_STAGES.find((s) => s.id === opts.stage)?.label || "المناهج الدراسية";
  const isAr = /[\u0600-\u06FF]/.test(opts.topic);
  const fullPrompt = `Academic Stage: ${stageName}
Topic/Question: ${opts.topic}
Provide a precise, clear explanation matching the user's language.`;

  const [m1, wiki] = await Promise.all([
    queryFreeModel(fullPrompt, "openai"),
    queryWikiCurriculum(opts.topic, isAr),
  ]);

  const activeModels: string[] = [];
  if (m1.text) activeModels.push("OpenAI");
  if (wiki) activeModels.push("Wiki-Curriculum");

  if (!m1.text && !wiki) {
    return { answer: opts.localFallback, activeModels: ["Zorvia Local Core"] };
  }
  let merged = m1.text || wiki;
  if (wiki && m1.text && !merged.includes(wiki.slice(0, 25))) {
    merged += `\n\n📚 مرجع المنهج:\n${wiki.slice(0, 320)}`;
  }
  return { answer: merged, activeModels };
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

  const wikiSnippet = topic ? await queryWikiCurriculum(topic.replace(/[؟?!.]/g, " ").trim(), isAr) : "";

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

import { NextResponse } from "next/server";
import {
  ACADEMIC_TRACKS,
  buildLessonSystemPrompt,
  detectLessonLanguage,
  extractJsonFromAiText,
  normalizeLessonPlan,
  STAGE_LEVELS,
  type AcademicTrackId,
  type StageLevelId,
} from "@/lib/ai/whiteboardTypes";

interface LessonRequestBody {
  topic?: string;
  stageLevel?: StageLevelId;
  track?: AcademicTrackId;
  imageDataUrl?: string;
  pageContextText?: string;
}

interface QueryResult {
  text: string;
  modelName: string;
  rateLimited?: boolean;
  retryAfterSec?: number;
}

async function queryOpenAiCompatible(opts: {
  url: string;
  apiKey?: string;
  model: string;
  systemPrompt: string;
  userText: string;
  imageDataUrl?: string;
  timeoutMs: number;
  label: string;
}): Promise<QueryResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs);

  const userContent: unknown = opts.imageDataUrl
    ? [
        { type: "text", text: opts.userText },
        { type: "image_url", image_url: { url: opts.imageDataUrl } },
      ]
    : opts.userText;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (opts.apiKey) {
    headers.Authorization = `Bearer ${opts.apiKey}`;
  }

  try {
    const res = await fetch(opts.url, {
      method: "POST",
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        model: opts.model,
        temperature: 0.35,
        messages: [
          { role: "system", content: opts.systemPrompt },
          { role: "user", content: userContent },
        ],
      }),
    });
    clearTimeout(timer);

    if (res.status === 402 || res.status === 429) {
      const errBody = await res.json().catch(() => null);
      const msg = String(errBody?.error?.message || "");
      const secMatch = msg.match(/(\d+)\s*s/i);
      return {
        text: "",
        modelName: opts.label,
        rateLimited: true,
        retryAfterSec: secMatch ? Number(secMatch[1]) : 45,
      };
    }

    if (!res.ok) return { text: "", modelName: opts.label };
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    return {
      text: typeof content === "string" ? content.trim() : "",
      modelName: opts.label,
    };
  } catch {
    clearTimeout(timer);
    return { text: "", modelName: opts.label };
  }
}

async function fetchWikiSummary(topic: string, isAr: boolean): Promise<string> {
  const clean = topic.replace(/[؟?!.]/g, " ").trim().slice(0, 60);
  if (!clean) return "";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const host = isAr ? "ar.wikipedia.org" : "en.wikipedia.org";
    const res = await fetch(
      `https://${host}/api/rest_v1/page/summary/${encodeURIComponent(clean)}`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = await res.json();
    return typeof data?.extract === "string" ? data.extract.trim().slice(0, 500) : "";
  } catch {
    clearTimeout(timer);
    return "";
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as LessonRequestBody;
    const topic = (body.topic || "").trim();
    const pageContextText = (body.pageContextText || "").trim();
    const imageDataUrl =
      typeof body.imageDataUrl === "string" && body.imageDataUrl.startsWith("data:image/")
        ? body.imageDataUrl
        : undefined;

    if (!topic && !imageDataUrl && !pageContextText) {
      return NextResponse.json(
        { error: "يرجى كتابة السؤال أو اسم الدرس أو إرفاق صورة أو استيراد سياق الصفحة." },
        { status: 400 }
      );
    }

    const stageObj =
      STAGE_LEVELS.find((s) => s.id === body.stageLevel) || STAGE_LEVELS[2];
    const trackObj =
      ACADEMIC_TRACKS.find((t) => t.id === body.track) || ACADEMIC_TRACKS[0];

    const languageHintText = `${topic} ${pageContextText}`.trim();
    const language = languageHintText ? detectLessonLanguage(languageHintText) : "ar";
    const systemPrompt = buildLessonSystemPrompt(language);

    const wikiSnippet = topic ? await fetchWikiSummary(topic, language === "ar") : "";

    const userParts: string[] = [
      `Academic Stage: ${language === "ar" ? stageObj.labelAr : stageObj.labelEn}`,
      `Track / Major: ${language === "ar" ? trackObj.labelAr : trackObj.labelEn}`,
    ];
    if (topic) userParts.push(`Student Question / Lesson Topic:\n${topic}`);
    if (pageContextText) {
      userParts.push(`Imported Notebook Page Context:\n${pageContextText.slice(0, 1400)}`);
    }
    if (imageDataUrl && !topic) {
      userParts.push(
        language === "ar"
          ? "قم بتحليل صورة صفحة الكتاب أو المسألة المرفقة وشرحها بالكامل في مشاهد سبورة متتابعة."
          : "Analyze the attached textbook/whiteboard image and explain it step-by-step in progressive whiteboard scenes."
      );
    } else if (imageDataUrl) {
      userParts.push(
        "An image of the textbook page / problem is also attached. Inspect it carefully and incorporate its content."
      );
    }
    if (wikiSnippet) {
      userParts.push(`Curriculum Reference Fact:\n${wikiSnippet}`);
    }

    const fullUserPrompt = userParts.join("\n\n");

    let candidate: QueryResult = { text: "", modelName: "" };

    // 1) Optional dedicated OpenAI key if configured in environment
    if (process.env.OPENAI_API_KEY) {
      candidate = await queryOpenAiCompatible({
        url: "https://api.openai.com/v1/chat/completions",
        apiKey: process.env.OPENAI_API_KEY,
        model: "gpt-4o-mini",
        systemPrompt,
        userText: fullUserPrompt,
        imageDataUrl,
        timeoutMs: 22000,
        label: "OpenAI-GPT4o-mini",
      });
    }

    // 2) Single Pollinations request (avoids concurrent 45s IP rate limit)
    if (!candidate.text) {
      candidate = await queryOpenAiCompatible({
        url: "https://text.pollinations.ai/openai",
        apiKey: process.env.POLLINATIONS_API_KEY,
        model: "openai",
        systemPrompt,
        userText: fullUserPrompt,
        imageDataUrl,
        timeoutMs: imageDataUrl ? 22000 : 18000,
        label: "Pollinations-OpenAI",
      });
    }

    if (candidate.rateLimited && !candidate.text) {
      return NextResponse.json(
        {
          rateLimited: true,
          retryAfterSec: candidate.retryAfterSec ?? 45,
          error:
            language === "ar"
              ? `تم بلوغ الحد المؤقت للطلبات المجانية — يرجى الانتظار ${candidate.retryAfterSec ?? 45} ثانية ثم الضغط على «إعادة المحاولة».`
              : `Temporary free rate limit reached — please wait ${candidate.retryAfterSec ?? 45}s and tap Retry.`,
        },
        { status: 429 }
      );
    }

    if (candidate.text) {
      try {
        const parsed = extractJsonFromAiText(candidate.text);
        const plan = normalizeLessonPlan(parsed, {
          topicFallback:
            topic || (language === "ar" ? "شرح الصورة المرفقة" : "Textbook Visual Lesson"),
          language,
          stageLabel: language === "ar" ? stageObj.labelAr : stageObj.labelEn,
          trackLabel: language === "ar" ? trackObj.labelAr : trackObj.labelEn,
          activeModels: wikiSnippet
            ? [candidate.modelName, "Wiki-Curriculum"]
            : [candidate.modelName],
        });
        return NextResponse.json({ plan });
      } catch {
        // Malformed JSON
      }
    }

    return NextResponse.json(
      {
        error:
          language === "ar"
            ? "تعذر توليد خطة الدرس من نماذج الذكاء الاصطناعي حالياً. يرجى المحاولة مرة أخرى."
            : "Could not generate a structured lesson from AI models right now. Please retry.",
      },
      { status: 502 }
    );
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع أثناء تجهيز الدرس." },
      { status: 500 }
    );
  }
}

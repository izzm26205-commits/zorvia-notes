import {
  containsArabic,
  createCreatorId,
  type AiPdfDocument,
  type AiPdfResolvedImage,
  type AiPdfSection,
  type AiPdfTable,
  type PdfThemeId,
} from "@/lib/pdf/pdfCreatorTypes";

export interface GenerateAiPdfOptions {
  topic: string;
  details?: string;
  audience?: string;
  pageTarget?: "short" | "medium" | "long";
  includeImages: boolean;
  themeId: PdfThemeId;
  onProgress?: (pct: number, label: string) => void;
}

/**
 * Checks whether the user enabled the images toggle OR explicitly requested images in their prompt.
 */
export function resolveShouldIncludeImages(
  topic: string,
  details: string,
  toggleValue: boolean
): boolean {
  if (toggleValue) return true;
  const combined = `${topic} ${details}`.toLowerCase();
  const explicitPatterns = [
    /(?:مع|بال|ب|أرفق|ارفق|أضف|اضف|إرفاق|ارفاق|تضمين)\s*(?:صور|صوراً|صورًا|الصور|رسومات|أشكال)/i,
    /صور\s*توضيحية/i,
    /\b(?:with|include|attach|add)\s+(?:real\s+)?(?:images|photos|pictures|diagrams|illustrations)\b/i,
    /\billustrated\b/i,
  ];
  return explicitPatterns.some((re) => re.test(combined));
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function safeParseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const candidate = stripJsonFences(raw)
      .replace(/,\s*([}\]])/g, "$1") // remove stray trailing commas
      .trim();
    const parsed = JSON.parse(candidate);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 10000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function queryPollinationsJson(
  prompt: string,
  systemPrompt: string,
  model: string
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 38000);
  try {
    const res = await fetch("https://text.pollinations.ai/openai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        model,
        temperature: 0.45,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = await res.json();
    const txt = data?.choices?.[0]?.message?.content;
    return typeof txt === "string" ? txt.trim() : "";
  } catch {
    clearTimeout(timer);
    return "";
  }
}

async function queryPollinationsPlain(
  prompt: string,
  systemPrompt: string
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        model: "openai",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return "";
    const txt = (await res.text()).trim();
    if (txt.startsWith("<!DOCTYPE") || txt.startsWith("<html")) return "";
    return txt;
  } catch {
    clearTimeout(timer);
    return "";
  }
}

interface WikiResearchResult {
  title: string;
  summary: string;
  sections: Array<{ heading: string; text: string }>;
  englishTitle?: string;
}

async function fetchWikiResearch(
  topic: string,
  isAr: boolean
): Promise<WikiResearchResult> {
  const clean = topic
    .replace(/[؟?!.:،؛()[\]{}"'«»]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  if (clean.length < 2) return { title: topic, summary: "", sections: [] };

  const primaryHost = isAr ? "ar.wikipedia.org" : "en.wikipedia.org";
  const searchData = (await fetchJsonWithTimeout(
    `https://${primaryHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      clean
    )}&srlimit=4&utf8=1&format=json&origin=*`,
    7000
  )) as { query?: { search?: Array<{ title?: string; snippet?: string }> } } | null;

  const hits = searchData?.query?.search ?? [];
  const bestTitle = hits[0]?.title || clean;

  const [summaryData, langLinkData] = await Promise.all([
    fetchJsonWithTimeout(
      `https://${primaryHost}/api/rest_v1/page/summary/${encodeURIComponent(bestTitle)}`,
      6000
    ) as Promise<{ extract?: string; title?: string } | null>,
    isAr
      ? (fetchJsonWithTimeout(
          `https://ar.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
            bestTitle
          )}&prop=langlinks&lllang=en&format=json&origin=*`,
          6000
        ) as Promise<{
          query?: { pages?: Record<string, { langlinks?: Array<{ "*": string }> }> };
        } | null>)
      : Promise.resolve(null),
  ]);

  let englishTitle = "";
  if (langLinkData?.query?.pages) {
    const pages = Object.values(langLinkData.query.pages);
    englishTitle = pages[0]?.langlinks?.[0]?.["*"] ?? "";
  }

  const sections: Array<{ heading: string; text: string }> = hits
    .slice(1, 4)
    .map((h) => ({
      heading: String(h.title || "").trim(),
      text: String(h.snippet || "").replace(/<[^>]+>/g, "").trim(),
    }))
    .filter((s) => s.heading && s.text);

  return {
    title: summaryData?.title || bestTitle,
    summary: summaryData?.extract ? String(summaryData.extract).trim() : "",
    sections,
    englishTitle: englishTitle || undefined,
  };
}

// ============================================================================
// Real Image Search Engine (Wikimedia Commons + Wikipedia Thumbnails, CORS-safe)
// ============================================================================

interface ImageCandidate {
  url: string;
  width: number;
  height: number;
  title: string;
  credit: string;
  score: number;
}

const BAD_IMAGE_TITLE_RE =
  /\b(logo|icon|flag|coat[_\s]of[_\s]arms|stub|disambig|wikimedia|commons-logo|edit-clear|question[_\s]book|ambox|padlock|symbol|arrow|signature|stamp|seal|emblem|banner|wordmark|map[_\s]blank|location[_\s]map)\b/i;

function scoreCandidateTitle(title: string, query: string): number {
  const lowTitle = title.toLowerCase();
  if (BAD_IMAGE_TITLE_RE.test(lowTitle)) return -100;
  const tokens = query
    .toLowerCase()
    .split(/[\s,._-]+/)
    .filter((t) => t.length >= 3);
  let score = 0;
  for (const tk of tokens) {
    if (lowTitle.includes(tk)) score += 3;
  }
  if (/diagram|anatomy|structure|model|cycle|system|photo|view/i.test(lowTitle)) {
    score += 2;
  }
  return score;
}

async function searchWikimediaCommonsImages(query: string): Promise<ImageCandidate[]> {
  const q = query.trim();
  if (!q) return [];
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=10` +
    `&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=1000` +
    `&format=json&origin=*`;

  const data = (await fetchJsonWithTimeout(url, 8000)) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            url?: string;
            thumburl?: string;
            mime?: string;
            width?: number;
            height?: number;
            thumbwidth?: number;
            thumbheight?: number;
            extmetadata?: {
              Artist?: { value?: string };
              ImageDescription?: { value?: string };
            };
          }>;
        }
      >;
    };
  } | null;

  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  const out: ImageCandidate[] = [];

  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info) continue;
    const mime = (info.mime || "").toLowerCase();
    // Only crisp raster images (JPEG/PNG/WEBP); skip SVG/GIF/PDF/TIFF/DJVU
    if (mime !== "image/jpeg" && mime !== "image/png" && mime !== "image/webp") {
      continue;
    }
    const w = info.thumbwidth || info.width || 0;
    const h = info.thumbheight || info.height || 0;
    if (w < 320 || h < 200) continue;
    const ratio = w / Math.max(1, h);
    if (ratio < 0.45 || ratio > 2.8) continue;

    const rawUrl = info.thumburl || info.url || "";
    if (!rawUrl || !rawUrl.startsWith("https://")) continue;

    const title = (p.title || "").replace(/^File:/i, "");
    const score = scoreCandidateTitle(title, q);
    if (score < -20) continue;

    const artistRaw = info.extmetadata?.Artist?.value || "";
    const creditClean = artistRaw.replace(/<[^>]+>/g, "").trim().slice(0, 48);

    out.push({
      url: rawUrl,
      width: w,
      height: h,
      title,
      credit: creditClean ? `Wikimedia Commons — ${creditClean}` : "Wikimedia Commons",
      score: score + (mime === "image/jpeg" ? 1 : 0) + (w >= 640 ? 1 : 0),
    });
  }

  return out.sort((a, b) => b.score - a.score);
}

async function searchWikipediaPageImages(
  host: "en.wikipedia.org" | "ar.wikipedia.org",
  query: string
): Promise<ImageCandidate[]> {
  const q = query.trim();
  if (!q) return [];
  const url =
    `https://${host}/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6` +
    `&prop=pageimages&piprop=thumbnail&pithumbsize=1000` +
    `&format=json&origin=*`;

  const data = (await fetchJsonWithTimeout(url, 7500)) as {
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          index?: number;
          thumbnail?: { source?: string; width?: number; height?: number };
        }
      >;
    };
  } | null;

  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  const out: ImageCandidate[] = [];

  for (const p of pages) {
    const thumb = p.thumbnail;
    if (!thumb?.source || !thumb.source.startsWith("https://")) continue;
    const w = thumb.width || 0;
    const h = thumb.height || 0;
    if (w < 280 || h < 180) continue;
    if (/\.svg(\?|$)/i.test(thumb.source)) continue;
    const ratio = w / Math.max(1, h);
    if (ratio < 0.45 || ratio > 2.8) continue;

    const title = p.title || "";
    const score = scoreCandidateTitle(title, q) + Math.max(0, 6 - (p.index || 6));
    if (score < -20) continue;

    out.push({
      url: thumb.source,
      width: w,
      height: h,
      title,
      credit: host === "ar.wikipedia.org" ? "Wikipedia (AR)" : "Wikipedia (EN)",
      score,
    });
  }

  return out.sort((a, b) => b.score - a.score);
}

async function fetchImageAsDataUrl(
  url: string,
  maxDim = 1000
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, mode: "cors" });
    clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) return null;

    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = (e) => reject(e);
        el.src = objectUrl;
      });
      const srcW = Math.max(1, img.naturalWidth || img.width);
      const srcH = Math.max(1, img.naturalHeight || img.height);
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const dstW = Math.max(1, Math.round(srcW * scale));
      const dstH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = dstW;
      canvas.height = dstH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, dstW, dstH);
      ctx.drawImage(img, 0, 0, dstW, dstH);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
      canvas.width = 0;
      canvas.height = 0;
      return { dataUrl, width: dstW, height: dstH };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function resolveSectionImage(
  keywords: string[],
  caption: string,
  usedUrls: Set<string>
): Promise<AiPdfResolvedImage | undefined> {
  const uniqueQueries = Array.from(
    new Set(keywords.map((k) => k.trim()).filter((k) => k.length >= 2))
  );

  for (const q of uniqueQueries) {
    const isArabicQuery = containsArabic(q);
    // Run Wikimedia Commons + appropriate Wikipedia search in parallel
    const [commons, wikiMain] = await Promise.all([
      isArabicQuery ? Promise.resolve([] as ImageCandidate[]) : searchWikimediaCommonsImages(q),
      searchWikipediaPageImages(isArabicQuery ? "ar.wikipedia.org" : "en.wikipedia.org", q),
    ]);

    const merged = [...wikiMain.slice(0, 3), ...commons].sort((a, b) => b.score - a.score);
    for (const cand of merged) {
      if (usedUrls.has(cand.url)) continue;
      const decoded = await fetchImageAsDataUrl(cand.url, 980);
      if (decoded) {
        usedUrls.add(cand.url);
        return {
          url: cand.url,
          dataUrl: decoded.dataUrl,
          caption: caption || cand.title,
          credit: cand.credit,
          naturalWidth: decoded.width,
          naturalHeight: decoded.height,
        };
      }
    }
  }
  return undefined;
}

// ============================================================================
// Main AI PDF Document Builder
// ============================================================================

function buildAiPdfSystemPrompt(
  isAr: boolean,
  includeImages: boolean,
  sectionRange: string
): string {
  const imageSchemaField = includeImages
    ? `,
      "imageKeywords": "precise 2-4 English keywords for a real photograph or educational diagram matching this exact section",
      "imageCaption": "short clear caption describing the image in the document language",
      "imageLayout": "side-right" | "side-left" | "wide"`
    : "";

  const imageRule = includeImages
    ? `\n- Because images are ENABLED, every section MUST include a super accurate English "imageKeywords" query (2-4 concrete visual nouns, no generic words like "concept" or "introduction") so a real matching photograph or diagram can be retrieved from Wikimedia Commons / Wikipedia.`
    : `\n- Images are DISABLED. Do NOT include any imageKeywords, imageCaption, or references to figures/pictures. Focus on rich text, bullet lists, callouts, and well-structured comparison/summary tables.`;

  if (isAr) {
    return `أنت مؤلف ومصمم كتب وتقارير أكاديمية احترافية باللغة العربية الفصحى لنظام Zorvia Notes PDF Generator.
المطلوب: توليد هيكل JSON صالح 100% فقط (بدون أي نص خارج الـ JSON وبدون markdown) لملف PDF احترافي متكامل ومفصل جداً.

القواعد الصارمة:
- اكتب محتوى علمياً ودقيقاً ومشروحاً بعمق (${sectionRange} أقسام رئيسية منظمة).
- يجب تضمين جدول منظم واحد أو جدولين على الأقل (headers + rows) للمقارنة أو تلخيص البيانات والمفاهيم الأساسية.
- يجب أن تكون جميع النصوص بالعربية الفصحى السليمة الواضحة بدون أخطاء إملائية.
- لا تستخدم رموز Markdown مثل ** أو ## داخل القيم النصية.${imageRule}

المخطط المطلوب للـ JSON بدقة:
{
  "title": "عنوان رئيسي جذاب وواضح",
  "subtitle": "عنوان فرعي يلخص قيمة الملف",
  "category": "تصنيف مثل: بحث علمي / ملخص درس / دليل تعليمي",
  "summary": "ملخص تنفيذي شامل في 3 إلى 4 جمل",
  "sections": [
    {
      "heading": "عنوان القسم",
      "paragraphs": ["فقرة غنية ومفصلة 1...", "فقرة إضافية 2..."],
      "bullets": ["نقطة مهمة 1", "نقطة مهمة 2", "نقطة مهمة 3"],
      "callout": "قاعدة ذهبية أو قانون أو ملاحظة هامة (اختياري)",
      "table": {
        "headers": ["العمود 1", "العمود 2", "العمود 3"],
        "rows": [["قيمة", "قيمة", "قيمة"], ["قيمة", "قيمة", "قيمة"]]
      }${imageSchemaField}
    }
  ],
  "keyTakeaways": ["خلاصة 1", "خلاصة 2", "خلاصة 3", "خلاصة 4"]
}`;
  }

  return `You are an expert academic author and publication designer for Zorvia Notes PDF Generator.
Output STRICTLY valid JSON only (no extra prose, no markdown fences) for a rich, publication-grade PDF report.

Rules:
- Produce deep, accurate, well-structured content (${sectionRange} main sections).
- Include at least 1-2 structured comparison or summary tables (headers + rows).
- Do NOT put markdown symbols like ** or ## inside string values.${imageRule}

Required JSON schema:
{
  "title": "Compelling clear title",
  "subtitle": "Informative subtitle",
  "category": "Research Report / Lesson Guide / Summary",
  "summary": "Executive summary in 3-4 clear sentences",
  "sections": [
    {
      "heading": "Section heading",
      "paragraphs": ["Detailed informative paragraph 1...", "Paragraph 2..."],
      "bullets": ["Key point 1", "Key point 2", "Key point 3"],
      "callout": "Key formula, rule, or highlight (optional)",
      "table": {
        "headers": ["Column 1", "Column 2", "Column 3"],
        "rows": [["Value", "Value", "Value"], ["Value", "Value", "Value"]]
      }${imageSchemaField}
    }
  ],
  "keyTakeaways": ["Takeaway 1", "Takeaway 2", "Takeaway 3", "Takeaway 4"]
}`;
}

function normalizeTable(raw: unknown): AiPdfTable | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as { headers?: unknown; rows?: unknown };
  if (!Array.isArray(obj.headers) || !Array.isArray(obj.rows)) return undefined;
  const headers = obj.headers.map((h) => String(h ?? "").trim()).filter(Boolean).slice(0, 5);
  if (headers.length < 2) return undefined;
  const rows = obj.rows
    .filter((r): r is unknown[] => Array.isArray(r) && r.length > 0)
    .slice(0, 10)
    .map((r) => headers.map((_, idx) => String(r[idx] ?? "—").trim() || "—"));
  if (rows.length === 0) return undefined;
  return { headers, rows };
}

function normalizeAiDocFromJson(
  parsed: Record<string, unknown>,
  opts: {
    topicFallback: string;
    isAr: boolean;
    includeImages: boolean;
    themeId: PdfThemeId;
    activeModels: string[];
  }
): AiPdfDocument | null {
  const rawSections = Array.isArray(parsed.sections) ? parsed.sections : [];
  if (rawSections.length === 0) return null;

  const sections: AiPdfSection[] = [];
  rawSections.slice(0, 8).forEach((s, idx) => {
    if (!s || typeof s !== "object") return;
    const obj = s as Record<string, unknown>;
    const heading = String(obj.heading ?? "").trim();
    const paragraphs = Array.isArray(obj.paragraphs)
      ? obj.paragraphs.map((p) => String(p ?? "").trim()).filter((p) => p.length > 4)
      : typeof obj.content === "string"
        ? [obj.content.trim()]
        : [];
    const bullets = Array.isArray(obj.bullets)
      ? obj.bullets.map((b) => String(b ?? "").trim()).filter(Boolean).slice(0, 8)
      : undefined;
    const callout =
      typeof obj.callout === "string" && obj.callout.trim().length > 4
        ? obj.callout.trim()
        : undefined;
    const table = normalizeTable(obj.table);

    if (!heading && paragraphs.length === 0) return;

    const layoutRaw = String(obj.imageLayout ?? "");
    const imageLayout: "side-right" | "side-left" | "wide" =
      layoutRaw === "wide"
        ? "wide"
        : layoutRaw === "side-left"
          ? "side-left"
          : layoutRaw === "side-right"
            ? "side-right"
            : idx === 0
              ? "wide"
              : idx % 2 === 1
                ? "side-left"
                : "side-right";

    sections.push({
      id: createCreatorId("sec"),
      heading: heading || (opts.isAr ? `المحور ${idx + 1}` : `Section ${idx + 1}`),
      paragraphs:
        paragraphs.length > 0
          ? paragraphs
          : bullets && bullets.length > 0
            ? []
            : [opts.topicFallback],
      bullets,
      callout,
      table,
      imageKeywords:
        opts.includeImages && typeof obj.imageKeywords === "string"
          ? obj.imageKeywords.trim()
          : undefined,
      imageCaption:
        opts.includeImages && typeof obj.imageCaption === "string"
          ? obj.imageCaption.trim()
          : undefined,
      imageLayout: opts.includeImages ? imageLayout : undefined,
    });
  });

  if (sections.length === 0) return null;

  const keyTakeaways = Array.isArray(parsed.keyTakeaways)
    ? parsed.keyTakeaways.map((k) => String(k ?? "").trim()).filter(Boolean).slice(0, 6)
    : [];

  return {
    title: String(parsed.title ?? "").trim() || opts.topicFallback.slice(0, 80),
    subtitle:
      String(parsed.subtitle ?? "").trim() ||
      (opts.isAr ? "ملف معرفي منظم ومعد بالذكاء الاصطناعي" : "Structured AI-generated document"),
    category:
      String(parsed.category ?? "").trim() ||
      (opts.isAr ? "تقرير وملخص ذكي" : "AI Smart Report"),
    summary: String(parsed.summary ?? "").trim(),
    keyTakeaways,
    dir: opts.isAr ? "rtl" : "ltr",
    includeImages: opts.includeImages,
    themeId: opts.themeId,
    sections,
    activeModels: opts.activeModels,
    createdAt: Date.now(),
  };
}

function buildFallbackDocFromWiki(
  topic: string,
  wiki: WikiResearchResult,
  opts: { isAr: boolean; includeImages: boolean; themeId: PdfThemeId }
): AiPdfDocument {
  const { isAr, includeImages, themeId } = opts;
  const sentences = (wiki.summary || "")
    .split(/(?<=[.!?؟])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 10);

  const sections: AiPdfSection[] = [];
  if (sentences.length > 0) {
    sections.push({
      id: createCreatorId("sec"),
      heading: isAr ? "مقدمة وتعريف شامل" : "Overview & Definition",
      paragraphs: [sentences.slice(0, 3).join(" ")],
      imageKeywords: includeImages ? wiki.englishTitle || topic : undefined,
      imageCaption: includeImages ? wiki.title : undefined,
      imageLayout: "wide",
    });
    if (sentences.length > 3) {
      sections.push({
        id: createCreatorId("sec"),
        heading: isAr ? "تفاصيل ومحاور رئيسية" : "Key Details & Insights",
        paragraphs: [sentences.slice(3, 7).join(" ")],
        bullets: sentences.slice(1, 5),
        imageKeywords: includeImages ? `${wiki.englishTitle || topic} diagram` : undefined,
        imageCaption: includeImages
          ? isAr
            ? `شكل توضيحي حول ${wiki.title}`
            : `Illustration of ${wiki.title}`
          : undefined,
        imageLayout: isAr ? "side-left" : "side-right",
      });
    }
  } else {
    sections.push({
      id: createCreatorId("sec"),
      heading: isAr ? `نظرة عامة حول ${topic}` : `Overview of ${topic}`,
      paragraphs: [
        isAr
          ? `تعذّر الوصول لحظياً إلى محرك الذكاء الاصطناعي السحابي. يمكنك المحاولة مرة أخرى بعد قليل أو تعديل نص الموضوع للحصول على تقرير مفصل كامل حول «${topic}».`
          : `The cloud AI engine could not be reached right now. Please retry shortly for a full detailed document on "${topic}".`,
      ],
      imageKeywords: includeImages ? topic : undefined,
      imageCaption: includeImages ? topic : undefined,
      imageLayout: "wide",
    });
  }

  if (wiki.sections.length > 0) {
    sections.push({
      id: createCreatorId("sec"),
      heading: isAr ? "مفاهيم وموضوعات مرتبطة" : "Related Concepts",
      paragraphs: [],
      table: {
        headers: isAr ? ["الموضوع المرتبط", "نبذة تعريفية"] : ["Related Topic", "Summary"],
        rows: wiki.sections.map((s) => [s.heading, s.text]),
      },
      imageKeywords: includeImages ? wiki.sections[0]?.heading : undefined,
      imageCaption: includeImages ? wiki.sections[0]?.heading : undefined,
      imageLayout: "side-right",
    });
  }

  return {
    title: wiki.title || topic,
    subtitle: isAr
      ? "ملخص موثق تم إعداده من البحث المعرفي الموسّع"
      : "Verified summary generated from expanded knowledge search",
    category: isAr ? "ملخص بحثي" : "Research Summary",
    summary: sentences.slice(0, 2).join(" ") || (isAr ? `ملخص حول ${topic}.` : `Summary on ${topic}.`),
    keyTakeaways: sentences.slice(0, 3),
    dir: isAr ? "rtl" : "ltr",
    includeImages,
    themeId,
    sections,
    sources: wiki.summary ? [isAr ? "ويكيبيديا العربية" : "Wikipedia"] : [],
    activeModels: ["Wiki-Knowledge Search"],
    createdAt: Date.now(),
  };
}

export async function generateAiPdfDocument(
  options: GenerateAiPdfOptions
): Promise<AiPdfDocument> {
  const topic = options.topic.trim();
  if (!topic) {
    throw new Error("يرجى كتابة موضوع الملف أو البحث أو الدرس المطلوب أولاً.");
  }
  const details = (options.details || "").trim();
  const audience = (options.audience || "").trim();
  const isAr = containsArabic(topic) || containsArabic(details) || !/[a-zA-Z]{5,}/.test(topic);
  const includeImages = resolveShouldIncludeImages(topic, details, options.includeImages);
  const sectionRange =
    options.pageTarget === "short"
      ? "3-4"
      : options.pageTarget === "long"
        ? "6-7"
        : "4-5";

  options.onProgress?.(
    10,
    isAr
      ? "جاري تحليل الموضوع وجمع المراجع العلمية..."
      : "Analyzing topic and gathering references..."
  );

  const wiki = await fetchWikiResearch(topic, isAr);

  const systemPrompt = buildAiPdfSystemPrompt(isAr, includeImages, sectionRange);
  const userPromptParts = [
    `${isAr ? "الموضوع" : "Topic"}: ${topic}`,
    details ? `${isAr ? "تفاصيل وتعليمات إضافية" : "Additional details"}: ${details}` : "",
    audience ? `${isAr ? "الجمهور / المرحلة" : "Audience / Level"}: ${audience}` : "",
    wiki.summary
      ? `${isAr ? "معلومات مرجعية موثقة" : "Reference context"}: ${wiki.summary.slice(0, 800)}`
      : "",
    wiki.englishTitle && includeImages
      ? `English topic equivalent for accurate image keywords: ${wiki.englishTitle}`
      : "",
  ].filter(Boolean);
  const userPrompt = userPromptParts.join("\n\n");

  options.onProgress?.(
    28,
    isAr
      ? "جاري كتابة وتنسيق المحتوى والجداول بالذكاء الاصطناعي..."
      : "Writing and structuring content with AI..."
  );

  let doc: AiPdfDocument | null = null;

  // 1. Primary Cloud AI: openai
  const raw1 = await queryPollinationsJson(userPrompt, systemPrompt, "openai");
  if (raw1) {
    const parsed = safeParseJsonObject(raw1);
    if (parsed) {
      doc = normalizeAiDocFromJson(parsed, {
        topicFallback: topic,
        isAr,
        includeImages,
        themeId: options.themeId,
        activeModels: wiki.summary
          ? ["Pollinations Cloud AI", "Wiki-Knowledge"]
          : ["Pollinations Cloud AI"],
      });
    }
  }

  // 2. Fallback Cloud AI: mistral
  if (!doc) {
    options.onProgress?.(
      42,
      isAr
        ? "جاري المحاولة عبر النموذج الاحتياطي لصياغة المستند..."
        : "Trying backup AI model..."
    );
    const raw2 = await queryPollinationsJson(userPrompt, systemPrompt, "mistral");
    if (raw2) {
      const parsed = safeParseJsonObject(raw2);
      if (parsed) {
        doc = normalizeAiDocFromJson(parsed, {
          topicFallback: topic,
          isAr,
          includeImages,
          themeId: options.themeId,
          activeModels: ["Pollinations Cloud AI (Mistral)"],
        });
      }
    }
  }

  // 3. Fallback plain text endpoint
  if (!doc) {
    const raw3 = await queryPollinationsPlain(userPrompt, systemPrompt);
    if (raw3) {
      const parsed = safeParseJsonObject(raw3);
      if (parsed) {
        doc = normalizeAiDocFromJson(parsed, {
          topicFallback: topic,
          isAr,
          includeImages,
          themeId: options.themeId,
          activeModels: ["Pollinations Cloud AI (Backup)"],
        });
      }
    }
  }

  // 4. Structured Wikipedia fallback so the user ALWAYS gets a real, high-quality PDF
  if (!doc) {
    doc = buildFallbackDocFromWiki(topic, wiki, {
      isAr,
      includeImages,
      themeId: options.themeId,
    });
  }

  // STRICT Image Handling: Fetch real images from Wikimedia/Wikipedia ONLY when includeImages === true!
  if (includeImages) {
    const usedUrls = new Set<string>();
    const imageCredits: string[] = [];
    // Attach up to 5 real unique images matched precisely to each section
    const maxImages = Math.min(doc.sections.length, 5);
    for (let i = 0; i < maxImages; i++) {
      const sec = doc.sections[i];
      const pct = 55 + Math.round(((i + 1) / Math.max(1, maxImages)) * 30);
      options.onProgress?.(
        pct,
        isAr
          ? `جاري البحث عن صورة توضيحية مطابقة للقسم ${i + 1} من ${maxImages}...`
          : `Searching real image for section ${i + 1} of ${maxImages}...`
      );
      const queryCandidates = [
        sec.imageKeywords || "",
        wiki.englishTitle && i === 0 ? wiki.englishTitle : "",
        wiki.englishTitle ? `${wiki.englishTitle} ${sec.heading}` : "",
        sec.heading,
        topic,
      ].filter(Boolean);

      const resolved = await resolveSectionImage(
        queryCandidates,
        sec.imageCaption || sec.heading,
        usedUrls
      );
      if (resolved) {
        sec.image = resolved;
        if (resolved.credit && !imageCredits.includes(resolved.credit)) {
          imageCredits.push(resolved.credit);
        }
      }
    }

    const baseSources = doc.sources ? [...doc.sources] : [];
    if (imageCredits.length > 0) {
      baseSources.push(
        isAr
          ? `مصادر الصور: Wikimedia Commons / Wikipedia`
          : `Images: Wikimedia Commons / Wikipedia`
      );
    }
    doc.sources = baseSources;
  } else {
    // Double guarantee: strip any stray image fields if includeImages is false
    doc.includeImages = false;
    doc.sections.forEach((sec) => {
      delete sec.image;
      delete sec.imageKeywords;
      delete sec.imageCaption;
      delete sec.imageLayout;
    });
  }

  options.onProgress?.(
    90,
    isAr ? "تم تجهيز المحتوى — جاري بناء صفحات PDF..." : "Content ready — building PDF pages..."
  );

  return doc;
}

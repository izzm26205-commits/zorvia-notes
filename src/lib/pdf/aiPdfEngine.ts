import {
  containsArabic,
  createCreatorId,
  type AiPdfDocument,
  type AiPdfResolvedImage,
  type AiPdfSection,
  type AiPdfTable,
  type PdfThemeId,
} from "@/lib/pdf/pdfCreatorTypes";
import { fetchJsonResilient, fetchWithResilience } from "@/lib/net/resilientFetch";
import { createManagedObjectUrl, revokeManagedObjectUrl } from "@/lib/perf/memoryManager";
import { cleanLatexToReadableMath } from "@/lib/ai/responseSanitizer";

export interface GenerateAiPdfOptions {
  topic: string;
  details?: string;
  audience?: string;
  pageTarget?: "short" | "medium" | "long";
  targetPages?: number;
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
  return fetchJsonResilient(url, {}, { timeoutMs, retries: 1, retryDelayMs: 280 });
}

async function queryPollinationsJson(
  prompt: string,
  systemPrompt: string,
  model: string
): Promise<string> {
  try {
    const res = await fetchWithResilience(
      "https://text.pollinations.ai/openai",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          temperature: 0.45,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: prompt },
          ],
        }),
      },
      {
        timeoutMs: 36000,
        retries: 1,
        retryDelayMs: 500,
        retryStatuses: [408, 425, 500, 502, 503, 504],
      }
    );
    if (!res.ok) return "";
    const data = await res.json();
    const txt = data?.choices?.[0]?.message?.content;
    return typeof txt === "string" ? txt.trim() : "";
  } catch {
    return "";
  }
}

async function queryPollinationsPlain(
  prompt: string,
  systemPrompt: string
): Promise<string> {
  try {
    const res = await fetchWithResilience(
      "https://text.pollinations.ai/",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: prompt },
          ],
        }),
      },
      {
        timeoutMs: 28000,
        retries: 1,
        retryDelayMs: 500,
        retryStatuses: [408, 425, 500, 502, 503, 504],
      }
    );
    if (!res.ok) return "";
    const txt = (await res.text()).trim();
    if (txt.startsWith("<!DOCTYPE") || txt.startsWith("<html")) return "";
    return txt;
  } catch {
    return "";
  }
}

interface WikiResearchResult {
  title: string;
  summary: string;
  sections: Array<{ heading: string; text: string }>;
  englishTitle?: string;
}

function normalizeForRelevance(text: string): string[] {
  const stopWords = new Set([
    "في", "من", "عن", "على", "إلى", "الى", "مع", "هذا", "هذه", "ذلك", "تلك", "التي", "الذي",
    "بين", "حول", "بحث", "ملخص", "شرح", "درس", "تقرير", "مقدمة", "كامل", "شامل", "ملف",
    "أن", "إن", "كان", "كما", "او", "أو", "the", "and", "for", "with", "about", "of", "in",
    "on", "to", "a", "an", "pdf", "report", "summary", "guide", "lesson",
  ]);
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "") // Arabic diacritics
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^ال/, ""))
    .filter((w) => w.length >= 2 && !stopWords.has(w));
}

function isWikiHitRelevant(topic: string, hitTitle: string, hitSummary: string): boolean {
  const topicTokens = normalizeForRelevance(topic);
  if (topicTokens.length === 0) return false;
  const hay = normalizeForRelevance(`${hitTitle} ${hitSummary}`).join(" ");
  let matched = 0;
  for (const tk of topicTokens) {
    if (hay.includes(tk)) matched += 1;
  }
  const minRequired = topicTokens.length <= 2 ? 1 : Math.min(2, topicTokens.length);
  return matched >= minRequired;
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
    )}&srlimit=5&utf8=1&format=json&origin=*`,
    7000
  )) as { query?: { search?: Array<{ title?: string; snippet?: string }> } } | null;

  const hits = searchData?.query?.search ?? [];
  const relevantHits = hits.filter((h) =>
    isWikiHitRelevant(
      clean,
      String(h.title || ""),
      String(h.snippet || "").replace(/<[^>]+>/g, "")
    )
  );
  if (relevantHits.length === 0) {
    return { title: topic, summary: "", sections: [] };
  }

  const bestTitle = relevantHits[0]?.title || clean;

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

  const rawSummary = summaryData?.extract ? String(summaryData.extract).trim() : "";
  const resolvedTitle = summaryData?.title || bestTitle;
  if (!isWikiHitRelevant(clean, resolvedTitle, rawSummary)) {
    return { title: topic, summary: "", sections: [] };
  }

  let englishTitle = "";
  if (langLinkData?.query?.pages) {
    const pages = Object.values(langLinkData.query.pages);
    englishTitle = pages[0]?.langlinks?.[0]?.["*"] ?? "";
  }

  const sections: Array<{ heading: string; text: string }> = relevantHits
    .slice(1, 5)
    .map((h) => ({
      heading: String(h.title || "").trim(),
      text: String(h.snippet || "").replace(/<[^>]+>/g, "").trim(),
    }))
    .filter((s) => s.heading && s.text);

  return {
    title: resolvedTitle,
    summary: rawSummary,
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
  try {
    const res = await fetchWithResilience(
      url,
      { mode: "cors" },
      { timeoutMs: 9000, retries: 1, retryDelayMs: 300 }
    );
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) return null;

    const objectUrl = createManagedObjectUrl(blob, "ai-pdf-images");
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
      revokeManagedObjectUrl(objectUrl);
    }
  } catch {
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

function cleanPdfText(raw: unknown): string {
  const str = String(raw ?? "").trim();
  if (!str) return "";
  return cleanLatexToReadableMath(str)
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function buildAiPdfSystemPrompt(
  isAr: boolean,
  includeImages: boolean,
  sectionCountLabel: string,
  targetPages: number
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
    return `أنت مؤلف ومصمم كتب وتقارير علمية وأكاديمية احترافية باللغة العربية الفصحى لنظام Zorvia PDF Studio.
المطلوب: توليد هيكل JSON صالح 100% فقط (بدون أي نص خارج الـ JSON وبدون markdown) لملف PDF احترافي متكامل ومفصل يملأ ${targetPages} صفحة A4 كاملة ومنسقة.

القواعد الصارمة جداً:
- التزم بنسبة 100% بالموضوع الذي كتبه المستخدم فقط! يُمنع منعاً باتاً اختلاق قصص خيالية أو شخصيات غير مطلوبة أو أمثلة محفوظة أو أي محتوى خارج موضوع المستخدم.
- اكتب محتوى علمياً أصيلاً ودقيقاً ومشروحاً بعمق (${sectionCountLabel} أقسام رئيسية غنية ومفصلة).
- اجعل كل قسم يحتوي على فقرتين أو ثلاث فقرات غنية (3-5 جمل لكل فقرة) مع نقاط أساسية واضحة (4-5 نقاط) وصندوق قاعدة/ملاحظة هامة.
- يجب تضمين جدول منظم (headers + rows) في قسمين على الأقل للمقارنة أو تلخيص البيانات والمفاهيم الأساسية.
- عند كتابة المعادلات العلمية أو الكيميائية أو الرياضية، اكتبها بصيغة الكتب الدراسية النظيفة بأرقام علوية وسفلية حقيقية (مثل: H₂O، Fe²⁺، CO₂، E = mc²، (aq)، (g)) ويُمنع تماماً استخدام كود LaTeX خام مثل \\text أو ext أو الأقواس { } أو علامة ^ أو أي حروف صينية أو أجنبية غريبة.
- لا تستخدم رموز Markdown مثل ** أو ## داخل القيم النصية.${imageRule}

المخطط المطلوب للـ JSON بدقة:
{
  "title": "عنوان رئيسي دقيق يطابق موضوع المستخدم تماماً",
  "subtitle": "عنوان فرعي يلخص محاور وقيمة الملف",
  "category": "تصنيف مثل: بحث علمي / ملخص درس / دليل تعليمي",
  "summary": "ملخص تنفيذي شامل في 4 جمل واضحة حول الموضوع",
  "sections": [
    {
      "heading": "عنوان القسم",
      "paragraphs": ["فقرة علمية غنية ومفصلة 1...", "فقرة علمية تفصيلية 2..."],
      "bullets": ["نقطة مهمة 1", "نقطة مهمة 2", "نقطة مهمة 3", "نقطة مهمة 4"],
      "callout": "قاعدة ذهبية أو قانون أو معادلة أو ملاحظة هامة (اختياري)",
      "table": {
        "headers": ["العمود 1", "العمود 2", "العمود 3"],
        "rows": [["قيمة", "قيمة", "قيمة"], ["قيمة", "قيمة", "قيمة"]]
      }${imageSchemaField}
    }
  ],
  "keyTakeaways": ["خلاصة 1", "خلاصة 2", "خلاصة 3", "خلاصة 4", "خلاصة 5"]
}`;
  }

  return `You are an expert academic author and publication designer for Zorvia PDF Studio.
Output STRICTLY valid JSON only (no extra prose, no markdown fences) for a rich, publication-grade PDF report designed to fill ${targetPages} full, well-formatted A4 pages.

Strict Rules:
- Stay 100% strictly on the EXACT topic written by the user! NEVER invent fictional stories, unrelated characters, canned examples, or off-topic content.
- Produce deep, original, scientifically accurate, well-structured content (${sectionCountLabel} rich main sections).
- Give each section 2-3 detailed paragraphs (3-5 sentences each), 4-5 clear bullet points, and an insightful callout/formula/rule when relevant.
- Include at least 2 structured comparison or summary tables (headers + rows).
- Write scientific, chemical, and mathematical formulas using clean textbook Unicode notation (e.g. H₂O, Fe²⁺, E = mc², (aq), (g)). NEVER emit raw LaTeX like \\text, ext, { }, ^, or CJK/Chinese characters.
- Do NOT put markdown symbols like ** or ## inside string values.${imageRule}

Required JSON schema:
{
  "title": "Exact clear title matching the user's topic",
  "subtitle": "Informative subtitle",
  "category": "Research Report / Lesson Guide / Summary",
  "summary": "Executive summary in 4 clear sentences",
  "sections": [
    {
      "heading": "Section heading",
      "paragraphs": ["Detailed informative paragraph 1...", "Paragraph 2..."],
      "bullets": ["Key point 1", "Key point 2", "Key point 3", "Key point 4"],
      "callout": "Key formula, rule, or highlight (optional)",
      "table": {
        "headers": ["Column 1", "Column 2", "Column 3"],
        "rows": [["Value", "Value", "Value"], ["Value", "Value", "Value"]]
      }${imageSchemaField}
    }
  ],
  "keyTakeaways": ["Takeaway 1", "Takeaway 2", "Takeaway 3", "Takeaway 4", "Takeaway 5"]
}`;
}

function buildExpansionSystemPrompt(
  isAr: boolean,
  includeImages: boolean,
  count: number
): string {
  const imageSchemaField = includeImages
    ? `,
      "imageKeywords": "precise 2-4 English keywords for a real photograph or diagram matching this exact section",
      "imageCaption": "short clear caption in the document language",
      "imageLayout": "side-right" | "side-left" | "wide"`
    : "";

  if (isAr) {
    return `أنت مؤلف أكاديمي خبير. المطلوب توليد JSON صالح 100% فقط يحتوي على مصفوفة "sections" تضم ${count} أقسام علمية جديدة ومعمقة وغير مكررة تكمل البحث حول نفس موضوع المستخدم حصرياً.
القواعد:
- التزم 100% بموضوع المستخدم نفسه فقط دون أي محتوى خارجي أو قصص خيالية.
- لا تكرر العناوين السابقة.
- اجعل كل قسم غنياً بفقرتين مفصلتين و4 نقاط رئيسية وملاحظة/قانون وجدول مقارنة عند الحاجة.
- اكتب المعادلات برموز الكتب الدراسية النظيفة (H₂O، Fe²⁺، (aq)) بدون \\text أو { } أو ^ أو حروف صينية.
المخطط:
{
  "sections": [
    {
      "heading": "عنوان جديد",
      "paragraphs": ["فقرة مفصلة 1...", "فقرة مفصلة 2..."],
      "bullets": ["نقطة 1", "نقطة 2", "نقطة 3", "نقطة 4"],
      "callout": "قاعدة أو مثال تطبيقي",
      "table": { "headers": ["العنصر", "الشرح"], "rows": [["...", "..."]] }${imageSchemaField}
    }
  ]
}`;
  }

  return `You are an expert academic author. Output STRICTLY valid JSON only containing a "sections" array with ${count} NEW, deep, non-repetitive sections continuing the exact same user topic.
Rules:
- Stay 100% strictly on the user's exact topic. Never repeat previous section headings.
- Make each section rich with 2 detailed paragraphs, 4 bullets, a callout, and a table where helpful.
- Use clean textbook Unicode formulas (H₂O, Fe²⁺, (aq)). NEVER emit raw LaTeX (\\text, { }, ^) or CJK characters.
Schema:
{
  "sections": [
    {
      "heading": "New heading",
      "paragraphs": ["Detailed paragraph 1...", "Detailed paragraph 2..."],
      "bullets": ["Point 1", "Point 2", "Point 3", "Point 4"],
      "callout": "Rule or worked example",
      "table": { "headers": ["Aspect", "Details"], "rows": [["...", "..."]] }${imageSchemaField}
    }
  ]
}`;
}

function normalizeTable(raw: unknown): AiPdfTable | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as { headers?: unknown; rows?: unknown };
  if (!Array.isArray(obj.headers) || !Array.isArray(obj.rows)) return undefined;
  const headers = obj.headers.map((h) => cleanPdfText(h)).filter(Boolean).slice(0, 5);
  if (headers.length < 2) return undefined;
  const rows = obj.rows
    .filter((r): r is unknown[] => Array.isArray(r) && r.length > 0)
    .slice(0, 12)
    .map((r) => headers.map((_, idx) => cleanPdfText(r[idx] ?? "—") || "—"));
  if (rows.length === 0) return undefined;
  return { headers, rows };
}

function normalizeSingleSection(
  s: unknown,
  idx: number,
  opts: { topicFallback: string; isAr: boolean; includeImages: boolean }
): AiPdfSection | null {
  if (!s || typeof s !== "object") return null;
  const obj = s as Record<string, unknown>;
  const heading = cleanPdfText(obj.heading ?? "");
  const paragraphs = Array.isArray(obj.paragraphs)
    ? obj.paragraphs.map((p) => cleanPdfText(p)).filter((p) => p.length > 4)
    : typeof obj.content === "string"
      ? [cleanPdfText(obj.content)].filter((p) => p.length > 4)
      : [];
  const bullets = Array.isArray(obj.bullets)
    ? obj.bullets.map((b) => cleanPdfText(b)).filter(Boolean).slice(0, 8)
    : undefined;
  const callout =
    typeof obj.callout === "string" && cleanPdfText(obj.callout).length > 4
      ? cleanPdfText(obj.callout)
      : undefined;
  const table = normalizeTable(obj.table);

  if (!heading && paragraphs.length === 0) return null;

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

  return {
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
        ? cleanPdfText(obj.imageCaption)
        : undefined,
    imageLayout: opts.includeImages ? imageLayout : undefined,
  };
}

function normalizeAiDocFromJson(
  parsed: Record<string, unknown>,
  opts: {
    topicFallback: string;
    isAr: boolean;
    includeImages: boolean;
    targetPages: number;
    themeId: PdfThemeId;
    activeModels: string[];
  }
): AiPdfDocument | null {
  const rawSections = Array.isArray(parsed.sections) ? parsed.sections : [];
  if (rawSections.length === 0) return null;

  const maxSections = Math.max(opts.targetPages + 6, 24);
  const sections: AiPdfSection[] = [];
  rawSections.slice(0, maxSections).forEach((s, idx) => {
    const normalized = normalizeSingleSection(s, idx, opts);
    if (normalized) sections.push(normalized);
  });

  if (sections.length === 0) return null;

  const keyTakeaways = Array.isArray(parsed.keyTakeaways)
    ? parsed.keyTakeaways.map((k) => cleanPdfText(k)).filter(Boolean).slice(0, 8)
    : [];

  return {
    title: cleanPdfText(parsed.title ?? "") || opts.topicFallback.slice(0, 90),
    subtitle:
      cleanPdfText(parsed.subtitle ?? "") ||
      (opts.isAr ? "ملف معرفي منظم ومعد بالذكاء الاصطناعي" : "Structured AI-generated document"),
    category:
      cleanPdfText(parsed.category ?? "") ||
      (opts.isAr ? "تقرير وملخص ذكي" : "AI Smart Report"),
    summary: cleanPdfText(parsed.summary ?? ""),
    keyTakeaways,
    dir: opts.isAr ? "rtl" : "ltr",
    includeImages: opts.includeImages,
    targetPages: opts.targetPages,
    themeId: opts.themeId,
    sections,
    activeModels: opts.activeModels,
    createdAt: Date.now(),
  };
}

function buildFallbackDocFromWiki(
  topic: string,
  wiki: WikiResearchResult,
  opts: { isAr: boolean; includeImages: boolean; targetPages: number; themeId: PdfThemeId }
): AiPdfDocument {
  const { isAr, includeImages, targetPages, themeId } = opts;
  const sentences = (wiki.summary || "")
    .split(/(?<=[.!?؟])\s+/)
    .map((s) => cleanPdfText(s))
    .filter((s) => s.length > 10);

  const sections: AiPdfSection[] = [];
  if (sentences.length > 0) {
    sections.push({
      id: createCreatorId("sec"),
      heading: isAr ? `مقدمة وتعريف حول ${topic}` : `Overview of ${topic}`,
      paragraphs: [sentences.slice(0, 3).join(" ")],
      imageKeywords: includeImages ? wiki.englishTitle || topic : undefined,
      imageCaption: includeImages ? wiki.title : undefined,
      imageLayout: "wide",
    });
    if (sentences.length > 3) {
      sections.push({
        id: createCreatorId("sec"),
        heading: isAr ? `تفاصيل ومحاور رئيسية في ${topic}` : `Key Details of ${topic}`,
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
          ? `تعذّر الوصول لحظياً إلى محرك الذكاء الاصطناعي السحابي. يمكنك إعادة المحاولة بعد قليل للحصول على تقرير علمي مفصل من ${targetPages} صفحات حول «${topic}».`
          : `The cloud AI engine could not be reached right now. Please retry shortly for a full ${targetPages}-page detailed document on "${topic}".`,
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
        rows: wiki.sections.map((s) => [cleanPdfText(s.heading), cleanPdfText(s.text)]),
      },
      imageKeywords: includeImages ? wiki.sections[0]?.heading : undefined,
      imageCaption: includeImages ? wiki.sections[0]?.heading : undefined,
      imageLayout: "side-right",
    });
  }

  return {
    title: cleanPdfText(wiki.title) || topic,
    subtitle: isAr
      ? `ملخص موثق حول «${topic}»`
      : `Verified summary on "${topic}"`,
    category: isAr ? "ملخص بحثي" : "Research Summary",
    summary: sentences.slice(0, 2).join(" ") || (isAr ? `ملخص حول ${topic}.` : `Summary on ${topic}.`),
    keyTakeaways: sentences.slice(0, 4),
    dir: isAr ? "rtl" : "ltr",
    includeImages,
    targetPages,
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

  // Clamp requested page count to [1..20]
  const rawTargetPages =
    typeof options.targetPages === "number" && Number.isFinite(options.targetPages)
      ? Math.round(options.targetPages)
      : options.pageTarget === "short"
        ? 2
        : options.pageTarget === "long"
          ? 8
          : 4;
  const targetPages = Math.max(1, Math.min(20, rawTargetPages));

  // Aim for rich section count matching the requested number of pages
  const desiredSections = targetPages === 1 ? 2 : Math.max(targetPages, 2);
  const initialBatchCount = Math.min(desiredSections, 5);
  const sectionCountLabel =
    desiredSections <= 5 ? String(desiredSections) : String(initialBatchCount);

  options.onProgress?.(
    8,
    isAr
      ? `جاري تحليل الموضوع «${topic.slice(0, 32)}» وإعداد خطة ${targetPages} صفحة...`
      : `Analyzing topic and planning ${targetPages} pages...`
  );

  const wiki = await fetchWikiResearch(topic, isAr);

  const systemPrompt = buildAiPdfSystemPrompt(
    isAr,
    includeImages,
    sectionCountLabel,
    targetPages
  );
  const userPromptParts = [
    `${isAr ? "الموضوع المطلوب حصرياً" : "EXACT Required Topic"}: ${topic}`,
    `${isAr ? "عدد صفحات الـ PDF المطلوب" : "Target PDF page count"}: ${targetPages}`,
    details ? `${isAr ? "تفاصيل وتعليمات إضافية" : "Additional details"}: ${details}` : "",
    audience ? `${isAr ? "الجمهور / المرحلة" : "Audience / Level"}: ${audience}` : "",
    wiki.summary
      ? `${isAr ? "معلومات مرجعية موثقة عن نفس الموضوع" : "Verified reference context on this exact topic"}: ${wiki.summary.slice(0, 900)}`
      : "",
    wiki.englishTitle && includeImages
      ? `English topic equivalent for accurate image keywords: ${wiki.englishTitle}`
      : "",
  ].filter(Boolean);
  const userPrompt = userPromptParts.join("\n\n");

  options.onProgress?.(
    22,
    isAr
      ? "جاري كتابة وتنسيق المحتوى العلمي والجداول بالذكاء الاصطناعي..."
      : "Writing and structuring scientific content with AI..."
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
        targetPages,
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
      34,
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
          targetPages,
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
          targetPages,
          themeId: options.themeId,
          activeModels: ["Pollinations Cloud AI (Backup)"],
        });
      }
    }
  }

  // 4. Verified Wikipedia fallback (never unrelated content)
  if (!doc) {
    doc = buildFallbackDocFromWiki(topic, wiki, {
      isAr,
      includeImages,
      targetPages,
      themeId: options.themeId,
    });
  }

  // 5. Multi-batch expansion when user asked for more pages/sections (e.g. 6, 8, 10, 12+)
  const maxBatches = 4;
  let batchIdx = 0;
  while (
    doc.sections.length < desiredSections &&
    batchIdx < maxBatches &&
    doc.activeModels[0] !== "Wiki-Knowledge Search"
  ) {
    const needed = Math.min(4, desiredSections - doc.sections.length);
    const progressPct = 40 + Math.round((doc.sections.length / Math.max(1, desiredSections)) * 20);
    options.onProgress?.(
      progressPct,
      isAr
        ? `جاري توليد محاور إضافية لتغطية ${targetPages} صفحة (${doc.sections.length}/${desiredSections})...`
        : `Generating extra sections to fill ${targetPages} pages (${doc.sections.length}/${desiredSections})...`
    );

    const existingHeadings = doc.sections.map((s, i) => `${i + 1}. ${s.heading}`).join("\n");
    const expandSys = buildExpansionSystemPrompt(isAr, includeImages, needed);
    const expandUser = [
      `${isAr ? "الموضوع المطلوب حصرياً" : "EXACT Topic"}: ${topic}`,
      details ? `${isAr ? "تفاصيل إضافية" : "Extra details"}: ${details}` : "",
      `${isAr ? "الأقسام الموجودة بالفعل (لا تكررها)" : "Existing sections (do NOT repeat)"}:\n${existingHeadings}`,
      isAr
        ? `أضف ${needed} أقسام جديدة ومعمقة تكمل التقرير وتغطي جوانب علمية وتطبيقية إضافية.`
        : `Add ${needed} NEW in-depth sections covering additional scientific and practical aspects.`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const rawExp =
      (await queryPollinationsJson(expandUser, expandSys, "openai")) ||
      (await queryPollinationsJson(expandUser, expandSys, "mistral"));
    const parsedExp = rawExp ? safeParseJsonObject(rawExp) : null;
    const rawArr = parsedExp && Array.isArray(parsedExp.sections) ? parsedExp.sections : [];
    if (rawArr.length === 0) break;

    let added = 0;
    rawArr.forEach((s) => {
      const normalized = normalizeSingleSection(s, doc!.sections.length + added, {
        topicFallback: topic,
        isAr,
        includeImages,
      });
      if (normalized) {
        doc!.sections.push(normalized);
        added += 1;
      }
    });
    if (added === 0) break;
    batchIdx += 1;
  }

  // STRICT Image Handling: Fetch real images from Wikimedia/Wikipedia ONLY when includeImages === true!
  if (includeImages) {
    const usedUrls = new Set<string>();
    const imageCredits: string[] = [];
    // Scale image cap with requested page count (up to 12 unique real images)
    const maxImages = Math.min(doc.sections.length, Math.max(targetPages, 8), 12);
    for (let i = 0; i < maxImages; i++) {
      const sec = doc.sections[i];
      const pct = 62 + Math.round(((i + 1) / Math.max(1, maxImages)) * 22);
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
    86,
    isAr
      ? `تم تجهيز المحتوى — جاري بناء وتنسيق ${targetPages} صفحات PDF...`
      : `Content ready — building ${targetPages} PDF pages...`
  );

  return doc;
}

import { fetchJsonResilient } from "@/lib/net/resilientFetch";

export type QuestionVisualKind =
  | "none"
  | "photo"
  | "diagram"
  | "chart"
  | "map"
  | "anatomy"
  | "circuit"
  | "geometry"
  | "wave"
  | "atom"
  | "cycle"
  | "flow";

export interface QuestionDiagramSpec {
  kind: Exclude<QuestionVisualKind, "none" | "photo" | "map">;
  title: string;
  labels?: string[];
  values?: number[];
  equation?: string;
  highlight?: string;
}

export interface QuestionVisualAsset {
  kind: Exclude<QuestionVisualKind, "none">;
  source: "wikimedia" | "wikipedia" | "svg";
  /** Remote HTTPS URL for fetched high-res educational image */
  imageUrl?: string;
  /** Safe self-contained SVG markup when rendering a generated diagram */
  svgMarkup?: string;
  caption: string;
  credit: string;
  alt: string;
}

export interface VisualCandidate {
  url: string;
  width: number;
  height: number;
  title: string;
  credit: string;
  source: "wikimedia" | "wikipedia";
  score: number;
}

const BAD_IMAGE_TITLE_RE =
  /\b(logo|icon|flag|coat[_\s]of[_\s]arms|stub|disambig|wikimedia|commons-logo|edit-clear|question[_\s]book|ambox|padlock|symbol|signature|stamp|seal|emblem|banner|wordmark|blank[_\s]map|portrait|avatar|badge)\b/i;

function escapeXml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function truncateLabel(raw: string, maxLen = 28): string {
  const cleaned = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trim()}…`;
}

function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

/**
 * Detects whether a question or topic genuinely benefits from a diagram, map,
 * scientific illustration, or engineering figure.
 */
export function detectVisualNeedFromText(
  questionText: string,
  topic: string
): { needsVisual: boolean; kind: QuestionVisualKind; queryHint: string } {
  const q = `${questionText} ${topic}`.toLowerCase();

  // Circuit / Electricity / Ohm's law
  if (
    /(مقاوم|دائرة\s+كهرب|دوائر\s+كهرب|دائره\s+مغلق|قانون\s+[أا]وم|توصيل.{0,20}(?:توالي|توازي)|تيار\s+كهرب|فرق\s+الجهد|مكثف|ملف\s+حث|ترانزستور|\b(?:circuit|resistor|ohm'?s\s+law|voltage|kirchhoff|series|parallel|capacitor|inductor|transistor|diode|electric\s+current)\b)/i.test(
      q
    )
  ) {
    return { needsVisual: true, kind: "circuit", queryHint: "electric circuit diagram resistor" };
  }

  // Geometry / Trigonometry / Coordinate plane
  if (
    /(مثلث|فيثاغور|وتر\s+المثلث|قائم\s+الزاوي|محيط\s+(?:الدائر|المثلث|المربع|المستطيل|المضلع)|مساحة\s+الدائر|نصف\s+قطر|مماس|دائرة\s+(?:الوحده|الهندسي)?|مضلع|زاوية|متوازي\s+الأضلاع|منحنى\s+(?:الدالة|بياني)|دالة\s+(?:تربيعية|خطية|جيبية)|[إا]حداثي|محور\s+السينات|محور\s+الصادات|\b(?:triangle|pythagor\w*|hypotenuse|circle|radius|tangent|polygon|angle|parabola|coordinate|geometry|sin|cos|tan)\b)/i.test(
      q
    )
  ) {
    return { needsVisual: true, kind: "geometry", queryHint: "geometry diagram labeled" };
  }

  // Waves / Optics / Sound / Spectrum
  if (
    /(موجة|موجات|طول\s+موجي|تردد\s+الموجة|سعة\s+الموجة|تداخل\s+الموجات|حيود|انكسار\s+الضوء|انعكاس\s+الضوء|عدسة|مرآة|منشور|طيف\s+(?:كهرومغناطيسي|مرئي)|\b(?:wave|wavelength|frequency|amplitude|interference|diffraction|refraction|lens|prism|optics|spectrum|oscillation)\b)/i.test(
      q
    )
  ) {
    return { needsVisual: true, kind: "wave", queryHint: "wave diagram wavelength amplitude" };
  }

  // Atom / Chemistry structure / Bonds
  if (
    /(ذرة|ذري|مدار\s+[إا]لكترون|[إا]لكترون|بروتون|نيوترون|نواة\s+الذرة|مستوى\s+طاقة|رابطة\s+تساهمي|رابطة\s+[أا]يوني|جدول\s+دوري|تركيب\s+لويس|جزيء|\b(?:atom|atomic|electron|proton|neutron|orbital|covalent|ionic|periodic\s+table|molecule|bohr)\b)/i.test(
      q
    )
  ) {
    return { needsVisual: true, kind: "atom", queryHint: "atomic structure diagram" };
  }

  // Anatomy / Biology / Medical organs & cells
  if (
    /((?:^|[\s،.؟!()])(?:ال)?(?:قلب|رئة|كلية|كبد|دماغ|مخ|عين|أذن|عظم|عضلة|خلية)(?=$|[\s،.؟!()])|هيكل\s+عظمي|ميتوكوندريا|بلاستيد|نواة\s+الخلي|حمض\s+نووي|انقسام\s+(?:ميتوزي|ميوزي|خلوي)|جهاز\s+هضمي|جهاز\s+تنفسي|جهاز\s+عصبي|دورة\s+دموية|شريان|وريد|تشريح|\b(?:dna|rna|heart|lung|kidney|liver|brain|skeleton|muscle|cell|mitochondria|chloroplast|mitosis|meiosis|anatomy|neuron|artery|vein|organ)\b)/i.test(
      q
    )
  ) {
    return { needsVisual: true, kind: "anatomy", queryHint: extractEnglishVisualHint(topic, "human anatomy diagram") };
  }

  // Maps / Geography / History regions
  if (
    /(خريطة|قارة|نهر\s+النيل|البحر\s+المتوسط|البحر\s+الأحمر|المحيط|خط\s+الاستواء|مضيق|هضبة|جبل|تضاريس|[إا]قليم\s+(?:مناخي|جغرافي)|موقع\s+جغرافي|\b(?:map|continent|nile|river|ocean|equator|strait|mountain|geography|terrain)\b)/i.test(
      q
    )
  ) {
    return { needsVisual: true, kind: "map", queryHint: extractEnglishVisualHint(topic, "geography map") };
  }

  // Biological / Chemical / Project cycles
  if (
    /(البناء\s+الضوئي|دورة\s+كريبس|دورة\s+الماء|دورة\s+الكربون|دورة\s+النيتروجين|دورة\s+حياة|دورة\s+خلوي|\b(?:photosynthesis|krebs|water\s+cycle|carbon\s+cycle|nitrogen\s+cycle|lifecycle|feedback\s+loop)\b)/i.test(
      q
    )
  ) {
    return { needsVisual: true, kind: "cycle", queryHint: "process cycle diagram" };
  }

  // Charts / Statistics / Economics / Finance curves
  if (
    /(رسم\s+بياني|منحنى|مخطط\s+بياني|إحصاء|توزيع\s+تكراري|انحراف\s+معياري|عرض\s+وطلب|موازنة|ميزانية|إيرادات|تكاليف|\b(?:chart|histogram|distribution|supply\s+and\s+demand|revenue|variance|budget|graph)\b)/i.test(
      q
    )
  ) {
    return { needsVisual: true, kind: "chart", queryHint: "chart diagram data" };
  }

  // Architecture / Workflow / Algorithm / Engineering flow
  if (
    /(مخطط\s+تدفق|خوارزمية|شجرة\s+ثنائية|بنية\s+بيانات|هندسة\s+برمجيات|بروتوكول|شبكة\s+حاسب|\b(?:flowchart|algorithm|architecture|pipeline|protocol|network\s+topology|workflow|hierarchy|state\s+machine)\b)/i.test(
      q
    )
  ) {
    return { needsVisual: true, kind: "flow", queryHint: "workflow diagram" };
  }

  return { needsVisual: false, kind: "none", queryHint: "" };
}

function extractEnglishVisualHint(topic: string, fallback: string): string {
  const englishWords = topic.match(/[A-Za-z][A-Za-z0-9-]{2,}/g);
  if (englishWords && englishWords.length > 0) {
    return `${englishWords.slice(0, 4).join(" ")} diagram`;
  }
  return fallback;
}

function scoreImageCandidate(title: string, query: string): number {
  const low = title.toLowerCase();
  if (BAD_IMAGE_TITLE_RE.test(low)) return -100;
  const tokens = query
    .toLowerCase()
    .split(/[\s,._-]+/)
    .filter((t) => t.length >= 3);
  let score = 0;
  for (const tk of tokens) {
    if (low.includes(tk)) score += 3;
  }
  if (/diagram|anatomy|structure|model|cycle|system|map|circuit|chart|section|label/i.test(low)) {
    score += 2;
  }
  return score;
}

async function searchWikimediaImages(
  query: string,
  signal?: AbortSignal
): Promise<VisualCandidate[]> {
  const q = query.trim();
  if (!q || q.length < 2) return [];
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8` +
    `&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=900` +
    `&format=json&origin=*`;

  const data = await fetchJsonResilient<{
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
            extmetadata?: { Artist?: { value?: string } };
          }>;
        }
      >;
    };
  }>(url, { signal }, { timeoutMs: 6500, retries: 0 });

  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  const results: VisualCandidate[] = [];

  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const mime = (info.mime || "").toLowerCase();
    if (mime !== "image/jpeg" && mime !== "image/png" && mime !== "image/webp") {
      continue;
    }
    const w = info.thumbwidth || info.width || 0;
    const h = info.thumbheight || info.height || 0;
    if (w < 300 || h < 180) continue;
    const ratio = w / Math.max(1, h);
    if (ratio < 0.45 || ratio > 2.6) continue;

    const imgUrl = info.thumburl || info.url || "";
    if (!imgUrl.startsWith("https://")) continue;

    const title = (page.title || "").replace(/^File:/i, "");
    const score = scoreImageCandidate(title, q);
    if (score < -20) continue;

    const artist = (info.extmetadata?.Artist?.value || "")
      .replace(/<[^>]+>/g, "")
      .trim()
      .slice(0, 40);

    results.push({
      url: imgUrl,
      width: w,
      height: h,
      title,
      credit: artist ? `Wikimedia Commons · ${artist}` : "Wikimedia Commons",
      source: "wikimedia",
      score: score + (w >= 600 ? 1 : 0),
    });
  }

  return results.sort((a, b) => b.score - a.score);
}

async function searchWikipediaImages(
  host: "ar.wikipedia.org" | "en.wikipedia.org",
  query: string,
  signal?: AbortSignal
): Promise<VisualCandidate[]> {
  const q = query.trim();
  if (!q || q.length < 2) return [];
  const url =
    `https://${host}/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6` +
    `&prop=pageimages&piprop=thumbnail&pithumbsize=900` +
    `&format=json&origin=*`;

  const data = await fetchJsonResilient<{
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
  }>(url, { signal }, { timeoutMs: 6500, retries: 0 });

  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  const results: VisualCandidate[] = [];

  for (const page of pages) {
    const thumb = page.thumbnail;
    if (!thumb?.source?.startsWith("https://")) continue;
    if (/\.svg(\?|$)/i.test(thumb.source)) continue;
    const w = thumb.width || 0;
    const h = thumb.height || 0;
    if (w < 260 || h < 170) continue;
    const ratio = w / Math.max(1, h);
    if (ratio < 0.45 || ratio > 2.6) continue;

    const title = page.title || "";
    const score = scoreImageCandidate(title, q) + Math.max(0, 5 - (page.index || 5));
    if (score < -20) continue;

    results.push({
      url: thumb.source,
      width: w,
      height: h,
      title,
      credit: host === "ar.wikipedia.org" ? "Wikipedia (AR)" : "Wikipedia (EN)",
      source: "wikipedia",
      score,
    });
  }

  return results.sort((a, b) => b.score - a.score);
}

/**
 * Generates a crisp, high-contrast, labeled educational SVG diagram matching the
 * question kind and topic labels. Safe against XSS (all text escaped).
 */
export function generateSmartSvgDiagram(
  spec: QuestionDiagramSpec,
  isAr: boolean
): string {
  const title = escapeXml(truncateLabel(spec.title, 44));
  const labels = (spec.labels ?? []).map((l) => escapeXml(truncateLabel(l, 20)));
  const equation = spec.equation ? escapeXml(truncateLabel(spec.equation, 40)) : "";

  const header = `
    <rect width="520" height="300" rx="20" fill="#0f172a"/>
    <defs>
      <linearGradient id="zvGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="#8b5cf6" stop-opacity="0.22"/>
      </linearGradient>
      <pattern id="zvGrid" width="26" height="26" patternUnits="userSpaceOnUse">
        <path d="M 26 0 L 0 0 0 26" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="1"/>
      </pattern>
    </defs>
    <rect x="8" y="8" width="504" height="284" rx="16" fill="url(#zvGrid)" stroke="rgba(139,92,246,0.35)" stroke-width="1.2"/>
    <text x="260" y="34" fill="#e2e8f0" font-family="Cairo, system-ui, sans-serif" font-size="14" font-weight="700" text-anchor="middle" unicode-bidi="plaintext">${title}</text>
  `;

  const footer = equation
    ? `<rect x="70" y="252" width="380" height="28" rx="9" fill="rgba(15,23,42,0.85)" stroke="rgba(56,189,248,0.45)" stroke-width="1"/>
       <text x="260" y="271" fill="#7dd3fc" font-family="ui-monospace, monospace" font-size="13" font-weight="700" text-anchor="middle" direction="ltr">${equation}</text>`
    : "";

  let body = "";

  switch (spec.kind) {
    case "circuit": {
      const l0 = escapeXml(truncateLabel(spec.labels?.[0] || "V / EMF", 10));
      const l1 = escapeXml(truncateLabel(spec.labels?.[1] || "R₁", 12));
      const l2 = escapeXml(truncateLabel(spec.labels?.[2] || "R₂", 10));
      const l3 = escapeXml(truncateLabel(spec.labels?.[3] || "I", 10));
      body = `
        <rect x="96" y="76" width="328" height="148" rx="10" fill="none" stroke="#38bdf8" stroke-width="3"/>
        <!-- Battery on left -->
        <rect x="78" y="128" width="36" height="44" fill="#0f172a"/>
        <line x1="78" y1="138" x2="114" y2="138" stroke="#fbbf24" stroke-width="4"/>
        <line x1="86" y1="156" x2="106" y2="156" stroke="#fbbf24" stroke-width="3"/>
        <text x="72" y="154" fill="#fde68a" font-family="ui-monospace, monospace" font-size="11" font-weight="700" text-anchor="end" unicode-bidi="plaintext">${l0}</text>
        <text x="122" y="136" fill="#34d399" font-size="13" font-weight="700">+</text>
        <text x="122" y="168" fill="#fb7185" font-size="13" font-weight="700">−</text>
        <!-- Resistor R1 on top -->
        <rect x="195" y="60" width="130" height="32" fill="#0f172a"/>
        <polyline points="195,76 210,62 225,90 240,62 255,90 270,62 285,90 300,62 315,76 325,76" fill="none" stroke="#a78bfa" stroke-width="3" stroke-linejoin="round"/>
        <text x="260" y="56" fill="#ddd6fe" font-family="ui-monospace, monospace" font-size="12" font-weight="700" text-anchor="middle" unicode-bidi="plaintext">${l1}</text>
        <!-- Resistor R2 on right -->
        <rect x="408" y="114" width="32" height="72" fill="#0f172a"/>
        <polyline points="424,114 410,124 438,136 410,148 438,160 410,172 424,186" fill="none" stroke="#34d399" stroke-width="3" stroke-linejoin="round"/>
        <text x="444" y="154" fill="#6ee7b7" font-family="ui-monospace, monospace" font-size="11" font-weight="700" text-anchor="start" unicode-bidi="plaintext">${l2}</text>
        <!-- Ammeter on bottom -->
        <circle cx="260" cy="224" r="20" fill="#0f172a" stroke="#f472b6" stroke-width="2.6"/>
        <text x="260" y="229" fill="#fbcfe8" font-family="ui-monospace, monospace" font-size="14" font-weight="800" text-anchor="middle">A</text>
        <!-- Current arrow -->
        <polygon points="168,76 154,69 154,83" fill="#34d399"/>
        <text x="160" y="64" fill="#6ee7b7" font-family="ui-monospace, monospace" font-size="12" font-weight="700" text-anchor="middle" unicode-bidi="plaintext">${l3}</text>
      `;
      break;
    }

    case "geometry": {
      const a = escapeXml(truncateLabel(spec.labels?.[0] || "A", 12));
      const b = escapeXml(truncateLabel(spec.labels?.[1] || "B", 12));
      const c = escapeXml(truncateLabel(spec.labels?.[2] || "C", 12));
      const sideLabel = escapeXml(truncateLabel(spec.labels?.[3] || "θ", 8));
      body = `
        <polygon points="140,218 370,218 140,86" fill="url(#zvGrad)" stroke="#38bdf8" stroke-width="3" stroke-linejoin="round"/>
        <!-- Right angle marker -->
        <polyline points="140,196 162,196 162,218" fill="none" stroke="#fbbf24" stroke-width="2.5"/>
        <!-- Angle arc -->
        <path d="M 326 218 A 44 44 0 0 0 332 196" fill="none" stroke="#a78bfa" stroke-width="2.5"/>
        <text x="316" y="205" fill="#ddd6fe" font-family="ui-monospace, monospace" font-size="13" font-weight="700" text-anchor="end">${sideLabel}</text>
        <!-- Vertices -->
        <circle cx="140" cy="86" r="5" fill="#34d399"/>
        <text x="140" y="72" fill="#6ee7b7" font-family="Cairo, system-ui, sans-serif" font-size="13" font-weight="700" text-anchor="middle" unicode-bidi="plaintext">${a}</text>
        <circle cx="140" cy="218" r="5" fill="#fbbf24"/>
        <text x="124" y="226" fill="#fde68a" font-family="Cairo, system-ui, sans-serif" font-size="13" font-weight="700" text-anchor="end" unicode-bidi="plaintext">${b}</text>
        <circle cx="370" cy="218" r="5" fill="#f472b6"/>
        <text x="386" y="226" fill="#fbcfe8" font-family="Cairo, system-ui, sans-serif" font-size="13" font-weight="700" text-anchor="start" unicode-bidi="plaintext">${c}</text>
      `;
      break;
    }

    case "wave": {
      const l0 = escapeXml(truncateLabel(spec.labels?.[0] || "λ", 10));
      const l1 = escapeXml(truncateLabel(spec.labels?.[1] || "A", 10));
      body = `
        <line x1="56" y1="152" x2="466" y2="152" stroke="rgba(148,163,184,0.65)" stroke-width="1.8"/>
        <line x1="68" y1="74" x2="68" y2="230" stroke="rgba(148,163,184,0.65)" stroke-width="1.8"/>
        <path d="M 68 152 Q 112 68 156 152 T 244 152 T 332 152 T 420 152" fill="none" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round"/>
        <!-- Wavelength span -->
        <line x1="112" y1="88" x2="288" y2="88" stroke="#fbbf24" stroke-width="2" stroke-dasharray="4 4"/>
        <line x1="112" y1="82" x2="112" y2="108" stroke="#fbbf24" stroke-width="2"/>
        <line x1="288" y1="82" x2="288" y2="108" stroke="#fbbf24" stroke-width="2"/>
        <text x="200" y="80" fill="#fde68a" font-family="ui-monospace, monospace" font-size="13" font-weight="700" text-anchor="middle">${l0}</text>
        <!-- Amplitude span -->
        <line x1="200" y1="152" x2="200" y2="196" stroke="#34d399" stroke-width="2.5"/>
        <text x="210" y="182" fill="#6ee7b7" font-family="ui-monospace, monospace" font-size="13" font-weight="700" text-anchor="start">${l1}</text>
        <text x="462" y="170" fill="#94a3b8" font-family="ui-monospace, monospace" font-size="11" text-anchor="end">t / x</text>
      `;
      break;
    }

    case "atom": {
      const coreLabel = escapeXml(truncateLabel(spec.labels?.[0] || "p⁺ / n⁰", 10));
      const shellLabel = escapeXml(truncateLabel(spec.labels?.[1] || "e⁻", 10));
      body = `
        <ellipse cx="260" cy="148" rx="118" ry="44" transform="rotate(-28 260 148)" fill="none" stroke="#38bdf8" stroke-width="2" opacity="0.8"/>
        <ellipse cx="260" cy="148" rx="118" ry="44" transform="rotate(28 260 148)" fill="none" stroke="#a78bfa" stroke-width="2" opacity="0.8"/>
        <ellipse cx="260" cy="148" rx="118" ry="44" fill="none" stroke="#34d399" stroke-width="2" opacity="0.8"/>
        <circle cx="260" cy="148" r="28" fill="#7c3aed" stroke="#c4b5fd" stroke-width="2.5"/>
        <text x="260" y="153" fill="#fff" font-family="ui-monospace, monospace" font-size="11" font-weight="700" text-anchor="middle">${coreLabel}</text>
        <circle cx="142" cy="148" r="8" fill="#34d399"/>
        <circle cx="378" cy="148" r="8" fill="#34d399"/>
        <circle cx="204" cy="96" r="8" fill="#38bdf8"/>
        <circle cx="316" cy="200" r="8" fill="#a78bfa"/>
        <text x="394" y="152" fill="#6ee7b7" font-family="ui-monospace, monospace" font-size="12" font-weight="700" text-anchor="start" unicode-bidi="plaintext">${shellLabel}</text>
      `;
      break;
    }

    case "cycle": {
      const n0 = labels[0] || (isAr ? "المرحلة 1" : "Stage 1");
      const n1 = labels[1] || (isAr ? "المرحلة 2" : "Stage 2");
      const n2 = labels[2] || (isAr ? "المرحلة 3" : "Stage 3");
      const n3 = labels[3] || (isAr ? "المرحلة 4" : "Stage 4");
      body = `
        <circle cx="260" cy="150" r="78" fill="none" stroke="rgba(56,189,248,0.45)" stroke-width="3" stroke-dasharray="7 5"/>
        <rect x="192" y="54" width="136" height="36" rx="12" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
        <text x="260" y="77" fill="#e0f2fe" font-family="Cairo, system-ui, sans-serif" font-size="12" font-weight="700" text-anchor="middle">${n0}</text>
        <rect x="336" y="132" width="140" height="36" rx="12" fill="#1e293b" stroke="#a78bfa" stroke-width="2"/>
        <text x="406" y="155" fill="#ede9fe" font-family="Cairo, system-ui, sans-serif" font-size="12" font-weight="700" text-anchor="middle">${n1}</text>
        <rect x="192" y="206" width="136" height="36" rx="12" fill="#1e293b" stroke="#34d399" stroke-width="2"/>
        <text x="260" y="229" fill="#d1fae5" font-family="Cairo, system-ui, sans-serif" font-size="12" font-weight="700" text-anchor="middle">${n2}</text>
        <rect x="44" y="132" width="140" height="36" rx="12" fill="#1e293b" stroke="#fbbf24" stroke-width="2"/>
        <text x="114" y="155" fill="#fef3c7" font-family="Cairo, system-ui, sans-serif" font-size="12" font-weight="700" text-anchor="middle">${n3}</text>
        <circle cx="260" cy="150" r="24" fill="rgba(124,58,237,0.28)" stroke="#a78bfa" stroke-width="1.5"/>
        <text x="260" y="155" fill="#ddd6fe" font-size="18" text-anchor="middle">↻</text>
      `;
      break;
    }

    case "chart": {
      const vals =
        spec.values && spec.values.length >= 3
          ? spec.values.slice(0, 5).map((v) => Math.max(8, Math.min(100, Number(v) || 40)))
          : [42, 68, 54, 88];
      const barColors = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#f472b6"];
      const barW = 54;
      const gap = 28;
      const startX = 260 - ((vals.length * barW + (vals.length - 1) * gap) / 2);
      const bars = vals
        .map((v, i) => {
          const h = Math.round((v / 100) * 140);
          const x = Math.round(startX + i * (barW + gap));
          const y = 216 - h;
          const lbl = labels[i] || `S${i + 1}`;
          return `
            <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="8" fill="${barColors[i % barColors.length]}" opacity="0.88"/>
            <text x="${x + barW / 2}" y="${y - 6}" fill="#e2e8f0" font-family="ui-monospace, monospace" font-size="11" font-weight="700" text-anchor="middle">${v}%</text>
            <text x="${x + barW / 2}" y="236" fill="#94a3b8" font-family="Cairo, system-ui, sans-serif" font-size="11" font-weight="600" text-anchor="middle">${lbl}</text>
          `;
        })
        .join("");
      body = `
        <line x1="72" y1="68" x2="72" y2="216" stroke="rgba(148,163,184,0.65)" stroke-width="2"/>
        <line x1="72" y1="216" x2="452" y2="216" stroke="rgba(148,163,184,0.65)" stroke-width="2"/>
        ${bars}
      `;
      break;
    }

    case "anatomy":
    case "diagram":
    case "flow":
    default: {
      const b0 = labels[0] || (isAr ? "المدخل / الأساس" : "Input / Core");
      const b1 = labels[1] || (isAr ? "الآلية / التحليل" : "Mechanism");
      const b2 = labels[2] || (isAr ? "النتيجة / التطبيق" : "Outcome");
      const colors = ["#38bdf8", "#a78bfa", "#34d399"];
      const items = [b0, b1, b2];
      const boxes = items
        .map((txt, idx) => {
          const x = 36 + idx * 158;
          return `
            <rect x="${x}" y="110" width="132" height="84" rx="14" fill="rgba(30,41,59,0.92)" stroke="${colors[idx]}" stroke-width="2.2"/>
            <circle cx="${x + 66}" cy="134" r="12" fill="${colors[idx]}" opacity="0.22"/>
            <text x="${x + 66}" y="139" fill="${colors[idx]}" font-family="ui-monospace, monospace" font-size="12" font-weight="800" text-anchor="middle">${idx + 1}</text>
            <text x="${x + 66}" y="168" fill="#f1f5f9" font-family="Cairo, system-ui, sans-serif" font-size="12" font-weight="700" text-anchor="middle">${txt}</text>
            ${
              idx < 2
                ? `<line x1="${x + 134}" y1="152" x2="${x + 156}" y2="152" stroke="#cbd5e1" stroke-width="2.2"/>
                   <polygon points="${x + 158},152 ${x + 149},147 ${x + 149},157" fill="#cbd5e1"/>`
                : ""
            }
          `;
        })
        .join("");
      body = `
        ${boxes}
        <rect x="86" y="68" width="348" height="24" rx="12" fill="rgba(124,58,237,0.16)" stroke="rgba(167,139,250,0.4)"/>
        <text x="260" y="84" fill="#ddd6fe" font-family="Cairo, system-ui, sans-serif" font-size="11" font-weight="600" text-anchor="middle">${
          isAr ? "مخطط توضيحي مرتبط مباشرة بالسؤال" : "Question-linked Conceptual Diagram"
        }</text>
      `;
      break;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 300" width="100%" height="100%" role="img" aria-label="${title}">${header}${body}${footer}</svg>`;
}

/**
 * Resolves a high-quality educational image from Wikimedia Commons / Wikipedia,
 * or creates a clean vector SVG diagram when appropriate or when network lookup yields nothing.
 */
export async function resolveQuestionVisualAsset(params: {
  kind: QuestionVisualKind;
  query?: string;
  caption?: string;
  questionText: string;
  topic: string;
  isAr: boolean;
  diagramLabels?: string[];
  diagramValues?: number[];
  equation?: string;
  usedImageUrls: Set<string>;
  signal?: AbortSignal;
}): Promise<QuestionVisualAsset | undefined> {
  if (params.kind === "none") return undefined;

  const caption =
    params.caption?.trim() ||
    (params.isAr ? "شكل توضيحي مرتبط بالسؤال" : "Illustrative figure for this question");

  const preferPhoto =
    params.kind === "photo" || params.kind === "map" || params.kind === "anatomy";

  if (preferPhoto) {
    const rawQuery = (params.query || "").trim() || extractEnglishVisualHint(params.topic, "");
    if (rawQuery.length >= 2) {
      const isArabicQuery = containsArabic(rawQuery);
      const [commons, wiki] = await Promise.all([
        isArabicQuery
          ? Promise.resolve([] as VisualCandidate[])
          : searchWikimediaImages(rawQuery, params.signal),
        searchWikipediaImages(
          isArabicQuery ? "ar.wikipedia.org" : "en.wikipedia.org",
          rawQuery,
          params.signal
        ),
      ]);

      const candidates = [...commons, ...wiki].sort((a, b) => b.score - a.score);
      for (const cand of candidates) {
        if (params.usedImageUrls.has(cand.url)) continue;
        params.usedImageUrls.add(cand.url);
        return {
          kind: params.kind,
          source: cand.source,
          imageUrl: cand.url,
          caption,
          credit: cand.credit,
          alt: caption || cand.title,
        };
      }
    }
  }

  // Crisp labeled SVG diagram fallback/primary for STEM, circuits, geometry, cycles, charts, flows
  const svgKind: Exclude<QuestionVisualKind, "none" | "photo" | "map"> =
    params.kind === "photo" || params.kind === "map" ? "diagram" : params.kind;

  const svgMarkup = generateSmartSvgDiagram(
    {
      kind: svgKind,
      title: caption,
      labels: params.diagramLabels,
      values: params.diagramValues,
      equation: params.equation,
    },
    params.isAr
  );

  return {
    kind: params.kind,
    source: "svg",
    svgMarkup,
    caption,
    credit: params.isAr ? "مخطط علمي مولّد ذكياً · Zorvia" : "Smart Educational Diagram · Zorvia",
    alt: caption,
  };
}

const ALLOWED_SVG_TAGS = new Set([
  "svg",
  "g",
  "path",
  "line",
  "rect",
  "circle",
  "ellipse",
  "polygon",
  "polyline",
  "text",
  "tspan",
  "defs",
  "marker",
  "lineargradient",
  "radialgradient",
  "stop",
  "clippath",
  "pattern",
  "title",
  "desc",
]);

const ALLOWED_SVG_ATTRS = new Set([
  "xmlns",
  "viewbox",
  "preserveaspectratio",
  "role",
  "aria-label",
  "id",
  "d",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "width",
  "height",
  "points",
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-opacity",
  "opacity",
  "transform",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
  "alignment-baseline",
  "letter-spacing",
  "dx",
  "dy",
  "direction",
  "unicode-bidi",
  "marker-start",
  "marker-mid",
  "marker-end",
  "markerwidth",
  "markerheight",
  "refx",
  "refy",
  "orient",
  "viewBox",
  "clip-path",
  "offset",
  "stop-color",
  "stop-opacity",
  "gradientunits",
  "patternunits",
  "spreadmethod",
]);

const SVG_ATTR_CANONICAL_NAMES: Record<string, string> = {
  viewbox: "viewBox",
  preserveaspectratio: "preserveAspectRatio",
  markerwidth: "markerWidth",
  markerheight: "markerHeight",
  refx: "refX",
  refy: "refY",
  gradientunits: "gradientUnits",
  patternunits: "patternUnits",
  spreadmethod: "spreadMethod",
};

const SVG_PRIMITIVE_RE = /<(?:path|line|rect|circle|ellipse|polygon|polyline|text)\b/i;

function isSafeSvgAttrValue(name: string, value: string): boolean {
  const lowVal = value.toLowerCase().trim();
  if (/javascript:|vbscript:|data\s*:\s*text\/html|expression\s*\(|@import/i.test(lowVal)) {
    return false;
  }
  if (/url\s*\(/i.test(lowVal)) {
    // Allow only internal fragment references like url(#arrow)
    const urls = lowVal.match(/url\s*\([^)]*\)/gi) ?? [];
    for (const u of urls) {
      if (!/^url\s*\(\s*['"]?#[a-zA-Z0-9_-]+['"]?\s*\)$/.test(u)) {
        return false;
      }
    }
  }
  if (name === "id") {
    return /^[a-zA-Z][a-zA-Z0-9_-]{0,40}$/.test(value.trim());
  }
  return true;
}

/**
 * Strictly sanitizes an LLM-generated inline SVG diagram using a tag and attribute allowlist.
 * Returns normalized `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180" ...>...</svg>`
 * or `undefined` if invalid, empty, or unsafe.
 */
export function sanitizeDiagramSvg(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  let trimmed = raw.trim();
  if (!trimmed || trimmed.length > 14000) return undefined;

  // Extract outermost <svg>...</svg>
  const startIdx = trimmed.search(/<svg\b/i);
  const endIdx = trimmed.toLowerCase().lastIndexOf("</svg>");
  if (startIdx < 0 || endIdx <= startIdx) return undefined;
  trimmed = trimmed.slice(startIdx, endIdx + 6);

  // Strip dangerous container blocks completely
  trimmed = trimmed.replace(
    /<(script|foreignObject|iframe|object|embed|style|link|meta)\b[\s\S]*?<\/\1>/gi,
    ""
  );
  trimmed = trimmed.replace(
    /<(script|foreignObject|iframe|object|embed|link|meta)\b[^>]*\/?>/gi,
    ""
  );
  // Strip HTML comments
  trimmed = trimmed.replace(/<!--[\s\S]*?-->/g, "");

  // Rebuild tokens through a strict tag + attribute allowlist
  const tokenRe = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+[^<>]*?)?)(\/?)>/g;
  let output = "";
  let lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(trimmed)) !== null) {
    // Preserve text between tags (escaped safely)
    if (match.index > lastIndex) {
      const textChunk = trimmed.slice(lastIndex, match.index);
      output += textChunk
        .replace(/&(?!amp;|lt;|gt;|quot;|#39;|#\d+;|#x[0-9a-fA-F]+;)/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }
    lastIndex = match.index + match[0].length;

    const isClose = match[1] === "/";
    const rawTag = match[2];
    const tagLower = rawTag.toLowerCase();
    const rawAttrs = match[3] || "";
    const isSelfClose = match[4] === "/";

    if (!ALLOWED_SVG_TAGS.has(tagLower)) {
      continue;
    }

    const canonicalTag =
      tagLower === "lineargradient"
        ? "linearGradient"
        : tagLower === "radialgradient"
          ? "radialGradient"
          : tagLower === "clippath"
            ? "clipPath"
            : tagLower;

    if (isClose) {
      output += `</${canonicalTag}>`;
      continue;
    }

    const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    const safeAttrs: string[] = [];
    let hasViewBox = false;
    let hasXmlns = false;

    let attrMatch: RegExpExecArray | null;
    while ((attrMatch = attrRe.exec(rawAttrs)) !== null) {
      const attrNameRaw = attrMatch[1];
      const attrLower = attrNameRaw.toLowerCase();
      if (attrLower.startsWith("on")) continue;
      if (attrLower === "href" || attrLower === "xlink:href" || attrLower === "style") continue;
      if (!ALLOWED_SVG_ATTRS.has(attrLower)) continue;

      const rawVal = (attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "").trim();
      if (!isSafeSvgAttrValue(attrLower, rawVal)) continue;

      // Force responsive sizing on root <svg>
      if (canonicalTag === "svg" && (attrLower === "width" || attrLower === "height")) {
        continue;
      }

      if (canonicalTag === "svg" && attrLower === "viewbox") {
        const nums = rawVal.split(/[\s,]+/).map(Number);
        if (nums.length === 4 && nums.every((n) => Number.isFinite(n)) && nums[2] > 0 && nums[3] > 0) {
          hasViewBox = true;
          safeAttrs.push(`viewBox="${nums.join(" ")}"`);
        }
        continue;
      }

      if (canonicalTag === "svg" && attrLower === "xmlns") {
        hasXmlns = true;
        safeAttrs.push(`xmlns="http://www.w3.org/2000/svg"`);
        continue;
      }

      const canonicalAttr = SVG_ATTR_CANONICAL_NAMES[attrLower] ?? attrNameRaw;
      const escapedVal = rawVal
        .replace(/&(?!amp;|lt;|gt;|quot;|#39;)/g, "&amp;")
        .replace(/"/g, "&quot;");
      safeAttrs.push(`${canonicalAttr}="${escapedVal}"`);
    }

    if (canonicalTag === "svg") {
      if (!hasXmlns) safeAttrs.unshift(`xmlns="http://www.w3.org/2000/svg"`);
      if (!hasViewBox) safeAttrs.push(`viewBox="0 0 360 180"`);
      safeAttrs.push(`width="100%"`, `height="100%"`, `preserveAspectRatio="xMidYMid meet"`);
    }

    const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(" ")}` : "";
    output += `<${canonicalTag}${attrStr}${isSelfClose ? "/>" : ">"}`;
  }

  // Ensure the final sanitized SVG has valid root tags and actual geometry primitives
  if (!/^<svg\b/i.test(output) || !/<\/svg>\s*$/i.test(output)) {
    return undefined;
  }
  if (!SVG_PRIMITIVE_RE.test(output)) {
    return undefined;
  }

  return output;
}

export function svgToSafeDataUri(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}


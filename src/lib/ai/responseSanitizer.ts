/**
 * Smart Response Sanitizer & Formatter for Zorvia AI Whiteboard & Academic Tutor.
 * Removes raw JSON syntax, malformed code fences, HTML tags, and raw LaTeX delimiters
 * so students always see clean, readable, well-structured Arabic/English explanations.
 */

const LATEX_SYMBOL_MAP: Array<[RegExp, string]> = [
  [/\\left\b|\\right\b|\\big\b|\\Big\b|\\bigg\b|\\Bigg\b/g, ""],
  [/\\quad|\\qquad|\\;|\\:|\\,/g, " "],
  [/\\times/g, "×"],
  [/\\div/g, "÷"],
  [/\\cdot/g, "·"],
  [/\\pm/g, "±"],
  [/\\mp/g, "∓"],
  [/\\leq|\\le\b/g, "≤"],
  [/\\geq|\\ge\b/g, "≥"],
  [/\\neq|\\ne\b/g, "≠"],
  [/\\approx/g, "≈"],
  [/\\equiv/g, "≡"],
  [/\\propto/g, "∝"],
  [/\\infty/g, "∞"],
  [/\\rightarrow|\\to\b/g, "→"],
  [/\\leftarrow/g, "←"],
  [/\\Rightarrow|\\implies/g, "⇒"],
  [/\\Leftarrow/g, "⇐"],
  [/\\Leftrightarrow|\\iff/g, "⇔"],
  [/\\sum/g, "∑"],
  [/\\prod/g, "∏"],
  [/\\int/g, "∫"],
  [/\\partial/g, "∂"],
  [/\\nabla/g, "∇"],
  [/\\in\b/g, "∈"],
  [/\\notin\b/g, "∉"],
  [/\\subset/g, "⊂"],
  [/\\cup/g, "∪"],
  [/\\cap/g, "∩"],
  [/\\forall/g, "∀"],
  [/\\exists/g, "∃"],
  [/\\therefore/g, "∴"],
  [/\\because/g, "∵"],
  [/\\degree|\\circ/g, "°"],
  [/\\Delta/g, "Δ"],
  [/\\Sigma/g, "Σ"],
  [/\\Omega/g, "Ω"],
  [/\\Pi/g, "Π"],
  [/\\pi/g, "π"],
  [/\\alpha/g, "α"],
  [/\\beta/g, "β"],
  [/\\gamma/g, "γ"],
  [/\\delta/g, "δ"],
  [/\\theta/g, "θ"],
  [/\\lambda/g, "λ"],
  [/\\mu/g, "μ"],
  [/\\sigma/g, "σ"],
  [/\\omega/g, "ω"],
  [/\\phi|\\varphi/g, "φ"],
  [/\\sin\b/g, "sin"],
  [/\\cos\b/g, "cos"],
  [/\\tan\b/g, "tan"],
  [/\\log\b/g, "log"],
  [/\\ln\b/g, "ln"],
  [/\\lim\b/g, "lim"],
  [/\\max\b/g, "max"],
  [/\\min\b/g, "min"],
];

const SUPERSCRIPT_MAP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "n": "ⁿ",
};

const SUBSCRIPT_MAP: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
};

/**
 * Converts common LaTeX math expressions into crisp, readable Unicode notation.
 */
export function cleanLatexToReadableMath(input: string): string {
  if (!input) return "";
  let s = input;

  // Unwrap display and inline LaTeX delimiters: \[...\], \(...\), $$...$$
  s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => ` ${inner.trim()} `);
  s = s.replace(/\\\(([\s\S]*?)\\\)/g, (_, inner) => inner.trim());
  s = s.replace(/\$\$([\s\S]*?)\$\$/g, (_, inner) => `\n${inner.trim()}\n`);

  // Single $...$ only when it looks like math (no leading/trailing spaces, short)
  s = s.replace(/(^|[^\\$])\$([^\s$][^$\n]{0,80}?[^\s$]|[^\s$])\$(?!\d)/g, "$1$2");

  // Unwrap \text{...}, \mathrm{...}, \mathbf{...}, \textbf{...}, \operatorname{...}
  for (let pass = 0; pass < 3; pass += 1) {
    s = s.replace(
      /\\(?:text|mathrm|mathbf|textbf|mathit|textit|mathsf|operatorname)\{([^{}]*)\}/g,
      "$1"
    );
    s = s.replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, num, den) => {
      const n = String(num).trim();
      const d = String(den).trim();
      if (n.length <= 3 && d.length <= 3 && !/[\s+\-]/.test(n) && !/[\s+\-]/.test(d)) {
        return `${n}/${d}`;
      }
      return `(${n} ÷ ${d})`;
    });
    s = s.replace(/\\sqrt\[([^{}\]]*)\]\{([^{}]*)\}/g, "($1)√($2)");
    s = s.replace(/\\sqrt\{([^{}]*)\}/g, "√($1)");
  }

  for (const [regex, replacement] of LATEX_SYMBOL_MAP) {
    s = s.replace(regex, replacement);
  }

  // Convert simple exponents like x^2, a^{3}, 10^{-5}
  s = s.replace(/\^\{([0-9+\-n]{1,4})\}/g, (_, exp: string) =>
    exp
      .split("")
      .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
      .join("")
  );
  s = s.replace(/([A-Za-z0-9)\u0600-\u06FF])\^([0-9n])\b/g, (_, base: string, exp: string) => {
    return `${base}${SUPERSCRIPT_MAP[exp] ?? `^${exp}`}`;
  });

  // Convert chemical/math subscripts like H_2O, x_{1}
  s = s.replace(/_\{([0-9]{1,3})\}/g, (_, sub: string) =>
    sub
      .split("")
      .map((ch) => SUBSCRIPT_MAP[ch] ?? ch)
      .join("")
  );
  s = s.replace(/([A-Za-z\)])_([0-9])(?![A-Za-z0-9_])/g, (_, base: string, sub: string) => {
    return `${base}${SUBSCRIPT_MAP[sub] ?? `_${sub}`}`;
  });

  // Strip stray escaped LaTeX braces \{ \} and linebreaks \\
  s = s.replace(/\\([{}])/g, "$1");
  s = s.replace(/\\\\\s*/g, "\n");

  return s;
}

/**
 * Strips basic HTML tags and decodes common HTML entities without touching math < or >.
 */
function stripHtmlTags(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<\/?(?:p|div|span|strong|b|em|i|u|code|pre|ul|ol|li|h[1-6]|table|thead|tbody|tr|td|th|sup|sub|mark|small|hr)[^>]*>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

/**
 * Detects whether a string appears to be raw or truncated JSON returned by an AI model.
 */
export function looksLikeRawJson(raw: string): boolean {
  const t = raw.replace(/^\uFEFF/, "").replace(/```(?:json)?/gi, "").trim();
  if (!t) return false;
  if (t.startsWith("{") && /"[a-zA-Z_][a-zA-Z0-9_]*"\s*:/.test(t)) return true;
  if (t.startsWith("[") && /\{\s*"[a-zA-Z_][a-zA-Z0-9_]*"\s*:/.test(t)) return true;
  if (/"(?:lessonTitle|boardItems|sceneKind|speechCue|goldenRule|diagramType)"\s*:/.test(t)) {
    return true;
  }
  return false;
}

/**
 * Attempts to repair minor LLM JSON syntax mistakes (fences, BOM, smart quotes, trailing commas).
 */
export function repairJsonString(raw: string): string {
  let s = raw
    .replace(/^\uFEFF/, "")
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start !== -1 && end > start) {
    s = s.slice(start, end + 1);
  }

  // Replace typographic quotes only outside standard JSON delimiters where needed
  s = s.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
  // Remove trailing commas before } or ]
  s = s.replace(/,\s*([}\]])/g, "$1");
  return s;
}

/**
 * Converts a raw or truncated JSON string into clean, readable Markdown text
 * so raw JSON keys/braces are NEVER displayed to the student.
 */
export function extractReadableTextFromJsonLike(raw: string): string {
  const trimmed = raw.replace(/^\uFEFF/, "").trim();
  if (!looksLikeRawJson(trimmed)) return trimmed;

  // Try parsing first (with repairs)
  try {
    const obj = JSON.parse(repairJsonString(trimmed)) as Record<string, unknown>;
    if (obj && typeof obj === "object") {
      // Case 1: Simple wrapped answer JSON {"answer": "..."} or {"response": "..."}
      for (const key of ["answer", "response", "explanation", "content", "text", "message", "summary"]) {
        const val = obj[key];
        if (typeof val === "string" && val.trim().length > 15) {
          return val.trim();
        }
      }

      // Case 2: Whiteboard lesson JSON
      if (Array.isArray(obj.scenes)) {
        const parts: string[] = [];
        if (typeof obj.lessonTitle === "string" && obj.lessonTitle.trim()) {
          parts.push(`# ${obj.lessonTitle.trim()}`);
        }
        obj.scenes.forEach((sc: unknown, idx: number) => {
          if (!sc || typeof sc !== "object") return;
          const sr = sc as Record<string, unknown>;
          const title = typeof sr.title === "string" ? sr.title.trim() : `الخطوة ${idx + 1}`;
          parts.push(`\n## ${title}`);
          if (typeof sr.boardText === "string" && sr.boardText.trim()) {
            parts.push(sr.boardText.trim());
          }
          if (Array.isArray(sr.equations)) {
            sr.equations.forEach((eq) => {
              if (typeof eq === "string" && eq.trim()) parts.push(eq.trim());
            });
          }
          if (Array.isArray(sr.boardItems)) {
            sr.boardItems.forEach((it) => {
              if (!it || typeof it !== "object") return;
              const ir = it as Record<string, unknown>;
              if (ir.kind === "formula" && typeof ir.formula === "string") {
                parts.push(`- ${ir.label ? `${ir.label}: ` : ""}${ir.formula}`);
              } else if (ir.kind === "step" && typeof ir.content === "string") {
                const num = typeof ir.stepNumber === "number" ? ir.stepNumber : 1;
                parts.push(`${num}. ${ir.title ? `${ir.title}: ` : ""}${ir.content}${ir.math ? ` (${ir.math})` : ""}`);
              } else if (ir.kind === "summary") {
                if (Array.isArray(ir.bullets)) {
                  ir.bullets.forEach((b) => {
                    if (typeof b === "string" && b.trim()) parts.push(`- ${b.trim()}`);
                  });
                }
                if (typeof ir.goldenRule === "string" && ir.goldenRule.trim()) {
                  parts.push(`- القاعدة الذهبية: ${ir.goldenRule.trim()}`);
                }
              } else if (typeof ir.body === "string" && ir.body.trim()) {
                parts.push(ir.body.trim());
              }
            });
          }
        });
        if (parts.length > 0) return parts.join("\n").trim();
      }
    }
  } catch {
    // Fall through to regex extraction for truncated/malformed JSON
  }

  // Regex rescue for truncated JSON strings (never expose raw keys/braces)
  const extractedLines: string[] = [];
  const kvRegex =
    /"(?:lessonTitle|title|body|content|formula|label|caption|goldenRule|boardText|narration|answer|explanation)"\s*:\s*"((?:\\.|[^"\\]){4,})"/g;
  let m: RegExpExecArray | null;
  while ((m = kvRegex.exec(trimmed)) !== null) {
    const val = m[1]
      .replace(/\\n/g, "\n")
      .replace(/\\"/g, '"')
      .replace(/\\t/g, " ")
      .replace(/\\\\/g, "\\")
      .trim();
    if (val && !extractedLines.includes(val)) {
      extractedLines.push(val);
    }
  }

  if (extractedLines.length > 0) {
    return extractedLines.join("\n\n");
  }

  // Last resort: strip JSON punctuation so nothing ugly appears
  return trimmed
    .replace(/```(?:json)?/gi, "")
    .replace(/[{}[\]]/g, " ")
    .replace(/"[a-zA-Z0-9_]+"\s*:/g, "")
    .replace(/"/g, "")
    .replace(/,\s*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Unescapes literal \n / \t / \" sequences that sometimes come from double-encoded AI JSON.
 */
function unescapeLiteralEscapes(input: string): string {
  let s = input;
  if (s.includes("\\n") && !s.includes("\n")) {
    s = s.replace(/\\n/g, "\n");
  }
  s = s.replace(/\\"/g, '"').replace(/\\t/g, " ");
  return s;
}

/**
 * Cleans plain board text (for whiteboard cards, titles, formulas, bullets, captions)
 * so NO raw Markdown markers, JSON tokens, HTML tags, or raw LaTeX delimiters ever appear.
 */
export function sanitizeBoardText(raw: string): string {
  if (!raw) return "";
  let s = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");

  if (looksLikeRawJson(s)) {
    s = extractReadableTextFromJsonLike(s);
  }

  s = unescapeLiteralEscapes(s);
  s = stripHtmlTags(s);
  s = cleanLatexToReadableMath(s);

  // Strip fenced code block markers while keeping the inner content
  s = s.replace(/```[a-zA-Z0-9_-]*\s*/g, "").replace(/```/g, "");
  // Strip raw inline markdown syntax
  s = s.replace(/\*\*([^*]+)\*\*/g, "$1");
  s = s.replace(/__([^_]+)__/g, "$1");
  s = s.replace(/~~([^~]+)~~/g, "$1");
  s = s.replace(/`([^`]+)`/g, "$1");
  s = s.replace(/^\s*#{1,6}\s+/gm, "");
  s = s.replace(/^\s*>\s+/gm, "");
  // Strip stray JSON artifact markers
  s = s.replace(/"(?:speechCue|boardItems|sceneKind|diagramType|lessonTitle)"\s*:\s*/gi, "");
  // Strip stray standalone markdown asterisks/hashes
  s = s.replace(/\*{2,}/g, "").replace(/#{2,}/g, "");
  // Collapse excess whitespace
  s = s
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && arr[idx - 1].length > 0))
    .join("\n")
    .trim();

  return s;
}

/**
 * Cleans & formats a full AI response for the Academic Tutor chat while preserving
 * structured Markdown headings (##), numbered steps (1.), bullets (- ), bold (**...**),
 * and genuine programming code fences.
 */
export function sanitizeAiResponseMarkdown(raw: string): string {
  if (!raw) return "";
  let s = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();

  // If the whole message is wrapped in a markdown/json fence, unwrap it when not actual code
  const wholeFenceMatch = s.match(/^```(markdown|md|text|json)?\s*\n([\s\S]*?)\n?```$/i);
  if (wholeFenceMatch) {
    s = wholeFenceMatch[2].trim();
  }

  // Unwrap raw JSON payloads into readable structured text
  if (looksLikeRawJson(s)) {
    s = extractReadableTextFromJsonLike(s);
  }

  s = unescapeLiteralEscapes(s);
  s = stripHtmlTags(s);

  // Process line-by-line while preserving legitimate code blocks
  const lines = s.split("\n");
  const out: string[] = [];
  let inCodeBlock = false;
  let codeFenceCount = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim().toLowerCase();
      // Never render a ```json fence around prose
      if (!inCodeBlock && (lang === "json" || lang === "markdown" || lang === "md")) {
        inCodeBlock = true;
        codeFenceCount += 1;
        continue;
      }
      inCodeBlock = !inCodeBlock;
      codeFenceCount += 1;
      out.push(trimmed);
      continue;
    }

    if (inCodeBlock) {
      out.push(rawLine);
      continue;
    }

    // Remove stray AI promo footers if any
    if (/pollinations\.ai/i.test(trimmed) && /support|sponsor|generated by/i.test(trimmed)) {
      continue;
    }

    let line = cleanLatexToReadableMath(rawLine);

    // Ensure proper spacing after markdown headings (e.g. "##مقدمة" -> "## مقدمة")
    line = line.replace(/^(\s*#{1,4})([^\s#])/, "$1 $2");

    // Promote standalone bold heading lines "**عنوان القسم:**" to clean "## عنوان القسم"
    const boldHeadingMatch = line.trim().match(/^\*\*([^*]{2,60})\*\*:?$/);
    if (boldHeadingMatch) {
      out.push(`## ${boldHeadingMatch[1].replace(/:$/, "").trim()}`);
      continue;
    }

    // Normalize weird unicode bullets or "* " bullets to clean "- "
    line = line.replace(/^(\s*)[•▪▸◆►\*]\s+/, "$1- ");

    // Normalize stray triple asterisks or unmatched bold artifacts
    line = line.replace(/\*{3,}/g, "**");

    // Clean orphaned JSON quotes at start/end of prose lines
    if (/^"[a-zA-Z0-9_]+"\s*:/.test(line.trim())) {
      line = line.trim().replace(/^"[a-zA-Z0-9_]+"\s*:\s*/, "").replace(/",?\s*$/, "");
    }

    out.push(line);
  }

  // Close an accidentally unclosed code fence
  if (codeFenceCount % 2 === 1 && out[out.length - 1]?.trim() !== "```") {
    out.push("```");
  }

  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

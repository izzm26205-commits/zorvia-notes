/**
 * Smart Response Sanitizer & Formatter for Zorvia AI Whiteboard & Academic Tutor.
 * Removes raw JSON syntax, malformed code fences, HTML tags, and raw LaTeX delimiters
 * so students always see clean, readable, well-structured Arabic/English explanations.
 */

const LATEX_SYMBOL_MAP: Array<[RegExp, string]> = [
  [/\\left\b|\\right\b|\\big\b|\\Big\b|\\bigg\b|\\Bigg\b|\\displaystyle\b|\\limits\b|\\notag\b|\\nonumber\b/g, ""],
  [/\\quad|\\qquad|\\;|\\:|\\,|\\!/g, " "],
  [/\\rightleftharpoons/g, "⇌"],
  [/\\xrightarrow\[[^\]\n]*\]\{([^{}]*)\}/g, " —($1)→ "],
  [/\\xrightarrow\{([^{}]*)\}/g, " —($1)→ "],
  [/\\xleftarrow\{([^{}]*)\}/g, " ←($1)— "],
  [/\\leftrightarrow/g, "↔"],
  [/\\longrightarrow|\\rightarrow|\\to\b/g, "→"],
  [/\\longleftarrow|\\leftarrow|\\gets\b/g, "←"],
  [/\\Longrightarrow|\\Rightarrow|\\implies/g, "⇒"],
  [/\\Longleftarrow|\\Leftarrow/g, "⇐"],
  [/\\Longleftrightarrow|\\Leftrightarrow|\\iff/g, "⇔"],
  [/\\uparrow/g, "↑"],
  [/\\downarrow/g, "↓"],
  [/\\times/g, "×"],
  [/\\div/g, "÷"],
  [/\\cdot|\\bullet/g, "·"],
  [/\\pm/g, "±"],
  [/\\mp/g, "∓"],
  [/\\leq|\\le\b/g, "≤"],
  [/\\geq|\\ge\b/g, "≥"],
  [/\\neq|\\ne\b/g, "≠"],
  [/\\approx/g, "≈"],
  [/\\equiv/g, "≡"],
  [/\\propto/g, "∝"],
  [/\\infty/g, "∞"],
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
  [/\\prime/g, "′"],
  [/\\ell/g, "ℓ"],
  [/\\Delta/g, "Δ"],
  [/\\Sigma/g, "Σ"],
  [/\\Omega/g, "Ω"],
  [/\\Pi/g, "Π"],
  [/\\Lambda/g, "Λ"],
  [/\\Theta/g, "Θ"],
  [/\\Phi/g, "Φ"],
  [/\\Psi/g, "Ψ"],
  [/\\Gamma/g, "Γ"],
  [/\\pi/g, "π"],
  [/\\alpha/g, "α"],
  [/\\beta/g, "β"],
  [/\\gamma/g, "γ"],
  [/\\delta/g, "δ"],
  [/\\varepsilon|\\epsilon/g, "ε"],
  [/\\theta|\\vartheta/g, "θ"],
  [/\\lambda/g, "λ"],
  [/\\mu/g, "μ"],
  [/\\nu/g, "ν"],
  [/\\rho/g, "ρ"],
  [/\\sigma/g, "σ"],
  [/\\tau/g, "τ"],
  [/\\omega/g, "ω"],
  [/\\phi|\\varphi/g, "φ"],
  [/\\kappa/g, "κ"],
  [/\\eta/g, "η"],
  [/\\zeta/g, "ζ"],
  [/\\xi/g, "ξ"],
  [/\\psi/g, "ψ"],
  [/\\chi/g, "χ"],
  [/\\sin\b/g, "sin"],
  [/\\cos\b/g, "cos"],
  [/\\tan\b/g, "tan"],
  [/\\cot\b/g, "cot"],
  [/\\sec\b/g, "sec"],
  [/\\csc\b/g, "csc"],
  [/\\log\b/g, "log"],
  [/\\ln\b/g, "ln"],
  [/\\exp\b/g, "exp"],
  [/\\lim\b/g, "lim"],
  [/\\max\b/g, "max"],
  [/\\min\b/g, "min"],
  [/\\textbackslash/g, ""],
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
  "−": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
  x: "ˣ",
  y: "ʸ",
  a: "ᵃ",
  b: "ᵇ",
  c: "ᶜ",
  k: "ᵏ",
  m: "ᵐ",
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
  "+": "₊",
  "-": "₋",
  "−": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
};

function toUnicodeSup(str: string): string {
  return str
    .split("")
    .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
    .join("");
}

function toUnicodeSub(str: string): string {
  return str
    .split("")
    .map((ch) => SUBSCRIPT_MAP[ch] ?? ch)
    .join("");
}

/**
 * Strips CJK / Chinese / Japanese / Korean leaked tokens and replacement symbols.
 */
export function stripForeignAndCorruptSymbols(input: string): string {
  if (!input) return "";
  return input
    // Strip CJK unified ideographs, Hiragana, Katakana, Hangul, fullwidth junk
    .replace(/[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uAC00-\uD7AF]+/g, "")
    // Strip Unicode replacement character
    .replace(/\uFFFD/g, "")
    // Remove zero-width / weird invisible control characters (preserve \n \r \t)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B-\u200D\uFEFF]/g, "");
}

// Known chemical element symbols sorted longest-first for safe formula detection
const CHEM_ELEMENTS_SRC =
  "(?:He|Li|Be|Ne|Na|Mg|Al|Si|Cl|Ar|Ca|Sc|Ti|Cr|Mn|Fe|Co|Ni|Cu|Zn|Ga|Ge|As|Se|Br|Kr|Rb|Sr|Ag|Cd|Sn|Sb|Te|Xe|Cs|Ba|Pt|Au|Hg|Pb|Bi|Ra|Rn|H|B|C|N|O|F|P|S|K|V|I|U)";

/**
 * Formats plain chemical formulas and ionic charges written without `_` or `^`
 * (e.g. H2O -> H₂O, H2SO4 -> H₂SO₄, Fe2+ -> Fe²⁺, SO4^2- -> SO₄²⁻, Cl- -> Cl⁻).
 */
function formatNakedChemicalFormulas(input: string): string {
  let s = input;

  // 1. Common polyatomic ions with charge attached directly (e.g. SO42-, CO32-, PO43-, NO3-, NH4+, OH-)
  const ionReplacements: Array<[RegExp, string]> = [
    [/\bSO4\s*2[-−](?![A-Za-z0-9])/g, "SO₄²⁻"],
    [/\bCO3\s*2[-−](?![A-Za-z0-9])/g, "CO₃²⁻"],
    [/\bPO4\s*3[-−](?![A-Za-z0-9])/g, "PO₄³⁻"],
    [/\bCr2O7\s*2[-−](?![A-Za-z0-9])/g, "Cr₂O₇²⁻"],
    [/\bCrO4\s*2[-−](?![A-Za-z0-9])/g, "CrO₄²⁻"],
    [/\bS2O3\s*2[-−](?![A-Za-z0-9])/g, "S₂O₃²⁻"],
    [/\bNO3[-−](?![A-Za-z0-9])/g, "NO₃⁻"],
    [/\bNO2[-−](?![A-Za-z0-9])/g, "NO₂⁻"],
    [/\bHCO3[-−](?![A-Za-z0-9])/g, "HCO₃⁻"],
    [/\bMnO4[-−](?![A-Za-z0-9])/g, "MnO₄⁻"],
    [/\bOH[-−](?![A-Za-z0-9])/g, "OH⁻"],
    [/\bCN[-−](?![A-Za-z0-9])/g, "CN⁻"],
    [/\bNH4\+(?![A-Za-z0-9])/g, "NH₄⁺"],
    [/\bH3O\+(?![A-Za-z0-9])/g, "H₃O⁺"],
  ];
  for (const [re, rep] of ionReplacements) {
    s = s.replace(re, rep);
  }

  // 2. Monatomic ions with numeric charges (e.g. Fe2+, Fe3+, Cu2+, Ca2+, Mg2+, Al3+, O2-, S2-, N3-)
  s = s.replace(
    new RegExp(`(?<![A-Za-z0-9])(${CHEM_ELEMENTS_SRC})([2-4])([+\\-−])(?![A-Za-z0-9])`, "g"),
    (match, elem: string, charge: string, sign: string) => {
      // Guard against common math like x2+ or y2-
      if (/^[a-z]/.test(elem)) return match;
      return `${elem}${toUnicodeSup(charge + (sign === "−" ? "-" : sign))}`;
    }
  );

  // 3. Monatomic single-charge ions (e.g. Na+, K+, H+, Ag+, Cl-, Br-, F-, I-, Li+)
  s = s.replace(
    /(?<![A-Za-z0-9])(Na|K|H|Ag|Li|Cu|Cl|Br|F|I)([+\-−])(?=(?:\s|\)|$|,|;|\.|→|⇌|\(|\[))/g,
    (_, elem: string, sign: string) => `${elem}${toUnicodeSup(sign === "−" ? "-" : sign)}`
  );

  // 4. Chemical formulas with element atom counts (e.g. H2O, CO2, H2SO4, Ca(OH)2, O2, N2, C6H12O6)
  // Run safely on tokens that look like chemical formulas (2+ elements or element + digit followed by space/punctuation/state/arrow)
  const formulaTokenRe = new RegExp(
    `(?<![A-Za-z0-9_])((?:\\d{1,2})?(?:(?:${CHEM_ELEMENTS_SRC}\\d*)|\\((?:${CHEM_ELEMENTS_SRC}\\d*)+\\)\\d*){2,}|(?:\\d{1,2})?(?:${CHEM_ELEMENTS_SRC})\\d+(?=\\s*(?:\\(|→|⇌|\\+|$|[.,;:؛،\\s])))`,
    "g"
  );
  s = s.replace(formulaTokenRe, (token) => {
    // Only convert tokens that actually contain a digit after an element or closing paren
    if (!/(?:[A-Za-z)])\d/.test(token)) return token;
    // Strip optional leading stoichiometric coefficient when checking single-element guards
    const core = token.replace(/^\d{1,2}/, "");
    // Skip pure math tokens or generic variable names like A1, B2, P1, Q2, V1, F1, T1, R1, M1
    if (/^[A-Z]\d$/.test(core) && !/^(H2|O2|N2|F2|I2|S8|P4|C2|O3)$/.test(core)) {
      return token;
    }
    // Skip lowercase units like m2, cm3, km2, kg1, s2, h2 (case-sensitive so H2 hydrogen is preserved!)
    if (/^(?:mm|cm|dm|km|m|kg|g|s|h|min)\d$/.test(core)) return token;
    // Keep leading stoichiometric coefficient (e.g. "2" in "2H2O" or "2H2") normal, subscript only digits after element/paren
    return token.replace(/([A-Za-z)])(\d{1,2})/g, (_, prefix: string, digits: string) => {
      return `${prefix}${toUnicodeSub(digits)}`;
    });
  });

  // 5. Handle trailing atom counts inside closing parens already converted like Ca(OH)2 -> Ca(OH)₂
  s = s.replace(
    new RegExp(`(${CHEM_ELEMENTS_SRC}\\([A-Za-z₀-₉]+\\))(\\d{1,2})(?![A-Za-z0-9])`, "g"),
    (_, prefix: string, digits: string) => `${prefix}${toUnicodeSub(digits)}`
  );

  return s;
}

/**
 * Converts common LaTeX math and chemistry expressions into crisp, readable textbook Unicode notation.
 * Removes raw \text, corrupted tab-escaped `ext{...}`, `{ }`, `^`, and leaked CJK characters.
 */
export function cleanLatexToReadableMath(input: string): string {
  if (!input) return "";
  let s = stripForeignAndCorruptSymbols(input);

  // Fix JSON/AI double-escaping where `\text` turned into `<TAB>ext` or ` ext{...}`
  s = s.replace(/\text\b/g, "");
  s = s.replace(/(?<![A-Za-z])ext\s*\{([^{}]*)\}/g, "$1");
  s = s.replace(/(?<![A-Za-z])ext\s*(?=\((?:aq|g|s|l)\))/gi, "");
  s = s.replace(/(?<![A-Za-z])ext\s*(?=[A-Za-z\u0600-\u06FF])/g, (match, offset, full) => {
    // Only strip standalone "ext" right after a formula/space/arrow, NOT inside words
    const prev = offset > 0 ? full[offset - 1] : " ";
    if (/[\s(\\=]/.test(prev)) return "";
    return match;
  });

  // Unwrap display and inline LaTeX delimiters: \[...\], \(...\), $$...$$
  s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => ` ${String(inner).trim()} `);
  s = s.replace(/\\\(([\s\S]*?)\\\)/g, (_, inner) => String(inner).trim());
  s = s.replace(/\$\$([\s\S]*?)\$\$/g, (_, inner) => `\n${String(inner).trim()}\n`);

  // Single $...$ when it looks like math/chem
  s = s.replace(/(^|[^\\$])\$([^\s$][^$\n]{0,120}?[^\s$]|[^\s$])\$(?!\d)/g, "$1$2");

  // Unwrap \ce{...}, \pu{...}, \text{...}, \mathrm{...}, \mathbf{...}, etc. (multiple passes for nesting)
  for (let pass = 0; pass < 4; pass += 1) {
    s = s.replace(
      /\\(?:ce|pu|text|mathrm|mathbf|textbf|mathit|textit|mathsf|mathtt|mathcal|mathbb|operatorname|boxed|underline|overline|tag)\s*\{([^{}]*)\}/g,
      "$1"
    );
    s = s.replace(/\\[cdt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, num, den) => {
      const n = String(num).trim();
      const d = String(den).trim();
      if (n.length <= 4 && d.length <= 4 && !/[\s+\-]/.test(n) && !/[\s+\-]/.test(d)) {
        return `${n}/${d}`;
      }
      return `(${n} ÷ ${d})`;
    });
    s = s.replace(/\\sqrt\s*\[([^{}\]]*)\]\s*\{([^{}]*)\}/g, "($1)√($2)");
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)");
  }

  for (const [regex, replacement] of LATEX_SYMBOL_MAP) {
    s = s.replace(regex, replacement);
  }

  // Convert bracketed exponents like ^{2+}, ^{-5}, ^{2-}, ^{n}, ^{+1}
  s = s.replace(/\^\s*\{([^{}]+)\}/g, (_, exp: string) => {
    const cleaned = exp.replace(/\\(?:text|mathrm|ce)\s*/g, "").trim();
    const mapped = toUnicodeSup(cleaned);
    // If all chars mapped cleanly to superscript, return mapped; otherwise wrap gently
    if (mapped !== cleaned || /^[+\-−0-9nxyabci]+$/.test(cleaned)) {
      return mapped;
    }
    return mapped;
  });

  // Convert unbraced exponents & charges like Fe^2+, SO4^2-, x^2, 10^-5, e^-, H^+, m/s^2, x^n
  s = s.replace(
    /\^\s*([+\-−]?[0-9]{1,3}[+\-−]?|[+\-−]|[nxyabci])/g,
    (_, exp: string) => toUnicodeSup(exp.replace("−", "-"))
  );

  // Convert bracketed subscripts like _{2}, _{aq}, _{4}
  s = s.replace(/_\s*\{([^{}]+)\}/g, (_, sub: string) => {
    const cleaned = sub.replace(/\\(?:text|mathrm|ce)\s*/g, "").trim();
    if (/^(?:aq|g|s|l)$/i.test(cleaned)) {
      return `(${cleaned.toLowerCase()})`;
    }
    if (/^[0-9+\-−=()]+$/.test(cleaned)) {
      return toUnicodeSub(cleaned);
    }
    return cleaned;
  });

  // Convert simple numeric subscripts like H_2O, CO_2, SO_4, x_1
  s = s.replace(/([A-Za-z0-9)\u0600-\u06FF])_([0-9]{1,3})(?![A-Za-z])/g, (_, base: string, sub: string) => {
    return `${base}${toUnicodeSub(sub)}`;
  });

  // Normalize state-of-matter spacing: e.g. "( aq )" -> "(aq)"
  s = s.replace(/\(\s*(aq|g|s|l)\s*\)/gi, (_, state: string) => {
    const low = state.toLowerCase();
    return `(${low})`;
  });

  // Convert naked chemical formulas & ionic charges (H2O -> H₂O, Fe2+ -> Fe²⁺, etc.)
  s = formatNakedChemicalFormulas(s);

  // Clean stray escaped LaTeX commands & linebreaks
  s = s.replace(/\\([{}])/g, "$1");
  s = s.replace(/\\\\\s*/g, "\n");
  s = s.replace(/\\(?:text|mathrm|mathbf|textbf|mathit|textit|ce|pu|frac|sqrt)\b/gi, "");
  // Remove any remaining stray LaTeX backslash commands (e.g. \alpha leftovers or \quad)
  s = s.replace(/\\[A-Za-z]+/g, "");
  // Remove stray untranslated curly braces { } and stray carets ^
  s = s.replace(/[{}]/g, "");
  s = s.replace(/\^+/g, "");
  // Clean accidental double spaces caused by removals
  s = s.replace(/[ \t]{2,}/g, " ");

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

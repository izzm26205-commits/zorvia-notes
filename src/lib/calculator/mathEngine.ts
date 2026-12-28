// Safe recursive-descent math engine for Zorvia Notes Floating Calculator Suite.
// Zero eval() / new Function() usage.

export type AngleMode = "DEG" | "RAD";

export interface EvalOptions {
  angleMode?: AngleMode;
  variables?: Record<string, number>;
  ans?: number;
}

export interface ScientificConstant {
  symbol: string;
  name: string;
  value: number;
  unit: string;
}

export const SCIENTIFIC_CONSTANTS: ScientificConstant[] = [
  { symbol: "π", name: "Pi", value: Math.PI, unit: "" },
  { symbol: "e", name: "Euler's Number", value: Math.E, unit: "" },
  { symbol: "φ", name: "Golden Ratio", value: (1 + Math.sqrt(5)) / 2, unit: "" },
  { symbol: "c", name: "Speed of Light", value: 299792458, unit: "m/s" },
  { symbol: "g", name: "Standard Gravity", value: 9.80665, unit: "m/s²" },
  { symbol: "h", name: "Planck Constant", value: 6.62607015e-34, unit: "J·s" },
  { symbol: "NA", name: "Avogadro", value: 6.02214076e23, unit: "mol⁻¹" },
  { symbol: "R", name: "Gas Constant", value: 8.314462618, unit: "J/(mol·K)" },
];

const CONST_LOOKUP: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
  phi: (1 + Math.sqrt(5)) / 2,
  φ: (1 + Math.sqrt(5)) / 2,
  c: 299792458,
  g: 9.80665,
  h: 6.62607015e-34,
  na: 6.02214076e23,
  r: 8.314462618,
};

const FUNC_NAMES = new Set([
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "ln",
  "log",
  "sqrt",
  "cbrt",
  "abs",
  "exp",
  "floor",
  "ceil",
  "round",
  "fact",
  "ncr",
  "npr",
]);

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0) return NaN;
  if (Math.abs(n - Math.round(n)) > 1e-9) return NaN;
  const k = Math.round(n);
  if (k > 170) return Infinity;
  let acc = 1;
  for (let i = 2; i <= k; i++) acc *= i;
  return acc;
}

function nCr(n: number, r: number): number {
  if (n < 0 || r < 0 || r > n) return NaN;
  return Math.round(factorial(n) / (factorial(r) * factorial(n - r)));
}

function nPr(n: number, r: number): number {
  if (n < 0 || r < 0 || r > n) return NaN;
  return Math.round(factorial(n) / factorial(n - r));
}

type Token =
  | { type: "number"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" };

function normalizeExpr(raw: string): string {
  return raw
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/–/g, "-")
    .replace(/√\(/g, "sqrt(")
    .replace(/∛\(/g, "cbrt(")
    .replace(/√(\d+(\.\d+)?|[a-zA-Zπ]+)/g, "sqrt($1)")
    .replace(/∛(\d+(\.\d+)?|[a-zA-Zπ]+)/g, "cbrt($1)")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/sin⁻¹/g, "asin")
    .replace(/cos⁻¹/g, "acos")
    .replace(/tan⁻¹/g, "atan")
    .replace(/π/g, "pi")
    .replace(/φ/g, "phi");
}

function tokenize(input: string): Token[] {
  const s = normalizeExpr(input);
  const rawTokens: Token[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dotCount = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === ".") dotCount++;
        if (dotCount > 1) break;
        numStr += s[i++];
      }
      // Scientific notation e.g. 1.5e-4 (avoid treating standalone Euler 'e')
      if (i < s.length && (s[i] === "e" || s[i] === "E")) {
        const next = s[i + 1];
        const next2 = s[i + 2];
        if (
          /[0-9]/.test(next ?? "") ||
          ((next === "+" || next === "-") && /[0-9]/.test(next2 ?? ""))
        ) {
          numStr += s[i++];
          if (s[i] === "+" || s[i] === "-") numStr += s[i++];
          while (i < s.length && /[0-9]/.test(s[i])) numStr += s[i++];
        }
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error("Invalid number");
      rawTokens.push({ type: "number", value: val });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let id = "";
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) id += s[i++];
      rawTokens.push({ type: "ident", value: id });
      continue;
    }

    if (ch === "(") {
      rawTokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      rawTokens.push({ type: "rparen" });
      i++;
      continue;
    }
    if (ch === ",") {
      rawTokens.push({ type: "comma" });
      i++;
      continue;
    }
    if ("+-*/^%!".includes(ch)) {
      rawTokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected token: ${ch}`);
  }

  // Insert implicit multiplication tokens (e.g., 2pi, 3x, 2(3+4), (2)(3), 2sin(x))
  const tokens: Token[] = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const curr = rawTokens[idx];
    const prev = tokens[tokens.length - 1];
    if (prev) {
      const prevEndsValue =
        prev.type === "number" ||
        prev.type === "rparen" ||
        (prev.type === "op" && (prev.value === "!" || prev.value === "%")) ||
        (prev.type === "ident" && !FUNC_NAMES.has(prev.value.toLowerCase()));
      const currStartsValue =
        curr.type === "lparen" ||
        curr.type === "ident" ||
        curr.type === "number";
      if (prevEndsValue && currStartsValue) {
        tokens.push({ type: "op", value: "*" });
      }
    }
    tokens.push(curr);
  }
  return tokens;
}

export function evaluateExpression(
  expression: string,
  options: EvalOptions = {}
): number {
  const trimmed = expression.trim();
  if (!trimmed) return NaN;

  const angleMode = options.angleMode ?? "DEG";
  const toRad = (v: number) => (angleMode === "DEG" ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (angleMode === "DEG" ? (v * 180) / Math.PI : v);
  const vars = options.variables ?? {};
  const ans = options.ans ?? 0;

  const tokens = tokenize(trimmed);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (peek()?.type === "op" && (peek() as { value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { type: "op"; value: string }).value;
      const right = parseMulDiv();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parsePower();
    while (peek()?.type === "op" && (peek() as { value: string }).value.match(/^[*/]$/)) {
      const op = (consume() as { type: "op"; value: string }).value;
      const right = parsePower();
      left = op === "*" ? left * right : left / right;
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.type === "op" && (peek() as { value: string }).value === "^") {
      consume();
      const exp = parsePower(); // right-associative
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.type === "op" && (peek() as { value: string }).value === "+") {
      consume();
      return parseUnary();
    }
    if (peek()?.type === "op" && (peek() as { value: string }).value === "-") {
      consume();
      return -parseUnary();
    }
    return parsePostfix();
  };

  const parsePostfix = (): number => {
    let val = parsePrimary();
    while (peek()?.type === "op") {
      const op = (peek() as { type: "op"; value: string }).value;
      if (op === "!") {
        consume();
        val = factorial(val);
      } else if (op === "%") {
        consume();
        val = val / 100;
      } else {
        break;
      }
    }
    return val;
  };

  const callFunction = (name: string, args: number[]): number => {
    const fn = name.toLowerCase();
    const a = args[0] ?? NaN;
    const b = args[1] ?? NaN;
    switch (fn) {
      case "sin":
        return Math.sin(toRad(a));
      case "cos":
        return Math.cos(toRad(a));
      case "tan": {
        const rad = toRad(a);
        const c = Math.cos(rad);
        if (Math.abs(c) < 1e-12) return NaN;
        return Math.sin(rad) / c;
      }
      case "asin":
        return fromRad(Math.asin(a));
      case "acos":
        return fromRad(Math.acos(a));
      case "atan":
        return fromRad(Math.atan(a));
      case "sinh":
        return Math.sinh(a);
      case "cosh":
        return Math.cosh(a);
      case "tanh":
        return Math.tanh(a);
      case "ln":
        return Math.log(a);
      case "log":
        return Math.log10(a);
      case "sqrt":
        return Math.sqrt(a);
      case "cbrt":
        return Math.cbrt(a);
      case "abs":
        return Math.abs(a);
      case "exp":
        return Math.exp(a);
      case "floor":
        return Math.floor(a);
      case "ceil":
        return Math.ceil(a);
      case "round":
        return Math.round(a);
      case "fact":
        return factorial(a);
      case "ncr":
        return nCr(a, b);
      case "npr":
        return nPr(a, b);
      default:
        throw new Error(`Unknown function: ${name}`);
    }
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression");

    if (tok.type === "number") {
      consume();
      return tok.value;
    }

    if (tok.type === "lparen") {
      consume();
      const val = parseAddSub();
      if (peek()?.type === "rparen") consume();
      return val;
    }

    if (tok.type === "ident") {
      consume();
      const nameLower = tok.value.toLowerCase();

      if (peek()?.type === "lparen") {
        consume();
        const args: number[] = [];
        if (peek()?.type !== "rparen") {
          args.push(parseAddSub());
          while (peek()?.type === "comma") {
            consume();
            args.push(parseAddSub());
          }
        }
        if (peek()?.type === "rparen") consume();
        return callFunction(nameLower, args);
      }

      if (nameLower === "ans") return ans;
      if (tok.value in vars) return vars[tok.value];
      if (nameLower in vars) return vars[nameLower];
      if (nameLower in CONST_LOOKUP) return CONST_LOOKUP[nameLower];
      throw new Error(`Unknown symbol: ${tok.value}`);
    }

    throw new Error("Syntax error");
  };

  const result = parseAddSub();
  if (pos < tokens.length) {
    throw new Error("Unexpected trailing tokens");
  }
  if (!Number.isFinite(result)) return result;
  // Clean floating point noise like 0.30000000000000004 or sin(180)=1.2e-16
  if (Math.abs(result) < 1e-13) return 0;
  return Math.abs(result) > 1e-6 && Math.abs(result) < 1e12
    ? Number(result.toPrecision(12))
    : result;
}

export function formatCalcNumber(value: number): string {
  if (!Number.isFinite(value)) {
    if (Number.isNaN(value)) return "Math Error";
    return value > 0 ? "∞" : "-∞";
  }
  if (Object.is(value, -0) || Math.abs(value) < 1e-13) return "0";
  const abs = Math.abs(value);
  if (abs >= 1e11 || (abs > 0 && abs < 1e-6)) {
    return value.toExponential(6).replace(/\.?0+e/, "e");
  }
  return Number(value.toPrecision(10)).toString();
}

export interface FractionValue {
  num: number;
  den: number;
  sign: number;
}

/** Converts a decimal to an exact simplified fraction via continued fractions */
export function decimalToFraction(
  value: number,
  maxDen = 1000
): FractionValue | null {
  if (!Number.isFinite(value)) return null;
  if (Math.abs(value - Math.round(value)) < 1e-10) return null;
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value);

  let h1 = 1,
    h2 = 0;
  let k1 = 0,
    k2 = 1;
  let b = x;
  for (let i = 0; i < 16; i++) {
    const a = Math.floor(b);
    const auxH = a * h1 + h2;
    const auxK = a * k1 + k2;
    if (auxK > maxDen) break;
    h2 = h1;
    h1 = auxH;
    k2 = k1;
    k1 = auxK;
    if (Math.abs(x - h1 / k1) < 1e-9) {
      return k1 > 1 ? { num: sign * h1, den: k1, sign } : null;
    }
    const rem = b - a;
    if (rem < 1e-12) break;
    b = 1 / rem;
  }
  return k1 > 1 && Math.abs(x - h1 / k1) < 1e-6
    ? { num: sign * h1, den: k1, sign }
    : null;
}

export function solveQuadratic(a: number, b: number, c: number): string {
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) return Math.abs(c) < 1e-12 ? "Infinite solutions" : "No solution";
    return `x = ${formatCalcNumber(-c / b)}`;
  }
  const disc = b * b - 4 * a * c;
  if (disc > 1e-12) {
    const sq = Math.sqrt(disc);
    const x1 = (-b + sq) / (2 * a);
    const x2 = (-b - sq) / (2 * a);
    return `x₁ = ${formatCalcNumber(x1)}, x₂ = ${formatCalcNumber(x2)}`;
  }
  if (Math.abs(disc) <= 1e-12) {
    return `x = ${formatCalcNumber(-b / (2 * a))} (double)`;
  }
  const real = -b / (2 * a);
  const imag = Math.sqrt(-disc) / (2 * a);
  return `x = ${formatCalcNumber(real)} ± ${formatCalcNumber(Math.abs(imag))}i`;
}

export function solveLinear2x2(
  a1: number,
  b1: number,
  c1: number,
  a2: number,
  b2: number,
  c2: number
): string {
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-12) return "No unique solution (det = 0)";
  const x = (c1 * b2 - c2 * b1) / det;
  const y = (a1 * c2 - a2 * c1) / det;
  return `x = ${formatCalcNumber(x)}, y = ${formatCalcNumber(y)}`;
}

export type Matrix2x2 = [number, number, number, number]; // [a, b, c, d]

export function matrixDet2x2(m: Matrix2x2): number {
  return m[0] * m[3] - m[1] * m[2];
}

export function matrixAdd2x2(a: Matrix2x2, b: Matrix2x2): Matrix2x2 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];
}

export function matrixMul2x2(a: Matrix2x2, b: Matrix2x2): Matrix2x2 {
  return [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
  ];
}

export function matrixTranspose2x2(a: Matrix2x2): Matrix2x2 {
  return [a[0], a[2], a[1], a[3]];
}

export type BaseRadix = 2 | 8 | 10 | 16;

export function parseBigIntInBase(raw: string, base: BaseRadix): bigint {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned || cleaned === "-") return BigInt(0);
  const neg = cleaned.startsWith("-");
  const digits = neg ? cleaned.slice(1) : cleaned;
  const prefix = base === 16 ? "0x" : base === 8 ? "0o" : base === 2 ? "0b" : "";
  try {
    const val = BigInt(`${prefix}${digits}`);
    return neg ? -val : val;
  } catch {
    return BigInt(0);
  }
}

export function formatBigIntInBase(val: bigint, base: BaseRadix): string {
  const str = val.toString(base).toUpperCase();
  if (base === 2) {
    const neg = str.startsWith("-");
    const raw = neg ? str.slice(1) : str;
    const grouped = raw.replace(/\B(?=(\d{4})+(?!\d))/g, " ");
    return neg ? `-${grouped}` : grouped;
  }
  return str;
}

// ==========================================
// UNIT CONVERTER CATALOG
// ==========================================

export interface UnitDef {
  id: string;
  label: string;
  symbol: string;
  toBase: (v: number) => number;
  fromBase: (v: number) => number;
}

export interface UnitCategoryDef {
  id: string;
  label: string;
  labelAr: string;
  units: UnitDef[];
}

const lin = (id: string, label: string, symbol: string, factor: number): UnitDef => ({
  id,
  label,
  symbol,
  toBase: (v) => v * factor,
  fromBase: (v) => v / factor,
});

export const UNIT_CATEGORIES: UnitCategoryDef[] = [
  {
    id: "length",
    label: "Length",
    labelAr: "الطول",
    units: [
      lin("m", "Meter", "m", 1),
      lin("km", "Kilometer", "km", 1000),
      lin("cm", "Centimeter", "cm", 0.01),
      lin("mm", "Millimeter", "mm", 0.001),
      lin("mi", "Mile", "mi", 1609.344),
      lin("yd", "Yard", "yd", 0.9144),
      lin("ft", "Foot", "ft", 0.3048),
      lin("in", "Inch", "in", 0.0254),
    ],
  },
  {
    id: "mass",
    label: "Mass",
    labelAr: "الكتلة",
    units: [
      lin("kg", "Kilogram", "kg", 1),
      lin("g", "Gram", "g", 0.001),
      lin("mg", "Milligram", "mg", 1e-6),
      lin("t", "Metric Ton", "t", 1000),
      lin("lb", "Pound", "lb", 0.45359237),
      lin("oz", "Ounce", "oz", 0.028349523),
    ],
  },
  {
    id: "temp",
    label: "Temp",
    labelAr: "الحرارة",
    units: [
      { id: "c", label: "Celsius", symbol: "°C", toBase: (v) => v, fromBase: (v) => v },
      { id: "f", label: "Fahrenheit", symbol: "°F", toBase: (v) => ((v - 32) * 5) / 9, fromBase: (v) => (v * 9) / 5 + 32 },
      { id: "k", label: "Kelvin", symbol: "K", toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
    ],
  },
  {
    id: "area",
    label: "Area",
    labelAr: "المساحة",
    units: [
      lin("m2", "Square Meter", "m²", 1),
      lin("km2", "Square km", "km²", 1e6),
      lin("cm2", "Square cm", "cm²", 1e-4),
      lin("ha", "Hectare", "ha", 10000),
      lin("ac", "Acre", "ac", 4046.8564224),
      lin("ft2", "Square Foot", "ft²", 0.09290304),
    ],
  },
  {
    id: "volume",
    label: "Volume",
    labelAr: "الحجم",
    units: [
      lin("l", "Liter", "L", 1),
      lin("ml", "Milliliter", "mL", 0.001),
      lin("m3", "Cubic Meter", "m³", 1000),
      lin("gal", "US Gallon", "gal", 3.785411784),
      lin("cup", "Cup", "cup", 0.2365882365),
    ],
  },
  {
    id: "speed",
    label: "Speed",
    labelAr: "السرعة",
    units: [
      lin("mps", "m/s", "m/s", 1),
      lin("kph", "km/h", "km/h", 1 / 3.6),
      lin("mph", "mph", "mph", 0.44704),
      lin("kn", "Knot", "kn", 0.514444),
    ],
  },
  {
    id: "data",
    label: "Data",
    labelAr: "البيانات",
    units: [
      lin("b", "Byte", "B", 1),
      lin("kb", "Kilobyte", "KB", 1024),
      lin("mb", "Megabyte", "MB", 1024 ** 2),
      lin("gb", "Gigabyte", "GB", 1024 ** 3),
      lin("tb", "Terabyte", "TB", 1024 ** 4),
    ],
  },
  {
    id: "time",
    label: "Time",
    labelAr: "الزمن",
    units: [
      lin("s", "Second", "s", 1),
      lin("min", "Minute", "min", 60),
      lin("hr", "Hour", "h", 3600),
      lin("d", "Day", "d", 86400),
      lin("wk", "Week", "wk", 604800),
    ],
  },
  {
    id: "energy",
    label: "Energy",
    labelAr: "الطاقة",
    units: [
      lin("j", "Joule", "J", 1),
      lin("kj", "Kilojoule", "kJ", 1000),
      lin("cal", "Calorie", "cal", 4.184),
      lin("kcal", "Kilocalorie", "kcal", 4184),
      lin("kwh", "kWh", "kWh", 3.6e6),
    ],
  },
  {
    id: "angle",
    label: "Angle",
    labelAr: "الزاوية",
    units: [
      lin("deg", "Degree", "°", 1),
      lin("rad", "Radian", "rad", 180 / Math.PI),
      lin("grad", "Gradian", "gon", 0.9),
    ],
  },
];

export function convertUnitValue(
  categoryId: string,
  fromId: string,
  toId: string,
  value: number
): number {
  const cat = UNIT_CATEGORIES.find((c) => c.id === categoryId) ?? UNIT_CATEGORIES[0];
  const from = cat.units.find((u) => u.id === fromId) ?? cat.units[0];
  const to = cat.units.find((u) => u.id === toId) ?? cat.units[1] ?? cat.units[0];
  return to.fromBase(from.toBase(value));
}

export interface RgbColor {
  r: number; // 0-255
  g: number; // 0-255
  b: number; // 0-255
}

export interface HsvColor {
  h: number; // 0-360
  s: number; // 0-1
  v: number; // 0-1
}

export interface ColorSwatchPreset {
  hex: string;
  nameEn: string;
  nameAr: string;
}

export type ColorPresetCategory =
  | "primary"
  | "secondary"
  | "pastel"
  | "neon"
  | "metallic";

export const COLOR_PRESETS: Record<ColorPresetCategory, ColorSwatchPreset[]> = {
  primary: [
    { hex: "#0F172A", nameEn: "Obsidian Ink", nameAr: "حبر أسود" },
    { hex: "#334155", nameEn: "Graphite", nameAr: "جرافيت" },
    { hex: "#FFFFFF", nameEn: "Pure White", nameAr: "أبيض نقي" },
    { hex: "#DC2626", nameEn: "Crimson Red", nameAr: "أحمر قرمزي" },
    { hex: "#2563EB", nameEn: "Royal Blue", nameAr: "أزرق ملكي" },
    { hex: "#FACC15", nameEn: "Sun Yellow", nameAr: "أصفر مشرق" },
    { hex: "#16A34A", nameEn: "Emerald Green", nameAr: "أخضر زمردي" },
    { hex: "#000000", nameEn: "True Black", nameAr: "أسود داكن" },
  ],
  secondary: [
    { hex: "#7C3AED", nameEn: "Zorvia Violet", nameAr: "بنفسجي زورفيا" },
    { hex: "#9333EA", nameEn: "Amethyst", nameAr: "جمشت" },
    { hex: "#EA580C", nameEn: "Burnt Orange", nameAr: "برتقالي دافئ" },
    { hex: "#0891B2", nameEn: "Ocean Teal", nameAr: "أزرق مخضر" },
    { hex: "#DB2777", nameEn: "Magenta Rose", nameAr: "وردي فوشيا" },
    { hex: "#4F46E5", nameEn: "Deep Indigo", nameAr: "نيلي عميق" },
    { hex: "#059669", nameEn: "Forest Mint", nameAr: "نعناعي غامق" },
    { hex: "#92400E", nameEn: "Espresso Brown", nameAr: "بني داكن" },
  ],
  pastel: [
    { hex: "#C4B5FD", nameEn: "Soft Lavender", nameAr: "خزامى ناعم" },
    { hex: "#FBCFE8", nameEn: "Blush Pink", nameAr: "وردي باستيل" },
    { hex: "#BFDBFE", nameEn: "Baby Sky", nameAr: "سماوي فاتح" },
    { hex: "#BBF7D0", nameEn: "Soft Mint", nameAr: "نعناعي هادئ" },
    { hex: "#FEF08A", nameEn: "Butter Cream", nameAr: "أصفر كريمي" },
    { hex: "#FED7AA", nameEn: "Warm Peach", nameAr: "خوخي دافئ" },
    { hex: "#E2E8F0", nameEn: "Silver Mist", nameAr: "رمادي فاتح" },
    { hex: "#DDD6FE", nameEn: "Lilac Veil", nameAr: "ليلكي فاتح" },
  ],
  neon: [
    { hex: "#A3E635", nameEn: "Electric Lime", nameAr: "ليموني نيون" },
    { hex: "#22D3EE", nameEn: "Cyber Cyan", nameAr: "سماوي نيون" },
    { hex: "#F472B6", nameEn: "Hot Pink", nameAr: "وردي فسفوري" },
    { hex: "#FDE047", nameEn: "Laser Yellow", nameAr: "أصفر فسفوري" },
    { hex: "#FB923C", nameEn: "Fluorescent Coral", nameAr: "برتقالي نيون" },
    { hex: "#C084FC", nameEn: "Neon Purple", nameAr: "بنفسجي نيون" },
    { hex: "#4ADE80", nameEn: "Matrix Green", nameAr: "أخضر نيون" },
    { hex: "#F43F5E", nameEn: "Pulse Red", nameAr: "أحمر نيون" },
  ],
  metallic: [
    { hex: "#D4AF37", nameEn: "Royal Gold", nameAr: "ذهبي ملكي" },
    { hex: "#B87333", nameEn: "Burnished Copper", nameAr: "نحاسي لامع" },
    { hex: "#C0C0C0", nameEn: "Sterling Silver", nameAr: "فضي مصقول" },
    { hex: "#B76E79", nameEn: "Rose Gold", nameAr: "ذهبي وردي" },
    { hex: "#CD7F32", nameEn: "Antique Bronze", nameAr: "برونزي عتيق" },
    { hex: "#708090", nameEn: "Gunmetal Slate", nameAr: "معدني رمادي" },
    { hex: "#A78BFA", nameEn: "Titanium Violet", nameAr: "تيتانيوم بنفسجي" },
    { hex: "#38BDF8", nameEn: "Chrome Blue", nameAr: "كروم أزرق" },
  ],
};

export const QUICK_TOOLBAR_COLORS = [
  "#0F172A",
  "#7C3AED",
  "#2563EB",
  "#DC2626",
  "#16A34A",
  "#FACC15",
];

export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = cleaned[0] + cleaned[0];
    const g = cleaned[1] + cleaned[1];
    const b = cleaned[2] + cleaned[2];
    return `#${r}${g}${b}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHex(hex) ?? "#0F172A";
  const value = norm.slice(1);
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function rgbToHsv({ r, g, b }: RgbColor): HsvColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : delta / max;
  return { h, s, v: max };
}

export function hsvToRgb({ h, s, v }: HsvColor): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (hue < 60) {
    rn = c;
    gn = x;
  } else if (hue < 120) {
    rn = x;
    gn = c;
  } else if (hue < 180) {
    gn = c;
    bn = x;
  } else if (hue < 240) {
    gn = x;
    bn = c;
  } else if (hue < 300) {
    rn = x;
    bn = c;
  } else {
    rn = c;
    bn = x;
  }

  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  };
}

export function hexToHsv(hex: string): HsvColor {
  return rgbToHsv(hexToRgb(hex));
}

export function hsvToHex(hsv: HsvColor): string {
  return rgbToHex(hsvToRgb(hsv));
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function isLightColor(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.65;
}

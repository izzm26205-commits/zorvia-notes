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

export interface HslColor {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

export interface ColorSwatchPreset {
  hex: string;
  nameEn: string;
  nameAr: string;
}

export type ColorPresetCategory =
  | "classic"
  | "neon"
  | "pastel"
  | "academic"
  | "warm"
  | "cool"
  | "monochrome";

export const COLOR_CATEGORY_ORDER: ColorPresetCategory[] = [
  "classic",
  "neon",
  "pastel",
  "academic",
  "warm",
  "cool",
  "monochrome",
];

// 160 unique curated pen & highlighter colors across 7 categories
export const COLOR_PRESETS: Record<ColorPresetCategory, ColorSwatchPreset[]> = {
  classic: [
    { hex: "#0F172A", nameEn: "Obsidian Ink", nameAr: "حبر أوبسيديان" },
    { hex: "#1E3A8A", nameEn: "Fountain Navy", nameAr: "كحلي حبر" },
    { hex: "#2563EB", nameEn: "Royal Blue", nameAr: "أزرق ملكي" },
    { hex: "#0284C7", nameEn: "Azure Ink", nameAr: "أزرق سماوي" },
    { hex: "#DC2626", nameEn: "Crimson Red", nameAr: "أحمر قرمزي" },
    { hex: "#B91C1C", nameEn: "Ruby Ink", nameAr: "أحمر ياقوتي" },
    { hex: "#16A34A", nameEn: "Emerald Green", nameAr: "أخضر زمردي" },
    { hex: "#15803D", nameEn: "Forest Ink", nameAr: "أخضر غابي" },
    { hex: "#7C3AED", nameEn: "Zorvia Violet", nameAr: "بنفسجي زورفيا" },
    { hex: "#9333EA", nameEn: "Amethyst", nameAr: "جمشت" },
    { hex: "#4F46E5", nameEn: "Deep Indigo", nameAr: "نيلي عميق" },
    { hex: "#DB2777", nameEn: "Magenta Rose", nameAr: "وردي فوشيا" },
    { hex: "#E11D48", nameEn: "Berry Red", nameAr: "أحمر توتي" },
    { hex: "#EA580C", nameEn: "Burnt Orange", nameAr: "برتقالي داكن" },
    { hex: "#D97706", nameEn: "Amber Gold", nameAr: "كهرماني ذهبي" },
    { hex: "#CA8A04", nameEn: "Ochre Yellow", nameAr: "أصفر مغري" },
    { hex: "#FACC15", nameEn: "Sun Yellow", nameAr: "أصفر مشرق" },
    { hex: "#0D9488", nameEn: "Classic Teal", nameAr: "أزرق مخضر" },
    { hex: "#0891B2", nameEn: "Cerulean", nameAr: "أزرق سيروليان" },
    { hex: "#059669", nameEn: "Jade Green", nameAr: "أخضر يشب" },
    { hex: "#65A30D", nameEn: "Leaf Green", nameAr: "أخضر أوراق" },
    { hex: "#92400E", nameEn: "Espresso Brown", nameAr: "بني إسبريسو" },
    { hex: "#BE123C", nameEn: "Velvet Wine", nameAr: "عنابي مخملي" },
    { hex: "#6D28D9", nameEn: "Imperial Purple", nameAr: "بنفسجي ملكي" },
  ],
  neon: [
    { hex: "#FFFF00", nameEn: "Highlighter Yellow", nameAr: "أصفر فسفوري" },
    { hex: "#FDE047", nameEn: "Laser Yellow", nameAr: "أصفر ليزر" },
    { hex: "#FEF08A", nameEn: "Glow Lemon", nameAr: "ليموني متوهج" },
    { hex: "#D9F99D", nameEn: "Neon Citrus", nameAr: "حمضي نيون" },
    { hex: "#A3E635", nameEn: "Electric Lime", nameAr: "ليموني كهربائي" },
    { hex: "#84CC16", nameEn: "Volt Green", nameAr: "أخضر فولت" },
    { hex: "#4ADE80", nameEn: "Matrix Green", nameAr: "أخضر ماتريكس" },
    { hex: "#00FF7F", nameEn: "Spring Neon", nameAr: "أخضر ربيعي نيون" },
    { hex: "#34D399", nameEn: "Hyper Mint", nameAr: "نعناعي نيون" },
    { hex: "#2DD4BF", nameEn: "Plasma Teal", nameAr: "فيروزي بلازما" },
    { hex: "#00FFFF", nameEn: "Pure Cyan", nameAr: "سماوي نقي" },
    { hex: "#22D3EE", nameEn: "Cyber Cyan", nameAr: "سماوي سايبر" },
    { hex: "#38BDF8", nameEn: "Electric Sky", nameAr: "أزرق كهربائي" },
    { hex: "#60A5FA", nameEn: "Neon Blue", nameAr: "أزرق نيون" },
    { hex: "#818CF8", nameEn: "Hyper Indigo", nameAr: "نيلي نيون" },
    { hex: "#A78BFA", nameEn: "UV Violet", nameAr: "بنفسجي فوق بنفسجي" },
    { hex: "#C084FC", nameEn: "Neon Purple", nameAr: "بنفسجي نيون" },
    { hex: "#E879F9", nameEn: "Laser Fuchsia", nameAr: "فوشيا ليزر" },
    { hex: "#FF00FF", nameEn: "Pure Magenta", nameAr: "ماجنتا نقي" },
    { hex: "#F472B6", nameEn: "Hot Pink", nameAr: "وردي فسفوري" },
    { hex: "#FF2A85", nameEn: "Fluorescent Pink", nameAr: "وردي ساطع" },
    { hex: "#FB7185", nameEn: "Neon Coral", nameAr: "مرجاني نيون" },
    { hex: "#FF5722", nameEn: "Blaze Orange", nameAr: "برتقالي مشتعل" },
    { hex: "#FB923C", nameEn: "Glow Tangerine", nameAr: "يوسفي متوهج" },
  ],
  pastel: [
    { hex: "#FEE2E2", nameEn: "Mist Rose", nameAr: "وردي ضبابي" },
    { hex: "#FECACA", nameEn: "Blush Coral", nameAr: "مرجاني باستيل" },
    { hex: "#FBCFE8", nameEn: "Blush Pink", nameAr: "وردي خفيف" },
    { hex: "#F5D0FE", nameEn: "Cotton Candy", nameAr: "غزل البنات" },
    { hex: "#E9D5FF", nameEn: "Soft Lilac", nameAr: "ليلكي ناعم" },
    { hex: "#DDD6FE", nameEn: "Lilac Veil", nameAr: "حجاب ليلكي" },
    { hex: "#C4B5FD", nameEn: "Soft Lavender", nameAr: "خزامى ناعم" },
    { hex: "#C7D2FE", nameEn: "Periwinkle Mist", nameAr: "أزرق خزامي" },
    { hex: "#BFDBFE", nameEn: "Baby Sky", nameAr: "سماوي فاتح" },
    { hex: "#BAE6FD", nameEn: "Powder Blue", nameAr: "أزرق بودرة" },
    { hex: "#A5F3FC", nameEn: "Ice Aqua", nameAr: "أكوا ثلجي" },
    { hex: "#99F6E4", nameEn: "Seafoam Pastel", nameAr: "زبد البحر" },
    { hex: "#A7F3D0", nameEn: "Pastel Sage", nameAr: "ميرمية فاتح" },
    { hex: "#BBF7D0", nameEn: "Soft Mint", nameAr: "نعناعي هادئ" },
    { hex: "#DCFCE7", nameEn: "Dew Green", nameAr: "أخضر ندى" },
    { hex: "#ECFCCB", nameEn: "Matcha Cream", nameAr: "ماتشا كريمي" },
    { hex: "#FEF9C3", nameEn: "Vanilla Cream", nameAr: "فانيليا كريمي" },
    { hex: "#FEF3C7", nameEn: "Honey Milk", nameAr: "عسل حليبي" },
    { hex: "#FFEDD5", nameEn: "Apricot Haze", nameAr: "مشمشي ناعم" },
    { hex: "#FED7AA", nameEn: "Warm Peach", nameAr: "خوخي دافئ" },
    { hex: "#FFE4E6", nameEn: "Sakura Petal", nameAr: "بتلة ساكورا" },
    { hex: "#FDE68A", nameEn: "Buttercup", nameAr: "أصفر زبدي" },
    { hex: "#E0E7FF", nameEn: "Cloud Indigo", nameAr: "نيلي سحابي" },
    { hex: "#F3E8FF", nameEn: "Iris Whisper", nameAr: "همس السوسن" },
  ],
  academic: [
    { hex: "#1E293B", nameEn: "Drafting Slate", nameAr: "أردوازي هندسي" },
    { hex: "#0C4A6E", nameEn: "Blueprint Deep", nameAr: "أزرق مخططات عميق" },
    { hex: "#0369A1", nameEn: "CAD Cobalt", nameAr: "كوبالت هندسي" },
    { hex: "#1D4ED8", nameEn: "Technical Blue", nameAr: "أزرق تقني" },
    { hex: "#3730A3", nameEn: "Oxford Indigo", nameAr: "نيلي أكسفورد" },
    { hex: "#4338CA", nameEn: "Formula Violet", nameAr: "بنفسجي معادلات" },
    { hex: "#0F766E", nameEn: "Lab Teal", nameAr: "فيروزي مختبر" },
    { hex: "#047857", nameEn: "Calculus Green", nameAr: "أخضر تفاضل" },
    { hex: "#166534", nameEn: "Chalkboard Green", nameAr: "أخضر سبورة" },
    { hex: "#3F6212", nameEn: "Botany Olive", nameAr: "زيتوني نباتي" },
    { hex: "#991B1B", nameEn: "Grading Red", nameAr: "أحمر تصحيح" },
    { hex: "#9F1239", nameEn: "Margin Crimson", nameAr: "قرمزي هوامش" },
    { hex: "#C2410C", nameEn: "Annotation Rust", nameAr: "صدأ تعليقات" },
    { hex: "#B45309", nameEn: "Theorem Amber", nameAr: "كهرماني نظريات" },
    { hex: "#A16207", nameEn: "Divider Brass", nameAr: "نحاسي فواصل" },
    { hex: "#5B21B6", nameEn: "Lecture Plum", nameAr: "برقوقي محاضرات" },
    { hex: "#86198F", nameEn: "Footnote Orchid", nameAr: "أوركيد حواشي" },
    { hex: "#155E75", nameEn: "Vector Cyan", nameAr: "سماوي متجهات" },
    { hex: "#1E40AF", nameEn: "Staedtler Blue", nameAr: "أزرق رسم هندسي" },
    { hex: "#312E81", nameEn: "Midnight Ink", nameAr: "حبر منتصف الليل" },
    { hex: "#7F1D1D", nameEn: "Archive Maroon", nameAr: "خمري أرشيف" },
    { hex: "#14532D", nameEn: "Ivy Academic", nameAr: "أخضر أكاديمي" },
    { hex: "#334155", nameEn: "HB Graphite", nameAr: "جرافيت HB" },
    { hex: "#475569", nameEn: "2H Drafting Lead", nameAr: "رصاص 2H" },
  ],
  warm: [
    { hex: "#451A03", nameEn: "Dark Roast", nameAr: "تحميص داكن" },
    { hex: "#78350F", nameEn: "Roasted Chestnut", nameAr: "كستنائي محمص" },
    { hex: "#713F12", nameEn: "Raw Umber", nameAr: "بني أومبر" },
    { hex: "#854D0E", nameEn: "Antique Bronze", nameAr: "برونزي عتيق" },
    { hex: "#B8860B", nameEn: "Warm Ochre", nameAr: "مغري دافئ" },
    { hex: "#D4AF37", nameEn: "Royal Gold", nameAr: "ذهبي ملكي" },
    { hex: "#EAB308", nameEn: "Sahara Sand", nameAr: "رمال الصحراء" },
    { hex: "#F59E0B", nameEn: "Marigold Sun", nameAr: "قطيفة مشمسة" },
    { hex: "#F97316", nameEn: "Tangerine Clay", nameAr: "طين يوسفي" },
    { hex: "#C2613A", nameEn: "Terracotta", nameAr: "تيراكوتا" },
    { hex: "#B87333", nameEn: "Burnished Copper", nameAr: "نحاسي مصقول" },
    { hex: "#CD7F32", nameEn: "Cinnamon Spice", nameAr: "قرفة دافئة" },
    { hex: "#9A3412", nameEn: "Burnt Sienna", nameAr: "سيينا محروقة" },
    { hex: "#7C2D12", nameEn: "Redwood Bark", nameAr: "لحاء الخشب الأحمر" },
    { hex: "#881337", nameEn: "Mahogany Wine", nameAr: "ماهوجني عنابي" },
    { hex: "#B76E79", nameEn: "Rose Gold", nameAr: "ذهبي وردي" },
    { hex: "#D9777F", nameEn: "Dusty Clay", nameAr: "طين وردي" },
    { hex: "#C08457", nameEn: "Caramel Latte", nameAr: "كراميل لاتيه" },
    { hex: "#A67B5B", nameEn: "Desert Taupe", nameAr: "بني رمادي صحراوي" },
    { hex: "#8B5A2B", nameEn: "Saddle Leather", nameAr: "جلد طبيعي" },
    { hex: "#6B4423", nameEn: "Walnut Wood", nameAr: "خشب الجوز" },
    { hex: "#5C4033", nameEn: "Cocoa Bean", nameAr: "حبة كاكاو" },
    { hex: "#D6B28E", nameEn: "Kraft Linen", nameAr: "كتان كرافت" },
    { hex: "#E6C7A8", nameEn: "Sandstone", nameAr: "حجر رملي" },
  ],
  cool: [
    { hex: "#042F2E", nameEn: "Abyssal Teal", nameAr: "فيروزي الأعماق" },
    { hex: "#134E4A", nameEn: "Deep Lagoon", nameAr: "بحيرة عميقة" },
    { hex: "#115E59", nameEn: "Tropical Teal", nameAr: "فيروزي استوائي" },
    { hex: "#14B8A6", nameEn: "Aegean Sea", nameAr: "بحر إيجة" },
    { hex: "#5EEAD4", nameEn: "Shallow Reef", nameAr: "شعاب ضحلة" },
    { hex: "#083344", nameEn: "Mariana Blue", nameAr: "أزرق ماريانا" },
    { hex: "#164E63", nameEn: "Nordic Fjord", nameAr: "مضيق نورديك" },
    { hex: "#0E7490", nameEn: "Pacific Slate", nameAr: "أردوازي المحيط" },
    { hex: "#06B6D4", nameEn: "Bright Aqua", nameAr: "أكوا ساطع" },
    { hex: "#67E8F9", nameEn: "Glacier Ice", nameAr: "جليد قطبي" },
    { hex: "#082F49", nameEn: "Deep Ocean", nameAr: "محيط عميق" },
    { hex: "#075985", nameEn: "Steel Wave", nameAr: "موجة فولاذية" },
    { hex: "#036696", nameEn: "Mediterranean", nameAr: "أزرق متوسطي" },
    { hex: "#0EA5E9", nameEn: "Sky Horizon", nameAr: "أفق السماء" },
    { hex: "#7DD3FC", nameEn: "Morning Mist", nameAr: "ضباب الصباح" },
    { hex: "#172554", nameEn: "Abyss Navy", nameAr: "كحلي الأعماق" },
    { hex: "#1D3557", nameEn: "Harbor Blue", nameAr: "أزرق الميناء" },
    { hex: "#3B82F6", nameEn: "Clear Azure", nameAr: "لازوردي صافي" },
    { hex: "#93C5FD", nameEn: "Frost Blue", nameAr: "أزرق صقيعي" },
    { hex: "#2E1065", nameEn: "Cosmic Indigo", nameAr: "نيلي كوني" },
    { hex: "#4C1D95", nameEn: "Twilight Iris", nameAr: "سوسن الشفق" },
    { hex: "#6366F1", nameEn: "Storm Periwinkle", nameAr: "أزرق عاصف" },
    { hex: "#8B5CF6", nameEn: "Aurora Violet", nameAr: "بنفسجي شفق" },
    { hex: "#312E4B", nameEn: "Arctic Dusk", nameAr: "غسق قطبي" },
  ],
  monochrome: [
    { hex: "#000000", nameEn: "True Black", nameAr: "أسود خالص" },
    { hex: "#0B0D12", nameEn: "OLED Black", nameAr: "أسود OLED" },
    { hex: "#111827", nameEn: "Carbon", nameAr: "كربون" },
    { hex: "#1F2937", nameEn: "Charcoal", nameAr: "فحمي" },
    { hex: "#374151", nameEn: "Iron Gray", nameAr: "رمادي حديدي" },
    { hex: "#4B5563", nameEn: "Gunmetal", nameAr: "معدني داكن" },
    { hex: "#6B7280", nameEn: "Neutral Gray", nameAr: "رمادي محايد" },
    { hex: "#708090", nameEn: "Steel Slate", nameAr: "أردوازي فولاذي" },
    { hex: "#9CA3AF", nameEn: "Ash Gray", nameAr: "رمادي رمادي" },
    { hex: "#A8A29E", nameEn: "Warm Stone", nameAr: "حجر دافئ" },
    { hex: "#C0C0C0", nameEn: "Sterling Silver", nameAr: "فضي مصقول" },
    { hex: "#D1D5DB", nameEn: "Soft Silver", nameAr: "فضي ناعم" },
    { hex: "#E2E8F0", nameEn: "Silver Mist", nameAr: "ضباب فضي" },
    { hex: "#F1F5F9", nameEn: "Cloud Gray", nameAr: "رمادي سحابي" },
    { hex: "#F8FAFC", nameEn: "Paper White", nameAr: "أبيض ورقي" },
    { hex: "#FFFFFF", nameEn: "Pure White", nameAr: "أبيض نقي" },
  ],
};

export const TOTAL_PRESET_COLORS = COLOR_CATEGORY_ORDER.reduce(
  (sum, cat) => sum + COLOR_PRESETS[cat].length,
  0
);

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

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = ln - c / 2;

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

export function hexToHsl(hex: string): HslColor {
  return rgbToHsl(hexToRgb(hex));
}

export function hslToHex(hsl: HslColor): string {
  return rgbToHex(hslToRgb(hsl));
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

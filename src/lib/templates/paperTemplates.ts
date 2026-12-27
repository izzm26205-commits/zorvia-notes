import type { PageOrientation } from "@/lib/db/zorviaDb";

export type PaperTemplateCategory = "essentials" | "grids" | "study" | "planners";

export interface PaperTemplateDef {
  id: string;
  category: PaperTemplateCategory;
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
}

export interface PaperColorPreset {
  id: string;
  hex: string;
  nameEn: string;
  nameAr: string;
  isDark: boolean;
}

export const PAPER_COLORS: PaperColorPreset[] = [
  {
    id: "crisp-white",
    hex: "#FFFFFF",
    nameEn: "Crisp White",
    nameAr: "أبيض نقي",
    isDark: false,
  },
  {
    id: "warm-ivory",
    hex: "#FAF6EE",
    nameEn: "Warm Ivory",
    nameAr: "عاجي دافئ",
    isDark: false,
  },
  {
    id: "cool-mist",
    hex: "#F1F5F9",
    nameEn: "Cool Mist",
    nameAr: "ضبابي بارد",
    isDark: false,
  },
  {
    id: "midnight-slate",
    hex: "#181426",
    nameEn: "Midnight Paper",
    nameAr: "ورق منتصف الليل",
    isDark: true,
  },
  {
    id: "oled-obsidian",
    hex: "#0A0714",
    nameEn: "OLED Dark",
    nameAr: "داكن OLED",
    isDark: true,
  },
];

export const PAPER_TEMPLATES: PaperTemplateDef[] = [
  {
    id: "blank",
    category: "essentials",
    nameEn: "Blank",
    nameAr: "فارغ",
    descEn: "Clean open canvas for freehand sketching",
    descAr: "صفحة بيضاء حرة للرسم والتدوين",
  },
  {
    id: "lined",
    category: "essentials",
    nameEn: "Lined Paper",
    nameAr: "ورق مسطر",
    descEn: "Classic evenly spaced horizontal rules",
    descAr: "أسطر أفقية متساوية المسافات",
  },
  {
    id: "college-ruled",
    category: "essentials",
    nameEn: "College Ruled",
    nameAr: "تسطير جامعي",
    descEn: "Narrow spacing with vertical margin line",
    descAr: "تسطير ضيق مع هامش رأسي",
  },
  {
    id: "wide-ruled",
    category: "essentials",
    nameEn: "Wide Ruled",
    nameAr: "تسطير واسع",
    descEn: "Generous line height for large handwriting",
    descAr: "مسافات واسعة مريحة للكتابة",
  },
  {
    id: "dot-grid",
    category: "grids",
    nameEn: "Dot Grid",
    nameAr: "شبكة نقطية",
    descEn: "Subtle dot matrix for bullet journaling",
    descAr: "نقاط هادئة للتنظيم والرسوم",
  },
  {
    id: "grid",
    category: "grids",
    nameEn: "Square Grid",
    nameAr: "مربعات",
    descEn: "Crisp 5mm square graph grid",
    descAr: "شبكة مربعات دقيقة للرسوم البيانية",
  },
  {
    id: "math-grid",
    category: "grids",
    nameEn: "Engineering Math",
    nameAr: "شبكة رياضيات هندسية",
    descEn: "Major and minor axes with header block",
    descAr: "شبكة رئيسية وفرعية للمعادلات",
  },
  {
    id: "cornell",
    category: "study",
    nameEn: "Cornell Notes",
    nameAr: "ملاحظات كورنيل",
    descEn: "Cue column, main notes, and summary footer",
    descAr: "عمود الأفكار، الملاحظات، والملخص",
  },
  {
    id: "meeting-notes",
    category: "study",
    nameEn: "Meeting Notes",
    nameAr: "ملاحظات اجتماع",
    descEn: "Agenda header, key points, and action items",
    descAr: "عنوان، نقاط نقاش، ومهام متابعة",
  },
  {
    id: "music-staff",
    category: "study",
    nameEn: "Music Staff",
    nameAr: "نوتة موسيقية",
    descEn: "Five-line staves for musical composition",
    descAr: "مدرجات خماسية لكتابة النوتات",
  },
  {
    id: "checklist",
    category: "planners",
    nameEn: "To-Do Checklist",
    nameAr: "قائمة مهام",
    descEn: "Ruled lines paired with crisp checkboxes",
    descAr: "أسطر مزودة بمربعات اختيار للمهام",
  },
  {
    id: "daily-planner",
    category: "planners",
    nameEn: "Daily Planner",
    nameAr: "مخطط يومي",
    descEn: "Top priorities, hourly schedule, and notes",
    descAr: "الأولويات، الجدول الزمني، والملاحظات",
  },
];

export function getTemplateById(templateId?: string | null): PaperTemplateDef {
  return (
    PAPER_TEMPLATES.find((tpl) => tpl.id === templateId) ?? PAPER_TEMPLATES[1]
  );
}

export function isDarkPaperColor(hex?: string | null): boolean {
  if (!hex) return false;
  const preset = PAPER_COLORS.find(
    (c) => c.hex.toLowerCase() === hex.toLowerCase()
  );
  if (preset) return preset.isDark;
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

export function getPageDimensions(orientation: PageOrientation = "portrait"): {
  width: number;
  height: number;
} {
  // Standard A4-ratio logical coordinates ready for Canvas & Pen engine
  return orientation === "landscape"
    ? { width: 1123, height: 794 }
    : { width: 794, height: 1123 };
}

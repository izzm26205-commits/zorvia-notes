export type CoverCategory = "minimalist" | "gradient" | "leather" | "academic";

export interface NotebookCoverDesign {
  id: string;
  category: CoverCategory;
  nameEn: string;
  nameAr: string;
  primaryColor: string;
  spineColor: string;
  accentColor: string;
  textColor: string;
  subtextColor: string;
  backgroundCss: string;
  pattern: "none" | "dots" | "grid" | "lines" | "leather" | "linen" | "blueprint";
}

export const NOTEBOOK_COVERS: NotebookCoverDesign[] = [
  // Minimalist (3)
  {
    id: "frost-minimal",
    category: "minimalist",
    nameEn: "Frost Minimal",
    nameAr: "أبيض ضبابي",
    primaryColor: "#EEF2F7",
    spineColor: "#CBD5E1",
    accentColor: "#6366F1",
    textColor: "#0F172A",
    subtextColor: "#475569",
    backgroundCss: "linear-gradient(145deg, #F8FAFC 0%, #E2E8F0 100%)",
    pattern: "none",
  },
  {
    id: "slate-mono",
    category: "minimalist",
    nameEn: "Obsidian Slate",
    nameAr: "رمادي سبجي",
    primaryColor: "#1E293B",
    spineColor: "#0F172A",
    accentColor: "#94A3B8",
    textColor: "#F8FAFC",
    subtextColor: "#CBD5E1",
    backgroundCss: "linear-gradient(155deg, #334155 0%, #0F172A 100%)",
    pattern: "none",
  },
  {
    id: "blush-ceramic",
    category: "minimalist",
    nameEn: "Sand Ceramic",
    nameAr: "خزف رملي",
    primaryColor: "#F5E8DC",
    spineColor: "#D6BFA9",
    accentColor: "#B45309",
    textColor: "#3F2A1D",
    subtextColor: "#7C5A43",
    backgroundCss: "linear-gradient(145deg, #FCF6F0 0%, #EBD8C7 100%)",
    pattern: "dots",
  },

  // Gradient (3)
  {
    id: "cosmic-violet",
    category: "gradient",
    nameEn: "Cosmic Violet",
    nameAr: "بنفسجي كوني",
    primaryColor: "#6D28D9",
    spineColor: "#4C1D95",
    accentColor: "#DDD6FE",
    textColor: "#FFFFFF",
    subtextColor: "#EDE9FE",
    backgroundCss:
      "linear-gradient(135deg, #8B5CF6 0%, #6D28D9 48%, #312E81 100%)",
    pattern: "none",
  },
  {
    id: "ocean-aurora",
    category: "gradient",
    nameEn: "Ocean Aurora",
    nameAr: "شفق المحيط",
    primaryColor: "#0284C7",
    spineColor: "#075985",
    accentColor: "#A5F3FC",
    textColor: "#FFFFFF",
    subtextColor: "#E0F2FE",
    backgroundCss:
      "linear-gradient(135deg, #06B6D4 0%, #0284C7 52%, #1E3A8A 100%)",
    pattern: "none",
  },
  {
    id: "sunset-ember",
    category: "gradient",
    nameEn: "Sunset Ember",
    nameAr: "جمر الغروب",
    primaryColor: "#EA580C",
    spineColor: "#9A3412",
    accentColor: "#FDE68A",
    textColor: "#FFFFFF",
    subtextColor: "#FFEDD5",
    backgroundCss:
      "linear-gradient(135deg, #F59E0B 0%, #EA580C 48%, #BE123C 100%)",
    pattern: "none",
  },

  // Leather (3)
  {
    id: "espresso-leather",
    category: "leather",
    nameEn: "Espresso Leather",
    nameAr: "جلد إسبريسو",
    primaryColor: "#4A2C2A",
    spineColor: "#2C1816",
    accentColor: "#D4AF37",
    textColor: "#FDF4E3",
    subtextColor: "#E5C9A8",
    backgroundCss: "linear-gradient(150deg, #5C3A31 0%, #331D18 100%)",
    pattern: "leather",
  },
  {
    id: "emerald-executive",
    category: "leather",
    nameEn: "Emerald Hide",
    nameAr: "جلد زمردي",
    primaryColor: "#065F46",
    spineColor: "#064E3B",
    accentColor: "#FCD34D",
    textColor: "#ECFDF5",
    subtextColor: "#A7F3D0",
    backgroundCss: "linear-gradient(150deg, #047857 0%, #022C22 100%)",
    pattern: "leather",
  },
  {
    id: "burgundy-classic",
    category: "leather",
    nameEn: "Burgundy Classic",
    nameAr: "عنابي كلاسيكي",
    primaryColor: "#7F1D1D",
    spineColor: "#450A0A",
    accentColor: "#F3D299",
    textColor: "#FFF1F2",
    subtextColor: "#FECDD3",
    backgroundCss: "linear-gradient(150deg, #991B1B 0%, #4C0519 100%)",
    pattern: "leather",
  },

  // Academic (3)
  {
    id: "oxford-grid",
    category: "academic",
    nameEn: "Oxford Grid",
    nameAr: "شبكة أكسفورد",
    primaryColor: "#1E3A5F",
    spineColor: "#10233B",
    accentColor: "#93C5FD",
    textColor: "#F0F9FF",
    subtextColor: "#BAE6FD",
    backgroundCss: "linear-gradient(145deg, #1E40AF 0%, #172554 100%)",
    pattern: "grid",
  },
  {
    id: "architect-blueprint",
    category: "academic",
    nameEn: "Blueprint Studio",
    nameAr: "مخطط هندسي",
    primaryColor: "#0F4C81",
    spineColor: "#082F49",
    accentColor: "#E0F2FE",
    textColor: "#FFFFFF",
    subtextColor: "#BAE6FD",
    backgroundCss: "linear-gradient(145deg, #0369A1 0%, #0C4A6E 100%)",
    pattern: "blueprint",
  },
  {
    id: "botanical-linen",
    category: "academic",
    nameEn: "Sage Linen",
    nameAr: "كتان عشبي",
    primaryColor: "#4D6B53",
    spineColor: "#334A38",
    accentColor: "#FEF3C7",
    textColor: "#F7FEE7",
    subtextColor: "#D9F99D",
    backgroundCss: "linear-gradient(145deg, #5A7A61 0%, #2F4434 100%)",
    pattern: "linen",
  },
];

export const FOLDER_COLOR_PRESETS = [
  { id: "violet", hex: "#7C3AED", nameEn: "Violet", nameAr: "بنفسجي" },
  { id: "indigo", hex: "#4F46E5", nameEn: "Indigo", nameAr: "نيلي" },
  { id: "sky", hex: "#0284C7", nameEn: "Sky", nameAr: "سماوي" },
  { id: "teal", hex: "#0D9488", nameEn: "Teal", nameAr: "فيروزي" },
  { id: "emerald", hex: "#059669", nameEn: "Emerald", nameAr: "زمردي" },
  { id: "amber", hex: "#D97706", nameEn: "Amber", nameAr: "كهرماني" },
  { id: "orange", hex: "#EA580C", nameEn: "Orange", nameAr: "برتقالي" },
  { id: "rose", hex: "#E11D48", nameEn: "Rose", nameAr: "وردي" },
  { id: "pink", hex: "#DB2777", nameEn: "Magenta", nameAr: "فوشيا" },
  { id: "slate", hex: "#64748B", nameEn: "Slate", nameAr: "رمادي" },
];

export const SUBJECT_TAG_PRESETS = [
  { en: "University", ar: "الجامعة" },
  { en: "Mathematics", ar: "الرياضيات" },
  { en: "Physics", ar: "الفيزياء" },
  { en: "Computer Science", ar: "علوم الحاسب" },
  { en: "Medicine", ar: "الطب" },
  { en: "Languages", ar: "اللغات" },
  { en: "Business", ar: "الأعمال" },
  { en: "Design", ar: "التصميم" },
  { en: "Personal", ar: "شخصي" },
  { en: "Journal", ar: "مذكرات" },
];

export function getCoverById(coverId?: string | null): NotebookCoverDesign {
  return (
    NOTEBOOK_COVERS.find((c) => c.id === coverId) ?? NOTEBOOK_COVERS[3]
  );
}

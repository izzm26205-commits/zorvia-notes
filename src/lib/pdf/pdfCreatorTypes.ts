export const A4_WIDTH = 794; // logical px (96 DPI equivalent of 210mm)
export const A4_HEIGHT = 1123; // logical px (96 DPI equivalent of 297mm)
export const A4_MM_WIDTH = 210;
export const A4_MM_HEIGHT = 297;

export type PdfThemeId =
  | "modern-indigo"
  | "classic-white"
  | "warm-academic"
  | "emerald-notes"
  | "slate-executive";

export interface PdfThemePalette {
  id: PdfThemeId;
  labelAr: string;
  labelEn: string;
  pageBg: string;
  surfaceBg: string;
  primary: string;
  primaryDark: string;
  accent: string;
  headingText: string;
  bodyText: string;
  mutedText: string;
  border: string;
  tableHeaderBg: string;
  tableHeaderText: string;
  tableAltRow: string;
  calloutBg: string;
  calloutBorder: string;
  swatch: string;
}

export const PDF_THEMES: PdfThemePalette[] = [
  {
    id: "modern-indigo",
    labelAr: "أكاديمي عصري",
    labelEn: "Modern Indigo",
    pageBg: "#FFFFFF",
    surfaceBg: "#F8F7FF",
    primary: "#5B21B6",
    primaryDark: "#311068",
    accent: "#2563EB",
    headingText: "#1E1B4B",
    bodyText: "#1E293B",
    mutedText: "#64748B",
    border: "#DDD6FE",
    tableHeaderBg: "#4C1D95",
    tableHeaderText: "#FFFFFF",
    tableAltRow: "#F5F3FF",
    calloutBg: "#EEF2FF",
    calloutBorder: "#6366F1",
    swatch: "linear-gradient(135deg, #5B21B6, #2563EB)",
  },
  {
    id: "classic-white",
    labelAr: "كلاسيكي رسمي",
    labelEn: "Classic Formal",
    pageBg: "#FFFFFF",
    surfaceBg: "#F8FAFC",
    primary: "#0F172A",
    primaryDark: "#020617",
    accent: "#334155",
    headingText: "#0F172A",
    bodyText: "#1E293B",
    mutedText: "#64748B",
    border: "#CBD5E1",
    tableHeaderBg: "#1E293B",
    tableHeaderText: "#FFFFFF",
    tableAltRow: "#F8FAFC",
    calloutBg: "#F1F5F9",
    calloutBorder: "#0F172A",
    swatch: "linear-gradient(135deg, #0F172A, #475569)",
  },
  {
    id: "warm-academic",
    labelAr: "ورق دافئ",
    labelEn: "Warm Paper",
    pageBg: "#FFFDF7",
    surfaceBg: "#FAF4E6",
    primary: "#92400E",
    primaryDark: "#451A03",
    accent: "#D97706",
    headingText: "#451A03",
    bodyText: "#292524",
    mutedText: "#78716C",
    border: "#E7DCC8",
    tableHeaderBg: "#78350F",
    tableHeaderText: "#FFFBEB",
    tableAltRow: "#FEF7E8",
    calloutBg: "#FFFBEB",
    calloutBorder: "#D97706",
    swatch: "linear-gradient(135deg, #92400E, #D97706)",
  },
  {
    id: "emerald-notes",
    labelAr: "زمردي علمي",
    labelEn: "Emerald Science",
    pageBg: "#FFFFFF",
    surfaceBg: "#F0FDF9",
    primary: "#047857",
    primaryDark: "#064E3B",
    accent: "#0D9488",
    headingText: "#064E3B",
    bodyText: "#1F2937",
    mutedText: "#6B7280",
    border: "#A7F3D0",
    tableHeaderBg: "#065F46",
    tableHeaderText: "#FFFFFF",
    tableAltRow: "#ECFDF5",
    calloutBg: "#ECFDF5",
    calloutBorder: "#10B981",
    swatch: "linear-gradient(135deg, #047857, #0D9488)",
  },
  {
    id: "slate-executive",
    labelAr: "أزرق احترافي",
    labelEn: "Executive Blue",
    pageBg: "#FFFFFF",
    surfaceBg: "#F0F9FF",
    primary: "#0369A1",
    primaryDark: "#0C4A6E",
    accent: "#0284C7",
    headingText: "#0C4A6E",
    bodyText: "#1E293B",
    mutedText: "#64748B",
    border: "#BAE6FD",
    tableHeaderBg: "#0C4A6E",
    tableHeaderText: "#FFFFFF",
    tableAltRow: "#F0F9FF",
    calloutBg: "#E0F2FE",
    calloutBorder: "#0284C7",
    swatch: "linear-gradient(135deg, #0369A1, #0EA5E9)",
  },
];

export function getPdfTheme(themeId: PdfThemeId): PdfThemePalette {
  return PDF_THEMES.find((t) => t.id === themeId) ?? PDF_THEMES[0];
}

export type ManualTextBlockType =
  | "heading"
  | "subheading"
  | "paragraph"
  | "bullet-list"
  | "numbered-list"
  | "callout";

export interface ManualTextBlock {
  id: string;
  type: ManualTextBlockType;
  content: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  color: string;
  align: "right" | "center" | "left";
  bold: boolean;
  zIndex: number;
}

export interface ManualImageElement {
  id: string;
  name: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadius: number;
  showBorder: boolean;
  showShadow: boolean;
  caption?: string;
  lockAspect: boolean;
  zIndex: number;
}

export interface ManualPdfPage {
  id: string;
  textBlocks: ManualTextBlock[];
  images: ManualImageElement[];
}

export interface ManualPdfDocument {
  docTitle: string;
  subtitle?: string;
  author?: string;
  dir: "rtl" | "ltr";
  themeId: PdfThemeId;
  showHeader: boolean;
  showPageNumbers: boolean;
  marginPx: number;
  pages: ManualPdfPage[];
}

export interface AiPdfTable {
  headers: string[];
  rows: string[][];
}

export interface AiPdfResolvedImage {
  url: string;
  dataUrl: string;
  caption: string;
  credit?: string;
  naturalWidth: number;
  naturalHeight: number;
}

export interface AiPdfSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: AiPdfTable;
  callout?: string;
  imageKeywords?: string;
  imageCaption?: string;
  imageLayout?: "side-right" | "side-left" | "wide";
  image?: AiPdfResolvedImage;
}

export interface AiPdfDocument {
  title: string;
  subtitle: string;
  category: string;
  summary: string;
  keyTakeaways: string[];
  dir: "rtl" | "ltr";
  includeImages: boolean;
  targetPages?: number;
  themeId: PdfThemeId;
  sections: AiPdfSection[];
  sources?: string[];
  activeModels: string[];
  createdAt: number;
}

export interface GeneratedPdfResult {
  blob: Blob;
  fileName: string;
  pageCount: number;
  previewDataUrls: string[];
}

export function sanitizePdfFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
  return cleaned || "Zorvia-Document";
}

export function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

export function createCreatorId(prefix = "el"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

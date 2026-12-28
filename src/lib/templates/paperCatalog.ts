import type { PageOrientation } from "@/lib/db/zorviaDb";

export type PaperTemplateCategory =
  | "basic"
  | "study"
  | "math"
  | "planners"
  | "wellness"
  | "art"
  | "business"
  | "luxury";

export type PaperTier = "free" | "vip";

export interface PaperCategoryMeta {
  id: PaperTemplateCategory;
  nameEn: string;
  nameAr: string;
  totalCount: number;
  freeCount: number;
  vipCount: number;
}

export interface PaperTemplateDef {
  id: string;
  category: PaperTemplateCategory;
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
  tier: PaperTier;
  isVip: boolean;
  defaultBg?: string;
  defaultSpacingMm?: number;
  hasTexture?: boolean;
  keywords?: string;
}

export interface PaperColorPreset {
  id: string;
  hex: string;
  nameEn: string;
  nameAr: string;
  isDark: boolean;
}

export const SPACING_PRESETS = [
  { id: "6mm", mm: 6, labelEn: "6mm", labelAr: "٦ مم" },
  { id: "8mm", mm: 8, labelEn: "8mm", labelAr: "٨ مم" },
  { id: "10mm", mm: 10, labelEn: "10mm", labelAr: "١٠ مم" },
] as const;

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
    nameEn: "Eye-Care Cream",
    nameAr: "كريمي مريح للعين",
    isDark: false,
  },
  {
    id: "soft-parchment",
    hex: "#F2E6CE",
    nameEn: "Vintage Parchment",
    nameAr: "رق عتيق",
    isDark: false,
  },
  {
    id: "kraft-tan",
    hex: "#C8A984",
    nameEn: "Kraft Paper",
    nameAr: "ورق كرافت",
    isDark: false,
  },
  {
    id: "cool-mist",
    hex: "#EEF2F7",
    nameEn: "Cool Mist",
    nameAr: "ضبابي بارد",
    isDark: false,
  },
  {
    id: "sage-calm",
    hex: "#ECF3EE",
    nameEn: "Calm Sage",
    nameAr: "أخضر هادئ",
    isDark: false,
  },
  {
    id: "blush-tint",
    hex: "#FBF1F3",
    nameEn: "Soft Blush",
    nameAr: "وردي ناعم",
    isDark: false,
  },
  {
    id: "blueprint-navy",
    hex: "#102A4A",
    nameEn: "Blueprint Navy",
    nameAr: "أزرق هندسي",
    isDark: true,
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
    nameEn: "Soft OLED Dark",
    nameAr: "داكن OLED",
    isDark: true,
  },
  {
    id: "pure-black",
    hex: "#000000",
    nameEn: "Pitch Black",
    nameAr: "أسود خالص",
    isDark: true,
  },
];

export const PAPER_CATEGORIES: PaperCategoryMeta[] = [
  {
    id: "basic",
    nameEn: "Basic & School",
    nameAr: "أساسي ومدرسي",
    totalCount: 15,
    freeCount: 9,
    vipCount: 6,
  },
  {
    id: "study",
    nameEn: "Study & Research",
    nameAr: "الدراسة والبحث",
    totalCount: 15,
    freeCount: 7,
    vipCount: 8,
  },
  {
    id: "math",
    nameEn: "Math & Engineering",
    nameAr: "رياضيات وهندسة",
    totalCount: 15,
    freeCount: 6,
    vipCount: 9,
  },
  {
    id: "planners",
    nameEn: "Planners & Time",
    nameAr: "مخططات وتنظيم",
    totalCount: 15,
    freeCount: 6,
    vipCount: 9,
  },
  {
    id: "wellness",
    nameEn: "Journaling & Wellness",
    nameAr: "يوميات وعافية",
    totalCount: 12,
    freeCount: 5,
    vipCount: 7,
  },
  {
    id: "art",
    nameEn: "Art & Comics",
    nameAr: "رسم وتصميم",
    totalCount: 12,
    freeCount: 4,
    vipCount: 8,
  },
  {
    id: "business",
    nameEn: "Business & Work",
    nameAr: "أعمال وريادة",
    totalCount: 10,
    freeCount: 3,
    vipCount: 7,
  },
  {
    id: "luxury",
    nameEn: "Luxury Textures",
    nameAr: "خامات فاخرة وداكنة",
    totalCount: 11,
    freeCount: 2,
    vipCount: 9,
  },
];

const tpl = (
  id: string,
  category: PaperTemplateCategory,
  tier: PaperTier,
  nameEn: string,
  nameAr: string,
  descEn: string,
  descAr: string,
  extra: Partial<Pick<PaperTemplateDef, "defaultBg" | "defaultSpacingMm" | "hasTexture" | "keywords">> = {}
): PaperTemplateDef => ({
  id,
  category,
  tier,
  isVip: tier === "vip",
  nameEn,
  nameAr,
  descEn,
  descAr,
  ...extra,
});

/**
 * Complete 105-Template Procedural Paper Catalog
 * 42 FREE (40%) + 63 VIP (60%) across 8 categories.
 */
export const PAPER_CATALOG: PaperTemplateDef[] = [
  // =====================================================
  // 1. BASIC & SCHOOL PAPERS (15 — 9 Free, 6 VIP)
  // =====================================================
  tpl("blank", "basic", "free", "Blank", "فارغ", "Pure open canvas for freehand notes", "صفحة نظيفة مفتوحة للكتابة والرسم الحر", { keywords: "plain empty clean white" }),
  tpl("college-ruled", "basic", "free", "Narrow Ruled", "تسطير ضيق", "Fine 6mm spacing with margin line", "تسطير جامعي ضيق ٦ مم مع هامش جانبي", { defaultSpacingMm: 6, keywords: "college narrow ruled lined" }),
  tpl("lined", "basic", "free", "Medium Ruled", "مسطر قياسي", "Classic 8mm balanced horizontal rules", "تسطير قياسي مريح بمسافة ٨ مم", { defaultSpacingMm: 8, keywords: "lined medium ruled classic" }),
  tpl("wide-ruled", "basic", "free", "Wide Ruled", "تسطير واسع", "Generous 10mm spacing for clear writing", "تسطير واسع ١٠ مم للكتابة المريحة", { defaultSpacingMm: 10, keywords: "wide large ruled" }),
  tpl("small-grid", "basic", "free", "Small Grid", "مربعات صغيرة", "Precision 4mm micro square grid", "شبكة مربعات صغيرة دقيقة", { defaultSpacingMm: 6, keywords: "square graph small tiny" }),
  tpl("grid", "basic", "free", "Medium Grid", "مربعات قياسية", "Balanced 6mm graph paper matrix", "شبكة مربعات قياسية للرسوم والتنظيم", { defaultSpacingMm: 8, keywords: "square graph grid medium" }),
  tpl("large-grid", "basic", "free", "Large Grid", "مربعات كبيرة", "Spacious 10mm grid boxes for diagrams", "مربعات واسعة للمخططات والكتابة", { defaultSpacingMm: 10, keywords: "square graph big large" }),
  tpl("dot-grid", "basic", "free", "Dot Grid", "شبكة نقطية", "Subtle dot matrix for modern notes", "نقاط هادئة للتخطيط والكتابة الحرة", { defaultSpacingMm: 8, keywords: "dots bullet dotted" }),
  tpl("margin-ruled", "basic", "free", "Margin Ruled", "مسطر بهوامش", "Ruled paper with dual side margins", "ورق مسطر بهوامش جانبية مزدوجة", { defaultSpacingMm: 8, keywords: "margin lined notebook school" }),
  tpl("double-ruled", "basic", "vip", "Double-Ruled", "تسطير مزدوج", "Paired ascender & baseline guide lines", "أسطر مزدوجة لضبط ارتفاع الحروف", { defaultSpacingMm: 8, keywords: "handwriting double guide" }),
  tpl("dictation-paper", "basic", "vip", "Dictation Paper", "ورق إملاء", "Centered midline guides for crisp drills", "أسطر تدريب إملائي بخط منتصف متقطع", { defaultSpacingMm: 10, keywords: "spelling writing midline" }),
  tpl("arabic-calligraphy", "basic", "vip", "Arabic Calligraphy", "خطوط الخط العربي", "Naskh & Ruq'ah baseline proportion rules", "خطوط إرشادية للنسخ والرقعة والثلث", { defaultSpacingMm: 10, keywords: "arabic naskh ruqah calligraphy kashida" }),
  tpl("primary-school", "basic", "vip", "Primary School", "كراس مدرسي", "Three-line primary handwriting rows", "كراس تعليمي ثلاثي الأسطر للتأسيس", { defaultSpacingMm: 10, keywords: "kids elementary handwriting" }),
  tpl("music-staff", "basic", "vip", "Music Staff", "مدرج موسيقي", "Five-line staves for musical notation", "مدرجات خماسية لكتابة النوتات الموسيقية", { defaultSpacingMm: 8, keywords: "sheet music treble clef notes" }),
  tpl("guitar-tab", "basic", "vip", "Guitar Tablature", "تاب الجيتار", "Six-string guitar TAB staves", "مدرجات سداسية لكتابة نوتات الجيتار", { defaultSpacingMm: 8, keywords: "guitar tab chord strings" }),

  // =====================================================
  // 2. UNIVERSITY STUDY & RESEARCH (15 — 7 Free, 8 VIP)
  // =====================================================
  tpl("cornell", "study", "free", "Cornell Notes", "ملاحظات كورنيل", "Cue column, ruled notes, and summary", "عمود أفكار رئيسية، ملاحظات، وخلاصة", { defaultSpacingMm: 8, keywords: "university lecture study" }),
  tpl("lecture-summary", "study", "free", "Lecture Summary", "ملخص محاضرة", "Structured topic header and takeaway box", "رأس موضوع، مساحة شرح، وصندوق خلاصة", { defaultSpacingMm: 8 }),
  tpl("exam-revision", "study", "free", "Exam Revision Sheet", "ورقة مراجعة امتحان", "Two-column key formulas and check boxes", "عمودان للقوانين الأساسية ونقاط المراجعة", { defaultSpacingMm: 8 }),
  tpl("vocab-flashlist", "study", "free", "Vocabulary Flash-List", "قائمة مفردات", "Two-column term & definition study table", "جدول من عمودين للكلمات والمعاني", { defaultSpacingMm: 8, keywords: "words language translation" }),
  tpl("concept-map-grid", "study", "free", "Concept Map Grid", "شبكة خرائط مفاهيم", "Soft dot field with central node frame", "شبكة نقطية هادئة لرسم العلاقات والمفاهيم", { defaultSpacingMm: 8 }),
  tpl("qa-sheet", "study", "free", "Q&A Sheet", "ورقة سؤال وجواب", "Alternating prompt and answer bands", "مربعات منظمة للأسئلة والأجوبة السريعة", { defaultSpacingMm: 8, keywords: "quiz flashcards" }),
  tpl("margin-notes", "study", "free", "Margin Notes", "ملاحظات الهامش", "Wide reading annotation side column", "مساحة شرح مع هامش عريض للتعليقات", { defaultSpacingMm: 8 }),
  tpl("lab-report", "study", "vip", "Lab Report", "تقرير معمل", "Hypothesis, procedure, data & conclusion", "فرضية، خطوات، بيانات، واستنتاج", { defaultSpacingMm: 8, keywords: "science experiment chemistry physics" }),
  tpl("scientific-research", "study", "vip", "Scientific Research", "ورقة بحث علمي", "Abstract, two-column body & citations", "ملخص بحثي، عمودا متن، ومراجع", { defaultSpacingMm: 8, keywords: "paper thesis academic" }),
  tpl("book-summary", "study", "vip", "Book Summary", "ملخص كتاب", "Meta header, key ideas & quotes grid", "بيانات الكتاب، أفكار رئيسية، واقتباسات", { defaultSpacingMm: 8, keywords: "reading literature" }),
  tpl("language-study", "study", "vip", "Language Study", "دراسة اللغات", "Phonetics, example sentence & grammar box", "مفردات، نطق، أمثلة، وملاحظات قواعد", { defaultSpacingMm: 8 }),
  tpl("study-timetable", "study", "vip", "Study Timetable", "جدول مذاكرة", "Weekly subject blocks across days", "جدول حصص ومذاكرة أسبوعي متوازن", { defaultSpacingMm: 8 }),
  tpl("grade-tracker", "study", "vip", "Grade Tracker", "متابعة الدرجات", "Course rows, weights & GPA columns", "جدول متابعة المواد والنسب والمعدل", { defaultSpacingMm: 8, keywords: "gpa scores exams" }),
  tpl("chapter-outline", "study", "vip", "Chapter Outline", "مخطط فصل دراسي", "Hierarchical indented outline rules", "تقسيم هرمي للفصل والعناوين الفرعية", { defaultSpacingMm: 8 }),
  tpl("brainstorm-mindgrid", "study", "vip", "Brainstorming Mind-Grid", "شبكة عصف ذهني", "Radial idea hub surrounded by dot canvas", "محور مركزي للأفكار مع شبكة نقاط محيطة", { defaultSpacingMm: 8, keywords: "mindmap ideas" }),

  // =====================================================
  // 3. MATH, ENGINEERING & SCIENCE (15 — 6 Free, 9 VIP)
  // =====================================================
  tpl("math-grid", "math", "free", "Basic Math Grid", "شبكة رياضيات", "Major & minor squares for clean equations", "شبكة رئيسية وفرعية دقيقة للمعادلات", { defaultSpacingMm: 8 }),
  tpl("isometric-grid", "math", "free", "Isometric Grid", "شبكة أيزومترية", "60° triangular grid for 3D sketching", "شبكة مثلثية ٦٠° للرسوم ثلاثية الأبعاد", { defaultSpacingMm: 8, keywords: "3d triangle cad" }),
  tpl("coordinate-plane", "math", "free", "Coordinate Plane", "مستوى إحداثيات", "Crisp 4-quadrant X/Y Cartesian axes", "محاور X و Y بأربعة أرباع دقيقة", { defaultSpacingMm: 8, keywords: "cartesian algebra graph xy" }),
  tpl("hexagonal-chem", "math", "free", "Hexagonal Chemistry", "شبكة كيمياء سداسية", "Organic chemistry ring drawing lattice", "شبكة سداسية لرسم المركبات العضوية", { defaultSpacingMm: 8, keywords: "organic benzene hexagon" }),
  tpl("statistics-sheet", "math", "free", "Statistics Sheet", "ورقة إحصاء", "Data table paired with chart graph area", "جدول بيانات مع منطقة رسم بياني", { defaultSpacingMm: 8, keywords: "charts probability" }),
  tpl("ui-wireframe-mobile", "math", "free", "UI Wireframe Grid", "شبكة واجهات UI", "Responsive mobile & web device frames", "إطارات واجهات تطبيقات ومواقع جاهزة", { defaultSpacingMm: 8, keywords: "ux web app mobile design" }),
  tpl("logarithmic-graph", "math", "vip", "Logarithmic Graph", "رسم لوغاريتمي", "Multi-decade semi-log engineering scale", "شبكة لوغاريتمية للتحليل الهندسي", { defaultSpacingMm: 8, keywords: "log semilog bode" }),
  tpl("polar-grid", "math", "vip", "Polar Coordinate Grid", "شبكة إحداثيات قطبية", "Concentric rings with 15° radial spokes", "دوائر متحدة المركز وزوايا كل ١٥°", { defaultSpacingMm: 8, keywords: "radial angles polar" }),
  tpl("arch-blueprint", "math", "vip", "Architectural Blueprint", "مخطط معماري", "Technical blueprint grid & title block", "شبكة هندسية زرقاء بإطار وبيانات مشروع", { defaultBg: "#102A4A", defaultSpacingMm: 8, keywords: "architecture floorplan cad" }),
  tpl("tech-drafting", "math", "vip", "Technical Drafting", "ورقة رسم هندسي", "Bordered drafting frame with scale ruler", "إطار فني مقياس رسم للرسومات الهندسية", { defaultSpacingMm: 8 }),
  tpl("perspective-1pt", "math", "vip", "1-Point Perspective", "منظور بنقطة واحدة", "Horizon line and central vanishing rays", "خط أفق وأشعة تلاشي لعمق ثلاثي الأبعاد", { defaultSpacingMm: 8 }),
  tpl("perspective-2pt", "math", "vip", "2-Point Perspective", "منظور بنقطتين", "Dual vanishing point drafting guide", "نقطتا تلاشي متقابلتان لرسم المباني", { defaultSpacingMm: 8 }),
  tpl("circuit-diagram", "math", "vip", "Circuit Diagram Grid", "شبكة دوائر كهربائية", "Aligned terminal grid for electronics", "شبكة مخصصة لتصميم الدوائر الإلكترونية", { defaultSpacingMm: 8, keywords: "pcb electronics schematic" }),
  tpl("fashion-croquis", "math", "vip", "Fashion Croquis", "مانيكان تصميم أزياء", "Minimal proportion silhouette guidelines", "خطوط نسب الجسم لتصميم الأزياء بدقة", { defaultSpacingMm: 8, keywords: "apparel drawing mannequin" }),
  tpl("orthographic-proj", "math", "vip", "Orthographic Projection", "إسقاط عمودي هندسي", "Top, front & side projection quadrants", "تقسيم المساقط الثلاثة العلوي والأمامي والجانبي", { defaultSpacingMm: 8 }),

  // =====================================================
  // 4. PLANNERS & TIME MANAGEMENT (15 — 6 Free, 9 VIP)
  // =====================================================
  tpl("daily-planner", "planners", "free", "Daily Planner", "مخطط يومي", "Priorities, schedule column & notes box", "الأولويات، جدول اليوم، ومساحة ملاحظات", { defaultSpacingMm: 8 }),
  tpl("weekly-horizontal", "planners", "free", "Horizontal Weekly", "أسبوعي أفقي", "Balanced 7-day horizontal rows layout", "تخطيط أسبوعي مريح بصفوف أفقية", { defaultSpacingMm: 8 }),
  tpl("monthly-calendar", "planners", "free", "Monthly Calendar", "تقويم شهري", "Clean 7×5 month grid with notes rail", "شبكة شهرية ٧×٥ مع هامش للملاحظات", { defaultSpacingMm: 8 }),
  tpl("checklist", "planners", "free", "To-Do Checklist", "قائمة مهام", "Crisp checkbox rows for daily tasks", "أسطر مزودة بمربعات اختيار للمهام", { defaultSpacingMm: 8, keywords: "tasks todo" }),
  tpl("habit-tracker", "planners", "free", "Habit Tracker", "متتبع العادات", "31-day habit completion dot matrix", "مصفوفة شهرية لتتبع العادات اليومية", { defaultSpacingMm: 8, keywords: "routine streak" }),
  tpl("meeting-notes", "planners", "free", "Meeting Minutes", "محضر اجتماع", "Agenda, discussion notes & action items", "جدول أعمال، نقاط نقاش، ومهام متابعة", { defaultSpacingMm: 8 }),
  tpl("weekly-vertical", "planners", "vip", "Vertical Weekly", "أسبوعي عمودي", "Seven side-by-side vertical day columns", "سبعة أعمدة أسبوعية عمودية منظمة", { defaultSpacingMm: 8 }),
  tpl("yearly-overview", "planners", "vip", "Yearly Overview", "نظرة سنوية", "12-month compact planning matrix", "تقسيم سنوي شامل لـ ١٢ شهراً", { defaultSpacingMm: 8 }),
  tpl("hourly-timeblock", "planners", "vip", "Hourly Time-Blocking", "تقسيم ساعي للوقت", "Half-hour time blocks across the day", "جدول كتل زمنية بالساعة ونصف الساعة", { defaultSpacingMm: 8 }),
  tpl("eisenhower-matrix", "planners", "vip", "Eisenhower Matrix", "مصفوفة أيزنهاور", "Urgent vs Important priority quadrants", "أربعة أرباع لترتيب الأولويات بوضوح", { defaultSpacingMm: 8, keywords: "priority matrix focus" }),
  tpl("okr-goal-planner", "planners", "vip", "OKR Goal Planner", "مخطط أهداف OKR", "Objectives, key results & progress bars", "الأهداف والنتائج الرئيسية ومؤشرات التقدم", { defaultSpacingMm: 8 }),
  tpl("project-kanban", "planners", "vip", "Project Kanban", "لوحة كانبان للمشاريع", "Backlog, Doing, Review & Done columns", "أعمدة سير العمل لتخطيط المشاريع", { defaultSpacingMm: 8, keywords: "timeline sprint" }),
  tpl("meal-planner", "planners", "vip", "Meal Planner", "مخطط وجبات", "Daily meals grid paired with grocery list", "تخطيط الوجبات الأسبوعية مع قائمة تسوق", { defaultSpacingMm: 8, keywords: "food nutrition" }),
  tpl("budget-tracker", "planners", "vip", "Budget & Expenses", "متتبع الميزانية", "Income, expenses & balance ledger table", "جدول الدخل والمصروفات والرصيد الشهري", { defaultSpacingMm: 8, keywords: "finance money ledger" }),
  tpl("travel-itinerary", "planners", "vip", "Travel Itinerary", "خطة سفر", "Flights, stays, schedule & packing boxes", "حجوزات، برنامج يومي، وقائمة تجهيزات", { defaultSpacingMm: 8, keywords: "trip vacation" }),

  // =====================================================
  // 5. JOURNALING & WELLNESS (12 — 5 Free, 7 VIP)
  // =====================================================
  tpl("gratitude-journal", "wellness", "free", "Gratitude Journal", "يوميات الامتنان", "Daily morning & evening reflection blocks", "مساحات يومية للامتنان والتأمل الإيجابي", { defaultSpacingMm: 8 }),
  tpl("mood-tracker", "wellness", "free", "Mood Tracker", "متتبع المزاج", "31-day grid with gentle rating circles", "متابعة الحالة المزاجية على مدار الشهر", { defaultSpacingMm: 8 }),
  tpl("bullet-journal", "wellness", "free", "Bullet Journal Dotted", "بوليت جورنال نقطي", "Fine dot grid framed with page margins", "نقاط بوليت جورنال مع إطار هادئ", { defaultSpacingMm: 8, keywords: "bujo" }),
  tpl("freeform-diary", "wellness", "free", "Freeform Diary", "مذكرات حرة", "Soft spacious lined journaling page", "أسطر مريحة وهادئة للتدوين الشخصي", { defaultSpacingMm: 10 }),
  tpl("weekly-review", "wellness", "free", "Weekly Review", "مراجعة أسبوعية", "Wins, lessons, energy & next focus", "إنجازات، دروس مستفادة، وتركيز الأسبوع القادم", { defaultSpacingMm: 8 }),
  tpl("sleep-log", "wellness", "vip", "Sleep Log", "سجل النوم", "24-hour bedtime & wake timeline graph", "مخطط متابعة ساعات وجودة النوم", { defaultSpacingMm: 8 }),
  tpl("water-intake", "wellness", "vip", "Water Intake Tracker", "متتبع شرب الماء", "Monthly hydration cup icon matrix", "تتبع أكواب الماء اليومية بانتظام", { defaultSpacingMm: 8 }),
  tpl("fitness-log", "wellness", "vip", "Fitness & Workout", "سجل التمارين", "Sets, reps, load & cardio summary table", "جدول التمارين والأوزان والمجموعات", { defaultSpacingMm: 8, keywords: "gym health" }),
  tpl("dream-journal", "wellness", "vip", "Dream Journal", "مفكرة الأحلام", "Crescent border & calm narrative rules", "تصميم هادئ لتسجيل الأحلام والانطباعات", { defaultSpacingMm: 8 }),
  tpl("daily-reflection", "wellness", "vip", "Daily Reflection", "تأمل يومي", "Balanced mind, body & focus prompts", "تقسيم متوازن للتأمل الصباحي والمسائي", { defaultSpacingMm: 8 }),
  tpl("reading-watchlist", "wellness", "vip", "Reading & Watchlist", "قائمة قراءة ومشاهدة", "Shelf tracker with 5-star rating slots", "جدول الكتب والأفلام مع تقييم النجوم", { defaultSpacingMm: 8 }),
  tpl("recipe-card", "wellness", "vip", "Recipe Card", "بطاقة وصفة", "Ingredients column & cooking steps frame", "عمود المقادير مع مساحة خطوات التحضير", { defaultSpacingMm: 8 }),

  // =====================================================
  // 6. ART, DESIGN & COMICS (12 — 4 Free, 8 VIP)
  // =====================================================
  tpl("storyboard-6", "art", "free", "Storyboard (4/6/9)", "ستوري بورد سينمائي", "6 clean cinematic 16:9 storyboard frames", "٦ إطارات سينمائية مع مساحات تعليق", { defaultSpacingMm: 8, keywords: "film video frames storyboard" }),
  tpl("lettering-practice", "art", "free", "Lettering Practice", "تدريب الخط والليترنج", "Angled slant guides for Arabic & English", "خطوط ميل إرشادية للخط العربي والإنجليزي", { defaultSpacingMm: 8, keywords: "brush calligraphy slant" }),
  tpl("sketchbook-grain", "art", "free", "Sketchbook Grain", "ورق اسكتش محبب", "Fine tooth paper grain for pencils", "ملمس خفيف مناسب لأقلام الرصاص والفحم", { defaultBg: "#FAF7F2", hasTexture: true }),
  tpl("pixel-art-grid", "art", "free", "Pixel Art Grid", "شبكة بيكسل آرت", "Crisp square pixel grid for sprite design", "شبكة مربعات عالية التحديد للرسم الرقمي", { defaultSpacingMm: 6 }),
  tpl("comic-manga", "art", "vip", "Comic & Manga Panels", "صفحة كوميكس ومانجا", "Dynamic comic layout with safe bleeds", "تقسيم ديناميكي للقصص المصورة والمانجا", { defaultSpacingMm: 8 }),
  tpl("watercolor-coldpress", "art", "vip", "Cold-Press Watercolor", "ورق ألوان مائية خشن", "Dimpled cold-press cotton tooth texture", "ملمس قطني خشن للألوان المائية والغسيل", { defaultBg: "#FAF6EE", hasTexture: true }),
  tpl("watercolor-hotpress", "art", "vip", "Hot-Press Smooth", "ورق ألوان مائية ناعم", "Silky fine-grained smooth art paper", "سطح أملس دقيق للألوان والتفاصيل الدقيقة", { defaultBg: "#FCFAF6", hasTexture: true }),
  tpl("oil-canvas", "art", "vip", "Oil Painting Canvas", "قماش رسم زيتي", "Authentic woven gesso linen canvas grain", "نسيج قماش كانفس مشدود للرسم الزيتي", { defaultBg: "#F7F3EB", hasTexture: true }),
  tpl("mandala-radial", "art", "vip", "Mandala Radial Guide", "دليل الماندالا الدائري", "Symmetric concentric circles & 24 rays", "دوائر وتقسيمات شعاعية متماثلة للماندالا", { defaultSpacingMm: 8 }),
  tpl("logo-design-grid", "art", "vip", "Logo Design Grid", "شبكة تصميم الشعارات", "Golden-ratio circles & geometric guides", "دوائر ونسب هندسية لتصميم الشعارات", { defaultSpacingMm: 8 }),
  tpl("origami-fold", "art", "vip", "Origami Fold Guide", "دليل طي الأوريغامي", "Centered square crease & diagonal guides", "خطوط طي قطرية ومربعات متماثلة للأوريغامي", { defaultSpacingMm: 8 }),
  tpl("animation-keyframe", "art", "vip", "Animation Keyframe", "إطارات التحريك", "Peg-bar sheet with timed thumbnail cells", "صفحة تحريك بإطارات زمنية متسلسلة", { defaultSpacingMm: 8 }),

  // =====================================================
  // 7. BUSINESS & ENTREPRENEURSHIP (10 — 3 Free, 7 VIP)
  // =====================================================
  tpl("swot-analysis", "business", "free", "SWOT Analysis", "تحليل SWOT", "Strengths, Weaknesses, Opportunities, Threats", "أربعة أرباع متوازنة لتحليل نقاط القوة والضعف", { defaultSpacingMm: 8 }),
  tpl("content-calendar", "business", "free", "Content Calendar", "تقويم المحتوى", "Multi-channel social content planning grid", "جدولة منشورات السوشيال ميديا الشهرية", { defaultSpacingMm: 8, keywords: "social media marketing" }),
  tpl("startup-idea-canvas", "business", "free", "Startup Idea Canvas", "مخطط فكرة مشروع", "Problem, solution, audience & MVP layout", "المشكلة، الحل، الجمهور، والنموذج الأولي", { defaultSpacingMm: 8 }),
  tpl("business-model-canvas", "business", "vip", "Business Model Canvas", "نموذج العمل التجاري", "Classic 9-block strategic venture canvas", "المخطط الاستراتيجي الكامل من ٩ مربعات", { defaultSpacingMm: 8, keywords: "bmc strategy" }),
  tpl("client-crm-log", "business", "vip", "Client CRM Log", "سجل العملاء CRM", "Contact, status, deal value & follow-up", "متابعة العملاء وحالة الصفقات والمواعيد", { defaultSpacingMm: 8 }),
  tpl("invoice-quote", "business", "vip", "Invoice / Quote", "فاتورة وعرض سعر", "Itemized quantity, rate & total ledger", "جدول بنود وكميات وأسعار وإجمالي احترافي", { defaultSpacingMm: 8 }),
  tpl("board-minutes", "business", "vip", "Formal Board Minutes", "محضر مجلس رسمي", "Structured executive governance record", "تنسيق رسمي لتوثيق القرارات والتصويت", { defaultSpacingMm: 8 }),
  tpl("product-roadmap", "business", "vip", "Product Roadmap", "خارطة طريق المنتج", "Quarterly milestone swimlanes & release bars", "مسارات ربع سنوية لإطلاق الميزات والمنتج", { defaultSpacingMm: 8 }),
  tpl("feasibility-study", "business", "vip", "Feasibility Study", "دراسة جدوى", "Market, cost, revenue & risk sections", "تحليل السوق والتكاليف والعائد والمخاطر", { defaultSpacingMm: 8 }),
  tpl("sales-pipeline", "business", "vip", "Sales Pipeline Tracker", "مسار المبيعات", "Lead → Qualified → Proposal → Closed stages", "تتبع مراحل الصفقات ومعدلات التحويل", { defaultSpacingMm: 8 }),

  // =====================================================
  // 8. LUXURY TEXTURES & DARK PAPERS (11 — 2 Free, 9 VIP)
  // =====================================================
  tpl("eyecare-cream", "luxury", "free", "Eye-Care Warm Cream", "ورق كريمي مريح للعين", "Soft low-glare ivory reading paper", "ورق عاجي دافئ يقلل إجهاد العين أثناء الكتابة", { defaultBg: "#FAF4E6", hasTexture: true }),
  tpl("oled-dark-paper", "luxury", "free", "Soft OLED Dark", "ورق داكن OLED", "Deep velvet obsidian with subtle ruling", "خلفية داكنة مخملية مريحة لشاشات OLED", { defaultBg: "#0A0714", hasTexture: false }),
  tpl("vintage-aged", "luxury", "vip", "Vintage Aged Paper", "ورق عتيق معتّق", "Warm foxed speckles & subtle sepia wash", "ملمس ورقي قديم بحواف دافئة طبيعية", { defaultBg: "#EFE3C6", hasTexture: true }),
  tpl("egyptian-papyrus", "luxury", "vip", "Egyptian Papyrus", "ورق بردي مصري", "Authentic criss-cross woven reed fibers", "ألياف بردي مصرية متقاطعة بلون ذهبي دافئ", { defaultBg: "#E6D2A5", hasTexture: true }),
  tpl("kraft-brown", "luxury", "vip", "Kraft Brown Paper", "ورق كرافت بني", "Organic recycled brown kraft fiber grain", "خامة ورق كرافت طبيعية محببة بالألياف", { defaultBg: "#C7A67E", hasTexture: true }),
  tpl("recycled-fiber", "luxury", "vip", "Recycled Fiber Paper", "ورق معاد تدويره", "Muted speckled eco-paper texture", "ورق صديق للبيئة بحبيبات ألياف دقيقة", { defaultBg: "#E8E3D9", hasTexture: true }),
  tpl("medieval-parchment", "luxury", "vip", "Medieval Parchment", "رق مخطوطات قديم", "Soft vignette aged manuscript parchment", "خلفية رق تاريخية ناعمة ذات تظليل حواف", { defaultBg: "#E9D9B4", hasTexture: true }),
  tpl("woven-linen", "luxury", "vip", "Woven Linen Texture", "ملمس كتان منسوج", "Crisp horizontal & vertical linen weave", "تداخل دقيق لخيوط الكتان الفاخر", { defaultBg: "#F3EFE8", hasTexture: true }),
  tpl("luxury-leather", "luxury", "vip", "Luxury Leather Grain", "ملمس جلد فاخر", "Deep pebbled leather stationery surface", "سطح جلدي فاخر محبب للملاحظات المميزة", { defaultBg: "#1F171A", hasTexture: true }),
  tpl("pure-pitch-black", "luxury", "vip", "Pure Pitch Black", "أسود خالص فاخر", "True #000000 canvas for glowing neon inks", "أسود كامل لإبراز ألوان النيون والأحبار المضيئة", { defaultBg: "#000000", hasTexture: false }),
  tpl("pastel-marble", "luxury", "vip", "Pastel Marble Wash", "رخام باستيل ومائي", "Soft lavender-rose watercolor marble veil", "تموجات مائية رخامية بألوان باستيل هادئة", { defaultBg: "#F7F1F9", hasTexture: true }),
];

export const PAPER_STATS = {
  total: PAPER_CATALOG.length,
  free: PAPER_CATALOG.filter((t) => !t.isVip).length,
  vip: PAPER_CATALOG.filter((t) => t.isVip).length,
};

export function normalizePlanType(
  plan?: string | null
): "FREE" | "VIP" | "VIP_UNLIMITED" {
  if (plan === "VIP_UNLIMITED") return "VIP_UNLIMITED";
  if (plan === "VIP") return "VIP";
  return "FREE";
}

export function canAccessPaperTemplate(
  tplDef: PaperTemplateDef,
  plan?: string | null
): boolean {
  if (!tplDef.isVip) return true;
  const normalized = normalizePlanType(plan);
  return normalized === "VIP" || normalized === "VIP_UNLIMITED";
}

export function getTemplateById(templateId?: string | null): PaperTemplateDef {
  return (
    PAPER_CATALOG.find((t) => t.id === templateId) ??
    PAPER_CATALOG.find((t) => t.id === "lined") ??
    PAPER_CATALOG[0]
  );
}

export function searchPaperTemplates(
  query: string,
  category: "all" | PaperTemplateCategory = "all",
  tierFilter: "all" | "free" | "vip" = "all"
): PaperTemplateDef[] {
  const q = query.trim().toLowerCase();
  return PAPER_CATALOG.filter((t) => {
    if (category !== "all" && t.category !== category) return false;
    if (tierFilter === "free" && t.isVip) return false;
    if (tierFilter === "vip" && !t.isVip) return false;
    if (!q) return true;
    const hay = `${t.id} ${t.nameEn} ${t.nameAr} ${t.descEn} ${t.descAr} ${t.keywords ?? ""}`.toLowerCase();
    return hay.includes(q);
  });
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
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

export function getPageDimensions(orientation: PageOrientation = "landscape"): {
  width: number;
  height: number;
} {
  // Standard A4-ratio logical coordinates; defaults to Landscape (العرضي)
  return orientation === "landscape"
    ? { width: 1123, height: 794 }
    : { width: 794, height: 1123 };
}

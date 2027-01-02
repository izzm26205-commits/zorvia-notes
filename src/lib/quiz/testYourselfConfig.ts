export type QuizTrackGroupId =
  | "primary"
  | "prep"
  | "secondary"
  | "university"
  | "professional";

export type CurriculumLanguageId = "arabic" | "foreign";

export type WorkSessionTypeId = "professional_quiz" | "practical_advice";

export type QuizDifficultyId =
  | "easy"
  | "medium"
  | "hard"
  | "complex"
  | "higher_order";

export interface QuizTrackOption {
  id: string;
  group: QuizTrackGroupId;
  labelAr: string;
  labelEn: string;
  subLabelAr?: string;
  subLabelEn?: string;
  allowSpecializationInput?: boolean;
}

export interface QuizTrackGroup {
  id: QuizTrackGroupId;
  titleAr: string;
  titleEn: string;
  badgeAr: string;
  badgeEn: string;
  descriptionAr: string;
  descriptionEn: string;
  options: QuizTrackOption[];
}

export interface QuizDifficultyOption {
  id: QuizDifficultyId;
  labelAr: string;
  labelEn: string;
  badgeAr: string;
  badgeEn: string;
  descriptionAr: string;
  descriptionEn: string;
  /** Average seconds allotted per question for realistic exam pacing */
  secondsPerQuestion: number;
  /** Multiplier relative to medium difficulty (1.0x) */
  multiplier: number;
  accentClass: string;
  selectedBorderClass: string;
}

export const QUIZ_MIN_QUESTIONS = 10;
export const QUIZ_MAX_QUESTIONS_STUDENT = 300;
export const QUIZ_MAX_QUESTIONS_PROFESSIONAL = 150;

export const QUIZ_TRACK_GROUPS: QuizTrackGroup[] = [
  {
    id: "primary",
    titleAr: "المرحلة الابتدائية",
    titleEn: "Primary Stage",
    badgeAr: "6 صفوف",
    badgeEn: "6 Grades",
    descriptionAr: "مناهج المرحلة الابتدائية كاملة من الصف الأول حتى السادس",
    descriptionEn: "Grades 1 through 6 curriculum",
    options: [
      { id: "primary-1", group: "primary", labelAr: "الصف الأول الابتدائي", labelEn: "Grade 1 Primary" },
      { id: "primary-2", group: "primary", labelAr: "الصف الثاني الابتدائي", labelEn: "Grade 2 Primary" },
      { id: "primary-3", group: "primary", labelAr: "الصف الثالث الابتدائي", labelEn: "Grade 3 Primary" },
      { id: "primary-4", group: "primary", labelAr: "الصف الرابع الابتدائي", labelEn: "Grade 4 Primary" },
      { id: "primary-5", group: "primary", labelAr: "الصف الخامس الابتدائي", labelEn: "Grade 5 Primary" },
      { id: "primary-6", group: "primary", labelAr: "الصف السادس الابتدائي", labelEn: "Grade 6 Primary" },
    ],
  },
  {
    id: "prep",
    titleAr: "المرحلة الإعدادية",
    titleEn: "Preparatory Stage",
    badgeAr: "3 صفوف",
    badgeEn: "3 Grades",
    descriptionAr: "مناهج المرحلة الإعدادية والشهادة الإعدادية",
    descriptionEn: "Grades 7 through 9 curriculum",
    options: [
      { id: "prep-1", group: "prep", labelAr: "الصف الأول الإعدادي", labelEn: "Grade 7 (1st Prep)" },
      { id: "prep-2", group: "prep", labelAr: "الصف الثاني الإعدادي", labelEn: "Grade 8 (2nd Prep)" },
      { id: "prep-3", group: "prep", labelAr: "الصف الثالث الإعدادي", labelEn: "Grade 9 (3rd Prep)" },
    ],
  },
  {
    id: "secondary",
    titleAr: "المرحلة الثانوية",
    titleEn: "Secondary Stage",
    badgeAr: "3 صفوف",
    badgeEn: "3 Grades",
    descriptionAr: "صفوف المرحلة الثانوية والثانوية العامة والأزهرية",
    descriptionEn: "Grades 10 through 12 high school curriculum",
    options: [
      { id: "secondary-1", group: "secondary", labelAr: "الصف الأول الثانوي", labelEn: "Grade 10 (1st Secondary)" },
      { id: "secondary-2", group: "secondary", labelAr: "الصف الثاني الثانوي", labelEn: "Grade 11 (2nd Secondary)" },
      { id: "secondary-3", group: "secondary", labelAr: "الصف الثالث الثانوي", labelEn: "Grade 12 (3rd Secondary)" },
    ],
  },
  {
    id: "university",
    titleAr: "المرحلة الجامعية",
    titleEn: "University & Colleges",
    badgeAr: "19 كلية + تخصص دقيق",
    badgeEn: "19 Faculties + Major",
    descriptionAr: "اختر الكلية ويمكنك كتابة القسم أو التخصص الدقيق أسفل القائمة",
    descriptionEn: "Select your faculty and optionally specify your exact major",
    options: [
      {
        id: "uni-medicine",
        group: "university",
        labelAr: "كلية الطب البشري",
        labelEn: "Faculty of Medicine",
        allowSpecializationInput: true,
      },
      {
        id: "uni-dentistry",
        group: "university",
        labelAr: "كلية طب الأسنان",
        labelEn: "Faculty of Dentistry",
        allowSpecializationInput: true,
      },
      {
        id: "uni-pharmacy",
        group: "university",
        labelAr: "كلية الصيدلة",
        labelEn: "Faculty of Pharmacy",
        allowSpecializationInput: true,
      },
      {
        id: "uni-physical-therapy",
        group: "university",
        labelAr: "كلية العلاج الطبيعي",
        labelEn: "Faculty of Physical Therapy",
        allowSpecializationInput: true,
      },
      {
        id: "uni-nursing",
        group: "university",
        labelAr: "كلية التمريض",
        labelEn: "Faculty of Nursing",
        allowSpecializationInput: true,
      },
      {
        id: "uni-engineering",
        group: "university",
        labelAr: "كلية الهندسة (بجميع أقسامها)",
        labelEn: "Faculty of Engineering (All Departments)",
        subLabelAr: "مدني، كهرباء، ميكانيكا، عمارة، اتصالات، بترول...",
        subLabelEn: "Civil, Electrical, Mechanical, Architecture, Telecom...",
        allowSpecializationInput: true,
      },
      {
        id: "uni-cs-ai",
        group: "university",
        labelAr: "كلية الحاسبات والذكاء الاصطناعي",
        labelEn: "Computers & Artificial Intelligence",
        allowSpecializationInput: true,
      },
      {
        id: "uni-science",
        group: "university",
        labelAr: "كلية العلوم",
        labelEn: "Faculty of Science",
        allowSpecializationInput: true,
      },
      {
        id: "uni-commerce",
        group: "university",
        labelAr: "كلية التجارة",
        labelEn: "Faculty of Commerce",
        allowSpecializationInput: true,
      },
      {
        id: "uni-law",
        group: "university",
        labelAr: "كلية الحقوق",
        labelEn: "Faculty of Law",
        allowSpecializationInput: true,
      },
      {
        id: "uni-education",
        group: "university",
        labelAr: "كلية التربية",
        labelEn: "Faculty of Education",
        allowSpecializationInput: true,
      },
      {
        id: "uni-arts",
        group: "university",
        labelAr: "كلية الآداب",
        labelEn: "Faculty of Arts",
        allowSpecializationInput: true,
      },
      {
        id: "uni-alsun",
        group: "university",
        labelAr: "كلية الألسن",
        labelEn: "Faculty of Al-Alsun (Languages)",
        allowSpecializationInput: true,
      },
      {
        id: "uni-media",
        group: "university",
        labelAr: "كلية الإعلام",
        labelEn: "Faculty of Mass Communication",
        allowSpecializationInput: true,
      },
      {
        id: "uni-agriculture",
        group: "university",
        labelAr: "كلية الزراعة",
        labelEn: "Faculty of Agriculture",
        allowSpecializationInput: true,
      },
      {
        id: "uni-economics-polsci",
        group: "university",
        labelAr: "كلية الاقتصاد والعلوم السياسية",
        labelEn: "Economics & Political Science",
        allowSpecializationInput: true,
      },
      {
        id: "uni-police-military",
        group: "university",
        labelAr: "كلية الشرطة / الكليات العسكرية",
        labelEn: "Police Academy / Military Colleges",
        allowSpecializationInput: true,
      },
      {
        id: "uni-sharia-law",
        group: "university",
        labelAr: "كلية الشريعة والقانون",
        labelEn: "Faculty of Sharia & Law",
        allowSpecializationInput: true,
      },
      {
        id: "uni-other",
        group: "university",
        labelAr: "كليات أخرى / تخصص جامعي آخر",
        labelEn: "Other Faculty / University Major",
        subLabelAr: "فنون جميلة، سياحة وفنادق، آثار، طب بيطري، وغيرها",
        subLabelEn: "Fine Arts, Tourism, Archaeology, Veterinary Medicine, etc.",
        allowSpecializationInput: true,
      },
    ],
  },
];

export const PROFESSIONAL_TRACK_OPTION: QuizTrackOption = {
  id: "finished-study-working",
  group: "professional",
  labelAr: "أنهيت الدراسة وأعمل الآن",
  labelEn: "Finished Studying & Working Now",
  subLabelAr: "مسار حر للموظفين والمهنيين — اكتب مجال عملك بحرية بدون خيارات مقيدة",
  subLabelEn: "Open track for professionals — enter your field freely",
};

export const ALL_TRACK_OPTIONS: QuizTrackOption[] = [
  ...QUIZ_TRACK_GROUPS.flatMap((g) => g.options),
  PROFESSIONAL_TRACK_OPTION,
];

export function findTrackById(id: string): QuizTrackOption {
  return ALL_TRACK_OPTIONS.find((opt) => opt.id === id) ?? QUIZ_TRACK_GROUPS[2].options[2];
}

export const QUIZ_DIFFICULTY_LEVELS: QuizDifficultyOption[] = [
  {
    id: "easy",
    labelAr: "سهلة",
    labelEn: "Easy",
    badgeAr: "2 د / سؤال",
    badgeEn: "2 min/Q",
    descriptionAr: "تثبيت المفاهيم الأساسية والتعريفات المباشرة",
    descriptionEn: "Core concepts and direct definitions",
    secondsPerQuestion: 120,
    multiplier: 0.67,
    accentClass: "text-emerald-600 dark:text-emerald-300 bg-emerald-500/15",
    selectedBorderClass: "border-emerald-400/80 bg-emerald-500/14 shadow-[0_0_24px_-10px_rgba(16,185,129,0.55)]",
  },
  {
    id: "medium",
    labelAr: "متوسطة",
    labelEn: "Medium",
    badgeAr: "3 د / سؤال",
    badgeEn: "3 min/Q",
    descriptionAr: "فهم وتطبيق متوازن شبيه بأسئلة الامتحان القياسي",
    descriptionEn: "Balanced comprehension and standard exam pacing",
    secondsPerQuestion: 180,
    multiplier: 1.0,
    accentClass: "text-sky-600 dark:text-sky-300 bg-sky-500/15",
    selectedBorderClass: "border-sky-400/80 bg-sky-500/14 shadow-[0_0_24px_-10px_rgba(14,165,233,0.55)]",
  },
  {
    id: "hard",
    labelAr: "صعبة",
    labelEn: "Hard",
    badgeAr: "3.5 د / سؤال",
    badgeEn: "3.5 min/Q",
    descriptionAr: "اختيارات متقاربة ومسائل تتطلب تحليلاً وتركيزاً عالياً",
    descriptionEn: "Close distractors requiring strong analytical thinking",
    secondsPerQuestion: 210,
    multiplier: 1.17,
    accentClass: "text-amber-600 dark:text-amber-300 bg-amber-500/15",
    selectedBorderClass: "border-amber-400/80 bg-amber-500/14 shadow-[0_0_24px_-10px_rgba(245,158,11,0.55)]",
  },
  {
    id: "complex",
    labelAr: "معقدة",
    labelEn: "Complex",
    badgeAr: "4 د / سؤال",
    badgeEn: "4 min/Q",
    descriptionAr: "أسئلة متعددة الخطوات تربط أكثر من فكرة داخل نفس الدرس",
    descriptionEn: "Multi-step problems combining concepts within the lesson",
    secondsPerQuestion: 240,
    multiplier: 1.33,
    accentClass: "text-orange-600 dark:text-orange-300 bg-orange-500/15",
    selectedBorderClass: "border-orange-400/80 bg-orange-500/14 shadow-[0_0_24px_-10px_rgba(249,115,22,0.55)]",
  },
  {
    id: "higher_order",
    labelAr: "مستويات عليا",
    labelEn: "Higher-Order",
    badgeAr: "4.5 د / سؤال",
    badgeEn: "4.5 min/Q",
    descriptionAr: "أسئلة تفكير عليا عميقة ومركبة في حدود منهج المرحلة المختارة",
    descriptionEn: "Deep, composite critical-thinking items within stage scope",
    secondsPerQuestion: 270,
    multiplier: 1.5,
    accentClass: "text-rose-600 dark:text-rose-300 bg-rose-500/15",
    selectedBorderClass: "border-rose-400/80 bg-rose-500/14 shadow-[0_0_24px_-10px_rgba(244,63,94,0.55)]",
  },
];

export function getDifficultyById(id: QuizDifficultyId): QuizDifficultyOption {
  return (
    QUIZ_DIFFICULTY_LEVELS.find((d) => d.id === id) ?? QUIZ_DIFFICULTY_LEVELS[1]
  );
}

export function getMaxQuestionsForTrack(isProfessional: boolean): number {
  return isProfessional
    ? QUIZ_MAX_QUESTIONS_PROFESSIONAL
    : QUIZ_MAX_QUESTIONS_STUDENT;
}

export function clampQuestionCount(count: number, isProfessional: boolean): number {
  const max = getMaxQuestionsForTrack(isProfessional);
  if (!Number.isFinite(count)) return QUIZ_MIN_QUESTIONS;
  return Math.max(QUIZ_MIN_QUESTIONS, Math.min(max, Math.round(count)));
}

export interface QuizDurationBreakdown {
  totalSeconds: number;
  totalMinutes: number;
  hours: number;
  minutes: number;
  seconds: number;
  secondsPerQuestion: number;
  multiplier: number;
  clockText: string;
  humanTextAr: string;
  humanTextEn: string;
}

export function computeQuizDuration(
  questionCount: number,
  difficultyId: QuizDifficultyId
): QuizDurationBreakdown {
  const diff = getDifficultyById(difficultyId);
  const safeCount = Math.max(QUIZ_MIN_QUESTIONS, Math.round(questionCount || QUIZ_MIN_QUESTIONS));
  const totalSeconds = safeCount * diff.secondsPerQuestion;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const totalMinutes = totalSeconds / 60;

  const pad = (n: number) => String(n).padStart(2, "0");
  const clockText = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

  const arParts: string[] = [];
  if (hours === 1) arParts.push("ساعة واحدة");
  else if (hours === 2) arParts.push("ساعتان");
  else if (hours > 2) arParts.push(`${hours} ساعات`);

  if (minutes === 1) arParts.push("دقيقة واحدة");
  else if (minutes === 2) arParts.push("دقيقتان");
  else if (minutes >= 3 && minutes <= 10) arParts.push(`${minutes} دقائق`);
  else if (minutes > 10) arParts.push(`${minutes} دقيقة`);

  if (seconds > 0) arParts.push(`${seconds} ثانية`);
  const humanTextAr = arParts.join(" و ") || "0 دقيقة";

  const enParts: string[] = [];
  if (hours > 0) enParts.push(`${hours}h`);
  if (minutes > 0) enParts.push(`${minutes}m`);
  if (seconds > 0) enParts.push(`${seconds}s`);
  const humanTextEn = enParts.join(" ") || "0m";

  return {
    totalSeconds,
    totalMinutes,
    hours,
    minutes,
    seconds,
    secondsPerQuestion: diff.secondsPerQuestion,
    multiplier: diff.multiplier,
    clockText,
    humanTextAr,
    humanTextEn,
  };
}

export interface QuizSetupBlueprint {
  trackId: string;
  trackGroup: QuizTrackGroupId;
  trackLabelAr: string;
  trackLabelEn: string;
  isProfessional: boolean;
  specialization: string;
  workField: string;
  workSessionType: WorkSessionTypeId;
  curriculumLanguage: CurriculumLanguageId;
  topic: string;
  difficulty: QuizDifficultyId;
  questionCount: number;
  durationSeconds: number;
  durationClock: string;
  strictScopeOnly: true;
  createdAt: number;
}

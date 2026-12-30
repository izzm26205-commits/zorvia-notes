import { NextResponse } from "next/server";

let memoryStore: {
  users: Array<Record<string, unknown>>;
  stats: Record<string, { daily: number; weekly: number; monthly: number }>;
  feedback: Array<Record<string, unknown>>;
} = {
  users: [
    {
      email: "izzm26205@gmail.com",
      name: "المالك (Zorvia Owner)",
      tier: "VIP UNLIMITED",
      lastActive: "نشط الآن",
      lastActiveTs: Date.now(),
      actionsCount: 150,
      favoriteFeature: "السبورة التفاعلية AI + الأقلام الـ 36",
    },
  ],
  stats: {
    "الأقلام والكتابة الحرة": { daily: 18, weekly: 94, monthly: 380 },
    "السبورة التفاعلية AI": { daily: 12, weekly: 61, monthly: 240 },
    "مساعد الذكاء الاصطناعي (12 أداة)": { daily: 15, weekly: 72, monthly: 290 },
    "استوديو PDF": { daily: 8, weekly: 44, monthly: 175 },
    "مسجل المحاضرات الصوتي": { daily: 6, weekly: 33, monthly: 130 },
    "قارئ الباركود و QR": { daily: 5, weekly: 26, monthly: 102 },
    "الكاميرا الذكية للسبورة": { daily: 9, weekly: 48, monthly: 190 },
  },
  feedback: [],
};

export async function GET() {
  return NextResponse.json(memoryStore);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (body && Array.isArray(body.users)) {
      memoryStore = {
        users: body.users,
        stats: body.stats || memoryStore.stats,
        feedback: Array.isArray(body.feedback) ? body.feedback : memoryStore.feedback,
      };
    }
    return NextResponse.json({ ok: true, state: memoryStore });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}

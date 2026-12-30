export interface UserActivityRecord {
  email: string;
  name: string;
  tier: "FREE" | "VIP" | "VIP UNLIMITED";
  lastActive: string;
  lastActiveTs: number;
  actionsCount: number;
  favoriteFeature: string;
}

export interface FeedbackItem {
  id: string;
  senderEmail: string;
  type: "complaint" | "suggestion";
  message: string;
  createdAt: string;
  resolved: boolean;
}

interface CloudPayload {
  users: UserActivityRecord[];
  stats: Record<string, { daily: number; weekly: number; monthly: number }>;
  feedback: FeedbackItem[];
}

const KEY_LOCAL = "zorvia_cloud_telemetry_cache_v2";
const CLOUD_BUCKET_URL = "/api/cloud-sync";

const DEFAULT_STATE: CloudPayload = {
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

export function readLocalCloudState(): CloudPayload {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(KEY_LOCAL);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users : DEFAULT_STATE.users,
      stats: parsed.stats || DEFAULT_STATE.stats,
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export async function pullSharedCloudState(): Promise<CloudPayload> {
  const local = readLocalCloudState();
  try {
    const res = await fetch(CLOUD_BUCKET_URL, { cache: "no-store" });
    if (!res.ok) return local;
    const remote: CloudPayload = await res.json();
    if (!remote || !Array.isArray(remote.users)) return local;
    const userMap = new Map<string, UserActivityRecord>();
    [...local.users, ...remote.users].forEach((u) => {
      const prev = userMap.get(u.email);
      if (!prev || u.lastActiveTs >= prev.lastActiveTs) userMap.set(u.email, u);
    });
    const fbMap = new Map<string, FeedbackItem>();
    [...local.feedback, ...(remote.feedback || [])].forEach((f) => fbMap.set(f.id, f));
    const merged: CloudPayload = {
      users: Array.from(userMap.values()).sort((a, b) => b.actionsCount - a.actionsCount),
      stats: { ...local.stats, ...(remote.stats || {}) },
      feedback: Array.from(fbMap.values()).sort((a, b) => Number(b.id) - Number(a.id)),
    };
    localStorage.setItem(KEY_LOCAL, JSON.stringify(merged));
    return merged;
  } catch {
    return local;
  }
}

export async function pushSharedCloudState(next: CloudPayload): Promise<void> {
  if (typeof window !== "undefined") {
    localStorage.setItem(KEY_LOCAL, JSON.stringify(next));
  }
  try {
    await fetch(CLOUD_BUCKET_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
  } catch {}
}

export async function syncUserHeartbeat(user: { email: string; name: string; tier?: "FREE" | "VIP" | "VIP UNLIMITED"; feature?: string }) {
  if (!user.email) return;
  const st = await pullSharedCloudState();
  const idx = st.users.findIndex((u) => u.email.toLowerCase() === user.email.toLowerCase());
  const nowStr = new Date().toLocaleString("ar-EG", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
  if (idx >= 0) {
    st.users[idx] = {
      ...st.users[idx],
      name: user.name || st.users[idx].name,
      tier: user.tier || st.users[idx].tier,
      lastActive: nowStr,
      lastActiveTs: Date.now(),
      actionsCount: st.users[idx].actionsCount + 1,
      favoriteFeature: user.feature || st.users[idx].favoriteFeature,
    };
  } else {
    st.users.push({
      email: user.email,
      name: user.name || user.email.split("@")[0],
      tier: user.tier || "FREE",
      lastActive: nowStr,
      lastActiveTs: Date.now(),
      actionsCount: 1,
      favoriteFeature: user.feature || "الأقلام والكتابة الحرة",
    });
  }
  await pushSharedCloudState(st);
}

export async function trackFeatureUseCloud(featureName: string, userEmail?: string) {
  const st = readLocalCloudState();
  const cur = st.stats[featureName] || { daily: 0, weekly: 0, monthly: 0 };
  st.stats[featureName] = { daily: cur.daily + 1, weekly: cur.weekly + 1, monthly: cur.monthly + 1 };
  if (userEmail) {
    const u = st.users.find((x) => x.email.toLowerCase() === userEmail.toLowerCase());
    if (u) { u.actionsCount += 1; u.favoriteFeature = featureName; u.lastActiveTs = Date.now(); }
  }
  await pushSharedCloudState(st);
}

export async function submitUserFeedbackCloud(item: { senderEmail: string; type: "complaint" | "suggestion"; message: string }) {
  const st = await pullSharedCloudState();
  st.feedback.unshift({
    id: String(Date.now()),
    senderEmail: item.senderEmail || "مستخدم",
    type: item.type,
    message: item.message,
    createdAt: new Date().toLocaleString("ar-EG"),
    resolved: false,
  });
  await pushSharedCloudState(st);
}

export async function toggleFeedbackResolvedCloud(id: string) {
  const st = await pullSharedCloudState();
  st.feedback = st.feedback.map((f) => (f.id === id ? { ...f, resolved: !f.resolved } : f));
  await pushSharedCloudState(st);
}

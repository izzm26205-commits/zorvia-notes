import { OWNER_EMAIL, isOwnerEmail } from "@/lib/subscriptions/ownerAccess";

export type TelemetryTier = "FREE" | "VIP" | "VIP UNLIMITED";
export type PaidPlanType = "VIP" | "VIP_UNLIMITED";
export type BillingCycle = "monthly" | "yearly";
export type PaymentMethod = "vodafone_cash" | "instapay" | "fawry" | "card";
export type PaymentStatus = "pending" | "approved" | "rejected";
export type PromoKind = "discount" | "activation";
export type BroadcastSeverity = "info" | "offer" | "warning" | "urgent";

export interface UserActivityRecord {
  email: string;
  name: string;
  tier: TelemetryTier;
  lastActive: string;
  lastActiveTs: number;
  actionsCount: number;
  favoriteFeature: string;
  suspended?: boolean;
  aiCreditsUsedToday?: number;
  storageUsedBytes?: number;
  lifetimePaidEgp?: number;
  lifetimePaidUsd?: number;
  planActivatedAt?: number | null;
  planExpiresAt?: number | null;
  planNote?: string;
  limitsResetAt?: number | null;
}

export interface FeedbackItem {
  id: string;
  senderEmail: string;
  type: "complaint" | "suggestion";
  message: string;
  createdAt: string;
  resolved: boolean;
}

export interface PaymentRequestRecord {
  id: string;
  userEmail: string;
  userName: string;
  requestedPlan: PaidPlanType;
  billingCycle: BillingCycle;
  method: PaymentMethod;
  senderInfo: string;
  transactionRef: string;
  amountEgp: number;
  amountUsd: number;
  promoCode?: string | null;
  discountPercent?: number;
  receiptDataUrl?: string | null;
  receiptFileName?: string | null;
  status: PaymentStatus;
  ownerNote?: string;
  createdAt: string;
  createdAtTs: number;
  reviewedAt?: string | null;
}

export interface PromoCodeRecord {
  id: string;
  code: string;
  kind: PromoKind;
  discountPercent: number;
  grantsPlan?: PaidPlanType;
  durationDays: number;
  maxUses: number;
  usedCount: number;
  usedByEmails: string[];
  active: boolean;
  expiresAt?: string | null;
  createdAt: string;
}

export interface BroadcastAnnouncement {
  id: string;
  title: string;
  message: string;
  severity: BroadcastSeverity;
  active: boolean;
  createdAt: string;
  createdAtTs: number;
}

export interface AppControlConfig {
  // Pricing
  vipMonthlyEgp: number;
  vipMonthlyUsd: number;
  vipYearlyEgp: number;
  vipYearlyUsd: number;
  unlimitedMonthlyEgp: number;
  unlimitedMonthlyUsd: number;
  unlimitedYearlyEgp: number;
  unlimitedYearlyUsd: number;
  // Offers
  offerActive: boolean;
  activeOfferLabel: string;
  activeOfferPercent: number;
  // Payment channels
  vodafoneCashNumber: string;
  instaPayAddress: string;
  fawryCodeOrNote: string;
  cardGatewayNote: string;
  // Limits
  freeStorageGb: number;
  freeAiDailyCredits: number;
  freeWeeklyQuizzes: number;
  vipStorageGb: number;
  vipAiDailyCredits: number;
  vipWeeklyQuizzes: number;
  unlimitedStorageGb: number;
  // Ads (AdMob / AppLovin)
  adsEnabled: boolean;
  admobEnabled: boolean;
  applovinEnabled: boolean;
  admobAppId: string;
  applovinSdkKey: string;
  rewardedAdUnlockHours: number;
  // Global system toggles
  freeVipEvent: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface CloudPayload {
  users: UserActivityRecord[];
  stats: Record<string, { daily: number; weekly: number; monthly: number }>;
  feedback: FeedbackItem[];
  paymentRequests: PaymentRequestRecord[];
  promoCodes: PromoCodeRecord[];
  broadcasts: BroadcastAnnouncement[];
  config: AppControlConfig;
  updatedAt: number;
}

export const KEY_LOCAL = "zorvia_cloud_telemetry_cache_v2";
export const OWNER_STATE_EVENT = "zorvia-owner-state-updated";

export const DEFAULT_CONTROL_CONFIG: AppControlConfig = {
  vipMonthlyEgp: 149,
  vipMonthlyUsd: 4.99,
  vipYearlyEgp: 1390,
  vipYearlyUsd: 44.99,
  unlimitedMonthlyEgp: 299,
  unlimitedMonthlyUsd: 9.99,
  unlimitedYearlyEgp: 2790,
  unlimitedYearlyUsd: 89.99,
  offerActive: false,
  activeOfferLabel: "عرض خاص لفترة محدودة",
  activeOfferPercent: 20,
  vodafoneCashNumber: "01000000000",
  instaPayAddress: "zorvia@instapay",
  fawryCodeOrNote: "تواصل عبر الدعم أو أدخل رقم مرجع فوري باي بعد السداد",
  cardGatewayNote: "أرسل آخر 4 أرقام من البطاقة ومرجع التحويل للمراجعة اليدوية وتفعيل الباقة فوراً.",
  freeStorageGb: 10,
  freeAiDailyCredits: 2,
  freeWeeklyQuizzes: 3,
  vipStorageGb: 100,
  vipAiDailyCredits: 50,
  vipWeeklyQuizzes: 15,
  unlimitedStorageGb: 1000,
  adsEnabled: true,
  admobEnabled: true,
  applovinEnabled: false,
  admobAppId: "",
  applovinSdkKey: "",
  rewardedAdUnlockHours: 24,
  freeVipEvent: false,
  maintenanceMode: false,
  maintenanceMessage:
    "نقوم حالياً بإجراء تحديثات مهمة لتحسين الأداء والخدمة. سيعود التطبيق للعمل خلال وقت قصير.",
};

const DEFAULT_STATE: CloudPayload = {
  users: [
    {
      email: OWNER_EMAIL,
      name: "المالك (Zorvia Owner)",
      tier: "VIP UNLIMITED",
      lastActive: "نشط الآن",
      lastActiveTs: Date.now(),
      actionsCount: 150,
      favoriteFeature: "اختبر نفسك (Test Yourself) + الأقلام الـ 36",
      suspended: false,
      lifetimePaidEgp: 0,
      lifetimePaidUsd: 0,
      planActivatedAt: Date.now(),
      planExpiresAt: null,
      planNote: "حساب المالك — مدى الحياة",
    },
  ],
  stats: {
    "الأقلام والكتابة الحرة": { daily: 18, weekly: 94, monthly: 380 },
    "اختبر نفسك (Test Yourself)": { daily: 12, weekly: 61, monthly: 240 },
    "مساعد الذكاء الاصطناعي (12 أداة)": { daily: 15, weekly: 72, monthly: 290 },
    "استوديو PDF": { daily: 8, weekly: 44, monthly: 175 },
    "مسجل المحاضرات الصوتي": { daily: 6, weekly: 33, monthly: 130 },
    "قارئ الباركود و QR": { daily: 5, weekly: 26, monthly: 102 },
    "الكاميرا الذكية للسبورة": { daily: 9, weekly: 48, monthly: 190 },
  },
  feedback: [],
  paymentRequests: [],
  promoCodes: [],
  broadcasts: [],
  config: { ...DEFAULT_CONTROL_CONFIG },
  updatedAt: Date.now(),
};

function sanitizeConfig(raw: unknown): AppControlConfig {
  const c = (raw && typeof raw === "object" ? raw : {}) as Partial<AppControlConfig>;
  const num = (v: unknown, fallback: number, min = 0, max = 1_000_000) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  const str = (v: unknown, fallback: string) =>
    typeof v === "string" ? v : fallback;
  const bool = (v: unknown, fallback: boolean) =>
    typeof v === "boolean" ? v : fallback;

  return {
    vipMonthlyEgp: num(c.vipMonthlyEgp, DEFAULT_CONTROL_CONFIG.vipMonthlyEgp, 0, 100000),
    vipMonthlyUsd: num(c.vipMonthlyUsd, DEFAULT_CONTROL_CONFIG.vipMonthlyUsd, 0, 10000),
    vipYearlyEgp: num(c.vipYearlyEgp, DEFAULT_CONTROL_CONFIG.vipYearlyEgp, 0, 500000),
    vipYearlyUsd: num(c.vipYearlyUsd, DEFAULT_CONTROL_CONFIG.vipYearlyUsd, 0, 50000),
    unlimitedMonthlyEgp: num(
      c.unlimitedMonthlyEgp,
      DEFAULT_CONTROL_CONFIG.unlimitedMonthlyEgp,
      0,
      100000
    ),
    unlimitedMonthlyUsd: num(
      c.unlimitedMonthlyUsd,
      DEFAULT_CONTROL_CONFIG.unlimitedMonthlyUsd,
      0,
      10000
    ),
    unlimitedYearlyEgp: num(
      c.unlimitedYearlyEgp,
      DEFAULT_CONTROL_CONFIG.unlimitedYearlyEgp,
      0,
      500000
    ),
    unlimitedYearlyUsd: num(
      c.unlimitedYearlyUsd,
      DEFAULT_CONTROL_CONFIG.unlimitedYearlyUsd,
      0,
      50000
    ),
    offerActive: bool(c.offerActive, DEFAULT_CONTROL_CONFIG.offerActive),
    activeOfferLabel: str(c.activeOfferLabel, DEFAULT_CONTROL_CONFIG.activeOfferLabel),
    activeOfferPercent: num(
      c.activeOfferPercent,
      DEFAULT_CONTROL_CONFIG.activeOfferPercent,
      0,
      90
    ),
    vodafoneCashNumber: str(c.vodafoneCashNumber, DEFAULT_CONTROL_CONFIG.vodafoneCashNumber),
    instaPayAddress: str(c.instaPayAddress, DEFAULT_CONTROL_CONFIG.instaPayAddress),
    fawryCodeOrNote: str(c.fawryCodeOrNote, DEFAULT_CONTROL_CONFIG.fawryCodeOrNote),
    cardGatewayNote: str(c.cardGatewayNote, DEFAULT_CONTROL_CONFIG.cardGatewayNote),
    freeStorageGb: num(c.freeStorageGb, DEFAULT_CONTROL_CONFIG.freeStorageGb, 1, 500),
    freeAiDailyCredits: num(
      c.freeAiDailyCredits,
      DEFAULT_CONTROL_CONFIG.freeAiDailyCredits,
      0,
      100
    ),
    freeWeeklyQuizzes: num(
      c.freeWeeklyQuizzes,
      DEFAULT_CONTROL_CONFIG.freeWeeklyQuizzes,
      0,
      500
    ),
    vipStorageGb: num(c.vipStorageGb, DEFAULT_CONTROL_CONFIG.vipStorageGb, 10, 5000),
    vipAiDailyCredits: num(
      c.vipAiDailyCredits,
      DEFAULT_CONTROL_CONFIG.vipAiDailyCredits,
      5,
      1000
    ),
    vipWeeklyQuizzes: num(
      c.vipWeeklyQuizzes,
      DEFAULT_CONTROL_CONFIG.vipWeeklyQuizzes,
      1,
      1000
    ),
    unlimitedStorageGb: num(
      c.unlimitedStorageGb,
      DEFAULT_CONTROL_CONFIG.unlimitedStorageGb,
      100,
      10000
    ),
    adsEnabled: bool(c.adsEnabled, DEFAULT_CONTROL_CONFIG.adsEnabled),
    admobEnabled: bool(c.admobEnabled, DEFAULT_CONTROL_CONFIG.admobEnabled),
    applovinEnabled: bool(c.applovinEnabled, DEFAULT_CONTROL_CONFIG.applovinEnabled),
    admobAppId: str(c.admobAppId, DEFAULT_CONTROL_CONFIG.admobAppId),
    applovinSdkKey: str(c.applovinSdkKey, DEFAULT_CONTROL_CONFIG.applovinSdkKey),
    rewardedAdUnlockHours: num(
      c.rewardedAdUnlockHours,
      DEFAULT_CONTROL_CONFIG.rewardedAdUnlockHours,
      1,
      168
    ),
    freeVipEvent: bool(c.freeVipEvent, DEFAULT_CONTROL_CONFIG.freeVipEvent),
    maintenanceMode: bool(c.maintenanceMode, DEFAULT_CONTROL_CONFIG.maintenanceMode),
    maintenanceMessage: str(c.maintenanceMessage, DEFAULT_CONTROL_CONFIG.maintenanceMessage),
  };
}

function ensureOwnerRecord(users: UserActivityRecord[]): UserActivityRecord[] {
  const list = Array.isArray(users) ? [...users] : [];
  const ownerIdx = list.findIndex((u) => isOwnerEmail(u.email));
  if (ownerIdx >= 0) {
    list[ownerIdx] = {
      ...list[ownerIdx],
      email: OWNER_EMAIL,
      tier: "VIP UNLIMITED",
      suspended: false,
      planExpiresAt: null,
      planNote: "حساب المالك — مدى الحياة",
    };
  } else {
    list.unshift({ ...DEFAULT_STATE.users[0] });
  }
  return list;
}

function emitStateUpdated(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(OWNER_STATE_EVENT));
  } catch {
    // Ignore dispatch errors
  }
}

export function readLocalCloudState(): CloudPayload {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(KEY_LOCAL);
    if (!raw) return { ...DEFAULT_STATE, config: { ...DEFAULT_CONTROL_CONFIG } };
    const parsed = JSON.parse(raw) as Partial<CloudPayload>;
    return {
      users: ensureOwnerRecord(
        Array.isArray(parsed.users) && parsed.users.length
          ? parsed.users
          : DEFAULT_STATE.users
      ),
      stats: parsed.stats && typeof parsed.stats === "object" ? parsed.stats : DEFAULT_STATE.stats,
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      paymentRequests: Array.isArray(parsed.paymentRequests)
        ? parsed.paymentRequests
        : [],
      promoCodes: Array.isArray(parsed.promoCodes) ? parsed.promoCodes : [],
      broadcasts: Array.isArray(parsed.broadcasts) ? parsed.broadcasts : [],
      config: sanitizeConfig(parsed.config),
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return { ...DEFAULT_STATE, config: { ...DEFAULT_CONTROL_CONFIG } };
  }
}

export async function pullSharedCloudState(): Promise<CloudPayload> {
  return readLocalCloudState();
}

export async function pushSharedCloudState(next: CloudPayload): Promise<void> {
  if (typeof window !== "undefined") {
    const normalized: CloudPayload = {
      ...next,
      users: ensureOwnerRecord(next.users),
      config: sanitizeConfig(next.config),
      updatedAt: Date.now(),
    };
    localStorage.setItem(KEY_LOCAL, JSON.stringify(normalized));
    emitStateUpdated();
  }
}

function formatArNow(): string {
  return new Date().toLocaleString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  });
}

export async function syncUserHeartbeat(user: {
  email: string;
  name: string;
  tier?: TelemetryTier;
  feature?: string;
  storageUsedBytes?: number;
}) {
  if (!user.email) return;
  const st = await pullSharedCloudState();
  const cleanEmail = user.email.trim().toLowerCase();
  const ownerFlag = isOwnerEmail(cleanEmail);
  const idx = st.users.findIndex((u) => u.email.toLowerCase() === cleanEmail);
  const nowStr = formatArNow();

  if (idx >= 0) {
    const existing = st.users[idx];
    // Preserve owner-assigned tier! Only owner account is auto-pinned to VIP UNLIMITED.
    st.users[idx] = {
      ...existing,
      name: user.name || existing.name,
      tier: ownerFlag ? "VIP UNLIMITED" : existing.tier || user.tier || "FREE",
      lastActive: nowStr,
      lastActiveTs: Date.now(),
      actionsCount: existing.actionsCount + 1,
      favoriteFeature: user.feature || existing.favoriteFeature,
      storageUsedBytes:
        typeof user.storageUsedBytes === "number"
          ? user.storageUsedBytes
          : existing.storageUsedBytes,
      suspended: ownerFlag ? false : existing.suspended,
    };
  } else {
    st.users.push({
      email: cleanEmail,
      name: user.name || cleanEmail.split("@")[0],
      tier: ownerFlag ? "VIP UNLIMITED" : user.tier || "FREE",
      lastActive: nowStr,
      lastActiveTs: Date.now(),
      actionsCount: 1,
      favoriteFeature: user.feature || "الأقلام والكتابة الحرة",
      suspended: false,
      aiCreditsUsedToday: 0,
      storageUsedBytes: user.storageUsedBytes ?? 0,
      lifetimePaidEgp: 0,
      lifetimePaidUsd: 0,
      planActivatedAt: ownerFlag ? Date.now() : null,
      planExpiresAt: null,
      planNote: ownerFlag ? "حساب المالك — مدى الحياة" : undefined,
    });
  }
  await pushSharedCloudState(st);
}

export async function trackFeatureUseCloud(featureName: string, userEmail?: string) {
  const st = readLocalCloudState();
  const cur = st.stats[featureName] || { daily: 0, weekly: 0, monthly: 0 };
  st.stats[featureName] = {
    daily: cur.daily + 1,
    weekly: cur.weekly + 1,
    monthly: cur.monthly + 1,
  };
  if (userEmail) {
    const u = st.users.find((x) => x.email.toLowerCase() === userEmail.toLowerCase());
    if (u) {
      u.actionsCount += 1;
      u.favoriteFeature = featureName;
      u.lastActiveTs = Date.now();
    }
  }
  await pushSharedCloudState(st);
}

export async function submitUserFeedbackCloud(item: {
  senderEmail: string;
  type: "complaint" | "suggestion";
  message: string;
}) {
  const st = await pullSharedCloudState();
  st.feedback.unshift({
    id: `fb_${Date.now()}`,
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
  st.feedback = st.feedback.map((f) =>
    f.id === id ? { ...f, resolved: !f.resolved } : f
  );
  await pushSharedCloudState(st);
}

// ---------- Pricing Calculation ----------

export function computePlanPrice(
  config: AppControlConfig,
  plan: PaidPlanType,
  cycle: BillingCycle,
  promoDiscountPercent = 0
): {
  baseEgp: number;
  baseUsd: number;
  effectiveDiscountPercent: number;
  finalEgp: number;
  finalUsd: number;
} {
  const baseEgp =
    plan === "VIP"
      ? cycle === "yearly"
        ? config.vipYearlyEgp
        : config.vipMonthlyEgp
      : cycle === "yearly"
        ? config.unlimitedYearlyEgp
        : config.unlimitedMonthlyEgp;

  const baseUsd =
    plan === "VIP"
      ? cycle === "yearly"
        ? config.vipYearlyUsd
        : config.vipMonthlyUsd
      : cycle === "yearly"
        ? config.unlimitedYearlyUsd
        : config.unlimitedMonthlyUsd;

  const offerPct = config.offerActive ? config.activeOfferPercent : 0;
  const effectiveDiscountPercent = Math.min(
    100,
    Math.max(0, Math.max(offerPct, promoDiscountPercent))
  );
  const factor = (100 - effectiveDiscountPercent) / 100;

  return {
    baseEgp,
    baseUsd,
    effectiveDiscountPercent,
    finalEgp: Math.max(0, Math.round(baseEgp * factor)),
    finalUsd: Math.max(0, Number((baseUsd * factor).toFixed(2))),
  };
}

// ---------- Owner Actions on Users ----------

export async function ownerUpdateUserTier(
  email: string,
  tier: TelemetryTier,
  options?: { durationDays?: number | null; note?: string }
): Promise<UserActivityRecord | null> {
  const cleanEmail = email.trim().toLowerCase();
  const st = await pullSharedCloudState();
  const idx = st.users.findIndex((u) => u.email.toLowerCase() === cleanEmail);
  if (idx < 0) return null;

  const isOwner = isOwnerEmail(cleanEmail);
  const nextTier: TelemetryTier = isOwner ? "VIP UNLIMITED" : tier;
  const now = Date.now();
  const expiresAt =
    isOwner || nextTier === "FREE" || !options?.durationDays
      ? null
      : now + options.durationDays * 24 * 60 * 60 * 1000;

  st.users[idx] = {
    ...st.users[idx],
    tier: nextTier,
    planActivatedAt: now,
    planExpiresAt: expiresAt,
    planNote: options?.note ?? (isOwner ? "حساب المالك — مدى الحياة" : `تم التعديل بواسطة المالك إلى ${nextTier}`),
  };
  await pushSharedCloudState(st);
  return st.users[idx];
}

export async function ownerToggleUserSuspended(
  email: string,
  suspended: boolean
): Promise<boolean> {
  const cleanEmail = email.trim().toLowerCase();
  if (isOwnerEmail(cleanEmail)) return false;
  const st = await pullSharedCloudState();
  const idx = st.users.findIndex((u) => u.email.toLowerCase() === cleanEmail);
  if (idx < 0) return false;
  st.users[idx] = { ...st.users[idx], suspended };
  await pushSharedCloudState(st);
  return true;
}

export async function ownerResetUserLimits(email: string): Promise<boolean> {
  const cleanEmail = email.trim().toLowerCase();
  const st = await pullSharedCloudState();
  const idx = st.users.findIndex((u) => u.email.toLowerCase() === cleanEmail);
  if (idx < 0) return false;
  st.users[idx] = {
    ...st.users[idx],
    aiCreditsUsedToday: 0,
    limitsResetAt: Date.now(),
  };
  await pushSharedCloudState(st);
  return true;
}

export function getUserCloudRecord(email?: string | null): UserActivityRecord | null {
  if (!email) return null;
  const cleanEmail = email.trim().toLowerCase();
  const st = readLocalCloudState();
  return st.users.find((u) => u.email.toLowerCase() === cleanEmail) ?? null;
}

// ---------- Payment Requests (Manual Checkout + Owner Approval) ----------

export async function submitPaymentRequestCloud(input: {
  userEmail: string;
  userName: string;
  requestedPlan: PaidPlanType;
  billingCycle: BillingCycle;
  method: PaymentMethod;
  senderInfo: string;
  transactionRef: string;
  promoCode?: string | null;
  discountPercent?: number;
  amountEgp: number;
  amountUsd: number;
  receiptDataUrl?: string | null;
  receiptFileName?: string | null;
}): Promise<PaymentRequestRecord> {
  const st = await pullSharedCloudState();
  const now = Date.now();
  const record: PaymentRequestRecord = {
    id: `pay_${now}_${Math.random().toString(36).slice(2, 6)}`,
    userEmail: input.userEmail.trim().toLowerCase(),
    userName: input.userName.trim() || input.userEmail.split("@")[0] || "مستخدم",
    requestedPlan: input.requestedPlan,
    billingCycle: input.billingCycle,
    method: input.method,
    senderInfo: input.senderInfo.trim(),
    transactionRef: input.transactionRef.trim(),
    amountEgp: input.amountEgp,
    amountUsd: input.amountUsd,
    promoCode: input.promoCode ? input.promoCode.trim().toUpperCase() : null,
    discountPercent: input.discountPercent ?? 0,
    receiptDataUrl: input.receiptDataUrl ?? null,
    receiptFileName: input.receiptFileName ?? null,
    status: "pending",
    ownerNote: "",
    createdAt: formatArNow(),
    createdAtTs: now,
    reviewedAt: null,
  };

  st.paymentRequests.unshift(record);
  await pushSharedCloudState(st);
  return record;
}

export async function ownerReviewPaymentRequest(
  requestId: string,
  decision: "approved" | "rejected",
  ownerNote = ""
): Promise<PaymentRequestRecord | null> {
  const st = await pullSharedCloudState();
  const idx = st.paymentRequests.findIndex((r) => r.id === requestId);
  if (idx < 0) return null;

  const req = st.paymentRequests[idx];
  if (req.status === "approved" && decision === "approved") return req;

  const now = Date.now();
  const updatedReq: PaymentRequestRecord = {
    ...req,
    status: decision,
    ownerNote: ownerNote.trim() || req.ownerNote || "",
    reviewedAt: formatArNow(),
  };
  st.paymentRequests[idx] = updatedReq;

  if (decision === "approved") {
    const durationDays = req.billingCycle === "yearly" ? 365 : 30;
    const targetTier: TelemetryTier =
      req.requestedPlan === "VIP_UNLIMITED" ? "VIP UNLIMITED" : "VIP";
    const uIdx = st.users.findIndex(
      (u) => u.email.toLowerCase() === req.userEmail.toLowerCase()
    );
    if (uIdx >= 0) {
      const existing = st.users[uIdx];
      st.users[uIdx] = {
        ...existing,
        tier: isOwnerEmail(existing.email) ? "VIP UNLIMITED" : targetTier,
        planActivatedAt: now,
        planExpiresAt: isOwnerEmail(existing.email)
          ? null
          : now + durationDays * 24 * 60 * 60 * 1000,
        lifetimePaidEgp: (existing.lifetimePaidEgp ?? 0) + req.amountEgp,
        lifetimePaidUsd: Number(
          ((existing.lifetimePaidUsd ?? 0) + req.amountUsd).toFixed(2)
        ),
        planNote: `تم تفعيل ${targetTier} بعد موافقة المالك على طلب #${req.id.slice(-6)}`,
      };
    } else {
      st.users.push({
        email: req.userEmail,
        name: req.userName,
        tier: targetTier,
        lastActive: formatArNow(),
        lastActiveTs: now,
        actionsCount: 1,
        favoriteFeature: "اشتراك جديد",
        suspended: false,
        lifetimePaidEgp: req.amountEgp,
        lifetimePaidUsd: req.amountUsd,
        planActivatedAt: now,
        planExpiresAt: now + durationDays * 24 * 60 * 60 * 1000,
        planNote: `تم تفعيل ${targetTier} بعد موافقة المالك`,
      });
    }

    // Increment discount promo code usage if one was applied
    if (req.promoCode) {
      const pIdx = st.promoCodes.findIndex(
        (p) => p.code.toUpperCase() === req.promoCode?.toUpperCase() && p.kind === "discount"
      );
      if (pIdx >= 0) {
        const promo = st.promoCodes[pIdx];
        if (!promo.usedByEmails.includes(req.userEmail)) {
          promo.usedCount += 1;
          promo.usedByEmails.push(req.userEmail);
        }
      }
    }
  }

  await pushSharedCloudState(st);
  return updatedReq;
}

// ---------- Promo & Activation Codes ----------

export async function ownerCreatePromoCode(input: {
  code: string;
  kind: PromoKind;
  discountPercent: number;
  grantsPlan?: PaidPlanType;
  durationDays: number;
  maxUses: number;
  expiresAt?: string | null;
}): Promise<{ ok: true; record: PromoCodeRecord } | { ok: false; error: string }> {
  const cleanCode = input.code.trim().toUpperCase().replace(/\s+/g, "");
  if (cleanCode.length < 3) {
    return { ok: false, error: "الكود يجب أن لا يقل عن 3 أحرف أو أرقام." };
  }
  const st = await pullSharedCloudState();
  if (st.promoCodes.some((p) => p.code.toUpperCase() === cleanCode)) {
    return { ok: false, error: "هذا الكود موجود بالفعل." };
  }
  const record: PromoCodeRecord = {
    id: `promo_${Date.now()}`,
    code: cleanCode,
    kind: input.kind,
    discountPercent: Math.min(100, Math.max(1, Math.round(input.discountPercent || 10))),
    grantsPlan: input.kind === "activation" ? input.grantsPlan || "VIP" : undefined,
    durationDays: Math.max(1, Math.round(input.durationDays || 30)),
    maxUses: Math.max(1, Math.round(input.maxUses || 1)),
    usedCount: 0,
    usedByEmails: [],
    active: true,
    expiresAt: input.expiresAt?.trim() || null,
    createdAt: formatArNow(),
  };
  st.promoCodes.unshift(record);
  await pushSharedCloudState(st);
  return { ok: true, record };
}

export async function ownerTogglePromoCode(id: string, active: boolean): Promise<void> {
  const st = await pullSharedCloudState();
  st.promoCodes = st.promoCodes.map((p) => (p.id === id ? { ...p, active } : p));
  await pushSharedCloudState(st);
}

export async function ownerDeletePromoCode(id: string): Promise<void> {
  const st = await pullSharedCloudState();
  st.promoCodes = st.promoCodes.filter((p) => p.id !== id);
  await pushSharedCloudState(st);
}

export function validatePromoCode(
  rawCode: string,
  userEmail: string
):
  | { ok: true; promo: PromoCodeRecord }
  | { ok: false; error: string } {
  const clean = rawCode.trim().toUpperCase();
  if (!clean) return { ok: false, error: "أدخل كود الخصم أو التفعيل أولاً." };
  const st = readLocalCloudState();
  const promo = st.promoCodes.find((p) => p.code.toUpperCase() === clean);
  if (!promo) {
    return { ok: false, error: "الكود غير صالح أو غير صادر من لوحة المالك." };
  }
  if (!promo.active) {
    return { ok: false, error: "هذا الكود متوقف حالياً." };
  }
  if (promo.expiresAt) {
    const expTs = new Date(promo.expiresAt).getTime();
    if (Number.isFinite(expTs) && expTs < Date.now()) {
      return { ok: false, error: "انتهت صلاحية هذا الكود." };
    }
  }
  if (promo.usedCount >= promo.maxUses) {
    return { ok: false, error: "تم استنفاد الحد الأقصى لاستخدام هذا الكود." };
  }
  const emailLower = userEmail.trim().toLowerCase();
  if (emailLower && promo.usedByEmails.includes(emailLower)) {
    return { ok: false, error: "لقد استخدمت هذا الكود مسبقاً." };
  }
  return { ok: true, promo };
}

export async function redeemActivationCodeCloud(
  rawCode: string,
  userEmail: string,
  userName: string
): Promise<
  | { ok: true; plan: PaidPlanType; durationDays: number; code: string }
  | { ok: false; error: string }
> {
  const cleanEmail = userEmail.trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, error: "يجب تسجيل الدخول بحساب بريد إلكتروني لتفعيل الكود." };
  }
  const validation = validatePromoCode(rawCode, cleanEmail);
  if (!validation.ok) return validation;
  const promo = validation.promo;
  if (promo.kind !== "activation" || !promo.grantsPlan) {
    return {
      ok: false,
      error: "هذا كود خصم على الدفع وليس كود تفعيل مباشر. استخدمه في صفحة الدفع.",
    };
  }

  const st = await pullSharedCloudState();
  const idx = st.promoCodes.findIndex((p) => p.id === promo.id);
  if (idx < 0) return { ok: false, error: "الكود غير موجود." };

  st.promoCodes[idx].usedCount += 1;
  st.promoCodes[idx].usedByEmails.push(cleanEmail);

  const now = Date.now();
  const targetTier: TelemetryTier =
    promo.grantsPlan === "VIP_UNLIMITED" ? "VIP UNLIMITED" : "VIP";
  const expiresAt = now + promo.durationDays * 24 * 60 * 60 * 1000;

  const uIdx = st.users.findIndex((u) => u.email.toLowerCase() === cleanEmail);
  if (uIdx >= 0) {
    st.users[uIdx] = {
      ...st.users[uIdx],
      tier: isOwnerEmail(cleanEmail) ? "VIP UNLIMITED" : targetTier,
      planActivatedAt: now,
      planExpiresAt: isOwnerEmail(cleanEmail) ? null : expiresAt,
      planNote: `تم التفعيل بكود المالك: ${promo.code} (${promo.durationDays} يوم)`,
    };
  } else {
    st.users.push({
      email: cleanEmail,
      name: userName || cleanEmail.split("@")[0],
      tier: targetTier,
      lastActive: formatArNow(),
      lastActiveTs: now,
      actionsCount: 1,
      favoriteFeature: "تفعيل بكود رسمي",
      suspended: false,
      lifetimePaidEgp: 0,
      lifetimePaidUsd: 0,
      planActivatedAt: now,
      planExpiresAt: expiresAt,
      planNote: `تم التفعيل بكود المالك: ${promo.code} (${promo.durationDays} يوم)`,
    });
  }

  await pushSharedCloudState(st);
  return {
    ok: true,
    plan: promo.grantsPlan,
    durationDays: promo.durationDays,
    code: promo.code,
  };
}

// ---------- Control Config & Broadcast Announcements ----------

export async function ownerUpdateConfig(
  patch: Partial<AppControlConfig>
): Promise<AppControlConfig> {
  const st = await pullSharedCloudState();
  st.config = sanitizeConfig({ ...st.config, ...patch });
  await pushSharedCloudState(st);
  return st.config;
}

export async function ownerPublishBroadcast(input: {
  title: string;
  message: string;
  severity?: BroadcastSeverity;
}): Promise<BroadcastAnnouncement> {
  const st = await pullSharedCloudState();
  const item: BroadcastAnnouncement = {
    id: `bc_${Date.now()}`,
    title: input.title.trim() || "إشعار من إدارة Zorvia Notes",
    message: input.message.trim(),
    severity: input.severity || "info",
    active: true,
    createdAt: formatArNow(),
    createdAtTs: Date.now(),
  };
  st.broadcasts.unshift(item);
  await pushSharedCloudState(st);
  return item;
}

export async function ownerToggleBroadcast(id: string, active: boolean): Promise<void> {
  const st = await pullSharedCloudState();
  st.broadcasts = st.broadcasts.map((b) => (b.id === id ? { ...b, active } : b));
  await pushSharedCloudState(st);
}

export async function ownerDeleteBroadcast(id: string): Promise<void> {
  const st = await pullSharedCloudState();
  st.broadcasts = st.broadcasts.filter((b) => b.id !== id);
  await pushSharedCloudState(st);
}

// ---------- Revenue & Dashboard Analytics ----------

export function computeOwnerAnalytics(st: CloudPayload) {
  const approved = st.paymentRequests.filter((r) => r.status === "approved");
  const pending = st.paymentRequests.filter((r) => r.status === "pending");
  const rejected = st.paymentRequests.filter((r) => r.status === "rejected");

  const totalRevenueEgp = approved.reduce((sum, r) => sum + (r.amountEgp || 0), 0);
  const totalRevenueUsd = Number(
    approved.reduce((sum, r) => sum + (r.amountUsd || 0), 0).toFixed(2)
  );
  const pendingRevenueEgp = pending.reduce((sum, r) => sum + (r.amountEgp || 0), 0);
  const pendingRevenueUsd = Number(
    pending.reduce((sum, r) => sum + (r.amountUsd || 0), 0).toFixed(2)
  );

  const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const monthlyRevenueEgp = approved
    .filter((r) => r.createdAtTs >= monthAgo)
    .reduce((sum, r) => sum + (r.amountEgp || 0), 0);

  const freeCount = st.users.filter((u) => u.tier === "FREE").length;
  const vipCount = st.users.filter((u) => u.tier === "VIP").length;
  const unlimitedCount = st.users.filter((u) => u.tier === "VIP UNLIMITED").length;
  const suspendedCount = st.users.filter((u) => u.suspended).length;
  const nonOwnerPaidCount = st.users.filter(
    (u) => !isOwnerEmail(u.email) && (u.tier === "VIP" || u.tier === "VIP UNLIMITED")
  ).length;
  const nonOwnerTotal = Math.max(1, st.users.filter((u) => !isOwnerEmail(u.email)).length);

  return {
    totalRevenueEgp,
    totalRevenueUsd,
    monthlyRevenueEgp,
    pendingRevenueEgp,
    pendingRevenueUsd,
    approvedCount: approved.length,
    pendingCount: pending.length,
    rejectedCount: rejected.length,
    freeCount,
    vipCount,
    unlimitedCount,
    suspendedCount,
    nonOwnerPaidCount,
    conversionRate: Math.round((nonOwnerPaidCount / nonOwnerTotal) * 100),
  };
}

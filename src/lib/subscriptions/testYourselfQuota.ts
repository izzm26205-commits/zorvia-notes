import type { PlanType } from "@/lib/db/zorviaDb";

export const TEST_YOURSELF_QUOTA_KEY = "zorvia_test_yourself_quota_v1";
export const TEST_YOURSELF_QUOTA_EVENT = "zorvia-test-yourself-quota-updated";
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export const DEFAULT_FREE_WEEKLY_QUIZZES = 3;
export const DEFAULT_VIP_WEEKLY_QUIZZES = 15;

export interface QuizQuotaUsageEntry {
  windowStartMs: number;
  usedCount: number;
  historyTs: number[];
}

type QuizQuotaStore = Record<string, QuizQuotaUsageEntry>;

export interface QuizQuotaStatus {
  planType: PlanType;
  isUnlimited: boolean;
  weeklyLimit: number | null;
  usedThisWeek: number;
  remainingThisWeek: number | null;
  windowStartMs: number;
  resetsAtMs: number;
  canStart: boolean;
}

function normalizeUserKey(userEmail?: string | null): string {
  const cleaned = (userEmail ?? "").trim().toLowerCase();
  return cleaned || "guest";
}

function normalizeEffectivePlan(
  planType?: PlanType | string | null,
  isOwner?: boolean,
  freeVipEvent?: boolean
): PlanType {
  if (isOwner) return "VIP_UNLIMITED";
  if (planType === "VIP_UNLIMITED" || planType === "VIP UNLIMITED") {
    return "VIP_UNLIMITED";
  }
  if (planType === "VIP" || freeVipEvent) {
    return "VIP";
  }
  return "FREE";
}

function readQuotaStore(): QuizQuotaStore {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(TEST_YOURSELF_QUOTA_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as QuizQuotaStore;
  } catch {
    return {};
  }
}

function writeQuotaStore(store: QuizQuotaStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEST_YOURSELF_QUOTA_KEY, JSON.stringify(store));
    window.dispatchEvent(new Event(TEST_YOURSELF_QUOTA_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function getQuizWeeklyLimit(params: {
  planType?: PlanType | string | null;
  isOwner?: boolean;
  freeVipEvent?: boolean;
  freeWeeklyLimit?: number;
  vipWeeklyLimit?: number;
}): { effectivePlan: PlanType; isUnlimited: boolean; weeklyLimit: number | null } {
  const effectivePlan = normalizeEffectivePlan(
    params.planType,
    params.isOwner,
    params.freeVipEvent
  );
  if (effectivePlan === "VIP_UNLIMITED") {
    return { effectivePlan, isUnlimited: true, weeklyLimit: null };
  }
  if (effectivePlan === "VIP") {
    const limit =
      typeof params.vipWeeklyLimit === "number" && params.vipWeeklyLimit > 0
        ? Math.floor(params.vipWeeklyLimit)
        : DEFAULT_VIP_WEEKLY_QUIZZES;
    return { effectivePlan, isUnlimited: false, weeklyLimit: limit };
  }
  const limit =
    typeof params.freeWeeklyLimit === "number" && params.freeWeeklyLimit >= 0
      ? Math.floor(params.freeWeeklyLimit)
      : DEFAULT_FREE_WEEKLY_QUIZZES;
  return { effectivePlan, isUnlimited: false, weeklyLimit: limit };
}

function getFreshEntry(userKey: string, now: number): QuizQuotaUsageEntry {
  const store = readQuotaStore();
  const existing = store[userKey];
  if (
    !existing ||
    typeof existing.windowStartMs !== "number" ||
    now - existing.windowStartMs >= WEEK_MS
  ) {
    return {
      windowStartMs: now,
      usedCount: 0,
      historyTs: [],
    };
  }
  const recentHistory = Array.isArray(existing.historyTs)
    ? existing.historyTs.filter((ts) => typeof ts === "number" && now - ts < WEEK_MS)
    : [];
  const usedCount = Math.max(
    recentHistory.length,
    typeof existing.usedCount === "number" && Number.isFinite(existing.usedCount)
      ? Math.max(0, Math.floor(existing.usedCount))
      : 0
  );
  return {
    windowStartMs: existing.windowStartMs,
    usedCount,
    historyTs: recentHistory,
  };
}

export function getQuizQuotaStatus(params: {
  userEmail?: string | null;
  planType?: PlanType | string | null;
  isOwner?: boolean;
  freeVipEvent?: boolean;
  freeWeeklyLimit?: number;
  vipWeeklyLimit?: number;
  nowMs?: number;
}): QuizQuotaStatus {
  const now = params.nowMs ?? Date.now();
  const userKey = normalizeUserKey(params.userEmail);
  const { effectivePlan, isUnlimited, weeklyLimit } = getQuizWeeklyLimit(params);
  const entry = getFreshEntry(userKey, now);
  const resetsAtMs = entry.windowStartMs + WEEK_MS;

  if (isUnlimited || weeklyLimit === null) {
    return {
      planType: effectivePlan,
      isUnlimited: true,
      weeklyLimit: null,
      usedThisWeek: entry.usedCount,
      remainingThisWeek: null,
      windowStartMs: entry.windowStartMs,
      resetsAtMs,
      canStart: true,
    };
  }

  const remaining = Math.max(0, weeklyLimit - entry.usedCount);
  return {
    planType: effectivePlan,
    isUnlimited: false,
    weeklyLimit,
    usedThisWeek: entry.usedCount,
    remainingThisWeek: remaining,
    windowStartMs: entry.windowStartMs,
    resetsAtMs,
    canStart: remaining > 0,
  };
}

export function consumeQuizQuota(params: {
  userEmail?: string | null;
  planType?: PlanType | string | null;
  isOwner?: boolean;
  freeVipEvent?: boolean;
  freeWeeklyLimit?: number;
  vipWeeklyLimit?: number;
  nowMs?: number;
}): { ok: boolean; status: QuizQuotaStatus } {
  const now = params.nowMs ?? Date.now();
  const current = getQuizQuotaStatus({ ...params, nowMs: now });
  if (!current.canStart) {
    return { ok: false, status: current };
  }

  const userKey = normalizeUserKey(params.userEmail);
  const store = readQuotaStore();
  const entry = getFreshEntry(userKey, now);
  store[userKey] = {
    windowStartMs: entry.usedCount === 0 ? now : entry.windowStartMs,
    usedCount: entry.usedCount + 1,
    historyTs: [...entry.historyTs, now],
  };
  writeQuotaStore(store);

  return {
    ok: true,
    status: getQuizQuotaStatus({ ...params, nowMs: now }),
  };
}

export function resetQuizQuota(userEmail?: string | null): void {
  const userKey = normalizeUserKey(userEmail);
  const store = readQuotaStore();
  delete store[userKey];
  writeQuotaStore(store);
}

export function formatQuizQuotaLabel(
  status: QuizQuotaStatus,
  locale: "ar" | "en"
): string {
  const isAr = locale === "ar";
  if (status.isUnlimited || status.weeklyLimit === null) {
    return isAr ? "بلا حدود (∞)" : "Unlimited (∞)";
  }
  const rem = status.remainingThisWeek ?? 0;
  return isAr
    ? `${rem} من ${status.weeklyLimit} أسبوعياً`
    : `${rem} / ${status.weeklyLimit} weekly`;
}

export function formatNextResetHint(resetsAtMs: number, locale: "ar" | "en"): string {
  const diffMs = Math.max(0, resetsAtMs - Date.now());
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  if (locale === "ar") {
    if (days <= 1) return "يتجدد خلال أقل من يوم";
    if (days === 2) return "يتجدد خلال يومين";
    return `يتجدد خلال ${days} أيام`;
  }
  return days <= 1 ? "Resets in < 1 day" : `Resets in ${days} days`;
}

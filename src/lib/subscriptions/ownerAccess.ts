import type { PlanType, UserProfileRecord } from "@/lib/db/zorviaDb";

export const OWNER_EMAIL = "izzm26205@gmail.com";
export const LEGACY_OWNER_SESSION_KEY = "zorvia_owner_authenticated_v1";

export function isOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_EMAIL;
}

/**
 * Returns true ONLY for the authenticated owner account (Google OAuth or manual email sign-in).
 * Guests and all other users (regardless of FREE / VIP / VIP_UNLIMITED plan) always return false.
 */
export function isVerifiedOwnerProfile(
  profile?: Pick<UserProfileRecord, "email" | "authMode" | "sessionActive"> | null
): boolean {
  if (!profile) return false;
  if (profile.authMode === "guest") return false;
  if (!isOwnerEmail(profile.email)) return false;
  return profile.sessionActive !== false;
}

export function clearLegacyOwnerSessionFlag(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_OWNER_SESSION_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function telemetryTierToPlanType(
  tier?: "FREE" | "VIP" | "VIP UNLIMITED" | string | null
): PlanType {
  if (tier === "VIP UNLIMITED" || tier === "VIP_UNLIMITED") return "VIP_UNLIMITED";
  if (tier === "VIP") return "VIP";
  return "FREE";
}

export function planTypeToTelemetryTier(
  plan?: PlanType | string | null
): "FREE" | "VIP" | "VIP UNLIMITED" {
  if (plan === "VIP_UNLIMITED" || plan === "VIP UNLIMITED") return "VIP UNLIMITED";
  if (plan === "VIP") return "VIP";
  return "FREE";
}

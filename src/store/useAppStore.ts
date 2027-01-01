"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  buildDefaultUserProfile,
  getActiveUserProfile,
  getCurrentOwnerUserId,
  getScopedStorageKey,
  GOOGLE_DRIVE_FILE_SCOPE,
  resolveOwnerUserId,
  setCurrentOwnerUserId,
  upsertActiveUserProfile,
  type PlanType,
  type UserProfileRecord,
} from "@/lib/db/zorviaDb";
import { calculateStorageUsage } from "@/lib/db/workspaceService";
import {
  markExplicitSignOut,
  readPersistedAuthSession,
  writePersistedAuthSession,
  type GoogleAuthAccount,
} from "@/lib/auth/authService";
import {
  clearLegacyOwnerSessionFlag,
  isOwnerEmail,
  isVerifiedOwnerProfile,
  planTypeToTelemetryTier,
  telemetryTierToPlanType,
} from "@/lib/subscriptions/ownerAccess";
import {
  getUserCloudRecord,
  readLocalCloudState,
  syncUserHeartbeat,
} from "@/lib/analytics/ownerTelemetry";
import type { BrushPressureCurve } from "@/lib/brushes/penCatalog";

export type AppTheme = "dark" | "light";
export type AppLocale = "en" | "ar";
export type AppStage = "splash" | "onboarding" | "auth" | "dashboard";
export type DashboardSection =
  | "home"
  | "all"
  | "recent"
  | "favorites"
  | "trash"
  | "folders"
  | "ai"
  | "settings"
  | "support";

export type SortOrder = "latest" | "oldest" | "title";
export type LibraryViewMode = "grid" | "list";
export type EditorTool = "select" | "pen" | "highlighter" | "eraser" | "text";
export type EraserMode = "stroke" | "precision";
export type ToolbarDockPosition = "top" | "left";

export interface BrushOverrideSettings {
  widthMm: number;
  opacity: number;
  stabilization: number;
  pressureCurve?: BrushPressureCurve;
  pressureSensitivity?: number;
  nibAngleDeg?: number;
  grainStrength?: number;
  glowBlur?: number;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface AppState {
  // Persisted Preferences
  theme: AppTheme;
  locale: AppLocale;
  hasCompletedOnboarding: boolean;
  isAuthenticated: boolean;
  sortBy: SortOrder;
  viewMode: LibraryViewMode;

  // Persisted Canvas Preferences
  activeEditorTool: EditorTool;
  activePenId: string;
  activeHighlighterId: string;
  activeColor: string;
  activeHighlighterColor: string;
  brushOverrides: Record<string, BrushOverrideSettings>;
  eraserMode: EraserMode;
  eraserSizeMm: number;
  handEraseMode: boolean;
  handEraseThresholdPx: number;
  paperEdgeToEdge: boolean;
  canvasLocked: boolean;
  floatingPenEnabled: boolean;
  floatingPenPos: { x: number; y: number } | null;
  floatingCalcEnabled: boolean;
  floatingCalcPos: { x: number; y: number } | null;
  calcAdUnlockUntil: number | null;
  toolbarDockPosition: ToolbarDockPosition;
  recentColors: string[];

  // Ephemeral UI & Lifecycle State
  hydrated: boolean;
  appStage: AppStage;
  activeSection: DashboardSection;
  activeFolderId: string | null;
  expandedFolderIds: string[];
  sidebarOpen: boolean;
  searchQuery: string;
  userProfile: UserProfileRecord | null;
  deferredInstallPrompt: BeforeInstallPromptEvent | null;
  isPwaInstalled: boolean;
  statusToast: string | null;

  // Actions
  setHydrated: () => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  setLocale: (locale: AppLocale) => void;
  toggleLocale: () => void;
  setAppStage: (stage: AppStage) => void;
  setActiveSection: (section: DashboardSection) => void;
  setActiveFolderId: (folderId: string | null) => void;
  toggleFolderExpanded: (folderId: string) => void;
  expandFolder: (folderId: string) => void;
  setSidebarOpen: (open: boolean) => void;
  setSearchQuery: (q: string) => void;
  setSortBy: (sort: SortOrder) => void;
  setViewMode: (mode: LibraryViewMode) => void;
  setDeferredInstallPrompt: (event: BeforeInstallPromptEvent | null) => void;
  setIsPwaInstalled: (installed: boolean) => void;
  showToast: (message: string | null) => void;
  refreshUserProfile: () => Promise<void>;
  syncEntitlementsFromCloud: () => Promise<void>;

  // Canvas Actions
  setActiveEditorTool: (tool: EditorTool) => void;
  setActivePenId: (brushId: string) => void;
  setActiveHighlighterId: (brushId: string) => void;
  setActiveColor: (hex: string, target?: "pen" | "highlighter") => void;
  setBrushOverride: (
    brushId: string,
    patch: Partial<BrushOverrideSettings>,
    defaults: BrushOverrideSettings
  ) => void;
  resetBrushOverride: (brushId: string) => void;
  setEraserMode: (mode: EraserMode) => void;
  setEraserSizeMm: (sizeMm: number) => void;
  toggleHandEraseMode: () => void;
  setHandEraseMode: (enabled: boolean) => void;
  setHandEraseThresholdPx: (px: number) => void;
  setPaperEdgeToEdge: (edgeToEdge: boolean) => void;
  togglePaperEdgeToEdge: () => void;
  toggleCanvasLocked: () => void;
  setCanvasLocked: (locked: boolean) => void;
  toggleFloatingPen: () => void;
  setFloatingPenEnabled: (enabled: boolean) => void;
  setFloatingPenPos: (pos: { x: number; y: number } | null) => void;
  toggleFloatingCalc: () => void;
  setFloatingCalcEnabled: (enabled: boolean) => void;
  setFloatingCalcPos: (pos: { x: number; y: number } | null) => void;
  grantCalcAdUnlock: (durationMs?: number) => void;
  setToolbarDockPosition: (pos: ToolbarDockPosition) => void;
  toggleToolbarDockPosition: () => void;

  // Lifecycle & Auth Actions
  initializeSession: () => Promise<void>;
  completeOnboarding: () => void;
  replayOnboarding: () => void;
  continueAsGuest: (displayName?: string) => Promise<void>;
  signInWithGoogle: (
    googleAccount: Partial<GoogleAuthAccount> & {
      email: string;
      displayName: string;
    }
  ) => Promise<void>;
  signInWithEmail: (
    email: string,
    mode: "signin" | "signup",
    displayName?: string,
    emailVerified?: boolean
  ) => Promise<void>;
  linkGoogleDrive: (
    googleAccount: Partial<GoogleAuthAccount> & {
      email: string;
    }
  ) => Promise<void>;
  unlinkGoogleDrive: () => Promise<void>;
  signOut: () => Promise<void>;
}

function syncDomTheme(theme: AppTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.classList.toggle("dark", theme === "dark");
}

function syncDomLocale(locale: AppLocale) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("lang", locale);
  root.setAttribute("dir", locale === "ar" ? "rtl" : "ltr");
}

function getPlanEntitlements(plan: PlanType) {
  const { config } = readLocalCloudState();
  switch (plan) {
    case "VIP_UNLIMITED":
      return {
        plan_type: "VIP_UNLIMITED" as PlanType,
        storage_limit_gb: config.unlimitedStorageGb,
        ai_daily_credits: 999,
        ai_credits_max: 999,
      };
    case "VIP":
      return {
        plan_type: "VIP" as PlanType,
        storage_limit_gb: config.vipStorageGb,
        ai_daily_credits: config.vipAiDailyCredits,
        ai_credits_max: config.vipAiDailyCredits,
      };
    case "FREE":
    default:
      return {
        plan_type: "FREE" as PlanType,
        storage_limit_gb: config.freeStorageGb,
        ai_daily_credits: config.freeAiDailyCredits,
        ai_credits_max: config.freeAiDailyCredits,
      };
  }
}

function resolveAuthoritativePlan(
  profile: Pick<UserProfileRecord, "email" | "authMode" | "sessionActive">
): { plan: PlanType; resetCredits: boolean } {
  if (isVerifiedOwnerProfile(profile)) {
    return { plan: "VIP_UNLIMITED", resetCredits: false };
  }
  if (profile.authMode === "guest" || !profile.email) {
    return { plan: "FREE", resetCredits: false };
  }
  const rec = getUserCloudRecord(profile.email);
  if (!rec) {
    return { plan: "FREE", resetCredits: false };
  }
  if (rec.planExpiresAt && rec.planExpiresAt < Date.now()) {
    return { plan: "FREE", resetCredits: false };
  }
  const plan = telemetryTierToPlanType(rec.tier);
  const resetCredits =
    typeof rec.limitsResetAt === "number" &&
    Date.now() - rec.limitsResetAt < 60 * 60 * 1000 &&
    (rec.aiCreditsUsedToday ?? 0) === 0;
  return { plan, resetCredits };
}

function applyAuthoritativeEntitlements(
  profile: UserProfileRecord
): UserProfileRecord {
  const { plan, resetCredits } = resolveAuthoritativePlan(profile);
  const ent = getPlanEntitlements(plan);
  const isOwner = isVerifiedOwnerProfile(profile);
  const preserveCredits =
    !isOwner &&
    !resetCredits &&
    profile.plan_type === plan &&
    profile.ai_credits_max === ent.ai_credits_max;

  return {
    ...profile,
    plan_type: ent.plan_type,
    storage_limit_gb: ent.storage_limit_gb,
    ai_credits_max: ent.ai_credits_max,
    ai_daily_credits: preserveCredits
      ? Math.min(profile.ai_daily_credits, ent.ai_credits_max)
      : ent.ai_daily_credits,
  };
}

const ACCOUNT_PREFS_BASE_KEY = "zorvia_account_prefs_v1";

interface AccountScopedPrefs {
  sortBy?: SortOrder;
  viewMode?: LibraryViewMode;
  activeEditorTool?: EditorTool;
  activePenId?: string;
  activeHighlighterId?: string;
  activeColor?: string;
  activeHighlighterColor?: string;
  brushOverrides?: Record<string, BrushOverrideSettings>;
  eraserMode?: EraserMode;
  eraserSizeMm?: number;
  handEraseMode?: boolean;
  handEraseThresholdPx?: number;
  paperEdgeToEdge?: boolean;
  floatingPenEnabled?: boolean;
  floatingCalcEnabled?: boolean;
  toolbarDockPosition?: ToolbarDockPosition;
  recentColors?: string[];
  expandedFolderIds?: string[];
}

function saveAccountScopedPrefs(ownerId: string, state: AppState) {
  if (typeof window === "undefined" || !ownerId) return;
  try {
    const snapshot: AccountScopedPrefs = {
      sortBy: state.sortBy,
      viewMode: state.viewMode,
      activeEditorTool: state.activeEditorTool,
      activePenId: state.activePenId,
      activeHighlighterId: state.activeHighlighterId,
      activeColor: state.activeColor,
      activeHighlighterColor: state.activeHighlighterColor,
      brushOverrides: state.brushOverrides,
      eraserMode: state.eraserMode,
      eraserSizeMm: state.eraserSizeMm,
      handEraseMode: state.handEraseMode,
      handEraseThresholdPx: state.handEraseThresholdPx,
      paperEdgeToEdge: state.paperEdgeToEdge,
      floatingPenEnabled: state.floatingPenEnabled,
      floatingCalcEnabled: state.floatingCalcEnabled,
      toolbarDockPosition: state.toolbarDockPosition,
      recentColors: state.recentColors,
      expandedFolderIds: state.expandedFolderIds,
    };
    window.localStorage.setItem(
      getScopedStorageKey(ACCOUNT_PREFS_BASE_KEY, ownerId),
      JSON.stringify(snapshot)
    );
  } catch {
    // Ignore storage quota issues
  }
}

function loadAccountScopedPrefs(ownerId: string): Partial<AccountScopedPrefs> {
  if (typeof window === "undefined" || !ownerId) return {};
  try {
    const raw = window.localStorage.getItem(
      getScopedStorageKey(ACCOUNT_PREFS_BASE_KEY, ownerId)
    );
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<AccountScopedPrefs>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      theme: "dark",
      locale: "en",
      hasCompletedOnboarding: false,
      isAuthenticated: false,
      sortBy: "latest",
      viewMode: "grid",

      activeEditorTool: "pen",
      activePenId: "gel-smooth",
      activeHighlighterId: "highlighter-classic",
      activeColor: "#7C3AED",
      activeHighlighterColor: "#FACC15",
      brushOverrides: {},
      eraserMode: "precision",
      eraserSizeMm: 12,
      handEraseMode: false,
      handEraseThresholdPx: 12,
      paperEdgeToEdge: true,
      canvasLocked: false,
      floatingPenEnabled: false,
      floatingPenPos: null,
      floatingCalcEnabled: false,
      floatingCalcPos: null,
      calcAdUnlockUntil: null,
      toolbarDockPosition: "top",
      recentColors: [
        "#0F172A",
        "#7C3AED",
        "#2563EB",
        "#DC2626",
        "#16A34A",
        "#FACC15",
      ],

      hydrated: false,
      appStage: "splash",
      activeSection: "home",
      activeFolderId: null,
      expandedFolderIds: [],
      sidebarOpen: false,
      searchQuery: "",
      userProfile: null,
      deferredInstallPrompt: null,
      isPwaInstalled: false,
      statusToast: null,

      setHydrated: () => {
        const { theme, locale } = get();
        syncDomTheme(theme);
        syncDomLocale(locale);
        set({ hydrated: true });
      },

      setTheme: (theme) => {
        syncDomTheme(theme);
        set({ theme });
      },

      toggleTheme: () => {
        const next = get().theme === "dark" ? "light" : "dark";
        syncDomTheme(next);
        set({ theme: next });
      },

      setLocale: (locale) => {
        syncDomLocale(locale);
        set({ locale });
      },

      toggleLocale: () => {
        const next = get().locale === "en" ? "ar" : "en";
        syncDomLocale(next);
        set({ locale: next });
      },

      setAppStage: (appStage) => set({ appStage }),
      setActiveSection: (activeSection) =>
        set((state) => ({
          activeSection,
          activeFolderId:
            activeSection === "folders" ? state.activeFolderId : null,
          sidebarOpen: false,
        })),
      setActiveFolderId: (activeFolderId) =>
        set({
          activeFolderId,
          activeSection: "folders",
          sidebarOpen: false,
        }),
      toggleFolderExpanded: (folderId) =>
        set((state) => ({
          expandedFolderIds: state.expandedFolderIds.includes(folderId)
            ? state.expandedFolderIds.filter((id) => id !== folderId)
            : [...state.expandedFolderIds, folderId],
        })),
      expandFolder: (folderId) =>
        set((state) =>
          state.expandedFolderIds.includes(folderId)
            ? state
            : { expandedFolderIds: [...state.expandedFolderIds, folderId] }
        ),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setSortBy: (sortBy) => set({ sortBy }),
      setViewMode: (viewMode) => set({ viewMode }),
      setDeferredInstallPrompt: (deferredInstallPrompt) =>
        set({ deferredInstallPrompt }),
      setIsPwaInstalled: (isPwaInstalled) => set({ isPwaInstalled }),
      showToast: (statusToast) => set({ statusToast }),
      refreshUserProfile: async () => {
        const profile = await getActiveUserProfile();
        if (profile) {
          const enforced = applyAuthoritativeEntitlements(profile);
          if (
            enforced.plan_type !== profile.plan_type ||
            enforced.storage_limit_gb !== profile.storage_limit_gb ||
            enforced.ai_credits_max !== profile.ai_credits_max ||
            enforced.ai_daily_credits !== profile.ai_daily_credits
          ) {
            const saved = await upsertActiveUserProfile(enforced);
            set({ userProfile: saved });
          } else {
            set({ userProfile: profile });
          }
        }
      },
      syncEntitlementsFromCloud: async () => {
        const current = get().userProfile;
        const existing = (await getActiveUserProfile()) ?? current;
        if (!existing || !get().isAuthenticated) return;
        const ownerId = resolveOwnerUserId(existing);
        setCurrentOwnerUserId(ownerId);
        const enforced = applyAuthoritativeEntitlements(existing);
        const stats = await calculateStorageUsage(enforced.storage_limit_gb, ownerId);
        const updated = await upsertActiveUserProfile({
          ...enforced,
          storage_used_bytes: stats.usedBytes,
        });
        set({ userProfile: updated });
      },

      setActiveEditorTool: (activeEditorTool) => set({ activeEditorTool }),
      setActivePenId: (activePenId) =>
        set({ activePenId, activeEditorTool: "pen" }),
      setActiveHighlighterId: (activeHighlighterId) =>
        set({ activeHighlighterId, activeEditorTool: "highlighter" }),
      setActiveColor: (hex, target) =>
        set((state) => {
          const upper = hex.toUpperCase();
          const tool =
            target ??
            (state.activeEditorTool === "highlighter" ? "highlighter" : "pen");
          const nextRecent = [
            upper,
            ...state.recentColors.filter((c) => c.toUpperCase() !== upper),
          ].slice(0, 12);
          return tool === "highlighter"
            ? { activeHighlighterColor: upper, recentColors: nextRecent }
            : { activeColor: upper, recentColors: nextRecent };
        }),
      setBrushOverride: (brushId, patch, defaults) =>
        set((state) => {
          const current = state.brushOverrides[brushId] ?? defaults;
          return {
            brushOverrides: {
              ...state.brushOverrides,
              [brushId]: {
                ...current,
                ...patch,
              },
            },
          };
        }),
      resetBrushOverride: (brushId) =>
        set((state) => {
          const next = { ...state.brushOverrides };
          delete next[brushId];
          return { brushOverrides: next };
        }),
      setEraserMode: (eraserMode) => set({ eraserMode }),
      setEraserSizeMm: (eraserSizeMm) =>
        set({ eraserSizeMm: Math.min(50, Math.max(4, Math.round(eraserSizeMm))) }),
      toggleHandEraseMode: () =>
        set((state) => ({ handEraseMode: !state.handEraseMode })),
      setHandEraseMode: (handEraseMode) => set({ handEraseMode }),
      setHandEraseThresholdPx: (px) =>
        set({
          handEraseThresholdPx: Math.min(40, Math.max(8, Math.round(px))),
        }),
      setPaperEdgeToEdge: (paperEdgeToEdge) => set({ paperEdgeToEdge }),
      togglePaperEdgeToEdge: () =>
        set((state) => ({ paperEdgeToEdge: !state.paperEdgeToEdge })),
      toggleCanvasLocked: () =>
        set((state) => ({ canvasLocked: !state.canvasLocked })),
      setCanvasLocked: (canvasLocked) => set({ canvasLocked }),
      toggleFloatingPen: () =>
        set((state) => ({ floatingPenEnabled: !state.floatingPenEnabled })),
      setFloatingPenEnabled: (floatingPenEnabled) =>
        set({ floatingPenEnabled }),
      setFloatingPenPos: (floatingPenPos) => set({ floatingPenPos }),
      toggleFloatingCalc: () =>
        set((state) => ({ floatingCalcEnabled: !state.floatingCalcEnabled })),
      setFloatingCalcEnabled: (floatingCalcEnabled) =>
        set({ floatingCalcEnabled }),
      setFloatingCalcPos: (floatingCalcPos) => set({ floatingCalcPos }),
      grantCalcAdUnlock: (durationMs) => {
        const { config } = readLocalCloudState();
        if (!config.adsEnabled) return;
        const resolvedMs =
          durationMs ?? Math.max(1, config.rewardedAdUnlockHours) * 60 * 60 * 1000;
        set({ calcAdUnlockUntil: Date.now() + resolvedMs });
      },
      setToolbarDockPosition: (toolbarDockPosition) =>
        set({ toolbarDockPosition }),
      toggleToolbarDockPosition: () =>
        set((state) => ({
          toolbarDockPosition:
            state.toolbarDockPosition === "top" ? "left" : "top",
        })),

      initializeSession: async () => {
        const [profile, vaultSession] = await Promise.all([
          getActiveUserProfile(),
          readPersistedAuthSession(),
        ]);
        const { hasCompletedOnboarding, isAuthenticated } = get();

        // Respect explicit manual sign-out above everything else
        if (vaultSession?.explicitSignOut === true) {
          setCurrentOwnerUserId(null);
          if (isAuthenticated) {
            set({ isAuthenticated: false });
          }
          set({
            userProfile: null,
            activeFolderId: null,
            expandedFolderIds: [],
            searchQuery: "",
            appStage: hasCompletedOnboarding ? "auth" : "onboarding",
          });
          return;
        }

        // Permanent session restoration: stay logged in if ANY durable store says active
        const restoredActive = Boolean(
          vaultSession?.sessionActive ||
            profile?.sessionActive ||
            (profile && isAuthenticated)
        );

        if (restoredActive && (profile || vaultSession)) {
          const base = profile ?? buildDefaultUserProfile();
          const mergedProfile = applyAuthoritativeEntitlements({
            ...base,
            authMode: vaultSession?.authMode ?? base.authMode,
            email: vaultSession?.email ?? base.email,
            displayName: vaultSession?.displayName || base.displayName,
            avatarUrl: vaultSession?.avatarUrl ?? base.avatarUrl ?? null,
            googleSub: vaultSession?.googleSub ?? base.googleSub ?? null,
            googleDriveLinked:
              vaultSession?.googleDriveLinked ?? base.googleDriveLinked,
            googleDriveEmail:
              vaultSession?.googleDriveEmail ?? base.googleDriveEmail,
            googleScopes:
              vaultSession?.googleScopes?.length
                ? vaultSession.googleScopes
                : base.googleScopes,
            googleTokenExpiresAt:
              vaultSession?.googleTokenExpiresAt ??
              base.googleTokenExpiresAt ??
              null,
            emailVerified:
              vaultSession?.emailVerified ?? base.emailVerified ?? false,
            lastLoginAt: vaultSession?.lastLoginAt ?? base.lastLoginAt ?? Date.now(),
            sessionActive: true,
          });
          if (!isVerifiedOwnerProfile(mergedProfile)) {
            clearLegacyOwnerSessionFlag();
          }

          const ownerId = resolveOwnerUserId(mergedProfile);
          setCurrentOwnerUserId(ownerId);
          const ownStorage = await calculateStorageUsage(
            mergedProfile.storage_limit_gb,
            ownerId
          );
          const saved = await upsertActiveUserProfile({
            ...mergedProfile,
            storage_used_bytes: ownStorage.usedBytes,
          });

          if (saved.email && saved.authMode !== "guest") {
            void syncUserHeartbeat({
              email: saved.email,
              name: isOwnerEmail(saved.email)
                ? "المالك (Zorvia Owner)"
                : saved.displayName,
              tier: planTypeToTelemetryTier(saved.plan_type),
              storageUsedBytes: saved.storage_used_bytes,
            });
          }
          if (!vaultSession || !vaultSession.sessionActive) {
            await writePersistedAuthSession({
              sessionActive: true,
              explicitSignOut: false,
              authMode: saved.authMode,
              email: saved.email,
              displayName: saved.displayName,
              avatarUrl: saved.avatarUrl,
              googleSub: saved.googleSub ?? null,
              googleDriveLinked: saved.googleDriveLinked,
              googleDriveEmail: saved.googleDriveEmail,
              googleScopes: saved.googleScopes,
              googleTokenExpiresAt: saved.googleTokenExpiresAt ?? null,
              emailVerified: Boolean(saved.emailVerified),
              lastLoginAt: saved.lastLoginAt ?? Date.now(),
              updatedAt: Date.now(),
            });
          }

          const scopedPrefs = loadAccountScopedPrefs(ownerId);
          set({
            ...scopedPrefs,
            userProfile: saved,
            hasCompletedOnboarding: true,
            isAuthenticated: true,
            appStage: "dashboard",
            activeFolderId: null,
            searchQuery: "",
          });
          return;
        }

        setCurrentOwnerUserId(null);
        if (!hasCompletedOnboarding) {
          set({ userProfile: null, appStage: "onboarding" });
        } else {
          set({ userProfile: null, appStage: "auth" });
        }
      },

      completeOnboarding: () => {
        set({ hasCompletedOnboarding: true, appStage: "auth" });
      },

      replayOnboarding: () => {
        set({ appStage: "onboarding", sidebarOpen: false });
      },

      continueAsGuest: async (displayName) => {
        const prevState = get();
        if (prevState.isAuthenticated && prevState.userProfile) {
          saveAccountScopedPrefs(resolveOwnerUserId(prevState.userProfile), prevState);
        }
        const now = Date.now();
        clearLegacyOwnerSessionFlag();
        // Always start a clean isolated guest profile — never inherit a previous user's identity or Drive link
        const guestBase = buildDefaultUserProfile({
          authMode: "guest",
          email: null,
          avatarUrl: null,
          googleSub: null,
          googleDriveLinked: false,
          googleDriveEmail: null,
          googleScopes: [],
          googleTokenExpiresAt: null,
          emailVerified: false,
          displayName:
            displayName?.trim() ||
            (get().locale === "ar" ? "مستكشف محلي" : "Guest Explorer"),
          sessionActive: true,
          lastLoginAt: now,
        });
        const guestOwnerId = resolveOwnerUserId(guestBase);
        setCurrentOwnerUserId(guestOwnerId);
        const entGuest = applyAuthoritativeEntitlements(guestBase);
        const guestStorage = await calculateStorageUsage(
          entGuest.storage_limit_gb,
          guestOwnerId
        );
        const profile = await upsertActiveUserProfile({
          ...entGuest,
          storage_used_bytes: guestStorage.usedBytes,
        });

        await writePersistedAuthSession({
          sessionActive: true,
          explicitSignOut: false,
          authMode: "guest",
          email: null,
          displayName: profile.displayName,
          avatarUrl: null,
          googleSub: null,
          googleDriveLinked: false,
          googleDriveEmail: null,
          googleScopes: [],
          googleTokenExpiresAt: null,
          emailVerified: false,
          lastLoginAt: now,
          updatedAt: now,
        });

        const scopedPrefs = loadAccountScopedPrefs(guestOwnerId);
        set({
          ...scopedPrefs,
          userProfile: profile,
          hasCompletedOnboarding: true,
          isAuthenticated: true,
          appStage: "dashboard",
          activeSection: "home",
          activeFolderId: null,
          expandedFolderIds: scopedPrefs.expandedFolderIds ?? [],
          searchQuery: "",
          sidebarOpen: false,
        });
      },

      signInWithGoogle: async ({
        email,
        displayName,
        avatarUrl,
        googleSub,
        expiresAt,
        scopes,
        emailVerified,
      }) => {
        const prevState = get();
        if (prevState.isAuthenticated && prevState.userProfile) {
          saveAccountScopedPrefs(resolveOwnerUserId(prevState.userProfile), prevState);
        }
        const now = Date.now();
        const cleanEmail = email.trim().toLowerCase();
        const existing = await getActiveUserProfile();
        const isSameUser = existing?.email?.trim().toLowerCase() === cleanEmail;
        const base = isSameUser && existing ? existing : buildDefaultUserProfile();
        const resolvedScopes =
          scopes && scopes.length > 0
            ? scopes
            : ["openid", "email", "profile", GOOGLE_DRIVE_FILE_SCOPE];

        const ownerLogin = isOwnerEmail(cleanEmail);
        if (!ownerLogin) {
          clearLegacyOwnerSessionFlag();
        }

        const nextOwnerId = resolveOwnerUserId({
          authMode: "google",
          email: cleanEmail,
          googleSub: googleSub ?? base.googleSub ?? null,
        });
        setCurrentOwnerUserId(nextOwnerId);

        const rawProfile = applyAuthoritativeEntitlements({
          ...base,
          authMode: "google",
          email: cleanEmail,
          displayName: displayName.trim() || cleanEmail.split("@")[0],
          avatarUrl: avatarUrl ?? null,
          googleSub: googleSub ?? base.googleSub ?? null,
          googleDriveLinked: true,
          googleDriveEmail: cleanEmail,
          googleScopes: resolvedScopes,
          googleTokenExpiresAt: expiresAt ?? null,
          emailVerified: emailVerified ?? true,
          sessionActive: true,
          lastLoginAt: now,
          lastCloudSyncAt: now,
        });
        const ownStorage = await calculateStorageUsage(
          rawProfile.storage_limit_gb,
          nextOwnerId
        );
        const profile = await upsertActiveUserProfile({
          ...rawProfile,
          storage_used_bytes: ownStorage.usedBytes,
        });
        void syncUserHeartbeat({
          email: cleanEmail,
          name: ownerLogin ? "المالك (Zorvia Owner)" : profile.displayName,
          tier: planTypeToTelemetryTier(profile.plan_type),
          storageUsedBytes: profile.storage_used_bytes,
        });

        await writePersistedAuthSession({
          sessionActive: true,
          explicitSignOut: false,
          authMode: "google",
          email: profile.email,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
          googleSub: profile.googleSub ?? null,
          googleDriveLinked: true,
          googleDriveEmail: profile.googleDriveEmail,
          googleScopes: profile.googleScopes,
          googleTokenExpiresAt: profile.googleTokenExpiresAt ?? null,
          emailVerified: true,
          lastLoginAt: now,
          updatedAt: now,
        });

        const scopedPrefs = loadAccountScopedPrefs(nextOwnerId);
        set({
          ...scopedPrefs,
          userProfile: profile,
          hasCompletedOnboarding: true,
          isAuthenticated: true,
          appStage: "dashboard",
          activeSection: "home",
          activeFolderId: null,
          expandedFolderIds: scopedPrefs.expandedFolderIds ?? [],
          searchQuery: "",
          sidebarOpen: false,
        });
      },

      signInWithEmail: async (email, mode, displayName, emailVerified) => {
        const prevState = get();
        if (prevState.isAuthenticated && prevState.userProfile) {
          saveAccountScopedPrefs(resolveOwnerUserId(prevState.userProfile), prevState);
        }
        const now = Date.now();
        const cleanEmail = email.trim().toLowerCase();
        const existing = await getActiveUserProfile();
        const isSameUser = existing?.email?.trim().toLowerCase() === cleanEmail;
        // Start from a completely clean profile when switching to a different account
        const base = isSameUser && existing ? existing : buildDefaultUserProfile();
        const derivedName =
          displayName?.trim() ||
          cleanEmail.split("@")[0]?.replace(/[._-]/g, " ") ||
          "Zorvia Member";

        const ownerLogin = isOwnerEmail(cleanEmail);
        if (!ownerLogin) {
          clearLegacyOwnerSessionFlag();
        }

        const nextOwnerId = resolveOwnerUserId({
          authMode: "email",
          email: cleanEmail,
          googleSub: isSameUser ? base.googleSub : null,
        });
        setCurrentOwnerUserId(nextOwnerId);

        const rawProfile = applyAuthoritativeEntitlements({
          ...base,
          authMode: "email",
          email: cleanEmail,
          displayName:
            mode === "signup"
              ? derivedName
              : isSameUser
                ? base.displayName || derivedName
                : derivedName,
          avatarUrl: isSameUser ? base.avatarUrl : null,
          googleSub: isSameUser ? base.googleSub ?? null : null,
          googleDriveLinked: isSameUser ? Boolean(base.googleDriveLinked) : false,
          googleDriveEmail: isSameUser ? base.googleDriveEmail : null,
          googleScopes: isSameUser ? base.googleScopes : [],
          googleTokenExpiresAt: isSameUser ? base.googleTokenExpiresAt ?? null : null,
          emailVerified:
            emailVerified ?? (isSameUser ? base.emailVerified : true),
          sessionActive: true,
          lastLoginAt: now,
        });
        const ownStorage = await calculateStorageUsage(
          rawProfile.storage_limit_gb,
          nextOwnerId
        );
        const profile = await upsertActiveUserProfile({
          ...rawProfile,
          storage_used_bytes: ownStorage.usedBytes,
        });
        void syncUserHeartbeat({
          email: cleanEmail,
          name: ownerLogin ? "المالك (Zorvia Owner)" : profile.displayName,
          tier: planTypeToTelemetryTier(profile.plan_type),
          storageUsedBytes: profile.storage_used_bytes,
        });

        await writePersistedAuthSession({
          sessionActive: true,
          explicitSignOut: false,
          authMode: "email",
          email: profile.email,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
          googleSub: profile.googleSub ?? null,
          googleDriveLinked: profile.googleDriveLinked,
          googleDriveEmail: profile.googleDriveEmail,
          googleScopes: profile.googleScopes,
          googleTokenExpiresAt: profile.googleTokenExpiresAt ?? null,
          emailVerified: Boolean(profile.emailVerified),
          lastLoginAt: now,
          updatedAt: now,
        });

        const scopedPrefs = loadAccountScopedPrefs(nextOwnerId);
        set({
          ...scopedPrefs,
          userProfile: profile,
          hasCompletedOnboarding: true,
          isAuthenticated: true,
          appStage: "dashboard",
          activeSection: "home",
          activeFolderId: null,
          expandedFolderIds: scopedPrefs.expandedFolderIds ?? [],
          searchQuery: "",
          sidebarOpen: false,
        });
      },

      linkGoogleDrive: async ({
        email,
        displayName,
        avatarUrl,
        googleSub,
        expiresAt,
        scopes,
      }) => {
        const now = Date.now();
        const cleanEmail = email.trim().toLowerCase();
        const existing =
          (await getActiveUserProfile()) ?? buildDefaultUserProfile();
        const resolvedScopes =
          scopes && scopes.length > 0 ? scopes : [GOOGLE_DRIVE_FILE_SCOPE];

        const profile = await upsertActiveUserProfile({
          ...existing,
          displayName:
            existing.authMode === "guest" && displayName
              ? displayName
              : existing.displayName,
          email: existing.email ?? cleanEmail,
          avatarUrl: avatarUrl ?? existing.avatarUrl ?? null,
          googleSub: googleSub ?? existing.googleSub ?? null,
          googleDriveLinked: true,
          googleDriveEmail: cleanEmail,
          googleScopes: resolvedScopes,
          googleTokenExpiresAt: expiresAt ?? null,
          lastCloudSyncAt: now,
          sessionActive: true,
        });

        setCurrentOwnerUserId(resolveOwnerUserId(profile));

        await writePersistedAuthSession({
          sessionActive: true,
          explicitSignOut: false,
          authMode: profile.authMode,
          email: profile.email,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
          googleSub: profile.googleSub ?? null,
          googleDriveLinked: true,
          googleDriveEmail: profile.googleDriveEmail,
          googleScopes: profile.googleScopes,
          googleTokenExpiresAt: profile.googleTokenExpiresAt ?? null,
          emailVerified: Boolean(profile.emailVerified),
          lastLoginAt: profile.lastLoginAt ?? now,
          updatedAt: now,
        });

        set({ userProfile: profile });
      },

      unlinkGoogleDrive: async () => {
        const existing = await getActiveUserProfile();
        if (!existing) return;
        const profile = await upsertActiveUserProfile({
          ...existing,
          googleDriveLinked: false,
          googleDriveEmail: null,
          googleScopes: [],
          googleTokenExpiresAt: null,
        });
        await writePersistedAuthSession({
          sessionActive: true,
          explicitSignOut: false,
          authMode: profile.authMode,
          email: profile.email,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
          googleSub: profile.googleSub ?? null,
          googleDriveLinked: false,
          googleDriveEmail: null,
          googleScopes: [],
          googleTokenExpiresAt: null,
          emailVerified: Boolean(profile.emailVerified),
          lastLoginAt: profile.lastLoginAt ?? Date.now(),
          updatedAt: Date.now(),
        });
        set({ userProfile: profile });
      },

      signOut: async () => {
        const prevState = get();
        if (prevState.userProfile) {
          saveAccountScopedPrefs(resolveOwnerUserId(prevState.userProfile), prevState);
        } else {
          saveAccountScopedPrefs(getCurrentOwnerUserId(), prevState);
        }
        clearLegacyOwnerSessionFlag();
        setCurrentOwnerUserId(null);
        const existing = await getActiveUserProfile();
        if (existing) {
          await upsertActiveUserProfile({
            ...existing,
            sessionActive: false,
            googleTokenExpiresAt: null,
          });
        }
        await markExplicitSignOut();
        set({
          userProfile: null,
          isAuthenticated: false,
          appStage: "auth",
          activeSection: "home",
          activeFolderId: null,
          expandedFolderIds: [],
          searchQuery: "",
          sidebarOpen: false,
          statusToast: null,
        });
      },
    }),
    {
      name: "zorvia-app-preferences",
      version: 1,
      migrate: (persistedState: unknown, version: number) => {
        if (persistedState && typeof persistedState === "object") {
          const s = persistedState as Record<string, unknown>;
          if (version < 1 && s.handEraseThresholdPx === 18) {
            s.handEraseThresholdPx = 12;
          }
          return s;
        }
        return persistedState;
      },
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        theme: state.theme,
        locale: state.locale,
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        isAuthenticated: state.isAuthenticated,
        sortBy: state.sortBy,
        viewMode: state.viewMode,
        activeEditorTool: state.activeEditorTool,
        activePenId: state.activePenId,
        activeHighlighterId: state.activeHighlighterId,
        activeColor: state.activeColor,
        activeHighlighterColor: state.activeHighlighterColor,
        brushOverrides: state.brushOverrides,
        eraserMode: state.eraserMode,
        eraserSizeMm: state.eraserSizeMm,
        handEraseMode: state.handEraseMode,
        handEraseThresholdPx: state.handEraseThresholdPx,
        paperEdgeToEdge: state.paperEdgeToEdge,
        canvasLocked: state.canvasLocked,
        floatingPenEnabled: state.floatingPenEnabled,
        floatingPenPos: state.floatingPenPos,
        floatingCalcEnabled: state.floatingCalcEnabled,
        floatingCalcPos: state.floatingCalcPos,
        calcAdUnlockUntil: state.calcAdUnlockUntil,
        toolbarDockPosition: state.toolbarDockPosition,
        recentColors: state.recentColors,
      }),
    }
  )
);

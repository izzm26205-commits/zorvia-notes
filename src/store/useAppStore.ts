"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  buildDefaultUserProfile,
  getActiveUserProfile,
  GOOGLE_DRIVE_FILE_SCOPE,
  upsertActiveUserProfile,
  type PlanType,
  type UserProfileRecord,
} from "@/lib/db/zorviaDb";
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
  simulatePlan: (plan: PlanType) => Promise<void>;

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
  signInWithGoogle: (googleAccount: {
    email: string;
    displayName: string;
    avatarUrl?: string | null;
  }) => Promise<void>;
  signInWithEmail: (
    email: string,
    mode: "signin" | "signup",
    displayName?: string
  ) => Promise<void>;
  linkGoogleDrive: (googleAccount: {
    email: string;
    displayName?: string;
    avatarUrl?: string | null;
  }) => Promise<void>;
  unlinkGoogleDrive: () => Promise<void>;
  signOut: () => void;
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
  switch (plan) {
    case "VIP_UNLIMITED":
      return {
        plan_type: "VIP_UNLIMITED" as PlanType,
        storage_limit_gb: 1000,
        ai_daily_credits: 999,
        ai_credits_max: 999,
      };
    case "VIP":
      return {
        plan_type: "VIP" as PlanType,
        storage_limit_gb: 100,
        ai_daily_credits: 50,
        ai_credits_max: 50,
      };
    case "FREE":
    default:
      return {
        plan_type: "FREE" as PlanType,
        storage_limit_gb: 10,
        ai_daily_credits: 2,
        ai_credits_max: 2,
      };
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
        if (profile) set({ userProfile: profile });
      },
      simulatePlan: async (plan) => {
        const entitlements = getPlanEntitlements(plan);
        const existing =
          (await getActiveUserProfile()) ??
          get().userProfile ??
          buildDefaultUserProfile();
        const updated = await upsertActiveUserProfile({
          ...existing,
          ...entitlements,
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
      grantCalcAdUnlock: (durationMs = 24 * 60 * 60 * 1000) =>
        set({ calcAdUnlockUntil: Date.now() + durationMs }),
      setToolbarDockPosition: (toolbarDockPosition) =>
        set({ toolbarDockPosition }),
      toggleToolbarDockPosition: () =>
        set((state) => ({
          toolbarDockPosition:
            state.toolbarDockPosition === "top" ? "left" : "top",
        })),

      initializeSession: async () => {
        const profile = await getActiveUserProfile();
        const { hasCompletedOnboarding, isAuthenticated } = get();

        if (profile && isAuthenticated) {
          set({
            userProfile: profile,
            appStage: "dashboard",
          });
          return;
        }

        if (!hasCompletedOnboarding) {
          set({ userProfile: profile, appStage: "onboarding" });
        } else {
          set({ userProfile: profile, appStage: "auth" });
        }
      },

      completeOnboarding: () => {
        set({ hasCompletedOnboarding: true, appStage: "auth" });
      },

      replayOnboarding: () => {
        set({ appStage: "onboarding", sidebarOpen: false });
      },

      continueAsGuest: async (displayName) => {
        const existing = await getActiveUserProfile();
        const profile = existing
          ? await upsertActiveUserProfile({
              ...existing,
              authMode: existing.googleDriveLinked ? existing.authMode : "guest",
              displayName:
                displayName?.trim() ||
                existing.displayName ||
                (get().locale === "ar" ? "مستكشف محلي" : "Guest Explorer"),
            })
          : await upsertActiveUserProfile(
              buildDefaultUserProfile({
                authMode: "guest",
                displayName:
                  displayName?.trim() ||
                  (get().locale === "ar" ? "مستكشف محلي" : "Guest Explorer"),
              })
            );

        set({
          userProfile: profile,
          hasCompletedOnboarding: true,
          isAuthenticated: true,
          appStage: "dashboard",
          activeSection: "home",
        });
      },

      signInWithGoogle: async ({ email, displayName, avatarUrl }) => {
        const existing = await getActiveUserProfile();
        const base = existing ?? buildDefaultUserProfile();
        const profile = await upsertActiveUserProfile({
          ...base,
          authMode: "google",
          email,
          displayName,
          avatarUrl: avatarUrl ?? null,
          googleDriveLinked: true,
          googleDriveEmail: email,
          googleScopes: [
            "openid",
            "email",
            "profile",
            GOOGLE_DRIVE_FILE_SCOPE,
          ],
          lastCloudSyncAt: Date.now(),
        });

        set({
          userProfile: profile,
          hasCompletedOnboarding: true,
          isAuthenticated: true,
          appStage: "dashboard",
          activeSection: "home",
        });
      },

      signInWithEmail: async (email, mode, displayName) => {
        const existing = await getActiveUserProfile();
        const base = existing ?? buildDefaultUserProfile();
        const derivedName =
          displayName?.trim() ||
          email.split("@")[0]?.replace(/[._-]/g, " ") ||
          "Zorvia Member";

        const profile = await upsertActiveUserProfile({
          ...base,
          authMode: "email",
          email,
          displayName:
            mode === "signup"
              ? derivedName
              : existing?.email === email
                ? existing.displayName
                : derivedName,
        });

        set({
          userProfile: profile,
          hasCompletedOnboarding: true,
          isAuthenticated: true,
          appStage: "dashboard",
          activeSection: "home",
        });
      },

      linkGoogleDrive: async ({ email, displayName, avatarUrl }) => {
        const existing =
          (await getActiveUserProfile()) ?? buildDefaultUserProfile();
        const profile = await upsertActiveUserProfile({
          ...existing,
          displayName:
            existing.authMode === "guest" && displayName
              ? displayName
              : existing.displayName,
          email: existing.email ?? email,
          avatarUrl: existing.avatarUrl ?? avatarUrl ?? null,
          googleDriveLinked: true,
          googleDriveEmail: email,
          googleScopes: [GOOGLE_DRIVE_FILE_SCOPE],
          lastCloudSyncAt: Date.now(),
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
        });
        set({ userProfile: profile });
      },

      signOut: () => {
        set({
          isAuthenticated: false,
          appStage: "auth",
          activeSection: "home",
          sidebarOpen: false,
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

"use client";
import { UserFeedbackModal } from "@/components/dashboard/UserFeedbackModal";
import {
  OWNER_STATE_EVENT,
  getUserCloudRecord,
  readLocalCloudState,
  syncUserHeartbeat,
} from "@/lib/analytics/ownerTelemetry";
import {
  formatPlanStorageLabel,
  formatPlanTierName,
  isVerifiedOwnerProfile,
  planTypeToTelemetryTier,
} from "@/lib/subscriptions/ownerAccess";
import { ZorviaAiSuiteModal } from "@/components/editor/ZorviaAiSuiteModal";
import { TestYourselfModal } from "@/components/quiz/TestYourselfModal";
import { BarcodeQrScannerModal } from "@/components/editor/BarcodeQrScannerModal";
import { PdfStudioModal } from "@/components/editor/PdfStudioModal";
import { PdfGeneratorModal } from "@/components/editor/PdfGeneratorModal";
import { OwnerControlPanelModal } from "@/components/dashboard/OwnerControlPanelModal";
import { SubscriptionPlansModal } from "@/components/dashboard/SubscriptionPlansModal";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Crown,
  FilePlus2,
  FileText,
  FileUp,
  Folder,
  FolderPlus,
  HardDrive,
  Headphones,
  Home,
  LayoutGrid,
  List,
  Menu,
  MessageSquare,
  Mic,
  Paperclip,
  Pencil,
  Plus,
  QrCode,
  Settings,
  Sparkles,
  Star,
  Target,
  Trash2,
  User,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { ConfirmModal } from "@/components/dashboard/ConfirmModal";
import { CreateNotebookModal } from "@/components/dashboard/CreateNotebookModal";
import { FolderModal } from "@/components/dashboard/FolderModal";
import { FolderTree } from "@/components/dashboard/FolderTree";
import { MoveToModal } from "@/components/dashboard/MoveToModal";
import { NotebookCard } from "@/components/dashboard/NotebookCard";
import { SettingsView } from "@/components/dashboard/SettingsView";
import { SmartSearchBar } from "@/components/dashboard/SmartSearchBar";
import { AppBrandLogo } from "@/components/shared/AppBrandLogo";
import { GoogleOAuthModal } from "@/components/shared/GoogleOAuthModal";
import { loadGoogleGsiScript, startGoogleOAuth } from "@/lib/auth/authService";
import { ThemeAndLangControls } from "@/components/shared/ThemeAndLangControls";
import { useTranslation } from "@/hooks/useTranslation";
import {
  calculateStorageUsage,
  createFolder,
  createNotebook,
  createQuickNote,
  updatePage,
  deleteFolder,
  deleteNotebookPermanently,
  duplicateNotebook,
  emptyTrash,
  formatStorageBytes,
  genId,
  getFolderBreadcrumbs,
  moveNotebookToFolder,
  purgeExpiredTrash,
  restoreNotebook,
  toggleNotebookFavorite,
  trashNotebook,
  updateFolder,
  updateNotebook,
} from "@/lib/db/workspaceService";
import {
  getZorviaDb,
  resolveOwnerUserId,
  type FolderRecord,
  type NotebookRecord,
} from "@/lib/db/zorviaDb";
import {
  useAppStore,
  type DashboardSection,
  type SortOrder,
} from "@/store/useAppStore";

export function DashboardShell() {
  const { t, locale, isRTL } = useTranslation();
  const router = useRouter();

  const activeSection = useAppStore((s) => s.activeSection);
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const activeFolderId = useAppStore((s) => s.activeFolderId);
  const setActiveFolderId = useAppStore((s) => s.setActiveFolderId);
  const expandFolder = useAppStore((s) => s.expandFolder);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const sortBy = useAppStore((s) => s.sortBy);
  const setSortBy = useAppStore((s) => s.setSortBy);
  const viewMode = useAppStore((s) => s.viewMode);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const userProfile = useAppStore((s) => s.userProfile);
  const linkGoogleDrive = useAppStore((s) => s.linkGoogleDrive);
  const refreshUserProfile = useAppStore((s) => s.refreshUserProfile);
  const syncEntitlementsFromCloud = useAppStore((s) => s.syncEntitlementsFromCloud);
  const signOut = useAppStore((s) => s.signOut);
  const statusToast = useAppStore((s) => s.statusToast);
  const showToast = useAppStore((s) => s.showToast);

  const [notifOpen, setNotifOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [fbOpen, setFbOpen] = useState(false);
  const [dashAiOpen, setDashAiOpen] = useState(false);
  const [dashQuizOpen, setDashQuizOpen] = useState(false);
  const [dashQrOpen, setDashQrOpen] = useState(false);
  const [dashPdfOpen, setDashPdfOpen] = useState(false);
  const [dashPdfGenOpen, setDashPdfGenOpen] = useState(false);
  const [cloudTick, setCloudTick] = useState(0);
  const [dismissedBroadcastId, setDismissedBroadcastId] = useState<string | null>(null);

  const isOwner = isVerifiedOwnerProfile(userProfile);
  const ownerUserId = resolveOwnerUserId(userProfile);
  const effectivePlan = isOwner ? "VIP_UNLIMITED" : (userProfile?.plan_type ?? "FREE");
  const isUnlimited = effectivePlan === "VIP_UNLIMITED";

  useEffect(() => {
    void loadGoogleGsiScript().catch(() => {});
  }, []);

  useEffect(() => {
    const refresh = () => {
      setCloudTick((x) => x + 1);
      void syncEntitlementsFromCloud();
    };
    void syncEntitlementsFromCloud();
    window.addEventListener(OWNER_STATE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(OWNER_STATE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [syncEntitlementsFromCloud]);

  useEffect(() => {
    if (!userProfile?.email || userProfile.authMode === "guest") return;
    void syncUserHeartbeat({
      email: userProfile.email,
      name: isOwner
        ? "المالك (Zorvia Owner)"
        : userProfile.displayName || userProfile.email.split("@")[0] || "مستخدم",
      tier: isOwner ? "VIP UNLIMITED" : planTypeToTelemetryTier(userProfile.plan_type),
      storageUsedBytes: userProfile.storage_used_bytes,
    });
  }, [userProfile?.email, userProfile?.authMode, userProfile?.displayName, userProfile?.plan_type, isOwner, userProfile?.storage_used_bytes]);

  const cloudSnapshot = useMemo(() => {
    void cloudTick;
    return readLocalCloudState();
  }, [cloudTick]);

  const userCloudRecord = useMemo(() => {
    void cloudTick;
    if (!userProfile?.email || isOwner) return null;
    return getUserCloudRecord(userProfile.email);
  }, [cloudTick, userProfile?.email, isOwner]);

  const activeBroadcasts = useMemo(
    () => cloudSnapshot.broadcasts.filter((b) => b.active),
    [cloudSnapshot.broadcasts]
  );
  const topBroadcast = activeBroadcasts[0] ?? null;
  const isSuspended = Boolean(!isOwner && userCloudRecord?.suspended);
  const isMaintenanceBlocked = Boolean(!isOwner && cloudSnapshot.config.maintenanceMode);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkMoveFolderId, setBulkMoveFolderId] = useState<string>("__none__");
  
  

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleModalError, setGoogleModalError] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [aiInput, setAiInput] = useState("");

  useEffect(() => {
    setAvatarBroken(false);
  }, [userProfile?.avatarUrl]);

  const handleStartGoogleLink = async () => {
    setGoogleModalError(null);
    const res = await startGoogleOAuth("link");
    if (res.ok) {
      await linkGoogleDrive(res.account);
      showToast(t.dashboard.myNotes.emptyCtaLinked);
      return;
    }
    if (res.reason === "NOT_CONFIGURED") {
      setGoogleModalOpen(true);
      return;
    }
    if (res.reason === "REDIRECT_STARTED") {
      showToast(
        locale === "ar"
          ? "جارٍ فتح المتصفح لاختيار حساب Google..."
          : "Opening browser to select your Google account..."
      );
      return;
    }
    if (res.reason === "CANCELLED") return;
    showToast(
      res.message ||
        (locale === "ar"
          ? "تعذر ربط حساب Google."
          : "Failed to link Google account.")
    );
  };

  // Modals state
  const [notebookModal, setNotebookModal] = useState<{
    open: boolean;
    editing: NotebookRecord | null;
    defaultFolderId: string | null;
  }>({ open: false, editing: null, defaultFolderId: null });

  const [folderModal, setFolderModal] = useState<{
    open: boolean;
    editing: FolderRecord | null;
    defaultParentId: string | null;
  }>({ open: false, editing: null, defaultParentId: null });

  const [moveModal, setMoveModal] = useState<{
    open: boolean;
    notebook: NotebookRecord | null;
  }>({ open: false, notebook: null });

  const [confirmState, setConfirmState] = useState<
    | { type: "delete-notebook"; notebook: NotebookRecord }
    | { type: "empty-trash" }
    | { type: "delete-folder"; folder: FolderRecord }
    | null
  >(null);

  // Auto-purge trash items older than 30 days on dashboard mount / account switch
  useEffect(() => {
    purgeExpiredTrash().catch(() => {});
  }, [ownerUserId]);

  useEffect(() => {
    if (!statusToast) return;
    const timer = setTimeout(() => showToast(null), 3200);
    return () => clearTimeout(timer);
  }, [statusToast, showToast]);

  // Live IndexedDB queries strictly isolated to the current account's ownerUserId
  const foldersRaw = useLiveQuery(
    () => getZorviaDb().folders.where("ownerUserId").equals(ownerUserId).toArray(),
    [ownerUserId]
  );
  const notebooksRaw = useLiveQuery(
    () => getZorviaDb().notebooks.where("ownerUserId").equals(ownerUserId).toArray(),
    [ownerUserId]
  );
  const storageLimitGb = userProfile?.storage_limit_gb ?? 10;
  const storageStats = useLiveQuery(
    () => calculateStorageUsage(storageLimitGb, ownerUserId),
    [storageLimitGb, ownerUserId, foldersRaw?.length, notebooksRaw?.length]
  );

  const planStorageLabel = formatPlanStorageLabel({
    planType: effectivePlan,
    storageLimitGb:
      effectivePlan === "VIP_UNLIMITED"
        ? cloudSnapshot.config.unlimitedStorageGb
        : effectivePlan === "VIP"
          ? (userProfile?.storage_limit_gb ?? cloudSnapshot.config.vipStorageGb)
          : (userProfile?.storage_limit_gb ?? cloudSnapshot.config.freeStorageGb),
    isOwner,
    locale,
  });
  const planTierName = formatPlanTierName({
    planType: effectivePlan,
    isOwner,
    locale,
  });

  const folders = useMemo(() => foldersRaw ?? [], [foldersRaw]);
  const notebooks = useMemo(() => notebooksRaw ?? [], [notebooksRaw]);

  const folderMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders]
  );

  const [mountTime] = useState(() => Date.now());
  const sevenDaysAgo = mountTime - 7 * 24 * 60 * 60 * 1000;

  // Live badge counts
  const counts = useMemo(() => {
    let allNotes = 0;
    let favorites = 0;
    let recent = 0;
    let trash = 0;
    for (const nb of notebooks) {
      if (nb.isTrashed) {
        trash += 1;
      } else {
        allNotes += 1;
        if (nb.isFavorite) favorites += 1;
        if ((nb.lastOpenedAt ?? nb.updatedAt) >= sevenDaysAgo) recent += 1;
      }
    }
    return { allNotes, favorites, recent, trash };
  }, [notebooks, sevenDaysAgo]);

  // Breadcrumb trail for current folder
  const breadcrumbs = useMemo(
    () =>
      activeSection === "folders"
        ? getFolderBreadcrumbs(activeFolderId, folders)
        : [],
    [activeSection, activeFolderId, folders]
  );

  // Subfolders inside current folder view
  const childFolders = useMemo(() => {
    if (activeSection !== "folders") return [];
    return folders
      .filter((f) => f.parentId === (activeFolderId ?? null))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [activeSection, activeFolderId, folders]);

  // Filtered & sorted notebooks for active section
  const visibleNotebooks = useMemo(() => {
    let list = notebooks.filter((nb) => {
      switch (activeSection) {
        case "trash":
          return nb.isTrashed;
        case "favorites":
          return !nb.isTrashed && nb.isFavorite;
        case "recent":
          return (
            !nb.isTrashed && (nb.lastOpenedAt ?? nb.updatedAt) >= sevenDaysAgo
          );
        case "folders":
          return !nb.isTrashed && nb.folderId === (activeFolderId ?? null);
        default:
          return !nb.isTrashed;
      }
    });

    list = [...list].sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title);
      const timeA = a.lastOpenedAt ?? a.updatedAt;
      const timeB = b.lastOpenedAt ?? b.updatedAt;
      return sortBy === "oldest" ? timeA - timeB : timeB - timeA;
    });

    return list;
  }, [notebooks, activeSection, activeFolderId, sortBy, sevenDaysAgo]);

  const SendArrow = isRTL ? ArrowLeft : ArrowRight;
  const CrumbChevron = isRTL ? ChevronLeft : ChevronRight;

  const primaryNav: Array<{
    id: DashboardSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "home", label: t.dashboard.nav.home, icon: Home },
    {
      id: "all",
      label: t.dashboard.nav.allNotes,
      icon: FileText,
      badge: counts.allNotes,
    },
    {
      id: "recent",
      label: t.dashboard.navRecent,
      icon: Clock,
      badge: counts.recent,
    },
    {
      id: "favorites",
      label: t.dashboard.nav.favorites,
      icon: Star,
      badge: counts.favorites,
    },
    {
      id: "trash",
      label: t.dashboard.nav.trash,
      icon: Trash2,
      badge: counts.trash,
    },
  ];

  const secondaryNav: Array<{
    id: DashboardSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "settings", label: t.dashboard.nav.settings, icon: Settings },
    { id: "support", label: t.dashboard.nav.support, icon: Headphones },
  ];

  const handleModulePreview = (label: string) => {
    setDashAiOpen(true);
  };

  const handleQuickNote = async () => {
    const nb = await createQuickNote({
      locale,
      folderId: activeSection === "folders" ? activeFolderId : null,
    });
    await refreshUserProfile();
    showToast(t.workspace.toasts.quickNoteCreated);
    router.prefetch(`/notebook/${nb.id}`); router.push(`/notebook/${nb.id}`);
  };

  const handleShareNotebook = async (nb: NotebookRecord) => {
    const shareUrl = `${window.location.origin}/notebook/${nb.id}`;
    const shareTitle = nb.title || "Zorvia Notes";
    const shareText =
      locale === "ar"
        ? `دفتر ملاحظات: ${shareTitle}${nb.subjectTag ? ` (${nb.subjectTag})` : ""}`
        : `Notebook: ${shareTitle}${nb.subjectTag ? ` (${nb.subjectTag})` : ""}`;
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        showToast(
          locale === "ar"
            ? "تم نسخ رابط الدفتر للمشاركة"
            : "Notebook link copied to clipboard"
        );
        return;
      }
    } catch {
      // User cancelled share dialog
      return;
    }
    showToast(shareUrl);
  };

  const handleAiBarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDashAiOpen(true);
    setAiInput("");
  };

  const usedBytes = storageStats?.usedBytes ?? userProfile?.storage_used_bytes ?? 0;
  const percentUsed = storageStats?.percentUsed ?? 0;
  const formattedUsed = formatStorageBytes(usedBytes, locale);

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between p-4 select-none overflow-y-auto">
      <div className="space-y-4">
        {/* Official App Icon at top of Sidebar */}
        <div className="flex items-center justify-between px-2 pt-1 pb-2">
          <div className="flex items-center gap-3">
            <AppBrandLogo size="md" />
            <div>
              <div className="text-xs font-extrabold tracking-[0.16em] flex items-center gap-1">
                <span className="text-[var(--text-primary)]">
                  {t.brand.first}
                </span>
                <span className="text-violet-400">{t.brand.second}</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {t.brand.tagline}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label={t.common.close}
            className="lg:hidden w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Primary Nav */}
        <nav className="space-y-1" aria-label="Primary navigation">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full h-10 px-3.5 rounded-2xl flex items-center justify-between text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? "zorvia-btn-primary font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/10"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === "number" && (
                  <span
                    className={`min-w-6 h-5 px-1.5 rounded-full text-[11px] font-semibold flex items-center justify-center ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[var(--bg-input)] text-[var(--text-muted)] border border-[var(--border-subtle)]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="h-px bg-[var(--border-subtle)]" />

        {/* Collapsible Nested Folder Tree */}
        <FolderTree
          folders={folders}
          notebooks={notebooks}
          onCreateSubfolder={(parentId) => {
            if (parentId) expandFolder(parentId);
            setFolderModal({
              open: true,
              editing: null,
              defaultParentId: parentId,
            });
          }}
          onEditFolder={(folder) =>
            setFolderModal({
              open: true,
              editing: folder,
              defaultParentId: folder.parentId,
            })
          }
          onDeleteFolder={(folder) =>
            setConfirmState({ type: "delete-folder", folder })
          }
        />

        <div className="h-px bg-[var(--border-subtle)]" />

        {/* Secondary Nav */}
        <nav className="space-y-1" aria-label="Secondary navigation">
          {secondaryNav.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full h-9 px-3.5 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? "zorvia-btn-primary font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/10"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Profile + Live Storage Quota Card */}
      <div className="space-y-2.5 pt-4 mt-4 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setActiveSection("settings")}
          className="w-full flex items-center gap-2.5 p-2 rounded-2xl hover:bg-violet-500/10 transition-colors text-start cursor-pointer"
        >
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-500/35 to-indigo-600/35 border border-violet-400/40 flex items-center justify-center text-[var(--text-primary)] shrink-0 overflow-hidden">
            {userProfile?.avatarUrl && !avatarBroken ? (
              <img
                src={userProfile.avatarUrl}
                alt={userProfile.displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarBroken(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[var(--text-primary)] truncate">
              {userProfile?.displayName ?? "Guest Explorer"}
            </div>
            <div className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 font-semibold truncate">
              <Crown className="w-3 h-3 shrink-0" />
              <span className="truncate">{planTierName}</span>
            </div>
          </div>
        </button>

        {/* Live Storage & Quota Indicator */}
        <div className="rounded-2xl p-3 bg-[var(--bg-input)] border border-[var(--border-glass)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-violet-500/15 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
                <HardDrive className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-[var(--text-muted)] truncate">
                  {t.workspace.storage.localStorage}
                </div>
                <div className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                  {formattedUsed} / {planStorageLabel}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                userProfile?.googleDriveLinked
                  ? setActiveSection("settings")
                  : handleStartGoogleLink()
              }
              title={t.dashboard.driveBanner.linkNow}
              aria-label="Link Google Drive"
              className="w-6 h-6 rounded-full bg-violet-500/15 hover:bg-violet-500/30 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          <div className="h-1.5 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-500 transition-all duration-500"
              style={{ width: `${Math.max(usedBytes > 0 ? 2 : 0, percentUsed)}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
            <span>{effectivePlan}</span>
            <span>
              {isUnlimited ? "∞ AI" : `${userProfile?.ai_daily_credits ?? 2} AI`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  const sectionHeading = (() => {
    switch (activeSection) {
      case "all":
        return { label: t.dashboard.nav.allNotes, icon: FileText };
      case "recent":
        return { label: t.dashboard.navRecent, icon: Clock };
      case "favorites":
        return { label: t.dashboard.nav.favorites, icon: Star };
      case "trash":
        return { label: t.dashboard.nav.trash, icon: Trash2 };
      case "folders":
        return {
          label:
            breadcrumbs.length > 0
              ? breadcrumbs[breadcrumbs.length - 1].name
              : t.workspace.libraryRoot,
          icon: Folder,
        };
      default:
        return { label: t.dashboard.myNotes.title, icon: FileText };
    }
  })();

  const HeadingIcon = sectionHeading.icon;

  if (isSuspended) {
    return (
      <div
        className="zorvia-aura-bg min-h-screen w-full flex items-center justify-center p-4"
        dir="rtl"
      >
        <div className="w-full max-w-md rounded-3xl bg-[#0e111a]/95 border border-rose-500/40 p-6 text-center text-white space-y-4 shadow-2xl">
          <div className="text-4xl">⛔</div>
          <h2 className="text-lg font-black text-rose-300">تم إيقاف هذا الحساب مؤقتاً</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            تم إيقاف حسابك ({userProfile?.email}) من قبل إدارة التطبيق. يمكنك إرسال رسالة للدعم الفني للمراجعة.
          </p>
          <div className="flex flex-wrap gap-2 justify-center">
            <button
              type="button"
              onClick={() => setFbOpen(true)}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer"
            >
              التواصل مع الإدارة
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
            >
              تسجيل الخروج
            </button>
          </div>
        </div>
        <UserFeedbackModal
          open={fbOpen}
          onClose={() => setFbOpen(false)}
          userEmail={userProfile?.email ?? ""}
        />
      </div>
    );
  }

  if (isMaintenanceBlocked) {
    return (
      <div
        className="zorvia-aura-bg min-h-screen w-full flex items-center justify-center p-4"
        dir="rtl"
      >
        <div className="w-full max-w-md rounded-3xl bg-[#0e111a]/95 border border-amber-500/40 p-6 text-center text-white space-y-4 shadow-2xl">
          <div className="text-4xl">🛠️</div>
          <h2 className="text-lg font-black text-amber-300">التطبيق في وضع الصيانة والتحديث</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            {cloudSnapshot.config.maintenanceMessage}
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
          >
            تبديل الحساب
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="zorvia-aura-bg min-h-screen w-full max-w-[100vw] overflow-x-hidden flex relative z-10">
      {/* Desktop / Tablet Landscape Sidebar */}
      <aside className="hidden lg:block w-64 xl:w-72 shrink-0 zorvia-glass-sidebar border-e sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile / Portrait Slide-over Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full zorvia-glass-sidebar border-e">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 max-w-full flex flex-col min-h-screen">
        {/* Top Bar with Brand Logo, Instant Smart Search, Cloud Sync, Plans, Owner Panel, Notifications, Language/Theme & Profile */}
        <header
          className="sticky top-0 z-30 w-full max-w-[100vw] ps-[max(0.75rem,env(safe-area-inset-left))] pe-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 sm:px-6 lg:px-8 sm:py-3 backdrop-blur-xl bg-[var(--bg-canvas)]/82 border-b border-[var(--border-subtle)] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3"
        >
          <div className="flex items-center gap-2 sm:gap-2.5 flex-1 min-w-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden zorvia-glass w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[var(--text-primary)] shrink-0 cursor-pointer hover:border-violet-400/50"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Compact Brand Logo on mobile & tablet */}
            <button
              type="button"
              onClick={() => setActiveSection("home")}
              aria-label="Zorvia Notes Home"
              className="lg:hidden flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <AppBrandLogo size="sm" />
            </button>

            <SmartSearchBar />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 w-full sm:w-auto max-w-full shrink-0">
            {/* Google Drive Cloud Sync Button */}
            <button
              type="button"
              onClick={() =>
                userProfile?.googleDriveLinked
                  ? setActiveSection("settings")
                  : handleStartGoogleLink()
              }
              title={
                userProfile?.googleDriveLinked
                  ? locale === "ar"
                    ? "متزامن مع Google Drive — اضغط للإدارة"
                    : "Synced with Google Drive — Manage"
                  : t.dashboard.driveBanner.linkNow
              }
              aria-label={
                userProfile?.googleDriveLinked
                  ? locale === "ar"
                    ? "متزامن مع Google Drive"
                    : "Google Drive synced"
                  : t.dashboard.driveBanner.linkNow
              }
              className={`h-8 sm:h-9 rounded-full border flex items-center justify-center gap-1.5 text-xs font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                userProfile?.googleDriveLinked
                  ? "w-8 sm:w-auto sm:px-3 bg-emerald-500/12 border-emerald-500/35 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/20"
                  : "w-8 sm:w-auto sm:px-3 bg-violet-500/12 border-violet-500/35 text-violet-700 dark:text-violet-300 hover:bg-violet-500/22"
              }`}
            >
              {userProfile?.googleDriveLinked ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <Cloud className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden xl:inline">
                {userProfile?.googleDriveLinked
                  ? locale === "ar"
                    ? "Drive متزامن"
                    : "Drive Synced"
                  : locale === "ar"
                    ? "مزامنة Drive"
                    : "Sync Drive"}
              </span>
            </button>

            {/* Quick Plans Button (always accessible inside 100vw on mobile) */}
            <button
              type="button"
              onClick={() => setPlansOpen(true)}
              title={locale === "ar" ? "الباقات والاشتراك" : "Plans & Storage"}
              aria-label={locale === "ar" ? "الباقات والاشتراك" : "Plans & Storage"}
              className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[11px] font-bold flex items-center justify-center gap-1 hover:bg-amber-500/25 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Crown className="w-3.5 h-3.5 shrink-0" />
              <span>{locale === "ar" ? "الباقات" : "Plans"}</span>
            </button>

            {/* Exclusive Owner Control Panel Button (verified owner only) */}
            {isOwner && (
              <button
                type="button"
                onClick={() => setOwnerOpen(true)}
                title={locale === "ar" ? "لوحة تحكم المالك" : "Owner Control Panel"}
                aria-label={locale === "ar" ? "لوحة تحكم المالك" : "Owner Control Panel"}
                className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-black text-[11px] font-black flex items-center justify-center gap-1 shadow-md hover:brightness-110 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {locale === "ar" ? "لوحة المالك" : "Owner"}
                </span>
              </button>
            )}

            {/* Notification Bell */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                title={t.dashboard.notifications.title}
                className="zorvia-glass w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-[var(--text-primary)] relative cursor-pointer hover:border-violet-400/50"
              >
                <Bell className="w-4 h-4" />
                <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 end-1.5" />
              </button>

              {notifOpen && (
                <div className="zorvia-dropdown absolute end-0 mt-2 w-[min(90vw,20rem)] rounded-2xl p-4 z-40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {t.dashboard.notifications.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label={t.common.close}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {activeBroadcasts.map((bc) => (
                      <div
                        key={bc.id}
                        className={`p-2.5 rounded-xl border ${
                          bc.severity === "urgent"
                            ? "bg-rose-500/15 border-rose-500/35"
                            : bc.severity === "warning"
                              ? "bg-orange-500/15 border-orange-500/35"
                              : bc.severity === "offer"
                                ? "bg-amber-500/15 border-amber-500/35"
                                : "bg-sky-500/15 border-sky-500/35"
                        }`}
                      >
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          📢 {bc.title}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          {bc.message}
                        </p>
                      </div>
                    ))}
                    <div className="p-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                      <div className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                        {t.dashboard.notifications.item1Title}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        {t.dashboard.notifications.item1Desc}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                      <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {t.dashboard.notifications.item2Title}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        {t.dashboard.notifications.item2Desc}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Always-visible Language & Theme controls across mobile & desktop */}
            <ThemeAndLangControls compact />

            {/* Profile / Settings Button */}
            <button
              type="button"
              onClick={() => setActiveSection("settings")}
              title={t.dashboard.nav.settings}
              aria-label={t.dashboard.nav.settings}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center overflow-hidden shrink-0 cursor-pointer transition-all ${
                activeSection === "settings"
                  ? "border-violet-400 ring-2 ring-violet-500/40"
                  : "border-[var(--border-glass)] bg-gradient-to-br from-violet-500/25 to-indigo-600/25 hover:border-violet-400/60"
              }`}
            >
              {userProfile?.avatarUrl && !avatarBroken ? (
                <img
                  src={userProfile.avatarUrl}
                  alt={userProfile.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarBroken(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-4 h-4 text-[var(--text-primary)]" />
              )}
            </button>
          </div>
        </header>

        {/* Owner Maintenance Bypass Indicator */}
        {isOwner && cloudSnapshot.config.maintenanceMode && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-3 px-4 py-2 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-bold flex items-center justify-between gap-2">
            <span>🛠️ وضع الصيانة مفعّل حالياً لجميع المستخدمين — أنت تتصفح كمالك التطبيق</span>
            <button
              type="button"
              onClick={() => setOwnerOpen(true)}
              className="px-3 py-1 rounded-xl bg-amber-500 text-black text-[11px] font-black cursor-pointer shrink-0"
            >
              إدارة
            </button>
          </div>
        )}

        {/* Active Broadcast Announcement Banner */}
        {topBroadcast && dismissedBroadcastId !== topBroadcast.id && (
          <div
            className={`mx-4 sm:mx-6 lg:mx-8 mt-3 px-4 py-2.5 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
              topBroadcast.severity === "urgent"
                ? "bg-rose-500/15 border-rose-500/40 text-rose-200"
                : topBroadcast.severity === "warning"
                  ? "bg-orange-500/15 border-orange-500/40 text-orange-200"
                  : topBroadcast.severity === "offer"
                    ? "bg-amber-500/15 border-amber-500/40 text-amber-200"
                    : "bg-sky-500/15 border-sky-500/40 text-sky-200"
            }`}
          >
            <div className="min-w-0">
              <span className="font-black">📢 {topBroadcast.title}: </span>
              <span>{topBroadcast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedBroadcastId(topBroadcast.id)}
              className="p-1 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="إغلاق الإشعار"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Scrollable Workspace Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-5 max-w-6xl w-full mx-auto">
          {activeSection === "settings" ? (
            <SettingsView
              onOpenGoogleLink={() => handleStartGoogleLink()}
              onOpenPlans={() => setPlansOpen(true)}
              onOpenOwnerPanel={isOwner ? () => setOwnerOpen(true) : undefined}
            />
          ) : (
            <>
              {/* Hero Welcome Banner on Home */}
              {activeSection === "home" && (
                <section
                  className="zorvia-glass rounded-[28px] p-5 sm:p-6 relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-5 border border-violet-500/25"
                  style={{ background: "var(--hero-gradient)" }}
                >
                  <div className="space-y-2.5 max-w-xl relative z-10">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                      <Sparkles className="w-3 h-3" />
                      <span>
                        {locale === "ar"
                          ? "مساحة العمل الذكية — جاهزة للدراسة والإبداع"
                          : "Smart Workspace — Ready for Study & Creation"}
                      </span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight">
                      {userProfile?.authMode === "guest"
                        ? t.dashboard.hero.guestGreeting
                        : t.dashboard.hero.greeting}{" "}
                      <span aria-hidden="true">👋</span>
                    </h1>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {t.dashboard.hero.subtitle}
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setNotebookModal({
                            open: true,
                            editing: null,
                            defaultFolderId: null,
                          })
                        }
                        className="zorvia-btn-primary h-10 px-5 rounded-full text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{t.workspace.newNotebook}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleQuickNote}
                        className="h-10 px-4 rounded-full zorvia-glass text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5 hover:border-emerald-400/60 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{t.workspace.quickNote}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setFolderModal({
                            open: true,
                            editing: null,
                            defaultParentId: null,
                          })
                        }
                        className="h-10 px-4 rounded-full zorvia-glass text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 hover:border-sky-400/60 cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5 text-sky-500" />
                        <span>{t.workspace.newFolder}</span>
                      </button>
                    </div>
                  </div>

                  {/* New Official 3D Zorvia Icon Showcase */}
                  <div className="hidden sm:flex items-center justify-center relative shrink-0 pe-2">
                    <div className="relative flex items-center justify-center">
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-violet-600/35 blur-2xl scale-125 pointer-events-none"
                      />
                      <div className="relative w-24 h-24 md:w-28 md:h-28 rounded-[26px] border border-violet-300/35 shadow-[0_14px_40px_rgba(124,58,237,0.45)] overflow-hidden bg-[#090414] animate-float-slow">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/icons/zorvia-icon.png"
                          alt="Zorvia Notes"
                          className="w-full h-full object-cover select-none"
                          draggable={false}
                        />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Quick Actions on Home — 6 Real Action Cards */}
              {activeSection === "home" && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                      <span>{t.dashboard.quickActions.title}</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveSection("all")}
                      className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:text-violet-500 dark:hover:text-violet-300 flex items-center gap-1 cursor-pointer"
                    >
                      <span>{t.dashboard.quickActions.seeAll}</span>
                      <SendArrow className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                      {
                        key: "new-notebook",
                        label: locale === "ar" ? "إنشاء دفتر جديد" : "New Notebook",
                        sub: locale === "ar" ? "قوالب وأوراق ذكية" : "Smart templates",
                        icon: FilePlus2,
                        cardTint:
                          "from-violet-500/18 via-purple-500/6 to-transparent border-violet-500/35 hover:border-violet-400/70",
                        iconTint: "bg-violet-500/18 text-violet-600 dark:text-violet-300",
                        onClick: () =>
                          setNotebookModal({
                            open: true,
                            editing: null,
                            defaultFolderId: null,
                          }),
                      },
                      {
                        key: "import-pdf",
                        label: locale === "ar" ? "استيراد وفتح PDF" : "Import PDF",
                        sub: locale === "ar" ? "الجهاز أو Drive" : "Device or Drive",
                        icon: FileUp,
                        cardTint:
                          "from-amber-500/18 via-orange-500/6 to-transparent border-amber-500/35 hover:border-amber-400/70",
                        iconTint: "bg-amber-500/18 text-amber-600 dark:text-amber-300",
                        onClick: () => setDashPdfOpen(true),
                      },
                      {
                        key: "create-pdf-ai",
                        label: locale === "ar" ? "إنشاء PDF ذكي" : "Create PDF",
                        sub: locale === "ar" ? "يدوياً أو بالذكاء" : "Manual or AI",
                        icon: Wand2,
                        testId: "dashboard-open-pdf-generator-button",
                        cardTint:
                          "from-fuchsia-500/18 via-pink-500/6 to-transparent border-fuchsia-500/35 hover:border-fuchsia-400/70",
                        iconTint: "bg-fuchsia-500/18 text-fuchsia-600 dark:text-fuchsia-300",
                        onClick: () => setDashPdfGenOpen(true),
                      },
                      {
                        key: "academic-ai",
                        label:
                          locale === "ar"
                            ? "المساعد الأكاديمي"
                            : "Academic AI",
                        sub: locale === "ar" ? "حل وشرح وتلخيص" : "Solve & explain",
                        icon: Bot,
                        cardTint:
                          "from-indigo-500/18 via-blue-500/6 to-transparent border-indigo-500/35 hover:border-indigo-400/70",
                        iconTint: "bg-indigo-500/18 text-indigo-600 dark:text-indigo-300",
                        onClick: () => setDashAiOpen(true),
                      },
                      {
                        key: "test-yourself",
                        label:
                          locale === "ar"
                            ? "اختبر نفسك"
                            : "Test Yourself",
                        sub: locale === "ar" ? "اختبارات ذكية شاملة" : "Smart quiz setup",
                        icon: Target,
                        testId: "dashboard-open-test-yourself-button",
                        cardTint:
                          "from-emerald-500/18 via-teal-500/6 to-transparent border-emerald-500/35 hover:border-emerald-400/70",
                        iconTint: "bg-emerald-500/18 text-emerald-600 dark:text-emerald-300",
                        onClick: () => setDashQuizOpen(true),
                      },
                      {
                        key: "qr-scanner",
                        label:
                          locale === "ar" ? "مسح وتوليد QR" : "QR & Barcode",
                        sub: locale === "ar" ? "كاميرا وتوليد" : "Scan & generate",
                        icon: QrCode,
                        cardTint:
                          "from-sky-500/18 via-cyan-500/6 to-transparent border-sky-500/35 hover:border-sky-400/70",
                        iconTint: "bg-sky-500/18 text-sky-600 dark:text-sky-300",
                        onClick: () => setDashQrOpen(true),
                      },
                    ].map((action) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.key}
                          type="button"
                          data-testid={action.testId}
                          title={action.label}
                          aria-label={action.label}
                          onClick={action.onClick}
                          className={`group zorvia-glass rounded-2xl p-3.5 sm:p-4 bg-gradient-to-b ${action.cardTint} hover:-translate-y-0.5 transition-all flex flex-col items-center justify-center gap-2 text-center cursor-pointer min-h-[112px]`}
                        >
                          <div
                            className={`w-10 h-10 rounded-xl ${action.iconTint} flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="space-y-0.5">
                            <div className="text-xs font-extrabold text-[var(--text-primary)] leading-tight">
                              {action.label}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] leading-tight">
                              {action.sub}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Secondary Real Utility Bar */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setPlansOpen(true)}
                      className="h-8 px-3 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-bold flex items-center gap-1.5 hover:bg-amber-500/20 cursor-pointer"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>
                        {locale === "ar"
                          ? `الباقات (${planStorageLabel})`
                          : `Plans (${planStorageLabel})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFbOpen(true)}
                      className="h-8 px-3 rounded-full bg-violet-500/12 border border-violet-500/30 text-violet-700 dark:text-violet-300 text-[11px] font-bold flex items-center gap-1.5 hover:bg-violet-500/20 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>
                        {locale === "ar" ? "رأيك أو شكوى" : "Feedback"}
                      </span>
                    </button>

                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => setOwnerOpen(true)}
                        className="h-8 px-3 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-black text-[11px] font-black flex items-center gap-1.5 shadow-sm hover:brightness-110 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>
                          {locale === "ar" ? "لوحة المالك" : "Owner Panel"}
                        </span>
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* Breadcrumb Bar on Folders View */}
              {activeSection === "folders" && (
                <nav
                  aria-label="Folder breadcrumbs"
                  className="zorvia-glass rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
                    <button
                      type="button"
                      onClick={() => setActiveFolderId(null)}
                      className={`px-2 py-1 rounded-lg flex items-center gap-1.5 font-semibold transition-colors cursor-pointer ${
                        !activeFolderId
                          ? "text-[var(--text-primary)] bg-violet-500/15"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Home className="w-3.5 h-3.5 text-violet-500" />
                      <span>{t.workspace.libraryRoot}</span>
                    </button>

                    {breadcrumbs.map((crumb, idx) => {
                      const isLast = idx === breadcrumbs.length - 1;
                      return (
                        <React.Fragment key={crumb.id}>
                          <CrumbChevron className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                          <button
                            type="button"
                            onClick={() => setActiveFolderId(crumb.id)}
                            className={`px-2 py-1 rounded-lg flex items-center gap-1.5 font-semibold transition-colors cursor-pointer ${
                              isLast
                                ? "text-[var(--text-primary)] bg-violet-500/15"
                                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            <Folder
                              className="w-3.5 h-3.5"
                              style={{ color: crumb.color }}
                            />
                            <span>{crumb.name}</span>
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setFolderModal({
                          open: true,
                          editing: null,
                          defaultParentId: activeFolderId,
                        })
                      }
                      className="h-8 px-3 rounded-full bg-[var(--bg-input)] border border-[var(--border-glass)] text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/50 flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderPlus className="w-3.5 h-3.5 text-sky-500" />
                      <span className="hidden sm:inline">
                        {t.workspace.newSubfolder}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNotebookModal({
                          open: true,
                          editing: null,
                          defaultFolderId: activeFolderId,
                        })
                      }
                      className="zorvia-btn-primary h-8 px-3 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {t.workspace.newNotebook}
                      </span>
                    </button>
                  </div>
                </nav>
              )}

              {/* Trash 30-day Retention Banner */}
              {activeSection === "trash" && (
                <div className="zorvia-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-amber-500/30">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                      <Trash2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-[var(--text-primary)]">
                        {t.workspace.trash.bannerTitle}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {t.workspace.trash.bannerDesc}
                      </p>
                    </div>
                  </div>
                  {counts.trash > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmState({ type: "empty-trash" })}
                      className="h-9 px-4 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      {t.workspace.actions.emptyTrash}
                    </button>
                  )}
                </div>
              )}

              {/* Subfolders Grid inside Folders view */}
              {activeSection === "folders" && childFolders.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] px-1">
                    {t.workspace.subfoldersLabel} ({childFolders.length})
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {childFolders.map((folder) => {
                      const directNbCount = notebooks.filter(
                        (nb) => !nb.isTrashed && nb.folderId === folder.id
                      ).length;
                      const directSubCount = folders.filter(
                        (f) => f.parentId === folder.id
                      ).length;
                      return (
                        <div
                          key={folder.id}
                          className="group zorvia-glass rounded-2xl p-3.5 flex items-center gap-3 hover:-translate-y-0.5 hover:border-violet-400/50 transition-all"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (activeFolderId) expandFolder(activeFolderId);
                              setActiveFolderId(folder.id);
                            }}
                            className="flex items-center gap-3 flex-1 min-w-0 text-start cursor-pointer"
                          >
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-md"
                              style={{ backgroundColor: folder.color }}
                            >
                              <Folder className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                                {folder.name}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] truncate">
                                {directNbCount} {t.workspace.notebooksLabel}
                                {directSubCount > 0
                                  ? ` · ${directSubCount} ${t.workspace.subfoldersLabel}`
                                  : ""}
                              </div>
                            </div>
                          </button>
                          <div className="hidden group-hover:flex flex-col gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setFolderModal({
                                  open: true,
                                  editing: folder,
                                  defaultParentId: folder.parentId,
                                })
                              }
                              aria-label={t.workspace.editFolder}
                              className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({ type: "delete-folder", folder })
                              }
                              aria-label={t.workspace.deleteFolder}
                              className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Library Section Header + View Mode Toggle + Sort */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <HeadingIcon className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    <span>{sectionHeading.label}</span>
                    <span className="min-w-6 h-5 px-2 rounded-full text-[11px] font-semibold bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[var(--text-muted)] flex items-center justify-center">
                                          {visibleNotebooks.length}
                  </span>
                  {visibleNotebooks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectMode((v) => !v);
                        setSelectedIds(new Set());
                      }}
                      className={`ms-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border transition ${
                        selectMode
                          ? "bg-violet-600 text-white border-violet-500 shadow-[0_0_16px_rgba(124,58,237,0.45)]"
                          : "bg-[var(--bg-input)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-violet-400"
                      }`}
                    >
                      <span>{selectMode ? "✕ إلغاء التحديد" : "☑ تحديد"}</span>
                    </button>
                  )}
                </h2>

                  <div className="flex items-center gap-2">
                    {/* Grid / List View Switcher */}
                    <div
                      role="group"
                      aria-label="View mode"
                      className="zorvia-glass h-9 p-1 rounded-full flex items-center gap-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => setViewMode("grid")}
                        title={t.workspace.gridView}
                        aria-label={t.workspace.gridView}
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                          viewMode === "grid"
                            ? "bg-violet-600 text-white shadow"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("list")}
                        title={t.workspace.listView}
                        aria-label={t.workspace.listView}
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                          viewMode === "list"
                            ? "bg-violet-600 text-white shadow"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <List className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Sort Select */}
                    <div className="relative">
                      <select
                        aria-label="Sort notes"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortOrder)}
                        className="zorvia-glass h-9 ps-3 pe-8 rounded-full text-xs font-medium text-[var(--text-secondary)] appearance-none cursor-pointer"
                      >
                        <option value="latest">
                          {t.dashboard.myNotes.sortLatest}
                        </option>
                        <option value="oldest">
                          {t.dashboard.myNotes.sortOldest}
                        </option>
                        <option value="title">
                          {t.dashboard.myNotes.sortTitle}
                        </option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 end-2.5 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {selectMode && visibleNotebooks.length > 0 && (
              <div className="zorvia-glass rounded-2xl p-3 border border-violet-500/40 bg-violet-950/20 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedIds.size === visibleNotebooks.length) {
                        setSelectedIds(new Set());
                      } else {
                        setSelectedIds(new Set(visibleNotebooks.map((n) => n.id)));
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-600/20 text-violet-300 border border-violet-500/40 hover:bg-violet-600/35"
                  >
                    {selectedIds.size === visibleNotebooks.length ? "إلغاء تحديد الكل" : "✅ تحديد الكل"}
                  </button>
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    تم تحديد ({selectedIds.size})
                  </span>
                </div>
                {selectedIds.size > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {activeSection === "trash" ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            for (const id of Array.from(selectedIds)) {
                              await restoreNotebook(id);
                            }
                            setSelectedIds(new Set());
                            setSelectMode(false);
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-500"
                        >
                          استعادة ({selectedIds.size})
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            for (const id of Array.from(selectedIds)) {
                              await deleteNotebookPermanently(id);
                            }
                            setSelectedIds(new Set());
                            setSelectMode(false);
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-500"
                        >
                          حذف نهائي ({selectedIds.size})
                        </button>
                      </>
                    ) : (
                      <>
                        <select
                          value={bulkMoveFolderId}
                          onChange={async (e) => {
                            const val = e.target.value;
                            setBulkMoveFolderId(val);
                            if (val === "__skip__") return;
                            const targetF = val === "__none__" ? null : val;
                            for (const id of Array.from(selectedIds)) {
                              await moveNotebookToFolder(id, targetF);
                            }
                            setSelectedIds(new Set());
                            setSelectMode(false);
                            setBulkMoveFolderId("__skip__");
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                        >
                          <option value="__skip__">📁 نقل إلى...</option>
                          <option value="__none__">بدون مجلد (الرئيسية)</option>
                          {folders.map((fld) => (
                            <option key={fld.id} value={fld.id}>{fld.name}</option>
                          ))}
                        </select>
                        {selectedIds.size === 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const onlyId = Array.from(selectedIds)[0];
                              const found = visibleNotebooks.find((n) => n.id === onlyId);
                              if (found) {
                                setNotebookModal({ open: true, editing: found, defaultFolderId: found.folderId });
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 text-white hover:bg-sky-500"
                          >
                            ✏️ تعديل
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            for (const id of Array.from(selectedIds)) {
                              await trashNotebook(id);
                            }
                            setSelectedIds(new Set());
                            setSelectMode(false);
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-500"
                        >
                          🗑️ حذف ({selectedIds.size})
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
            {/* Quick tools access on non-Home sections so every tool stays reachable */}
            {activeSection !== "home" && activeSection !== "trash" && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDashPdfOpen(true)}
                  className="h-8 px-3 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-bold flex items-center gap-1.5 hover:bg-amber-500/20 cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>{locale === "ar" ? "استوديو PDF" : "PDF Studio"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDashPdfGenOpen(true)}
                  className="h-8 px-3 rounded-full bg-fuchsia-500/12 border border-fuchsia-500/30 text-fuchsia-700 dark:text-fuchsia-300 text-[11px] font-bold flex items-center gap-1.5 hover:bg-fuchsia-500/20 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{locale === "ar" ? "إنشاء PDF ذكي" : "Create PDF"}</span>
                </button>
                <button
                  type="button"
                  data-testid="dashboard-pill-test-yourself-button"
                  onClick={() => setDashQuizOpen(true)}
                  className="h-8 px-3 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1.5 hover:bg-emerald-500/20 cursor-pointer"
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>{locale === "ar" ? "اختبر نفسك" : "Test Yourself"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDashQrOpen(true)}
                  className="h-8 px-3 rounded-full bg-sky-500/12 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-[11px] font-bold flex items-center gap-1.5 hover:bg-sky-500/20 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{locale === "ar" ? "QR وباركود" : "QR Code"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFbOpen(true)}
                  className="h-8 px-3 rounded-full bg-violet-500/12 border border-violet-500/30 text-violet-700 dark:text-violet-300 text-[11px] font-bold flex items-center gap-1.5 hover:bg-violet-500/20 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{locale === "ar" ? "رأيك أو شكوى" : "Feedback"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlansOpen(true)}
                  className="h-8 px-3 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-bold flex items-center gap-1.5 hover:bg-amber-500/20 cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>{locale === "ar" ? `الباقات (${planStorageLabel})` : `Plans (${planStorageLabel})`}</span>
                </button>
              </div>
            )}
            {/* Notebooks Grid / List or Empty State */}
                {visibleNotebooks.length === 0 ? (
                  <div className="zorvia-glass rounded-[28px] p-7 sm:p-10 text-center flex flex-col items-center justify-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center shadow-[0_0_24px_rgba(124,58,237,0.22)]">
                      {activeSection === "trash" ? (
                        <Trash2 className="w-6 h-6 text-violet-500" />
                      ) : activeSection === "favorites" ? (
                        <Star className="w-6 h-6 text-amber-500" />
                      ) : activeSection === "folders" ? (
                        <Folder className="w-6 h-6 text-sky-500" />
                      ) : (
                        <Sparkles className="w-6 h-6 text-violet-600 dark:text-violet-400" />
                      )}
                    </div>
                    <div className="space-y-1 max-w-md">
                      <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                        {activeSection === "trash"
                          ? t.workspace.trash.emptyTitle
                          : activeSection === "favorites"
                            ? t.workspace.emptyStates.favoritesTitle
                            : activeSection === "recent"
                              ? t.workspace.emptyStates.recentTitle
                              : activeSection === "folders"
                                ? t.workspace.emptyStates.folderTitle
                                : t.workspace.emptyStates.allTitle}
                      </h3>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                        {activeSection === "trash"
                          ? t.workspace.trash.emptySubtitle
                          : activeSection === "favorites"
                            ? t.workspace.emptyStates.favoritesSubtitle
                            : activeSection === "recent"
                              ? t.workspace.emptyStates.recentSubtitle
                              : activeSection === "folders"
                                ? t.workspace.emptyStates.folderSubtitle
                                : t.workspace.emptyStates.allSubtitle}
                      </p>
                    </div>

                    {activeSection !== "trash" && (
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            setNotebookModal({
                              open: true,
                              editing: null,
                              defaultFolderId:
                                activeSection === "folders"
                                  ? activeFolderId
                                  : null,
                            })
                          }
                          className="zorvia-btn-primary h-10 px-5 rounded-full text-xs font-bold flex items-center gap-2 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{t.workspace.newNotebook}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleQuickNote}
                          className="zorvia-glass h-10 px-5 rounded-full text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/50 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{t.workspace.quickNote}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    className={
                      viewMode === "grid"
                        ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4"
                        : "flex flex-col gap-2.5"
                    }
                  >
                    {visibleNotebooks.map((nb) => {
                  const isChecked = selectedIds.has(nb.id);
                  return (
                  <div
                    key={nb.id}
                    onClickCapture={(e) => {
                      if (!selectMode) return;
                      e.preventDefault();
                      e.stopPropagation();
                      toggleSelectId(nb.id);
                    }}
                    className={`relative rounded-2xl transition ${selectMode ? "cursor-pointer" : ""} ${isChecked ? "ring-2 ring-violet-500 bg-violet-500/10" : ""}`}
                  >
                    {selectMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectId(nb.id);
                        }}
                        className={`absolute top-2.5 start-2.5 z-30 w-7 h-7 rounded-lg border-2 flex items-center justify-center text-sm font-black shadow-md ${
                          isChecked
                            ? "bg-emerald-500 border-emerald-400 text-white"
                            : "bg-black/70 border-white/60 text-transparent"
                        }`}
                      >
                        ✅
                      </button>
                    )}
                  <NotebookCard
                        key={nb.id}
                        notebook={nb}
                        folderName={
                          nb.folderId
                            ? folderMap.get(nb.folderId)?.name ?? null
                            : null
                        }
                        viewMode={viewMode}
                        onShare={handleShareNotebook}
                        onToggleFavorite={async (item) => {
                          const nowFav = await toggleNotebookFavorite(item.id);
                          showToast(
                            nowFav
                              ? t.workspace.toasts.favoriteAdded
                              : t.workspace.toasts.favoriteRemoved
                          );
                        }}
                        onDuplicate={async (item) => {
                          await duplicateNotebook(
                            item.id,
                            t.workspace.copySuffix
                          );
                          await refreshUserProfile();
                          showToast(t.workspace.toasts.notebookDuplicated);
                        }}
                        onEdit={(item) =>
                          setNotebookModal({
                            open: true,
                            editing: item,
                            defaultFolderId: item.folderId,
                          })
                        }
                        onMoveTo={(item) =>
                          setMoveModal({ open: true, notebook: item })
                        }
                        onTrash={async (item) => {
                          await trashNotebook(item.id);
                          showToast(t.workspace.toasts.notebookTrashed);
                        }}
                        onRestore={async (item) => {
                          await restoreNotebook(item.id);
                          showToast(t.workspace.toasts.notebookRestored);
                        }}
                                            onDeleteForever={(item) =>
                      setConfirmState({
                        type: "delete-notebook",
                        notebook: item,
                      })
                    }
                  />
                  </div>
                  );
                })}
                  </div>
                )}
              </section>
            </>
          )}
        </main>

        {/* Sticky Bottom AI Quick Input Pill */}
        <div className="sticky bottom-0 z-20 px-4 sm:px-6 lg:px-8 pb-3.5 pt-2 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/85 to-transparent">
          <form
            onSubmit={handleAiBarSubmit}
            className="max-w-6xl mx-auto zorvia-glass h-12 sm:h-13 rounded-full p-1.5 ps-2 flex items-center gap-2"
          >
            <span className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-500/25 to-purple-700/25 border border-violet-400/40 flex items-center justify-center text-violet-600 dark:text-violet-300 shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>

            <input
              type="text"
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              placeholder={t.dashboard.aiBar.placeholder}
              className="flex-1 bg-transparent border-none outline-none text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] px-1"
            />

            <button
              type="button"
              onClick={() =>
                handleModulePreview(t.dashboard.aiBar.attachTitle)
              }
              title={t.dashboard.aiBar.attachTitle}
              aria-label={t.dashboard.aiBar.attachTitle}
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/10 cursor-pointer"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => handleModulePreview(t.dashboard.aiBar.voiceTitle)}
              title={t.dashboard.aiBar.voiceTitle}
              aria-label={t.dashboard.aiBar.voiceTitle}
              className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/10 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
            </button>

            <button
              type="submit"
              aria-label={t.dashboard.aiBar.sendTitle}
              className="zorvia-btn-primary w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            >
              <SendArrow className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      {/* Modals */}
      <CreateNotebookModal
        open={notebookModal.open}
        folders={folders}
        editingNotebook={notebookModal.editing}
        defaultFolderId={notebookModal.defaultFolderId}
        onClose={() =>
          setNotebookModal({
            open: false,
            editing: null,
            defaultFolderId: null,
          })
        }
        onSubmit={async (payload) => {
          if (notebookModal.editing) {
            await updateNotebook(notebookModal.editing.id, payload);
            await refreshUserProfile();
            showToast(t.workspace.toasts.notebookUpdated);
          } else {
            const { notebook } = await createNotebook(payload);
            await refreshUserProfile();
            showToast(t.workspace.toasts.notebookCreated);
            router.prefetch(`/notebook/${notebook.id}`); router.push(`/notebook/${notebook.id}`);
          }
        }}
      />

      <FolderModal
        open={folderModal.open}
        folders={folders}
        editingFolder={folderModal.editing}
        defaultParentId={folderModal.defaultParentId}
        onClose={() =>
          setFolderModal({ open: false, editing: null, defaultParentId: null })
        }
        onSubmit={async (payload) => {
          if (folderModal.editing) {
            await updateFolder(folderModal.editing.id, payload);
            showToast(t.workspace.toasts.folderUpdated);
          } else {
            const created = await createFolder(payload);
            if (payload.parentId) expandFolder(payload.parentId);
            setActiveFolderId(created.id);
            showToast(t.workspace.toasts.folderCreated);
          }
        }}
      />

      <MoveToModal
        open={moveModal.open}
        itemTitle={moveModal.notebook?.title ?? ""}
        folders={folders}
        currentFolderId={moveModal.notebook?.folderId ?? null}
        onClose={() => setMoveModal({ open: false, notebook: null })}
        onMove={async (targetFolderId) => {
          if (!moveModal.notebook) return;
          await moveNotebookToFolder(moveModal.notebook.id, targetFolderId);
          showToast(t.workspace.toasts.notebookMoved);
        }}
      />

      <ConfirmModal
        open={confirmState !== null}
        title={
          confirmState?.type === "empty-trash"
            ? t.workspace.trash.confirmEmptyTitle
            : confirmState?.type === "delete-folder"
              ? `${t.workspace.deleteFolder}: ${confirmState.folder.name}`
              : t.workspace.trash.confirmDeleteTitle
        }
        description={
          confirmState?.type === "empty-trash"
            ? t.workspace.trash.confirmEmptyDesc
            : confirmState?.type === "delete-folder"
              ? t.workspace.deleteFolderDesc
              : t.workspace.trash.confirmDeleteDesc
        }
        confirmLabel={
          confirmState?.type === "delete-folder"
            ? t.workspace.deleteFolderTrashAll
            : confirmState?.type === "empty-trash"
              ? t.workspace.actions.emptyTrash
              : t.workspace.actions.deleteForever
        }
        secondaryLabel={
          confirmState?.type === "delete-folder"
            ? t.workspace.deleteFolderMoveUp
            : undefined
        }
        onClose={() => setConfirmState(null)}
        onSecondary={
          confirmState?.type === "delete-folder"
            ? async () => {
                const target = confirmState.folder;
                setConfirmState(null);
                await deleteFolder(target.id, "move-to-parent");
                if (activeFolderId === target.id) {
                  setActiveFolderId(target.parentId);
                }
                showToast(t.workspace.toasts.folderDeleted);
              }
            : undefined
        }
        onConfirm={async () => {
          if (!confirmState) return;
          if (confirmState.type === "delete-notebook") {
            await deleteNotebookPermanently(confirmState.notebook.id);
            await refreshUserProfile();
            showToast(t.workspace.toasts.notebookDeleted);
          } else if (confirmState.type === "empty-trash") {
            await emptyTrash();
            await refreshUserProfile();
            showToast(t.workspace.toasts.trashEmptied);
          } else if (confirmState.type === "delete-folder") {
            await deleteFolder(confirmState.folder.id, "trash-contents");
            if (activeFolderId === confirmState.folder.id) {
              setActiveFolderId(confirmState.folder.parentId);
            }
            await refreshUserProfile();
            showToast(t.workspace.toasts.folderDeleted);
          }
          setConfirmState(null);
        }}
      />

      {/* Feedback Toast */}
      {statusToast && (
        <div
          role="status"
          className="fixed bottom-20 start-1/2 -translate-x-1/2 z-50 zorvia-glass px-4 py-2.5 rounded-full text-xs font-semibold text-[var(--text-primary)] border border-violet-400/50 shadow-xl whitespace-nowrap"
        >
          {statusToast}
        </div>
      )}

      <GoogleOAuthModal
        open={googleModalOpen}
        mode="link"
        initialError={googleModalError}
        onClose={() => setGoogleModalOpen(false)}
        onSuccess={async (account) => {
          setGoogleModalOpen(false);
          await linkGoogleDrive(account);
          showToast(t.dashboard.myNotes.emptyCtaLinked);
        }}
      />
    <ZorviaAiSuiteModal open={dashAiOpen} onClose={() => setDashAiOpen(false)} />
      <TestYourselfModal
        open={dashQuizOpen}
        onClose={() => setDashQuizOpen(false)}
        onOpenPlans={() => setPlansOpen(true)}
      />
      <BarcodeQrScannerModal open={dashQrOpen} onClose={() => setDashQrOpen(false)} />
      <PdfStudioModal open={dashPdfOpen} onClose={() => setDashPdfOpen(false)} />
      <PdfGeneratorModal
        open={dashPdfGenOpen}
        onClose={() => setDashPdfGenOpen(false)}
      />
      <UserFeedbackModal open={fbOpen} onClose={() => setFbOpen(false)} userEmail={(userProfile?.email ?? "")} />
      {isOwner && (
        <OwnerControlPanelModal
          open={ownerOpen}
          onClose={() => setOwnerOpen(false)}
          notebooksCount={notebooks.length}
          foldersCount={folders.length}
        />
      )}
      <SubscriptionPlansModal open={plansOpen} onClose={() => setPlansOpen(false)} userEmail={(userProfile?.email ?? "") || ""} />
    </div>
  );
}

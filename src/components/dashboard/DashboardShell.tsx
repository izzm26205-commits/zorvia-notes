"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Crown,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Headphones,
  Home,
  ImagePlus,
  Menu,
  Mic,
  Paperclip,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
  User,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { AppBrandLogo } from "@/components/shared/AppBrandLogo";
import { ThemeAndLangControls } from "@/components/shared/ThemeAndLangControls";
import { GoogleOAuthModal } from "@/components/shared/GoogleOAuthModal";
import { SettingsView } from "@/components/dashboard/SettingsView";
import { useTranslation } from "@/hooks/useTranslation";
import { getDashboardCounts } from "@/lib/db/zorviaDb";
import {
  useAppStore,
  type DashboardSection,
  type SortOrder,
} from "@/store/useAppStore";

export function DashboardShell() {
  const { t, isRTL } = useTranslation();

  const activeSection = useAppStore((s) => s.activeSection);
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const sortBy = useAppStore((s) => s.sortBy);
  const setSortBy = useAppStore((s) => s.setSortBy);
  const userProfile = useAppStore((s) => s.userProfile);
  const linkGoogleDrive = useAppStore((s) => s.linkGoogleDrive);
  const statusToast = useAppStore((s) => s.statusToast);
  const showToast = useAppStore((s) => s.showToast);

  const [counts, setCounts] = useState({
    allNotes: 0,
    favorites: 0,
    trash: 0,
    folders: 0,
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [aiInput, setAiInput] = useState("");

  useEffect(() => {
    getDashboardCounts()
      .then(setCounts)
      .catch(() => {});
  }, [activeSection]);

  useEffect(() => {
    if (!statusToast) return;
    const timer = setTimeout(() => showToast(null), 3400);
    return () => clearTimeout(timer);
  }, [statusToast, showToast]);

  const FolderChevron = isRTL ? ChevronLeft : ChevronRight;
  const SendArrow = isRTL ? ArrowLeft : ArrowRight;

  const primaryNav: Array<{
    id: DashboardSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    hasChevron?: boolean;
  }> = [
    { id: "home", label: t.dashboard.nav.home, icon: Home },
    {
      id: "all",
      label: t.dashboard.nav.allNotes,
      icon: FileText,
      badge: counts.allNotes,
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
    {
      id: "folders",
      label: t.dashboard.nav.folders,
      icon: Folder,
      hasChevron: true,
    },
  ];

  const secondaryNav: Array<{
    id: DashboardSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "ai", label: t.dashboard.nav.aiFeatures, icon: Sparkles },
    { id: "settings", label: t.dashboard.nav.settings, icon: Settings },
    { id: "support", label: t.dashboard.nav.support, icon: Headphones },
  ];

  const handleModulePreview = (label: string) => {
    showToast(`${label} — ${t.common.comingSoonModule}`);
  };

  const handleAiBarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiInput.trim()) return;
    showToast(
      `"${aiInput.trim()}" — ${t.common.comingSoonModule} (${
        userProfile?.ai_daily_credits ?? 2
      } AI credits)`
    );
    setAiInput("");
  };

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between p-4 select-none">
      <div>
        {/* Official App Icon at top of Sidebar matching reference */}
        <div className="flex items-center justify-between px-2 pt-1 pb-5">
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
        <nav className="space-y-1.5" aria-label="Primary navigation">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full h-11 px-3.5 rounded-2xl flex items-center justify-between text-sm font-medium transition-all cursor-pointer ${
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
                {item.hasChevron && (
                  <FolderChevron className="w-4 h-4 opacity-70" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="my-4 h-px bg-[var(--border-subtle)]" />

        {/* Secondary Nav */}
        <nav className="space-y-1.5" aria-label="Secondary navigation">
          {secondaryNav.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full h-10 px-3.5 rounded-2xl flex items-center gap-3 text-sm font-medium transition-all cursor-pointer ${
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

      {/* Bottom Profile + Plan + Storage/Credits Card matching reference */}
      <div className="space-y-2.5 pt-4 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setActiveSection("settings")}
          className="w-full flex items-center gap-2.5 p-2 rounded-2xl hover:bg-violet-500/10 transition-colors text-start cursor-pointer"
        >
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-500/35 to-indigo-600/35 border border-violet-400/40 flex items-center justify-center text-[var(--text-primary)] shrink-0">
            <User className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[var(--text-primary)] truncate">
              {userProfile?.displayName ?? "Guest Explorer"}
            </div>
            <div className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 font-semibold">
              <Crown className="w-3 h-3" />
              <span>
                {userProfile?.plan_type ?? "FREE"} ·{" "}
                {t.dashboard.userCard.planLabel}
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection("settings")}
          className="zorvia-btn-primary w-full h-10 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{t.dashboard.userCard.upgradePlan}</span>
        </button>

        <div className="rounded-2xl p-3 bg-[var(--bg-input)] border border-[var(--border-glass)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-violet-500/15 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--text-muted)] truncate">
                {t.dashboard.userCard.storageTitle}
              </div>
              <div className="text-xs font-bold text-[var(--text-primary)]">
                0 MB / {userProfile?.storage_limit_gb ?? 10} GB ·{" "}
                {userProfile?.ai_daily_credits ?? 2} AI
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              userProfile?.googleDriveLinked
                ? setActiveSection("settings")
                : setGoogleModalOpen(true)
            }
            aria-label="Link Google Drive"
            title={t.dashboard.driveBanner.linkNow}
            className="w-7 h-7 rounded-full bg-violet-500/15 hover:bg-violet-500/30 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="zorvia-aura-bg min-h-screen w-full flex relative z-10">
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
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Bar matching reference */}
        <header className="sticky top-0 z-30 px-4 sm:px-6 lg:px-8 py-3.5 backdrop-blur-xl bg-[var(--bg-canvas)]/70 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden zorvia-glass w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-primary)] shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.dashboard.searchPlaceholder}
                className="zorvia-input w-full h-10 rounded-full ps-10 pe-4 text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {!userProfile?.googleDriveLinked && (
              <button
                type="button"
                onClick={() => setGoogleModalOpen(true)}
                className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-violet-500/12 dark:bg-violet-500/15 border border-violet-500/35 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/25 cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>{t.dashboard.driveBanner.linkNow}</span>
              </button>
            )}

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="zorvia-glass w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-primary)] relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 end-2" />
              </button>

              {notifOpen && (
                <div className="zorvia-glass absolute end-0 mt-2 w-72 rounded-2xl p-4 z-40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {t.dashboard.notifications.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-2">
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

            <ThemeAndLangControls compact />
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-4 sm:py-5 space-y-5 max-w-6xl w-full mx-auto">
          {activeSection === "settings" ? (
            <SettingsView onOpenGoogleLink={() => setGoogleModalOpen(true)} />
          ) : (
            <>
              {/* Hero Welcome Banner matching the reference */}
              <section
                className="zorvia-glass rounded-[28px] p-5 sm:p-6 relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-5"
                style={{ background: "var(--hero-gradient)" }}
              >
                <div className="space-y-2.5 max-w-lg relative z-10">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
                    {userProfile?.authMode === "guest"
                      ? t.dashboard.hero.guestGreeting
                      : t.dashboard.hero.greeting}{" "}
                    <span aria-hidden="true">👋</span>
                  </h1>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {t.dashboard.hero.subtitle}
                  </p>
                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        handleModulePreview(t.dashboard.hero.newNoteBtn)
                      }
                      className="zorvia-btn-primary h-10 px-5 rounded-full text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{t.dashboard.hero.newNoteBtn}</span>
                    </button>

                    {!userProfile?.googleDriveLinked && (
                      <button
                        type="button"
                        onClick={() => setGoogleModalOpen(true)}
                        className="h-10 px-4 rounded-full zorvia-glass text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 hover:border-violet-400/60 cursor-pointer"
                      >
                        <Cloud className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                        <span>{t.dashboard.driveBanner.guestPrompt}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Stylized 3D Floating Note & Pen Illustration */}
                <div className="hidden sm:flex items-center justify-center relative shrink-0 pe-2">
                  <div className="w-32 h-24 rounded-2xl bg-gradient-to-br from-violet-500/30 to-indigo-600/30 border border-violet-300/35 shadow-[0_0_36px_rgba(139,92,246,0.45)] flex items-center justify-center rotate-[-6deg] animate-float-slow">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/icons/zorvia-icon.png"
                      alt=""
                      className="w-16 h-16 rounded-2xl object-cover shadow-xl"
                    />
                  </div>
                </div>
              </section>

              {/* Quick Actions Section matching the 4 color-coded cards */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                    <span>{t.dashboard.quickActions.title}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      handleModulePreview(t.dashboard.quickActions.seeAll)
                    }
                    className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:text-violet-500 dark:hover:text-violet-300 flex items-center gap-1 cursor-pointer"
                  >
                    <span>{t.dashboard.quickActions.seeAll}</span>
                    <SendArrow className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                  {[
                    {
                      label: t.dashboard.quickActions.newNote,
                      icon: FilePlus2,
                      tint: "from-violet-500/20 dark:from-violet-600/35 via-purple-500/5 dark:via-purple-900/20 to-transparent border-violet-500/35 dark:border-violet-400/45 text-violet-700 dark:text-violet-300",
                    },
                    {
                      label: t.dashboard.quickActions.newFolder,
                      icon: FolderPlus,
                      tint: "from-sky-500/20 dark:from-sky-600/30 via-blue-500/5 dark:via-blue-950/20 to-transparent border-sky-500/35 dark:border-sky-400/40 text-sky-700 dark:text-sky-300",
                    },
                    {
                      label: t.dashboard.quickActions.addImage,
                      icon: ImagePlus,
                      tint: "from-emerald-500/20 dark:from-emerald-600/30 via-teal-500/5 dark:via-teal-950/20 to-transparent border-emerald-500/35 dark:border-emerald-400/40 text-emerald-700 dark:text-emerald-300",
                    },
                    {
                      label: t.dashboard.quickActions.aiAssistant,
                      icon: Sparkles,
                      tint: "from-amber-500/20 dark:from-amber-600/30 via-orange-500/5 dark:via-orange-950/20 to-transparent border-amber-500/35 dark:border-amber-400/40 text-amber-700 dark:text-amber-300",
                    },
                  ].map((action) => {
                    const Icon = action.icon;
                    return (
                      <button
                        key={action.label}
                        type="button"
                        onClick={() => handleModulePreview(action.label)}
                        className={`zorvia-glass rounded-2xl p-3.5 sm:p-4 bg-gradient-to-b ${action.tint} hover:-translate-y-0.5 transition-all flex flex-col items-center justify-center gap-2 text-center cursor-pointer`}
                      >
                        <div className="w-9 h-9 rounded-xl bg-violet-500/10 dark:bg-white/10 flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                          {action.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* My Notes — Empty Dashboard Shell Ready for Notebooks/Canvas */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <FileText className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    <span>{t.dashboard.myNotes.title}</span>
                  </h2>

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

                {/* Empty Dashboard Shell Card */}
                <div className="zorvia-glass rounded-[28px] p-5 sm:p-7 text-center flex flex-col items-center justify-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center shadow-[0_0_24px_rgba(124,58,237,0.22)]">
                    <Sparkles className="w-6 h-6 text-violet-600 dark:text-violet-400" />
                  </div>
                  <div className="space-y-1 max-w-md">
                    <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                      {t.dashboard.myNotes.emptyTitle}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {t.dashboard.myNotes.emptySubtitle}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        userProfile?.googleDriveLinked
                          ? setActiveSection("settings")
                          : setGoogleModalOpen(true)
                      }
                      className="zorvia-btn-primary h-10 px-5 rounded-full text-xs font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Cloud className="w-4 h-4" />
                      <span>
                        {userProfile?.googleDriveLinked
                          ? t.dashboard.myNotes.emptyCtaLinked
                          : t.dashboard.myNotes.emptyCtaPrimary}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveSection("settings")}
                      className="zorvia-glass h-10 px-5 rounded-full text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/50 cursor-pointer"
                    >
                      {t.dashboard.myNotes.emptyCtaSecondary}
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
        </main>

        {/* Sticky Bottom AI Quick Input Pill matching the reference */}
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

      {/* Feedback Toast */}
      {statusToast && (
        <div
          role="status"
          className="fixed bottom-20 start-1/2 -translate-x-1/2 z-50 zorvia-glass px-4 py-2.5 rounded-full text-xs font-semibold text-[var(--text-primary)] border border-violet-400/50 shadow-xl"
        >
          {statusToast}
        </div>
      )}

      <GoogleOAuthModal
        open={googleModalOpen}
        onClose={() => setGoogleModalOpen(false)}
        onSuccess={async (account) => {
          setGoogleModalOpen(false);
          await linkGoogleDrive(account);
          showToast(t.dashboard.myNotes.emptyCtaLinked);
        }}
      />
    </div>
  );
}

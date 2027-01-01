"use client";

import React from "react";
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Crown,
  Download,
  HardDrive,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { ThemeAndLangControls } from "@/components/shared/ThemeAndLangControls";
import { useTranslation } from "@/hooks/useTranslation";
import { formatStorageBytes } from "@/lib/db/workspaceService";
import { useAppStore } from "@/store/useAppStore";

interface SettingsViewProps {
  onOpenGoogleLink: () => void;
}

export function SettingsView({ onOpenGoogleLink }: SettingsViewProps) {
  const { t, locale } = useTranslation();
  const userProfile = useAppStore((s) => s.userProfile);
  const simulatePlan = useAppStore((s) => s.simulatePlan);
  const showToast = useAppStore((s) => s.showToast);
  const unlinkGoogleDrive = useAppStore((s) => s.unlinkGoogleDrive);
  const replayOnboarding = useAppStore((s) => s.replayOnboarding);
  const signOut = useAppStore((s) => s.signOut);
  const deferredInstallPrompt = useAppStore((s) => s.deferredInstallPrompt);
  const isPwaInstalled = useAppStore((s) => s.isPwaInstalled);
  const [avatarBroken, setAvatarBroken] = React.useState(false);

  React.useEffect(() => {
    setAvatarBroken(false);
  }, [userProfile?.avatarUrl]);

  const handleInstallPwa = async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
  };

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)]">
          {t.dashboard.settings.title}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          {t.dashboard.settings.subtitle}
        </p>
      </div>

      {/* Account & Google Drive Sync Card */}
      <section className="zorvia-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-700 flex items-center justify-center text-white shadow-lg overflow-hidden shrink-0">
              {userProfile?.avatarUrl && !avatarBroken ? (
                <img
                  src={userProfile.avatarUrl}
                  alt={userProfile.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarBroken(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Cloud className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {t.dashboard.settings.accountSection}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {userProfile?.displayName ?? "Guest Explorer"} ·{" "}
                {userProfile?.email ?? t.common.guestBadge}
                {userProfile?.emailVerified ? (
                  <span className="ms-1.5 inline-flex items-center gap-0.5 text-emerald-500 font-semibold">
                    ✓ {locale === "ar" ? "موثّق" : "Verified"}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border ${
              userProfile?.googleDriveLinked
                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-400"
                : "bg-amber-500/15 border-amber-500/35 text-amber-700 dark:text-amber-300"
            }`}
          >
            {userProfile?.googleDriveLinked
              ? t.common.googleBadge
              : t.common.guestBadge}
          </span>
        </div>

        <div className="rounded-2xl p-4 bg-[var(--bg-input)] border border-[var(--border-glass)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {userProfile?.googleDriveLinked ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <CloudOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {userProfile?.googleDriveLinked ? (
                <>
                  <p className="font-semibold text-[var(--text-primary)]">
                    {userProfile.googleDriveEmail}
                  </p>
                  <p>{t.dashboard.settings.linkedNotice}</p>
                </>
              ) : (
                <p>{t.dashboard.settings.guestNotice}</p>
              )}
            </div>
          </div>

          {userProfile?.googleDriveLinked ? (
            <button
              type="button"
              onClick={() => unlinkGoogleDrive()}
              className="px-4 h-10 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-500/20 shrink-0 cursor-pointer"
            >
              {t.dashboard.settings.unlinkGoogleBtn}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenGoogleLink}
              className="zorvia-btn-primary px-4 h-10 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
            >
              {t.dashboard.settings.linkGoogleBtn}
            </button>
          )}
        </div>
      </section>

      {/* Active Plan & Entitlements */}
      <section className="zorvia-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Crown className="w-5 h-5 text-violet-600 dark:text-violet-400" />
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {t.dashboard.settings.entitlementsSection}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl p-4 bg-[var(--bg-input)] border border-[var(--border-glass)]">
            <div className="text-xs text-[var(--text-muted)]">
              {t.dashboard.settings.planType}
            </div>
            <div className="mt-1 text-lg font-extrabold text-violet-600 dark:text-violet-400">
              {userProfile?.plan_type ?? "FREE"}
            </div>
          </div>

          <div className="rounded-2xl p-4 bg-[var(--bg-input)] border border-[var(--border-glass)]">
            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>{t.dashboard.settings.storageLimit}</span>
            </div>
            <div className="mt-1 text-lg font-extrabold text-[var(--text-primary)]">
              {userProfile?.storage_limit_gb ?? 10} GB
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {formatStorageBytes(userProfile?.storage_used_bytes ?? 0, locale)}{" "}
              {t.workspace.storage.usedLabel}
            </div>
          </div>

          <div className="rounded-2xl p-4 bg-[var(--bg-input)] border border-[var(--border-glass)]">
            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{t.dashboard.settings.aiCredits}</span>
            </div>
            <div className="mt-1 text-lg font-extrabold text-[var(--text-primary)]">
              {userProfile?.plan_type === "VIP_UNLIMITED"
                ? "∞"
                : `${userProfile?.ai_daily_credits ?? 2} / ${userProfile?.ai_credits_max ?? 2}`}
            </div>
          </div>
        </div>

        {/*  (FREE / VIP / VIP_UNLIMITED) */}
        <div className="rounded-2xl p-4 bg-[var(--bg-input)] border border-violet-500/25 space-y-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[var(--text-primary)]">
                {t.dashboard.settings.simulatorTitle}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-violet-500/15 text-violet-600 dark:text-violet-300 border border-violet-500/30">
                QA
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {t.dashboard.settings.simulatorDesc}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                { id: "FREE", label: t.dashboard.settings.simulatorFree },
                { id: "VIP", label: t.dashboard.settings.simulatorVip },
                {
                  id: "VIP_UNLIMITED",
                  label: t.dashboard.settings.simulatorVipUnlimited,
                },
              ] as const
            ).map((opt) => {
              const active =
                (userProfile?.plan_type ?? "FREE") === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`settings-plan-${opt.id}`}
                  onClick={async () => {
                    await simulatePlan(opt.id);
                    showToast(`${t.dashboard.settings.simulatorUpdated} ${opt.id}`);
                  }}
                  className={`h-10 px-3 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                    active
                      ? opt.id === "FREE"
                        ? "bg-slate-600 text-white border-slate-500 shadow"
                        : "bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 border-amber-400 shadow"
                      : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-violet-400/50"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Appearance, Language & Onboarding Tour */}
      <section className="zorvia-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[var(--text-primary)]">
          {t.dashboard.settings.preferencesSection}
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl p-4 bg-[var(--bg-input)] border border-[var(--border-glass)]">
          <div className="text-xs sm:text-sm font-medium text-[var(--text-secondary)]">
            {t.dashboard.settings.themeLabel} &amp;{" "}
            {t.dashboard.settings.languageLabel}
          </div>
          <ThemeAndLangControls />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={replayOnboarding}
            className="h-10 px-4 rounded-xl border border-[var(--border-glass)] bg-[var(--bg-input)] text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/50 flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            <span>{t.dashboard.settings.replayOnboarding}</span>
          </button>

          <button
            type="button"
            onClick={signOut}
            className="h-10 px-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.dashboard.settings.signOutBtn}</span>
          </button>
        </div>
      </section>

      {/* PWA & Capacitor Android Readiness */}
      <section className="zorvia-glass rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-400 shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {t.dashboard.settings.pwaSection}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {isPwaInstalled
                ? t.dashboard.settings.pwaInstalledDesc
                : t.dashboard.settings.pwaInstallDesc}
            </p>
          </div>
        </div>

        {isPwaInstalled ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {t.common.installed}
          </span>
        ) : deferredInstallPrompt ? (
          <button
            type="button"
            onClick={handleInstallPwa}
            className="zorvia-btn-primary h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.common.installApp}</span>
          </button>
        ) : null}
      </section>
    {(userProfile?.email || "").trim().toLowerCase() === "izzm26205@gmail.com" && (<div className="p-3 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-extrabold text-center">👑 حساب المالك الموثّق (VIP UNLIMITED مفعّل مدى الحياة)</div>)}
    </div>
  );
}

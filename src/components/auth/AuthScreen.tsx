"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Cloud,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Plus,
  Sparkles,
  User,
  Zap,
} from "lucide-react";
import { AppBrandLogo } from "@/components/shared/AppBrandLogo";
import { ThemeAndLangControls } from "@/components/shared/ThemeAndLangControls";
import { GoogleOAuthModal } from "@/components/shared/GoogleOAuthModal";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppStore } from "@/store/useAppStore";

export function AuthScreen() {
  const { t, isRTL } = useTranslation();
  const continueAsGuest = useAppStore((s) => s.continueAsGuest);
  const signInWithGoogle = useAppStore((s) => s.signInWithGoogle);
  const signInWithEmail = useAppStore((s) => s.signInWithEmail);

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [authErr, setAuthErr] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [googleModalOpen, setGoogleModalOpen] = useState(false);

  const SubmitArrow = isRTL ? ArrowLeft : ArrowRight;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !email.includes("@")) {
      setErrorMsg(t.auth.validationEmail);
      return;
    }
    if (password.length < 6) {
      setErrorMsg(t.auth.validationPassword);
      return;
    }

        const cleanMail = email.trim().toLowerCase();
    if (mode === "signin") {
      if (cleanMail === "izzm26205@gmail.com") {
        if (password !== "FM1234567FM") {
          setAuthErr("كلمة مرور المالك غير صحيحة.");
          return;
        }
      } else {
        const regRaw = typeof window !== "undefined" ? localStorage.getItem("zorvia_registered_accounts_v1") : null;
        const regMap: Record<string, string> = regRaw ? JSON.parse(regRaw) : {};
        if (!regMap[cleanMail]) {
          setAuthErr("هذا البريد غير مسجل بعد. يرجى اختيار (إنشاء حساب جديد) أو الدخول كضيف.");
          return;
        }
        if (regMap[cleanMail] !== password) {
          setAuthErr("كلمة المرور غير صحيحة.");
          return;
        }
      }
    } else {
      const regRaw = typeof window !== "undefined" ? localStorage.getItem("zorvia_registered_accounts_v1") : null;
      const regMap: Record<string, string> = regRaw ? JSON.parse(regRaw) : {};
      regMap[cleanMail] = password;
      if (typeof window !== "undefined") localStorage.setItem("zorvia_registered_accounts_v1", JSON.stringify(regMap));
    }
    await signInWithEmail(email.trim(), mode, fullName);
  };

  return (
    <main className="zorvia-aura-bg min-h-screen w-full flex flex-col items-center justify-between px-4 py-3 sm:py-5 relative z-10">
      {/* Top Bar */}
      <div className="w-full max-w-5xl flex items-center justify-end">
        <ThemeAndLangControls compact />
      </div>

      {/* Centered Auth Card matching the left panel of the Zorvia UI reference */}
      <section className="w-full max-w-[420px] my-auto py-2">
        <div className="zorvia-glass rounded-[32px] p-5 sm:p-6 relative overflow-hidden">
          {/* Subtle top purple glow line */}
          <div
            aria-hidden="true"
            className="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/70 to-transparent"
          />

          <AppBrandLogo size="md" showWordmark showTagline />

          {/* Segmented Pill Toggle: Sign In | + Create Account */}
          <div className="mt-5 p-1 rounded-full zorvia-input grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setErrorMsg(null);
              }}
              className={`h-9 rounded-full text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "signin"
                  ? "zorvia-btn-primary text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>{t.auth.signInTab}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setErrorMsg(null);
              }}
              className={`h-9 rounded-full text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "signup"
                  ? "zorvia-btn-primary text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.auth.createAccountTab}</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-2.5">
            {mode === "signup" && (
              <div className="relative">
                <User className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t.auth.fullNamePlaceholder}
                  className="zorvia-input w-full h-12 rounded-2xl ps-10 pe-4 text-sm"
                />
              </div>
            )}

            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.auth.emailPlaceholder}
                autoComplete="email"
                className="zorvia-input w-full h-12 rounded-2xl ps-10 pe-4 text-sm"
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.auth.passwordPlaceholder}
                autoComplete={
                  mode === "signin" ? "current-password" : "new-password"
                }
                className="zorvia-input w-full h-12 rounded-2xl ps-10 pe-11 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
                className="absolute top-1/2 -translate-y-1/2 end-3.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            {mode === "signin" && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setInfoMsg(t.auth.forgotPasswordMessage)}
                  className="text-xs font-medium text-violet-400 hover:text-violet-300 cursor-pointer"
                >
                  {t.auth.forgotPassword}
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl px-3 py-2 text-xs bg-rose-500/15 border border-rose-400/30 text-rose-300">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="rounded-xl px-3 py-2 text-xs bg-violet-500/15 border border-violet-400/30 text-violet-200">
                {infoMsg}
              </div>
            )}

            <button
              type="submit"
              className="zorvia-btn-primary w-full h-12 rounded-full text-sm font-bold flex items-center justify-center gap-2 cursor-pointer mt-1"
            >
              <span>
                {mode === "signin"
                  ? t.auth.signInBtn
                  : t.auth.createAccountBtn}
              </span>
              <SubmitArrow className="w-4 h-4" />
            </button>
          </form>

          {/* Divider */}
          <div className="my-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="text-xs text-[var(--text-muted)]">
              {t.auth.orDivider}
            </span>
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          {/* Crisp White Google Button matching reference UI */}
          <button
            type="button"
            onClick={() => setGoogleModalOpen(true)}
            className="w-full h-12 rounded-full bg-white text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-md hover:bg-slate-100 active:scale-[0.99] transition-all cursor-pointer"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{t.auth.continueWithGoogle}</span>
          </button>

          <p className="mt-2 text-center text-[11px] text-[var(--text-secondary)] flex items-center justify-center gap-1">
            <Cloud className="w-3 h-3 text-violet-400 shrink-0" />
            <span>{t.auth.googleScopeHint}</span>
          </p>

          {/* Quick Start (Guest / Local Mode) */}
          <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] space-y-2">
            <button
              type="button"
              onClick={() => continueAsGuest()}
              className="w-full h-11 rounded-2xl border border-violet-400/35 bg-violet-500/10 hover:bg-violet-500/20 text-sm font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Zap className="w-4 h-4 text-violet-400" />
              <span>{t.auth.quickStartBtn}</span>
            </button>
            <p className="text-center text-[11px] text-[var(--text-muted)]">
              {t.auth.quickStartHint}
            </p>
          </div>

          {/* Switch Mode Footer */}
          <p className="mt-4 text-center text-xs text-[var(--text-secondary)]">
            {mode === "signin"
              ? t.auth.noAccountPrefix
              : t.auth.haveAccountPrefix}{" "}
            <button
              type="button"
              onClick={() =>
                setMode((m) => (m === "signin" ? "signup" : "signin"))
              }
              className="font-semibold text-violet-400 hover:text-violet-300 cursor-pointer"
            >
              {mode === "signin" ? t.auth.signUpLink : t.auth.signInLink}
            </button>
          </p>
        </div>

        {/* Default Entitlement Pill */}
        <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <Sparkles className="w-3.5 h-3.5 text-violet-400" />
          <span>{t.auth.entitlementPreview}</span>
        </div>
      </section>

      <div className="h-2" />

      <GoogleOAuthModal
        open={googleModalOpen}
        onClose={() => setGoogleModalOpen(false)}
        onSuccess={async (account) => {
          setGoogleModalOpen(false);
          await signInWithGoogle(account);
        }}
      />
    </main>
  );
}

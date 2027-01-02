"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { GOOGLE_DRIVE_FILE_SCOPE } from "@/lib/db/zorviaDb";
import {
  getGoogleClientId,
  getNativeGoogleAuthPlugin,
  saveGoogleClientId,
  startGoogleOAuth,
  type GoogleAuthAccount,
} from "@/lib/auth/authService";

interface GoogleOAuthModalProps {
  open: boolean;
  mode?: "signin" | "link";
  initialError?: string | null;
  onClose: () => void;
  onSuccess: (account: GoogleAuthAccount) => void | Promise<void>;
}

/**
 * Real Google OAuth configuration & launch dialog.
 * Never simulates login or pre-fills fake accounts — only configures/triggers real Google OAuth 2.0 / GIS.
 */
export function GoogleOAuthModal({
  open,
  mode = "signin",
  initialError = null,
  onClose,
  onSuccess,
}: GoogleOAuthModalProps) {
  const { locale } = useTranslation();
  const isAr = locale === "ar";

  const [clientIdInput, setClientIdInput] = useState("");
  const [hasClientId, setHasClientId] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin.replace(/\/+$/, "")
      : "https://zorvia-notes.vercel.app";

  useEffect(() => {
    if (!open) return;
    const existing = getGoogleClientId();
    setHasClientId(Boolean(existing));
    setClientIdInput(existing ?? "");
    setError(initialError);
    setLoading(false);
    if (!getNativeGoogleAuthPlugin()) {
      void import("@/lib/auth/authService").then((m) => m.loadGoogleGsiScript().catch(() => {}));
    }
  }, [open, initialError]);

  if (!open) return null;

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(origin);
      setCopiedOrigin(true);
      setTimeout(() => setCopiedOrigin(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSaveAndLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!getNativeGoogleAuthPlugin()) {
      if (!hasClientId || clientIdInput.trim() !== getGoogleClientId()) {
        const saved = saveGoogleClientId(clientIdInput);
        if (!saved) {
          setError(
            isAr
              ? "يرجى إدخال Google OAuth Client ID صحيح ينتهي بـ .apps.googleusercontent.com"
              : "Please enter a valid Google OAuth Client ID ending with .apps.googleusercontent.com"
          );
          return;
        }
        setHasClientId(true);
      }
    }

    setLoading(true);
    const result = await startGoogleOAuth(mode);
    setLoading(false);

    if (result.ok) {
      await onSuccess(result.account);
      return;
    }

    if (result.reason === "REDIRECT_STARTED") {
      onClose();
      return;
    }

    if (result.reason === "CANCELLED") {
      setError(
        isAr
          ? "تم إلغاء اختيار حساب Google. يمكنك المحاولة مرة أخرى."
          : "Google account selection was cancelled. You can try again."
      );
      return;
    }

    if (result.reason === "SCRIPT_FAILED") {
      setError(
        isAr
          ? "تعذر تحميل خدمة Google Identity. تحقق من اتصال الإنترنت وأعد المحاولة."
          : "Failed to load Google Identity Services. Check your connection and try again."
      );
      return;
    }

    setError(
      result.message ||
        (isAr
          ? "تعذر إتمام تسجيل الدخول بحساب Google. تأكد من إضافة هذا النطاق في Google Cloud Console."
          : "Could not complete Google Sign-In. Make sure this origin is authorized in Google Cloud Console.")
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-oauth-config-title"
    >
      <div className="zorvia-glass w-full max-w-md rounded-3xl p-6 relative animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label={isAr ? "إغلاق" : "Close"}
          className="absolute top-4 end-4 w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center shadow-md shrink-0">
            <svg className="w-6 h-6" viewBox="0 0 24 24" aria-hidden="true">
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
          </div>
          <div>
            <h3
              id="google-oauth-config-title"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              {isAr
                ? "إعداد تسجيل الدخول الحقيقي بـ Google"
                : "Configure Real Google OAuth"}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {isAr
                ? "مطلوب Google OAuth Client ID لعرض حسابات جهازك الحقيقية"
                : "A real Google OAuth Client ID is required to open your device's Google account picker."}
            </p>
          </div>
        </div>

        {/* Scope info */}
        <div className="mb-4 rounded-2xl p-3 bg-emerald-500/10 border border-emerald-400/25 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5" />
              <span>
                {isAr ? "صلاحيات Google Drive الحقيقية" : "Official Google Drive Scope"}
              </span>
            </div>
            <code className="text-[11px] text-[var(--text-secondary)] break-all block mt-0.5">
              {GOOGLE_DRIVE_FILE_SCOPE}
            </code>
          </div>
        </div>

        {/* Quick setup instructions */}
        <div className="mb-4 rounded-2xl p-3 bg-[var(--bg-input)] border border-[var(--border-glass)] space-y-2 text-[11px] text-[var(--text-secondary)] leading-relaxed">
          <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-violet-400" />
            <span>
              {isAr
                ? "خطوات التفعيل (مرة واحدة مجاناً):"
                : "One-time free setup:"}
            </span>
          </div>
          <ol className="list-decimal list-inside space-y-1">
            <li>
              {isAr
                ? "افتح Google Cloud Console وأنشئ OAuth 2.0 Client ID من نوع Web application."
                : "Open Google Cloud Console and create a Web application OAuth 2.0 Client ID."}
            </li>
            <li>
              {isAr
                ? "أضف النطاق التالي كما هو تماماً (بدون شرطة / في النهاية) في Authorized JavaScript origins و Authorized redirect URIs:"
                : "Add this exact origin (no trailing slash) under Authorized JavaScript origins and Authorized redirect URIs:"}
            </li>
            <li>
              {isAr
                ? "أضف المتغير NEXT_PUBLIC_GOOGLE_CLIENT_ID في Vercel أو الصقه هنا للتفعيل الفوري."
                : "Set NEXT_PUBLIC_GOOGLE_CLIENT_ID in Vercel or paste it below to activate immediately."}
            </li>
          </ol>
          <div className="flex items-center gap-2 pt-1">
            <code
              dir="ltr"
              className="flex-1 truncate px-2.5 py-1.5 rounded-lg bg-black/25 text-[11px] text-violet-300 border border-violet-500/20"
            >
              {origin}
            </code>
            <button
              type="button"
              onClick={handleCopyOrigin}
              className="h-8 px-2.5 rounded-lg border border-violet-400/35 bg-violet-500/15 text-violet-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copiedOrigin ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedOrigin ? (isAr ? "تم النسخ" : "Copied") : (isAr ? "نسخ" : "Copy")}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveAndLaunch} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Google OAuth Client ID
            </label>
            <input
              type="text"
              dir="ltr"
              value={clientIdInput}
              onChange={(e) => setClientIdInput(e.target.value)}
              placeholder="1234567890-abc.apps.googleusercontent.com"
              className="zorvia-input w-full h-11 px-3.5 rounded-xl text-xs font-mono"
              required
            />
          </div>

          {error && (
            <div className="rounded-xl px-3 py-2 text-xs bg-rose-500/15 border border-rose-400/30 text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-1 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-[var(--border-glass)] text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="zorvia-btn-primary flex-1 h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {isAr ? "حفظ والمتابعة بـ Google" : "Save & Continue with Google"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

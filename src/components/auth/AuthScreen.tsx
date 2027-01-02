"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  User,
  Zap,
} from "lucide-react";
import { AppBrandLogo } from "@/components/shared/AppBrandLogo";
import { ThemeAndLangControls } from "@/components/shared/ThemeAndLangControls";
import { GoogleOAuthModal } from "@/components/shared/GoogleOAuthModal";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppStore } from "@/store/useAppStore";
import {
  clearPendingOtp,
  getEmailJsConfig,
  getNativeGoogleAuthPlugin,
  loadGoogleGsiScript,
  OTP_LENGTH,
  resendEmailSignupOtp,
  saveEmailJsConfig,
  startEmailSignupOtp,
  startGoogleOAuth,
  verifyEmailSignIn,
  verifyEmailSignupOtp,
  type GoogleAuthAccount,
} from "@/lib/auth/authService";

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function AuthScreen() {
  const { t, isRTL, locale } = useTranslation();
  const isAr = locale === "ar";
  const continueAsGuest = useAppStore((s) => s.continueAsGuest);
  const signInWithGoogle = useAppStore((s) => s.signInWithGoogle);
  const signInWithEmail = useAppStore((s) => s.signInWithEmail);

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [step, setStep] = useState<"form" | "otp">("form");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otpDigits, setOtpDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill("")
  );
  const [otpExpiresAt, setOtpExpiresAt] = useState<number>(0);
  const [otpResendAt, setOtpResendAt] = useState<number>(0);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [googleConfigModalOpen, setGoogleConfigModalOpen] = useState(false);
  const [googleModalError, setGoogleModalError] = useState<string | null>(null);

  // EmailJS runtime configuration UI (only shown if EmailJS env vars/config are missing)
  const [showEmailJsSetup, setShowEmailJsSetup] = useState(false);
  const [ejsServiceId, setEjsServiceId] = useState("");
  const [ejsTemplateId, setEjsTemplateId] = useState("");
  const [ejsPublicKey, setEjsPublicKey] = useState("");

  const SubmitArrow = isRTL ? ArrowLeft : ArrowRight;

  const completeGoogleAuth = useCallback(
    async (account: GoogleAuthAccount) => {
      await signInWithGoogle(account);
    },
    [signInWithGoogle]
  );

  // Preload Google Identity Services on web browsers (skipped when Capacitor NativeGoogleAuth is available)
  useEffect(() => {
    if (!getNativeGoogleAuthPlugin()) {
      void loadGoogleGsiScript().catch(() => {});
    }
  }, []);

  // Live countdown ticker while in OTP step
  useEffect(() => {
    if (step !== "otp") return;
    setNowTs(Date.now());
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [step]);

  // Pre-fill existing EmailJS runtime config if user opens setup box
  useEffect(() => {
    if (!showEmailJsSetup) return;
    const existing = getEmailJsConfig();
    if (existing) {
      setEjsServiceId(existing.serviceId);
      setEjsTemplateId(existing.templateId);
      setEjsPublicKey(existing.publicKey);
    }
  }, [showEmailJsSetup]);

  const switchMode = (nextMode: "signin" | "signup") => {
    setMode(nextMode);
    setStep("form");
    setOtpDigits(Array(OTP_LENGTH).fill(""));
    clearPendingOtp();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowEmailJsSetup(false);
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleModalError(null);
    setGoogleLoading(true);

    const result = await startGoogleOAuth("signin");
    setGoogleLoading(false);

    if (result.ok) {
      await completeGoogleAuth(result.account);
      return;
    }

    if (result.reason === "NOT_CONFIGURED") {
      setGoogleConfigModalOpen(true);
      return;
    }

    if (result.reason === "REDIRECT_STARTED") {
      setInfoMsg(
        isAr
          ? "جارٍ فتح متصفح النظام لاختيار حساب Google الحقيقي على جهازك..."
          : "Opening your system browser to select your real Google account..."
      );
      return;
    }

    if (result.reason === "CANCELLED") {
      setErrorMsg(
        isAr
          ? "تم إلغاء تسجيل الدخول بحساب Google."
          : "Google Sign-In was cancelled."
      );
      return;
    }

    if (result.reason === "SCRIPT_FAILED") {
      setErrorMsg(
        isAr
          ? "تعذر تحميل خدمة Google Identity. تحقق من اتصالك بالإنترنت."
          : "Could not load Google Identity Services. Please check your internet connection."
      );
      return;
    }

    setErrorMsg(
      result.message ||
        (isAr
          ? "فشل تسجيل الدخول بحساب Google. تأكد من إعدادات OAuth."
          : "Google Sign-In failed. Please check your OAuth configuration.")
    );
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanMail = email.trim().toLowerCase();
    if (!cleanMail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanMail)) {
      setErrorMsg(t.auth.validationEmail);
      return;
    }
    if (password.length < 6) {
      setErrorMsg(t.auth.validationPassword);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signin") {
        const res = await verifyEmailSignIn(cleanMail, password);
        if (!res.ok) {
          if (res.code === "NOT_FOUND") {
            setErrorMsg(
              isAr
                ? "هذا البريد غير مسجل بعد. اختر (إنشاء حساب) لتسجيله بعد تأكيد كود التحقق، أو استخدم Google."
                : "This email is not registered yet. Choose Create Account to verify and register, or use Google."
            );
          } else {
            setErrorMsg(
              isAr
                ? "كلمة المرور غير صحيحة."
                : "Incorrect password. Please try again."
            );
          }
          return;
        }
        await signInWithEmail(res.email, "signin", res.displayName, res.emailVerified);
        return;
      }

      // Sign-up mode: MUST send real 6-digit OTP to user's email BEFORE creating account
      const otpResult = await startEmailSignupOtp({
        email: cleanMail,
        password,
        displayName: fullName,
        locale,
      });

      if (!otpResult.ok) {
        if (otpResult.reason === "ALREADY_EXISTS") {
          setErrorMsg(
            isAr
              ? "هذا البريد الإلكتروني مسجل بالفعل. يرجى التبديل إلى تسجيل الدخول."
              : "This email address is already registered. Please switch to Sign In."
          );
          return;
        }
        if (otpResult.reason === "NOT_CONFIGURED") {
          setShowEmailJsSetup(true);
          setErrorMsg(
            isAr
              ? "خدمة إرسال كود التحقق (EmailJS) غير مهيأة بعد. أدخل بيانات EmailJS المجانية أدناه لتفعيل إرسال الكود، أو سجّل الدخول عبر Google."
              : "OTP email delivery (EmailJS) is not configured yet. Enter your free EmailJS keys below to enable real verification emails, or sign in with Google."
          );
          return;
        }
        setErrorMsg(
          isAr
            ? `تعذر إرسال كود التحقق إلى بريدك الإلكتروني: ${otpResult.message ?? "خطأ في الاتصال"}`
            : `Failed to send verification code: ${otpResult.message ?? "Network error"}`
        );
        return;
      }

      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setOtpExpiresAt(otpResult.expiresAt);
      setOtpResendAt(otpResult.resendAvailableAt);
      setStep("otp");
      setInfoMsg(
        isAr
          ? `تم إرسال رمز تحقق مكون من 6 أرقام إلى ${cleanMail}. تحقّق من البريد الوارد أو الرسائل غير المرغوب فيها (Spam).`
          : `A 6-digit verification code was sent to ${cleanMail}. Check your inbox or spam folder.`
      );
      setTimeout(() => otpInputRefs.current[0]?.focus(), 80);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEmailJsAndSend = async () => {
    setErrorMsg(null);
    const saved = saveEmailJsConfig({
      serviceId: ejsServiceId,
      templateId: ejsTemplateId,
      publicKey: ejsPublicKey,
    });
    if (!saved) {
      setErrorMsg(
        isAr
          ? "يرجى إدخال Service ID و Template ID و Public Key من حساب EmailJS."
          : "Please enter valid Service ID, Template ID, and Public Key from EmailJS."
      );
      return;
    }
    setShowEmailJsSetup(false);
    // Retry sending OTP right away
    setSubmitting(true);
    try {
      const cleanMail = email.trim().toLowerCase();
      const otpResult = await startEmailSignupOtp({
        email: cleanMail,
        password,
        displayName: fullName,
        locale,
      });
      if (!otpResult.ok) {
        setErrorMsg(
          isAr
            ? `تعذر الإرسال عبر EmailJS: ${otpResult.message ?? otpResult.reason}`
            : `EmailJS delivery failed: ${otpResult.message ?? otpResult.reason}`
        );
        setShowEmailJsSetup(true);
        return;
      }
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setOtpExpiresAt(otpResult.expiresAt);
      setOtpResendAt(otpResult.resendAvailableAt);
      setStep("otp");
      setInfoMsg(
        isAr
          ? `تم إرسال رمز تحقق مكون من 6 أرقام إلى ${cleanMail}.`
          : `A 6-digit verification code was sent to ${cleanMail}.`
      );
      setTimeout(() => otpInputRefs.current[0]?.focus(), 80);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpDigitChange = (index: number, rawValue: string) => {
    const digitsOnly = rawValue.replace(/\D/g, "");
    if (!digitsOnly) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    // Handle pasting full 6-digit code
    if (digitsOnly.length > 1) {
      const next = Array(OTP_LENGTH).fill("");
      for (let i = 0; i < OTP_LENGTH; i++) {
        next[i] = digitsOnly[i] ?? "";
      }
      setOtpDigits(next);
      const focusIdx = Math.min(digitsOnly.length, OTP_LENGTH - 1);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = digitsOnly;
      return next;
    });
    if (index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const code = otpDigits.join("");
    if (code.length !== OTP_LENGTH) {
      setErrorMsg(
        isAr
          ? "يرجى إدخال رمز التحقق المكون من 6 أرقام كاملاً."
          : "Please enter the complete 6-digit verification code."
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await verifyEmailSignupOtp(code);
      if (!result.ok) {
        if (result.reason === "EXPIRED") {
          setErrorMsg(
            isAr
              ? "انتهت صلاحية رمز التحقق. يرجى إعادة إرسال رمز جديد."
              : "Verification code expired. Please go back and request a new one."
          );
          setStep("form");
          return;
        }
        if (result.reason === "TOO_MANY_ATTEMPTS") {
          setErrorMsg(
            isAr
              ? "تجاوزت عدد المحاولات المسموح به. يرجى طلب رمز تحقق جديد."
              : "Too many incorrect attempts. Please request a new verification code."
          );
          setStep("form");
          return;
        }
        if (result.reason === "NO_PENDING") {
          setErrorMsg(
            isAr
              ? "لا يوجد طلب تحقق نشط. يرجى إعادة المحاولة."
              : "No active verification request. Please try again."
          );
          setStep("form");
          return;
        }
        setErrorMsg(
          isAr
            ? `رمز التحقق غير صحيح. المحاولات المتبقية: ${result.attemptsLeft ?? 0}`
            : `Incorrect verification code. Attempts remaining: ${result.attemptsLeft ?? 0}`
        );
        return;
      }

      // Account is now permanently created & verified in localStorage + IndexedDB!
      await signInWithEmail(result.email, "signup", result.displayName, true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setResendingOtp(true);
    try {
      const res = await resendEmailSignupOtp(locale);
      if (!res.ok) {
        if (res.reason === "COOLDOWN") {
          setErrorMsg(
            isAr
              ? `يرجى الانتظار ${res.waitSeconds} ثانية قبل إعادة الإرسال.`
              : `Please wait ${res.waitSeconds}s before resending.`
          );
          return;
        }
        setErrorMsg(
          isAr
            ? `تعذر إعادة إرسال الرمز: ${res.message ?? res.reason}`
            : `Could not resend code: ${res.message ?? res.reason}`
        );
        return;
      }
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setOtpExpiresAt(res.expiresAt);
      setOtpResendAt(res.resendAvailableAt);
      setInfoMsg(
        isAr
          ? "تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني."
          : "A new verification code has been sent to your email."
      );
      otpInputRefs.current[0]?.focus();
    } finally {
      setResendingOtp(false);
    }
  };

  const secondsUntilExpiry = Math.max(0, Math.ceil((otpExpiresAt - nowTs) / 1000));
  const secondsUntilResend = Math.max(0, Math.ceil((otpResendAt - nowTs) / 1000));

  return (
    <main className="zorvia-aura-bg min-h-screen w-full flex flex-col items-center justify-between px-4 py-3 sm:py-5 relative z-10">
      {/* Top Bar */}
      <div className="w-full max-w-5xl flex items-center justify-end">
        <ThemeAndLangControls compact />
      </div>

      {/* Centered Auth Card */}
      <section className="w-full max-w-[420px] my-auto py-2">
        <div className="zorvia-glass rounded-[32px] p-5 sm:p-6 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/70 to-transparent"
          />

          <AppBrandLogo size="md" showWordmark showTagline />

          {/* Segmented Pill Toggle: Sign In | + Create Account */}
          <div className="mt-5 p-1 rounded-full zorvia-input grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => switchMode("signin")}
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
              onClick={() => switchMode("signup")}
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

          {step === "otp" ? (
            <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
              <div className="rounded-2xl p-3.5 bg-violet-500/10 border border-violet-400/30 flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <div className="font-bold text-[var(--text-primary)]">
                    {isAr
                      ? "تأكيد ملكية البريد الإلكتروني"
                      : "Verify Your Email Address"}
                  </div>
                  <p className="text-[var(--text-secondary)] mt-0.5">
                    {isAr
                      ? `أدخل الرمز المكون من 6 أرقام المُرسل إلى `
                      : `Enter the 6-digit code sent to `}
                    <span dir="ltr" className="font-semibold text-violet-300">
                      {email.trim().toLowerCase()}
                    </span>
                  </p>
                </div>
              </div>

              {/* 6-digit OTP inputs */}
              <div dir="ltr" className="grid grid-cols-6 gap-2 py-1">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? "one-time-code" : "off"}
                    maxLength={OTP_LENGTH}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    aria-label={`Digit ${idx + 1}`}
                    className="zorvia-input h-12 rounded-xl text-center text-lg font-extrabold tracking-wide focus:ring-2 focus:ring-violet-500/60"
                  />
                ))}
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-1">
                <span>
                  {isAr ? "ينتهي الرمز خلال:" : "Expires in:"}{" "}
                  <strong className="text-[var(--text-primary)] font-mono">
                    {formatTimer(secondsUntilExpiry)}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={secondsUntilResend > 0 || resendingOtp}
                  onClick={handleResendOtp}
                  className="font-semibold text-violet-400 hover:text-violet-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${resendingOtp ? "animate-spin" : ""}`}
                  />
                  <span>
                    {secondsUntilResend > 0
                      ? isAr
                        ? `إعادة الإرسال (${secondsUntilResend}ث)`
                        : `Resend (${secondsUntilResend}s)`
                      : isAr
                        ? "إعادة إرسال الرمز"
                        : "Resend Code"}
                  </span>
                </button>
              </div>

              {errorMsg && (
                <div className="rounded-xl px-3 py-2 text-xs bg-rose-500/15 border border-rose-400/30 text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="rounded-xl px-3 py-2 text-xs bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || secondsUntilExpiry <= 0}
                className="zorvia-btn-primary w-full h-12 rounded-full text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {isAr ? "تأكيد الرمز وإنشاء الحساب" : "Verify & Create Account"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  clearPendingOtp();
                  setStep("form");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full h-9 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {isAr
                  ? "تغيير البريد الإلكتروني أو العودة"
                  : "Change Email / Back"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmitForm} className="mt-4 space-y-2.5">
              {mode === "signup" && (
                <div className="relative">
                  <User className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.auth.fullNamePlaceholder}
                    autoComplete="name"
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

              {mode === "signup" && (
                <p className="text-[11px] text-[var(--text-muted)] px-1 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    {isAr
                      ? "سيتم إرسال رمز تحقق من 6 أرقام لتأكيد بريدك قبل إنشاء الحساب."
                      : "A 6-digit verification code will be emailed before creating your account."}
                  </span>
                </p>
              )}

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
                <div className="rounded-xl px-3 py-2 text-xs bg-rose-500/15 border border-rose-400/30 text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="rounded-xl px-3 py-2 text-xs bg-violet-500/15 border border-violet-400/30 text-violet-200 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {/* Optional inline EmailJS setup card shown ONLY if OTP email delivery is not configured yet */}
              {mode === "signup" && showEmailJsSetup && (
                <div className="rounded-2xl p-3.5 bg-[var(--bg-input)] border border-violet-400/30 space-y-2 text-[11px]">
                  <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Settings2 className="w-3.5 h-3.5 text-violet-400" />
                    <span>
                      {isAr
                        ? "إعداد خدمة EmailJS المجانية لإرسال كود OTP"
                        : "Free EmailJS Setup for OTP Emails"}
                    </span>
                  </div>
                  <p className="text-[var(--text-secondary)] leading-relaxed">
                    {isAr
                      ? "أنشئ حساباً مجانياً على emailjs.com (200 رسالة/شهر) واستخدم متغيرات {{to_email}} و {{otp_code}} في القالب:"
                      : "Create a free emailjs.com account (200 emails/mo) with template vars {{to_email}} and {{otp_code}}:"}
                  </p>
                  <input
                    type="text"
                    dir="ltr"
                    value={ejsServiceId}
                    onChange={(e) => setEjsServiceId(e.target.value)}
                    placeholder="Service ID (e.g. service_xxxxxx)"
                    className="zorvia-input w-full h-9 rounded-lg px-2.5 text-[11px] font-mono"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={ejsTemplateId}
                    onChange={(e) => setEjsTemplateId(e.target.value)}
                    placeholder="Template ID (e.g. template_xxxxxx)"
                    className="zorvia-input w-full h-9 rounded-lg px-2.5 text-[11px] font-mono"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={ejsPublicKey}
                    onChange={(e) => setEjsPublicKey(e.target.value)}
                    placeholder="Public Key"
                    className="zorvia-input w-full h-9 rounded-lg px-2.5 text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSaveEmailJsAndSend}
                    className="w-full h-9 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs cursor-pointer disabled:opacity-60"
                  >
                    {isAr
                      ? "حفظ الإعدادات وإرسال كود التحقق"
                      : "Save & Send Verification Code"}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="zorvia-btn-primary w-full h-12 rounded-full text-sm font-bold flex items-center justify-center gap-2 cursor-pointer mt-1 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {mode === "signin"
                    ? t.auth.signInBtn
                    : isAr
                      ? "إرسال كود التحقق (OTP)"
                      : "Send Verification Code (OTP)"}
                </span>
                {!submitting && <SubmitArrow className="w-4 h-4" />}
              </button>
            </form>
          )}

          {/* Divider */}
          <div className="my-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="text-xs text-[var(--text-muted)]">
              {t.auth.orDivider}
            </span>
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          {/* Real Google Sign-In Button */}
          <button
            type="button"
            disabled={googleLoading}
            onClick={handleGoogleSignIn}
            className="w-full h-12 rounded-full bg-white text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-md hover:bg-slate-100 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-70"
          >
            {googleLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
            ) : (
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
            )}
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
              onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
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
        open={googleConfigModalOpen}
        mode="signin"
        initialError={googleModalError}
        onClose={() => setGoogleConfigModalOpen(false)}
        onSuccess={async (account) => {
          setGoogleConfigModalOpen(false);
          await completeGoogleAuth(account);
        }}
      />
    </main>
  );
}

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  Cloud,
  Copy,
  CreditCard,
  Crown,
  ImagePlus,
  KeyRound,
  Landmark,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import {
  OWNER_STATE_EVENT,
  computePlanPrice,
  readLocalCloudState,
  redeemActivationCodeCloud,
  submitPaymentRequestCloud,
  validatePromoCode,
  type BillingCycle,
  type PaidPlanType,
  type PaymentMethod,
  type PaymentRequestRecord,
  type PromoCodeRecord,
} from "@/lib/analytics/ownerTelemetry";
import { isVerifiedOwnerProfile } from "@/lib/subscriptions/ownerAccess";
import { useAppStore } from "@/store/useAppStore";

interface SubscriptionPlansModalProps {
  open: boolean;
  onClose: () => void;
  userEmail?: string;
  initialPlan?: PaidPlanType | null;
}

const METHOD_META: Record<
  PaymentMethod,
  { label: string; badge: string; senderLabel: string; senderPlaceholder: string; icon: React.ComponentType<{ className?: string }> }
> = {
  vodafone_cash: {
    label: "فودافون كاش",
    badge: "Vodafone Cash",
    senderLabel: "رقم المحفظة المحوّل منها",
    senderPlaceholder: "010xxxxxxxx",
    icon: Smartphone,
  },
  instapay: {
    label: "إنستاباي",
    badge: "InstaPay",
    senderLabel: "عنوان أو رقم حساب InstaPay المحوّل منه",
    senderPlaceholder: "name@instapay أو رقم الهاتف",
    icon: Wallet,
  },
  fawry: {
    label: "فوري",
    badge: "Fawry Pay",
    senderLabel: "رقم الهاتف المسجّل في عملية فوري",
    senderPlaceholder: "01xxxxxxxxx",
    icon: Landmark,
  },
  card: {
    label: "بطاقة بنكية",
    badge: "Bank Card",
    senderLabel: "آخر 4 أرقام من البطاقة",
    senderPlaceholder: "مثال: 4821",
    icon: CreditCard,
  },
};

function compressImageToDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      const raw = typeof reader.result === "string" ? reader.result : null;
      if (!raw) return resolve(null);
      const img = new Image();
      img.onerror = () => resolve(raw.length <= 350_000 ? raw : null);
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(raw.length <= 350_000 ? raw : null);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.7);
        resolve(compressed.length <= 450_000 ? compressed : null);
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

export function SubscriptionPlansModal({
  open,
  onClose,
  userEmail = "",
  initialPlan = null,
}: SubscriptionPlansModalProps) {
  const userProfile = useAppStore((s) => s.userProfile);
  const syncEntitlementsFromCloud = useAppStore((s) => s.syncEntitlementsFromCloud);
  const showToast = useAppStore((s) => s.showToast);

  const isOwner = isVerifiedOwnerProfile(userProfile);
  const effectiveEmail = (userProfile?.email || userEmail || "").trim().toLowerCase();
  const effectiveName = userProfile?.displayName || effectiveEmail.split("@")[0] || "مستخدم";
  const currentPlan = isOwner ? "VIP_UNLIMITED" : userProfile?.plan_type ?? "FREE";

  const [cloudTick, setCloudTick] = useState(0);
  const [step, setStep] = useState<"plans" | "checkout">(initialPlan ? "checkout" : "plans");
  const [selectedPlan, setSelectedPlan] = useState<PaidPlanType>(initialPlan || "VIP");
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [method, setMethod] = useState<PaymentMethod>("vodafone_cash");
  const [senderInfo, setSenderInfo] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [receiptFileName, setReceiptFileName] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState<PromoCodeRecord | null>(null);
  const [codeMessage, setCodeMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [submitState, setSubmitState] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(initialPlan && !isOwner ? "checkout" : "plans");
    if (initialPlan) setSelectedPlan(initialPlan);
    setSubmitState(null);
    setCodeMessage(null);
  }, [open, initialPlan, isOwner]);

  useEffect(() => {
    const refresh = () => setCloudTick((t) => t + 1);
    window.addEventListener(OWNER_STATE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(OWNER_STATE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const cloud = useMemo(() => {
    void cloudTick;
    return readLocalCloudState();
  }, [cloudTick, open]);

  const { config } = cloud;

  const myRequests: PaymentRequestRecord[] = useMemo(() => {
    if (!effectiveEmail) return [];
    return cloud.paymentRequests.filter(
      (r) => r.userEmail.toLowerCase() === effectiveEmail
    );
  }, [cloud.paymentRequests, effectiveEmail]);

  const pendingRequest = myRequests.find((r) => r.status === "pending") ?? null;

  const vipPrice = computePlanPrice(
    config,
    "VIP",
    billingCycle,
    selectedPlan === "VIP" ? appliedDiscount?.discountPercent ?? 0 : 0
  );
  const unlPrice = computePlanPrice(
    config,
    "VIP_UNLIMITED",
    billingCycle,
    selectedPlan === "VIP_UNLIMITED" ? appliedDiscount?.discountPercent ?? 0 : 0
  );
  const activeCheckoutPrice = selectedPlan === "VIP" ? vipPrice : unlPrice;

  if (!open) return null;

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`تم نسخ ${label}`);
    } catch {
      showToast(`انسخ يدوياً: ${value}`);
    }
  };

  const handleApplyCode = async () => {
    setCodeMessage(null);
    if (!codeInput.trim()) {
      setCodeMessage({ type: "err", text: "أدخل كود الخصم أو التفعيل أولاً." });
      return;
    }
    if (!effectiveEmail || userProfile?.authMode === "guest") {
      setCodeMessage({
        type: "err",
        text: "يرجى تسجيل الدخول بحساب بريد إلكتروني أو Google لاستخدام الكود.",
      });
      return;
    }

    const res = validatePromoCode(codeInput, effectiveEmail);
    if (!res.ok) {
      setAppliedDiscount(null);
      setCodeMessage({ type: "err", text: res.error });
      return;
    }

    if (res.promo.kind === "activation") {
      const redeemed = await redeemActivationCodeCloud(
        codeInput,
        effectiveEmail,
        effectiveName
      );
      if (!redeemed.ok) {
        setCodeMessage({ type: "err", text: redeemed.error });
        return;
      }
      await syncEntitlementsFromCloud();
      setAppliedDiscount(null);
      setCodeInput("");
      const planLabel =
        redeemed.plan === "VIP_UNLIMITED" ? "VIP UNLIMITED" : "VIP";
      setCodeMessage({
        type: "ok",
        text: `✅ تم تفعيل باقة ${planLabel} بنجاح لمدة ${redeemed.durationDays} يوماً بكود المالك ${redeemed.code}.`,
      });
      showToast(`تم تفعيل باقة ${planLabel} بنجاح`);
      setStep("plans");
      return;
    }

    setAppliedDiscount(res.promo);
    setCodeMessage({
      type: "ok",
      text: `✅ تم تطبيق خصم ${res.promo.discountPercent}% بنجاح على قيمة الاشتراك.`,
    });
  };

  const handleReceiptSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSubmitState({ type: "err", text: "يرجى اختيار صورة صالحة لإيصال التحويل." });
      return;
    }
    const compressed = await compressImageToDataUrl(file);
    if (!compressed) {
      setSubmitState({
        type: "err",
        text: "حجم الصورة كبير جداً. يرجى اختيار صورة أصغر لإيصال التحويل.",
      });
      return;
    }
    setReceiptDataUrl(compressed);
    setReceiptFileName(file.name);
    setSubmitState(null);
  };

  const handleSubmitPayment = async () => {
    setSubmitState(null);
    if (isOwner) return;
    if (!effectiveEmail || userProfile?.authMode === "guest") {
      setSubmitState({
        type: "err",
        text: "يجب تسجيل الدخول بحساب بريد إلكتروني أو Google قبل إرسال طلب الدفع.",
      });
      return;
    }
    if (!senderInfo.trim()) {
      setSubmitState({
        type: "err",
        text: "يرجى إدخال بيانات الحساب/المحفظة المحوّل منها.",
      });
      return;
    }
    if (!transactionRef.trim()) {
      setSubmitState({
        type: "err",
        text: "يرجى إدخال رقم العملية أو مرجع التحويل.",
      });
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentRequestCloud({
        userEmail: effectiveEmail,
        userName: effectiveName,
        requestedPlan: selectedPlan,
        billingCycle,
        method,
        senderInfo: senderInfo.trim(),
        transactionRef: transactionRef.trim(),
        promoCode: appliedDiscount?.code ?? null,
        discountPercent: activeCheckoutPrice.effectiveDiscountPercent,
        amountEgp: activeCheckoutPrice.finalEgp,
        amountUsd: activeCheckoutPrice.finalUsd,
        receiptDataUrl,
        receiptFileName,
      });

      setSenderInfo("");
      setTransactionRef("");
      setReceiptDataUrl(null);
      setReceiptFileName(null);
      setAppliedDiscount(null);
      setCodeInput("");
      setSubmitState({
        type: "ok",
        text: "✅ تم استلام طلب الدفع وإرساله لمراجعة المالك. لن تتغير باقتك إلا بعد التحقق والموافقة على الإيصال.",
      });
      showToast("تم إرسال طلب الدفع للمراجعة بنجاح");
    } catch {
      setSubmitState({
        type: "err",
        text: "حدث خطأ أثناء حفظ طلب الدفع. حاول مجدداً بصورة إيصال أصغر.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleChooseTier = (tierId: "FREE" | PaidPlanType) => {
    setSubmitState(null);
    setCodeMessage(null);
    if (isOwner) return;
    if (tierId === "FREE") return;
    if (tierId === currentPlan) return;
    // Paid plans ALWAYS go through the real checkout/payment screen — NEVER instant activation!
    setSelectedPlan(tierId);
    setStep("checkout");
  };

  const channelBox = (() => {
    if (method === "vodafone_cash") {
      return {
        label: "حوّل المبلغ إلى رقم فودافون كاش الرسمي:",
        value: config.vodafoneCashNumber || "01000000000",
        copyable: true,
      };
    }
    if (method === "instapay") {
      return {
        label: "حوّل المبلغ إلى عنوان إنستاباي (InstaPay) الرسمي:",
        value: config.instaPayAddress || "zorvia@instapay",
        copyable: true,
      };
    }
    if (method === "fawry") {
      return {
        label: "تعليمات الدفع عبر فوري (Fawry):",
        value: config.fawryCodeOrNote,
        copyable: false,
      };
    }
    return {
      label: "تعليمات الدفع بالبطاقة البنكية:",
      value: config.cardGatewayNote,
      copyable: false,
    };
  })();

  const tiers = [
    {
      id: "FREE" as const,
      name: "FREE المجانية",
      priceEgp: 0,
      priceUsd: 0,
      baseEgp: 0,
      storage: `${config.freeStorageGb}GB تخزين سحابي مجاني`,
      perks: [
        `${config.freeStorageGb}GB مساحة سحابية مجانية`,
        `اختبر نفسك (Test Yourself): ${config.freeWeeklyQuizzes} اختبارات أسبوعياً`,
        `${config.freeAiDailyCredits} رصيد ذكاء اصطناعي يومياً`,
        "14 قلماً احترافياً مجانياً + 38 شكلاً هندسياً",
        "عمل كامل أوفلاين",
      ],
    },
    {
      id: "VIP" as const,
      name: "VIP الاحترافية",
      priceEgp: vipPrice.finalEgp,
      priceUsd: vipPrice.finalUsd,
      baseEgp: vipPrice.baseEgp,
      discount: vipPrice.effectiveDiscountPercent,
      storage: `${config.vipStorageGb}GB تخزين سحابي مشفّر`,
      perks: [
        `${config.vipStorageGb}GB سحابة ومزامنة فورية`,
        `اختبر نفسك (Test Yourself): ${config.vipWeeklyQuizzes} اختباراً أسبوعياً`,
        `${config.vipAiDailyCredits} رصيد ذكاء اصطناعي يومياً`,
        "100% من الأقلام الـ 36 ثلاثية الأبعاد",
        "جميع قوالب الورق الـ 105 + إزالة الإعلانات",
      ],
    },
    {
      id: "VIP_UNLIMITED" as const,
      name: "VIP UNLIMITED",
      priceEgp: unlPrice.finalEgp,
      priceUsd: unlPrice.finalUsd,
      baseEgp: unlPrice.baseEgp,
      discount: unlPrice.effectiveDiscountPercent,
      storage: "مساحة سحابية غير محدودة",
      perks: [
        `مساحة سحابية حتى ${config.unlimitedStorageGb}GB+`,
        "اختبر نفسك (Test Yourself): بلا حدود (غير محدود)",
        "أدوات الذكاء الاصطناعي بلا حدود يومية",
        "أولوية التحديثات والدعم المباشر",
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[125] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-3xl bg-[#0e111a] border border-violet-500/35 p-4 sm:p-5 text-white space-y-4 max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Crown className="w-6 h-6 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-black text-sm sm:text-base truncate">
                {step === "checkout"
                  ? `إتمام دفع باقة ${selectedPlan === "VIP_UNLIMITED" ? "VIP UNLIMITED" : "VIP"}`
                  : "الباقات والاشتراكات الرسمية (Zorvia Cloud)"}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {step === "checkout"
                  ? "الدفع الآمن عبر فودافون كاش أو إنستاباي أو فوري أو بطاقة بنكية — التفعيل بعد التحقق فقط"
                  : "لا يتم تفعيل أي باقة مدفوعة إلا بعد تأكيد الدفع أو كود تفعيل صادر من لوحة المالك"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {step === "checkout" && (
              <button
                type="button"
                onClick={() => {
                  setStep("plans");
                  setSubmitState(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                الباقات
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Active Plan Bar */}
        <div className="rounded-2xl bg-sky-950/35 border border-sky-500/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 font-bold text-sky-300">
            <Cloud className="w-4 h-4" />
            باقتك الحالية المفعّلة:
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-amber-300 font-black">
              {currentPlan === "VIP_UNLIMITED" ? "VIP UNLIMITED" : currentPlan}
            </span>
          </span>
          <span className="font-mono text-slate-200">
            {currentPlan === "FREE"
              ? `${config.freeStorageGb} GB مجاني · ${config.freeWeeklyQuizzes} اختبارات/أسبوع · ${config.freeAiDailyCredits} AI/يوم`
              : currentPlan === "VIP"
                ? `${config.vipStorageGb} GB · ${config.vipWeeklyQuizzes} اختباراً/أسبوع · ${config.vipAiDailyCredits} AI/يوم`
                : `${config.unlimitedStorageGb} GB+ · اختبارات بلا حدود · AI غير محدود`}
          </span>
        </div>

        {/* Active Offer / Free Event Notice */}
        {config.offerActive && !isOwner && (
          <div className="rounded-2xl bg-gradient-to-l from-amber-500/20 to-violet-600/20 border border-amber-400/40 px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 font-black text-amber-200">
              <Tag className="w-4 h-4 text-amber-400 shrink-0" />
              {config.activeOfferLabel} — خصم {config.activeOfferPercent}%
            </span>
            <span className="text-[10px] font-bold text-emerald-300">مطبّق تلقائياً</span>
          </div>
        )}

        {config.freeVipEvent && !isOwner && (
          <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/35 px-4 py-2 text-xs font-bold text-emerald-300 flex items-center gap-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            حدث مجاني نشط حالياً من الإدارة — تم فتح مميزات VIP مؤقتاً لجميع المستخدمين.
          </div>
        )}

        {isOwner && (
          <div className="rounded-2xl bg-amber-500/20 border border-amber-400/45 p-3 text-xs font-black text-amber-200 flex items-center justify-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-300" />
            حساب المالك الموثّق — باقة VIP UNLIMITED مفعّلة تلقائياً مدى الحياة بدون أي رسوم
          </div>
        )}

        {pendingRequest && !isOwner && (
          <div className="rounded-2xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs text-amber-200 flex items-start gap-2">
            <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-black">لديك طلب ترقية قيد المراجعة حالياً</div>
              <div className="text-[11px] text-amber-100/80 mt-0.5">
                الباقة: {pendingRequest.requestedPlan} ({pendingRequest.billingCycle === "yearly" ? "سنوي" : "شهري"}) • المبلغ: {pendingRequest.amountEgp} ج.م / ${pendingRequest.amountUsd} • مرجع: {pendingRequest.transactionRef}
              </div>
            </div>
          </div>
        )}

        {/* Billing Cycle Toggle */}
        <div className="flex items-center justify-center">
          <div className="inline-flex p-1 rounded-2xl bg-black/50 border border-white/10 text-xs font-bold">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`px-4 py-1.5 rounded-xl transition cursor-pointer ${
                billingCycle === "monthly" ? "bg-violet-600 text-white" : "text-slate-300"
              }`}
            >
              اشتراك شهري
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("yearly")}
              className={`px-4 py-1.5 rounded-xl transition cursor-pointer ${
                billingCycle === "yearly" ? "bg-amber-500 text-black" : "text-slate-300"
              }`}
            >
              اشتراك سنوي (توفير أكبر)
            </button>
          </div>
        </div>

        {/* STEP 1: PLANS GRID */}
        {step === "plans" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {tiers.map((t) => {
                const isCurrent = currentPlan === t.id;
                const isFree = t.id === "FREE";
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl p-4 border flex flex-col justify-between space-y-3 ${
                      isCurrent
                        ? "bg-violet-600/20 border-violet-400"
                        : "bg-white/5 border-white/10"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-black">{t.name}</div>
                        {t.id !== "FREE" && t.discount ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black">
                            -{t.discount}%
                          </span>
                        ) : null}
                      </div>

                      {isFree ? (
                        <div className="text-lg font-extrabold text-emerald-300">
                          مجاناً / مدى الحياة
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-baseline gap-2">
                            <span className="text-xl font-black text-amber-300">
                              {t.priceEgp} ج.م
                            </span>
                            <span className="text-[11px] text-slate-400">
                              / {billingCycle === "yearly" ? "سنة" : "شهر"}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 flex items-center gap-2">
                            <span>${t.priceUsd}</span>
                            {t.discount ? (
                              <span className="line-through text-slate-500">
                                {t.baseEgp} ج.م
                              </span>
                            ) : null}
                          </div>
                        </div>
                      )}

                      <div className="text-[11px] font-bold text-sky-300">{t.storage}</div>
                      <ul className="space-y-1.5 pt-2 text-xs text-slate-200">
                        {t.perks.map((p) => (
                          <li key={p} className="flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>{p}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={isCurrent || (isOwner && !isCurrent) || (isFree && currentPlan !== "FREE")}
                      onClick={() => handleChooseTier(t.id)}
                      className={`w-full py-2.5 rounded-xl text-xs font-black transition ${
                        isCurrent
                          ? "bg-emerald-600/90 text-white cursor-default"
                          : isFree || isOwner
                            ? "bg-white/10 text-slate-400 cursor-not-allowed"
                            : "bg-gradient-to-l from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white cursor-pointer"
                      }`}
                    >
                      {isCurrent
                        ? "✓ الباقة الحالية"
                        : isFree
                          ? "الباقة الأساسية"
                          : isOwner
                            ? "مشمولة بحساب المالك"
                            : "الترقية والدفع الآن"}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Activation / Promo Code Box (for non-owners) */}
            {!isOwner && (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black text-amber-300">
                  <KeyRound className="w-4 h-4" />
                  هل لديك كود تفعيل رسمي أو كود خصم صادر من الإدارة؟
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="أدخل الكود هنا (مثال: ZORVIA-XXXX)"
                    dir="ltr"
                    className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-xs font-mono text-left"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCode}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black cursor-pointer shrink-0"
                  >
                    تحقق وتطبيق الكود
                  </button>
                </div>
                {codeMessage && (
                  <p
                    className={`text-xs font-bold ${
                      codeMessage.type === "ok" ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {codeMessage.text}
                  </p>
                )}
              </div>
            )}

            {/* User's Payment Requests History */}
            {myRequests.length > 0 && (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-2">
                <div className="text-xs font-black text-slate-200">سجل طلبات الدفع الخاصة بك</div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {myRequests.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl bg-black/40 border border-white/10 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                    >
                      <div>
                        <span className="font-black text-white">
                          {r.requestedPlan} ({r.billingCycle === "yearly" ? "سنوي" : "شهري"})
                        </span>
                        <span className="text-slate-400 ms-2">
                          {METHOD_META[r.method].label} • مرجع: {r.transactionRef} • {r.amountEgp} ج.م
                        </span>
                        {r.ownerNote ? (
                          <div className="text-[10px] text-amber-300 mt-0.5">
                            ملاحظة الإدارة: {r.ownerNote}
                          </div>
                        ) : null}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-black ${
                          r.status === "approved"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : r.status === "rejected"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {r.status === "approved"
                          ? "تمت الموافقة ✓"
                          : r.status === "rejected"
                            ? "مرفوض"
                            : "قيد المراجعة ⏳"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: REAL CHECKOUT / PAYMENT SCREEN */}
        {step === "checkout" && !isOwner && (
          <div className="space-y-4">
            {/* Selected Plan Summary */}
            <div className="rounded-2xl bg-violet-950/35 border border-violet-500/35 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-black text-sm text-white">
                  {selectedPlan === "VIP_UNLIMITED" ? "VIP UNLIMITED" : "VIP الاحترافية"} —{" "}
                  {billingCycle === "yearly" ? "سنوي" : "شهري"}
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  لا يتم التفعيل تلقائياً — تُفعّل الباقة فور مراجعة المالك لإيصال التحويل.
                </div>
              </div>
              <div className="text-end">
                <div className="text-lg font-black text-amber-300">
                  {activeCheckoutPrice.finalEgp} ج.م
                </div>
                <div className="text-[11px] text-slate-300">
                  (${activeCheckoutPrice.finalUsd})
                  {activeCheckoutPrice.effectiveDiscountPercent > 0 ? (
                    <span className="ms-1.5 text-emerald-400 font-bold">
                      خصم {activeCheckoutPrice.effectiveDiscountPercent}%
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Payment Methods */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(METHOD_META) as PaymentMethod[]).map((m) => {
                const Icon = METHOD_META[m].icon;
                const active = method === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`p-2.5 rounded-2xl border text-xs font-bold flex flex-col items-center gap-1 cursor-pointer transition ${
                      active
                        ? "bg-amber-500/20 border-amber-400 text-amber-200"
                        : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{METHOD_META[m].label}</span>
                    <span className="text-[10px] text-slate-400">{METHOD_META[m].badge}</span>
                  </button>
                );
              })}
            </div>

            {/* Official Payment Channel Details */}
            <div className="rounded-2xl bg-black/50 border border-emerald-500/30 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="text-slate-300">{channelBox.label}</div>
                <div className="text-sm font-black text-emerald-300 mt-1 break-all" dir="ltr">
                  {channelBox.value}
                </div>
              </div>
              {channelBox.copyable && (
                <button
                  type="button"
                  onClick={() => handleCopy(channelBox.value, METHOD_META[method].label)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  نسخ
                </button>
              )}
            </div>

            {/* Promo / Activation Code inside checkout */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="كود خصم أو كود تفعيل (اختياري)"
                dir="ltr"
                className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-xs font-mono text-left"
              />
              <button
                type="button"
                onClick={handleApplyCode}
                className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer shrink-0"
              >
                تطبيق الكود
              </button>
            </div>
            {codeMessage && (
              <p
                className={`text-xs font-bold ${
                  codeMessage.type === "ok" ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {codeMessage.text}
              </p>
            )}

            {/* Transfer Details Form */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-slate-300">
                  {METHOD_META[method].senderLabel} *
                </span>
                <input
                  value={senderInfo}
                  onChange={(e) => setSenderInfo(e.target.value)}
                  placeholder={METHOD_META[method].senderPlaceholder}
                  dir="ltr"
                  className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-left"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-300">
                  رقم العملية / مرجع التحويل *
                </span>
                <input
                  value={transactionRef}
                  onChange={(e) => setTransactionRef(e.target.value)}
                  placeholder="مثال: TRX-948271"
                  dir="ltr"
                  className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-white/15 text-xs text-left"
                />
              </label>
            </div>

            {/* Receipt Image Upload */}
            <div className="rounded-2xl border border-dashed border-white/20 bg-white/[0.03] p-3.5 space-y-2.5">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleReceiptSelect}
                className="hidden"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <div className="font-bold text-slate-200">رفع صورة إيصال التحويل</div>
                  <div className="text-[11px] text-slate-400">
                    {receiptFileName
                      ? `تم إرفاق: ${receiptFileName}`
                      : "يُفضّل رفع لقطة شاشة لإيصال التحويل لتسريع موافقة المالك"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {receiptDataUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptDataUrl(null);
                        setReceiptFileName(null);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      إزالة
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-violet-600/80 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    {receiptDataUrl ? "تغيير الصورة" : "اختيار صورة الإيصال"}
                  </button>
                </div>
              </div>
              {receiptDataUrl && (
                <img
                  src={receiptDataUrl}
                  alt="معاينة إيصال الدفع"
                  className="max-h-40 rounded-xl border border-white/15 object-contain mx-auto"
                />
              )}
            </div>

            {submitState && (
              <div
                className={`p-3 rounded-2xl text-xs font-bold text-center border ${
                  submitState.type === "ok"
                    ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-200"
                    : "bg-rose-500/20 border-rose-500/40 text-rose-200"
                }`}
              >
                {submitState.text}
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitPayment}
              className="w-full py-3 rounded-2xl bg-gradient-to-l from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black text-xs sm:text-sm font-black cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? "جارٍ إرسال الطلب..."
                : `إرسال طلب الدفع للمراجعة (${activeCheckoutPrice.finalEgp} ج.م)`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

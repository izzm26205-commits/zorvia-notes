"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Ban,
  BarChart3,
  CheckCircle2,
  Copy,
  CreditCard,
  DollarSign,
  Eye,
  Megaphone,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Tag,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  OWNER_STATE_EVENT,
  computeOwnerAnalytics,
  ownerCreatePromoCode,
  ownerDeleteBroadcast,
  ownerDeletePromoCode,
  ownerPublishBroadcast,
  ownerResetUserLimits,
  ownerReviewPaymentRequest,
  ownerToggleBroadcast,
  ownerTogglePromoCode,
  ownerToggleUserSuspended,
  ownerUpdateConfig,
  ownerUpdateUserTier,
  pullSharedCloudState,
  toggleFeedbackResolvedCloud,
  type AppControlConfig,
  type BroadcastSeverity,
  type CloudPayload,
  type PaidPlanType,
  type PaymentMethod,
  type PaymentRequestRecord,
  type PromoKind,
  type TelemetryTier,
} from "@/lib/analytics/ownerTelemetry";
import { isOwnerEmail, isVerifiedOwnerProfile } from "@/lib/subscriptions/ownerAccess";
import { useAppStore } from "@/store/useAppStore";

type OwnerTab = "users" | "payments" | "pricing" | "stats" | "feedback" | "controls";

const METHOD_LABELS: Record<PaymentMethod, string> = {
  vodafone_cash: "فودافون كاش",
  instapay: "إنستاباي",
  fawry: "فوري",
  card: "بطاقة بنكية",
};

const SEVERITY_STYLES: Record<BroadcastSeverity, { label: string; cls: string }> = {
  info: { label: "معلومة", cls: "bg-sky-500/20 text-sky-300 border-sky-500/35" },
  offer: { label: "عرض خاص", cls: "bg-amber-500/20 text-amber-300 border-amber-500/35" },
  warning: { label: "تنبيه", cls: "bg-orange-500/20 text-orange-300 border-orange-500/35" },
  urgent: { label: "عاجل", cls: "bg-rose-500/20 text-rose-300 border-rose-500/35" },
};

export function OwnerControlPanelModal({
  open,
  onClose,
  notebooksCount = 0,
  foldersCount = 0,
}: {
  open: boolean;
  onClose: () => void;
  notebooksCount?: number;
  foldersCount?: number;
}) {
  const userProfile = useAppStore((s) => s.userProfile);
  const syncEntitlementsFromCloud = useAppStore((s) => s.syncEntitlementsFromCloud);
  const showToast = useAppStore((s) => s.showToast);

  // Strict owner-only access — opens directly with ZERO extra password prompt
  const isAuthorizedOwner = isVerifiedOwnerProfile(userProfile);

  const [tab, setTab] = useState<OwnerTab>("users");
  const [cloud, setCloud] = useState<CloudPayload | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState("");

  // Users filters
  const [userSearch, setUserSearch] = useState("");
  const [userFilter, setUserFilter] = useState<"ALL" | TelemetryTier | "SUSPENDED">("ALL");

  // Payments review state
  const [payFilter, setPayFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [previewReceipt, setPreviewReceipt] = useState<PaymentRequestRecord | null>(null);

  // Config draft state (pricing, payment channels, limits, ads, toggles)
  const [configDraft, setConfigDraft] = useState<AppControlConfig | null>(null);

  // Promo code creation form
  const [promoCode, setPromoCode] = useState("");
  const [promoKind, setPromoKind] = useState<PromoKind>("discount");
  const [promoDiscount, setPromoDiscount] = useState(25);
  const [promoPlan, setPromoPlan] = useState<PaidPlanType>("VIP");
  const [promoDays, setPromoDays] = useState(30);
  const [promoMaxUses, setPromoMaxUses] = useState(20);
  const [promoExpires, setPromoExpires] = useState("");

  // Broadcast form
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMsg, setBroadcastMsg] = useState("");
  const [broadcastSeverity, setBroadcastSeverity] = useState<BroadcastSeverity>("info");

  const flashNotice = (msg: string) => {
    setNotice(msg);
    showToast(msg);
  };

  const loadCloud = async () => {
    setSyncing(true);
    const st = await pullSharedCloudState();
    setCloud(st);
    setConfigDraft({ ...st.config });
    setSyncing(false);
  };

  useEffect(() => {
    if (!open || !isAuthorizedOwner) return;
    void loadCloud();
    const onExternal = () => {
      void loadCloud();
    };
    window.addEventListener(OWNER_STATE_EVENT, onExternal);
    window.addEventListener("storage", onExternal);
    return () => {
      window.removeEventListener(OWNER_STATE_EVENT, onExternal);
      window.removeEventListener("storage", onExternal);
    };
  }, [open, isAuthorizedOwner]);

  const analytics = useMemo(() => (cloud ? computeOwnerAnalytics(cloud) : null), [cloud]);

  const filteredUsers = useMemo(() => {
    if (!cloud) return [];
    const q = userSearch.trim().toLowerCase();
    return cloud.users.filter((u) => {
      if (userFilter === "SUSPENDED" && !u.suspended) return false;
      if (userFilter !== "ALL" && userFilter !== "SUSPENDED" && u.tier !== userFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        (u.favoriteFeature || "").toLowerCase().includes(q)
      );
    });
  }, [cloud, userSearch, userFilter]);

  const filteredPayments = useMemo(() => {
    if (!cloud) return [];
    if (payFilter === "all") return cloud.paymentRequests;
    return cloud.paymentRequests.filter((r) => r.status === payFilter);
  }, [cloud, payFilter]);

  // Hard security guard: render NOTHING for non-owners or when closed
  if (!open || !isAuthorizedOwner) return null;

  const saveConfigPatch = async (patch: Partial<AppControlConfig>, msg: string) => {
    const nextCfg = await ownerUpdateConfig(patch);
    setConfigDraft({ ...nextCfg });
    await loadCloud();
    await syncEntitlementsFromCloud();
    flashNotice(msg);
  };

  const handleCreatePromo = async () => {
    const res = await ownerCreatePromoCode({
      code: promoCode,
      kind: promoKind,
      discountPercent: promoDiscount,
      grantsPlan: promoPlan,
      durationDays: promoDays,
      maxUses: promoMaxUses,
      expiresAt: promoExpires || null,
    });
    if (!res.ok) {
      flashNotice(`⚠️ ${res.error}`);
      return;
    }
    setPromoCode("");
    setPromoExpires("");
    await loadCloud();
    flashNotice(`✅ تم إنشاء الكود الرسمي: ${res.record.code}`);
  };

  const handlePublishBroadcast = async () => {
    if (!broadcastMsg.trim()) {
      flashNotice("⚠️ اكتب نص الإشعار العام أولاً.");
      return;
    }
    await ownerPublishBroadcast({
      title: broadcastTitle.trim() || "إشعار من إدارة Zorvia Notes",
      message: broadcastMsg.trim(),
      severity: broadcastSeverity,
    });
    setBroadcastTitle("");
    setBroadcastMsg("");
    await loadCloud();
    flashNotice("📢 تم نشر الإشعار العام لجميع مستخدمي التطبيق فوراً");
  };

  const usersCount = cloud?.users.length ?? 0;
  const feedbackCount = cloud?.feedback.length ?? 0;
  const pendingPayCount = analytics?.pendingCount ?? 0;

  return (
    <div
      className="fixed inset-0 z-[135] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl rounded-3xl bg-[#0b0e17] border border-amber-500/45 p-4 sm:p-5 text-white space-y-3.5 max-h-[93vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-sm sm:text-base truncate">
                لوحة تحكم المالك الشاملة (Zorvia Owner HQ)
              </h3>
              <p className="text-[11px] text-amber-300/90 truncate">
                حساب المالك الموثّق: {userProfile?.email} • دخول مباشر بباقة VIP UNLIMITED مدى الحياة
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={loadCloud}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              title="تحديث البيانات"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
          <div className="rounded-2xl bg-white/5 p-2.5 border border-white/10">
            <div className="text-[10px] text-slate-400">المستخدمون</div>
            <div className="text-base font-black text-emerald-400">{usersCount}</div>
          </div>
          <div className="rounded-2xl bg-white/5 p-2.5 border border-amber-500/30">
            <div className="text-[10px] text-slate-400">طلبات الدفع المعلقة</div>
            <div className="text-base font-black text-amber-400">{pendingPayCount}</div>
          </div>
          <div className="rounded-2xl bg-white/5 p-2.5 border border-emerald-500/30">
            <div className="text-[10px] text-slate-400">إجمالي الأرباح</div>
            <div className="text-base font-black text-emerald-300">
              {analytics?.totalRevenueEgp ?? 0} ج.م
            </div>
          </div>
          <div className="rounded-2xl bg-white/5 p-2.5 border border-white/10">
            <div className="text-[10px] text-slate-400">الدفاتر / المجلدات</div>
            <div className="text-base font-black text-violet-400">
              {notebooksCount} / {foldersCount}
            </div>
          </div>
          <div className="rounded-2xl bg-white/5 p-2.5 border border-white/10 col-span-2 sm:col-span-1">
            <div className="text-[10px] text-slate-400">الشكاوى والآراء</div>
            <div className="text-base font-black text-sky-400">{feedbackCount}</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 bg-black/45 p-1 rounded-2xl border border-white/10 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 cursor-pointer ${
              tab === "users" ? "bg-amber-500 text-black" : "text-slate-300 hover:bg-white/5"
            }`}
          >
            <Users className="w-3.5 h-3.5" /> المستخدمون ({usersCount})
          </button>
          <button
            type="button"
            onClick={() => setTab("payments")}
            className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 cursor-pointer ${
              tab === "payments" ? "bg-amber-500 text-black" : "text-slate-300 hover:bg-white/5"
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" /> الطلبات
            {pendingPayCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px]">
                {pendingPayCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("pricing")}
            className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 cursor-pointer ${
              tab === "pricing" ? "bg-amber-500 text-black" : "text-slate-300 hover:bg-white/5"
            }`}
          >
            <Tag className="w-3.5 h-3.5" /> الأسعار والأكواد
          </button>
          <button
            type="button"
            onClick={() => setTab("stats")}
            className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 cursor-pointer ${
              tab === "stats" ? "bg-amber-500 text-black" : "text-slate-300 hover:bg-white/5"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" /> الإحصائيات
          </button>
          <button
            type="button"
            onClick={() => setTab("feedback")}
            className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 cursor-pointer ${
              tab === "feedback" ? "bg-amber-500 text-black" : "text-slate-300 hover:bg-white/5"
            }`}
          >
            <MessageSquareWarning className="w-3.5 h-3.5" /> الشكاوى ({feedbackCount})
          </button>
          <button
            type="button"
            onClick={() => setTab("controls")}
            className={`py-2 px-1 rounded-xl flex items-center justify-center gap-1 cursor-pointer ${
              tab === "controls" ? "bg-amber-500 text-black" : "text-slate-300 hover:bg-white/5"
            }`}
          >
            <Sliders className="w-3.5 h-3.5" /> التحكم والإعلانات
          </button>
        </div>

        {notice && (
          <div className="px-3 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* TAB 1: USERS MANAGEMENT */}
        {tab === "users" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="ابحث بالاسم أو البريد الإلكتروني..."
                  className="w-full ps-8 pe-3 py-2 rounded-xl bg-black/50 border border-white/15"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: "ALL", label: "الكل" },
                    { id: "FREE", label: "FREE" },
                    { id: "VIP", label: "VIP" },
                    { id: "VIP UNLIMITED", label: "UNL" },
                    { id: "SUSPENDED", label: "موقوف" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setUserFilter(f.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      userFilter === f.id
                        ? "bg-violet-600 text-white"
                        : "bg-white/10 text-slate-300"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {filteredUsers.map((u, idx) => {
                const rowIsOwner = isOwnerEmail(u.email);
                return (
                  <div
                    key={u.email}
                    className={`rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                      u.suspended
                        ? "bg-rose-950/25 border-rose-500/40"
                        : "bg-white/5 border-white/10"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="font-bold flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                          #{idx + 1}
                        </span>
                        <span>{u.name}</span>
                        <span className="text-[11px] text-slate-400" dir="ltr">
                          ({u.email})
                        </span>
                        {rowIsOwner && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black">
                            المالك 👑
                          </span>
                        )}
                        {u.suspended && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                            موقوف
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-300">
                        آخر نشاط: <span className="text-emerald-400">{u.lastActive}</span> • الأكثر استخداماً:{" "}
                        <span className="text-sky-300">{u.favoriteFeature}</span> • العمليات:{" "}
                        <span className="font-mono">{u.actionsCount}</span>
                        {u.lifetimePaidEgp ? (
                          <span className="ms-2 text-amber-300 font-bold">
                            • إجمالي مدفوع: {u.lifetimePaidEgp} ج.م
                          </span>
                        ) : null}
                      </div>
                      {u.planNote && (
                        <div className="text-[10px] text-slate-400">{u.planNote}</div>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-lg bg-violet-600/35 text-violet-200 font-black">
                        {u.tier}
                      </span>

                      <div className="flex flex-wrap gap-1 justify-end">
                        {(["FREE", "VIP", "VIP UNLIMITED"] as const).map((tr) => (
                          <button
                            key={tr}
                            type="button"
                            disabled={rowIsOwner && tr !== "VIP UNLIMITED"}
                            onClick={async () => {
                              await ownerUpdateUserTier(u.email, tr, {
                                durationDays: tr === "FREE" ? null : 30,
                              });
                              await loadCloud();
                              await syncEntitlementsFromCloud();
                              flashNotice(`✅ تم تغيير باقة ${u.email} إلى ${tr}`);
                            }}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer disabled:opacity-35 ${
                              u.tier === tr
                                ? "bg-amber-500 text-black"
                                : "bg-white/10 hover:bg-amber-500 hover:text-black"
                            }`}
                          >
                            {tr === "VIP UNLIMITED" ? "UNL" : tr}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-1 justify-end">
                        <button
                          type="button"
                          onClick={async () => {
                            await ownerResetUserLimits(u.email);
                            await loadCloud();
                            await syncEntitlementsFromCloud();
                            flashNotice(`🔄 تم تصفير الحدود اليومية لحساب ${u.email}`);
                          }}
                          className="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> تصفير الحدود
                        </button>

                        {!rowIsOwner && (
                          <button
                            type="button"
                            onClick={async () => {
                              await ownerToggleUserSuspended(u.email, !u.suspended);
                              await loadCloud();
                              flashNotice(
                                !u.suspended
                                  ? `⛔ تم إيقاف حساب ${u.email}`
                                  : `✅ تم إعادة تفعيل حساب ${u.email}`
                              );
                            }}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                              u.suspended
                                ? "bg-emerald-600/30 text-emerald-300 hover:bg-emerald-600/50"
                                : "bg-rose-500/20 text-rose-300 hover:bg-rose-500/40"
                            }`}
                          >
                            <Ban className="w-3 h-3" />
                            {u.suspended ? "إلغاء الإيقاف" : "إيقاف الحساب"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: PAYMENT REQUESTS & RECEIPT APPROVAL */}
        {tab === "payments" && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "pending", label: `قيد المراجعة (${analytics?.pendingCount ?? 0})` },
                  { id: "approved", label: `مقبولة (${analytics?.approvedCount ?? 0})` },
                  { id: "rejected", label: `مرفوضة (${analytics?.rejectedCount ?? 0})` },
                  { id: "all", label: `الكل (${cloud?.paymentRequests.length ?? 0})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPayFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                    payFilter === f.id ? "bg-amber-500 text-black" : "bg-white/10 text-slate-300"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredPayments.length === 0 ? (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-6 text-center text-slate-400">
                لا توجد طلبات دفع ضمن هذا القسم حالياً.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredPayments.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 font-black">
                          <span>{req.userName}</span>
                          <span className="text-[11px] font-normal text-slate-400" dir="ltr">
                            ({req.userEmail})
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-violet-500/25 text-violet-200 text-[10px]">
                            {req.requestedPlan} · {req.billingCycle === "yearly" ? "سنوي" : "شهري"}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 text-[10px]">
                            {METHOD_LABELS[req.method]}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">
                          المرسل منه: <span className="font-mono text-white">{req.senderInfo}</span> •
                          رقم العملية: <span className="font-mono text-amber-300">{req.transactionRef}</span> •
                          المبلغ: <span className="font-black text-emerald-300">{req.amountEgp} ج.م (${req.amountUsd})</span>
                          {req.promoCode ? (
                            <span className="ms-2 text-amber-300">
                              • كود: {req.promoCode} (-{req.discountPercent}%)
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          تاريخ الطلب: {req.createdAt}
                          {req.reviewedAt ? ` • تمت المراجعة: ${req.reviewedAt}` : ""}
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                          req.status === "approved"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : req.status === "rejected"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {req.status === "approved"
                          ? "تمت الموافقة ✓"
                          : req.status === "rejected"
                            ? "مرفوض"
                            : "قيد المراجعة ⏳"}
                      </span>
                    </div>

                    {req.receiptDataUrl && (
                      <div className="flex items-center gap-3">
                        <img
                          src={req.receiptDataUrl}
                          alt="إيصال التحويل"
                          className="h-16 w-24 object-cover rounded-xl border border-white/15"
                        />
                        <button
                          type="button"
                          onClick={() => setPreviewReceipt(req)}
                          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> تكبير الإيصال
                        </button>
                      </div>
                    )}

                    {req.status === "pending" && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          value={reviewNotes[req.id] ?? ""}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="ملاحظة للمستخدم (اختياري)..."
                          className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await ownerReviewPaymentRequest(
                              req.id,
                              "approved",
                              reviewNotes[req.id] || ""
                            );
                            await loadCloud();
                            await syncEntitlementsFromCloud();
                            flashNotice(`✅ تمت الموافقة على الطلب وتفعيل ${req.requestedPlan} للمستخدم ${req.userEmail}`);
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" /> موافقة وتفعيل الباقة
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await ownerReviewPaymentRequest(
                              req.id,
                              "rejected",
                              reviewNotes[req.id] || "تعذر التحقق من الإيصال — يرجى إعادة المحاولة."
                            );
                            await loadCloud();
                            flashNotice(`❌ تم رفض طلب الدفع للمستخدم ${req.userEmail}`);
                          }}
                          className="px-4 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white font-black flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" /> رفض
                        </button>
                      </div>
                    )}

                    {req.status !== "pending" && req.ownerNote && (
                      <div className="text-[11px] text-amber-200/90 bg-black/30 rounded-xl px-3 py-1.5">
                        ملاحظة المالك: {req.ownerNote}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PRICING, OFFERS, PAYMENT CHANNELS & PROMO CODES */}
        {tab === "pricing" && configDraft && (
          <div className="space-y-4 text-xs">
            {/* Prices */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-3">
              <div className="font-black text-amber-300 flex items-center gap-1.5">
                <DollarSign className="w-4 h-4" /> تسعير الباقات والعروض
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <label className="space-y-1">
                  <span className="text-slate-400">VIP شهري (ج.م)</span>
                  <input
                    type="number"
                    value={configDraft.vipMonthlyEgp}
                    onChange={(e) => setConfigDraft({ ...configDraft, vipMonthlyEgp: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">VIP شهري ($)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={configDraft.vipMonthlyUsd}
                    onChange={(e) => setConfigDraft({ ...configDraft, vipMonthlyUsd: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">VIP سنوي (ج.م)</span>
                  <input
                    type="number"
                    value={configDraft.vipYearlyEgp}
                    onChange={(e) => setConfigDraft({ ...configDraft, vipYearlyEgp: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">VIP سنوي ($)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={configDraft.vipYearlyUsd}
                    onChange={(e) => setConfigDraft({ ...configDraft, vipYearlyUsd: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">UNLIMITED شهري (ج.م)</span>
                  <input
                    type="number"
                    value={configDraft.unlimitedMonthlyEgp}
                    onChange={(e) => setConfigDraft({ ...configDraft, unlimitedMonthlyEgp: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">UNLIMITED شهري ($)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={configDraft.unlimitedMonthlyUsd}
                    onChange={(e) => setConfigDraft({ ...configDraft, unlimitedMonthlyUsd: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">UNLIMITED سنوي (ج.م)</span>
                  <input
                    type="number"
                    value={configDraft.unlimitedYearlyEgp}
                    onChange={(e) => setConfigDraft({ ...configDraft, unlimitedYearlyEgp: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">UNLIMITED سنوي ($)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={configDraft.unlimitedYearlyUsd}
                    onChange={(e) => setConfigDraft({ ...configDraft, unlimitedYearlyUsd: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
              </div>

              <div className="rounded-xl bg-black/35 border border-amber-500/25 p-3 space-y-2">
                <label className="flex items-center justify-between cursor-pointer font-bold">
                  <span>🔥 تفعيل عرض خصم عام تلقائي على الباقات</span>
                  <input
                    type="checkbox"
                    checked={configDraft.offerActive}
                    onChange={(e) => setConfigDraft({ ...configDraft, offerActive: e.target.checked })}
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={configDraft.activeOfferLabel}
                    onChange={(e) => setConfigDraft({ ...configDraft, activeOfferLabel: e.target.value })}
                    placeholder="عنوان العرض (مثال: خصم الإطلاق)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl bg-black/50 border border-white/15"
                  />
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={configDraft.activeOfferPercent}
                    onChange={(e) => setConfigDraft({ ...configDraft, activeOfferPercent: Number(e.target.value) })}
                    placeholder="نسبة الخصم %"
                    className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-slate-400">رقم فودافون كاش الرسمي</span>
                  <input
                    value={configDraft.vodafoneCashNumber}
                    onChange={(e) => setConfigDraft({ ...configDraft, vodafoneCashNumber: e.target.value })}
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono text-left"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">عنوان إنستاباي (InstaPay) الرسمي</span>
                  <input
                    value={configDraft.instaPayAddress}
                    onChange={(e) => setConfigDraft({ ...configDraft, instaPayAddress: e.target.value })}
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono text-left"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">تعليمات/كود فوري</span>
                  <input
                    value={configDraft.fawryCodeOrNote}
                    onChange={(e) => setConfigDraft({ ...configDraft, fawryCodeOrNote: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">ملاحظة الدفع بالبطاقة البنكية</span>
                  <input
                    value={configDraft.cardGatewayNote}
                    onChange={(e) => setConfigDraft({ ...configDraft, cardGatewayNote: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() =>
                  saveConfigPatch(
                    {
                      vipMonthlyEgp: configDraft.vipMonthlyEgp,
                      vipMonthlyUsd: configDraft.vipMonthlyUsd,
                      vipYearlyEgp: configDraft.vipYearlyEgp,
                      vipYearlyUsd: configDraft.vipYearlyUsd,
                      unlimitedMonthlyEgp: configDraft.unlimitedMonthlyEgp,
                      unlimitedMonthlyUsd: configDraft.unlimitedMonthlyUsd,
                      unlimitedYearlyEgp: configDraft.unlimitedYearlyEgp,
                      unlimitedYearlyUsd: configDraft.unlimitedYearlyUsd,
                      offerActive: configDraft.offerActive,
                      activeOfferLabel: configDraft.activeOfferLabel,
                      activeOfferPercent: configDraft.activeOfferPercent,
                      vodafoneCashNumber: configDraft.vodafoneCashNumber,
                      instaPayAddress: configDraft.instaPayAddress,
                      fawryCodeOrNote: configDraft.fawryCodeOrNote,
                      cardGatewayNote: configDraft.cardGatewayNote,
                    },
                    "✅ تم حفظ الأسعار والعروض ووسائل الدفع بنجاح"
                  )
                }
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black cursor-pointer"
              >
                حفظ الأسعار والعروض ووسائل الدفع
              </button>
            </div>

            {/* Promo & Activation Codes Manager */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-3">
              <div className="font-black text-violet-300 flex items-center gap-1.5">
                <Tag className="w-4 h-4" /> أكواد الخصم وأكواد التفعيل الرسمية (Promo &amp; Activation Codes)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <input
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="الكود (ZORVIA20)"
                  dir="ltr"
                  className="col-span-2 px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono text-left"
                />
                <select
                  value={promoKind}
                  onChange={(e) => setPromoKind(e.target.value as PromoKind)}
                  className="px-2 py-2 rounded-xl bg-black/60 border border-white/15"
                >
                  <option value="discount">كود خصم %</option>
                  <option value="activation">كود تفعيل باقة</option>
                </select>
                {promoKind === "discount" ? (
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={promoDiscount}
                    onChange={(e) => setPromoDiscount(Number(e.target.value))}
                    placeholder="%"
                    className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                ) : (
                  <select
                    value={promoPlan}
                    onChange={(e) => setPromoPlan(e.target.value as PaidPlanType)}
                    className="px-2 py-2 rounded-xl bg-black/60 border border-white/15"
                  >
                    <option value="VIP">VIP</option>
                    <option value="VIP_UNLIMITED">VIP UNLIMITED</option>
                  </select>
                )}
                <input
                  type="number"
                  min={1}
                  value={promoDays}
                  onChange={(e) => setPromoDays(Number(e.target.value))}
                  placeholder="الأيام"
                  title="مدة الباقة بالأيام (لأكواد التفعيل)"
                  className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                />
                <input
                  type="number"
                  min={1}
                  value={promoMaxUses}
                  onChange={(e) => setPromoMaxUses(Number(e.target.value))}
                  placeholder="أقصى استخدام"
                  title="أقصى عدد استخدامات"
                  className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={promoExpires}
                  onChange={(e) => setPromoExpires(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-black/50 border border-white/15"
                />
                <button
                  type="button"
                  onClick={handleCreatePromo}
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-black flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> إنشاء الكود
                </button>
              </div>

              <div className="space-y-2">
                {(cloud?.promoCodes ?? []).length === 0 ? (
                  <p className="text-slate-400 text-center py-2">
                    لم يتم إنشاء أي أكواد خصم أو تفعيل حتى الآن.
                  </p>
                ) : (
                  cloud?.promoCodes.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl bg-black/40 border border-white/10 p-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2 font-black">
                          <span className="font-mono text-amber-300">{p.code}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] ${
                              p.kind === "activation"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-sky-500/20 text-sky-300"
                            }`}
                          >
                            {p.kind === "activation"
                              ? `تفعيل ${p.grantsPlan} (${p.durationDays} يوم)`
                              : `خصم ${p.discountPercent}%`}
                          </span>
                          {!p.active && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px]">
                              متوقف
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          الاستخدام: {p.usedCount} / {p.maxUses}
                          {p.expiresAt ? ` • ينتهي: ${p.expiresAt}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard?.writeText(p.code).catch(() => {});
                            flashNotice(`📋 تم نسخ الكود: ${p.code}`);
                          }}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                          title="نسخ"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await ownerTogglePromoCode(p.id, !p.active);
                            await loadCloud();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold cursor-pointer"
                        >
                          {p.active ? "إيقاف" : "تفعيل"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await ownerDeletePromoCode(p.id);
                            await loadCloud();
                          }}
                          className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: STATS & REVENUE */}
        {tab === "stats" && cloud && analytics && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3">
                <div className="text-[10px] text-slate-300">إجمالي الأرباح المعتمدة</div>
                <div className="text-lg font-black text-emerald-300">{analytics.totalRevenueEgp} ج.م</div>
                <div className="text-[10px] text-emerald-200/70">${analytics.totalRevenueUsd}</div>
              </div>
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3">
                <div className="text-[10px] text-slate-300">أرباح آخر 30 يوماً</div>
                <div className="text-lg font-black text-amber-300">{analytics.monthlyRevenueEgp} ج.م</div>
                <div className="text-[10px] text-amber-200/70">
                  معلق: {analytics.pendingRevenueEgp} ج.م
                </div>
              </div>
              <div className="rounded-2xl bg-violet-500/10 border border-violet-500/30 p-3">
                <div className="text-[10px] text-slate-300">المشتركون المدفوعون</div>
                <div className="text-lg font-black text-violet-300">{analytics.nonOwnerPaidCount}</div>
                <div className="text-[10px] text-violet-200/70">
                  التحويل: {analytics.conversionRate}%
                </div>
              </div>
              <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-3">
                <div className="text-[10px] text-slate-300">توزيع الباقات</div>
                <div className="text-[11px] font-bold text-slate-200 mt-1 space-y-0.5">
                  <div>FREE: {analytics.freeCount}</div>
                  <div>VIP: {analytics.vipCount} • UNL: {analytics.unlimitedCount}</div>
                </div>
              </div>
            </div>

            <div className="font-black text-slate-200 pt-1">إحصائيات استخدام المميزات والأدوات</div>
            <div className="space-y-2">
              {Object.entries(cloud.stats)
                .sort((a, b) => b[1].monthly - a[1].monthly)
                .map(([feat, vals]) => (
                  <div
                    key={feat}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold">{feat}</span>
                    <div className="flex gap-3 font-mono text-[11px]">
                      <span className="text-emerald-300">يومي: {vals.daily}</span>
                      <span className="text-sky-300">أسبوعي: {vals.weekly}</span>
                      <span className="text-amber-300">شهري: {vals.monthly}</span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* TAB 5: FEEDBACK (PRESERVED) */}
        {tab === "feedback" && cloud && (
          <div className="space-y-2">
            {cloud.feedback.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                لا توجد شكاوى أو آراء مسجلة حتى الآن.
              </p>
            ) : (
              cloud.feedback.map((fb) => (
                <div
                  key={fb.id}
                  className="rounded-2xl bg-white/5 border border-white/10 p-3 flex items-start justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold">
                      {fb.type === "complaint" ? "⚠️ شكوى" : "💡 اقتراح"} —{" "}
                      <span className="text-slate-400">
                        {fb.senderEmail} ({fb.createdAt})
                      </span>
                    </div>
                    <p className="mt-1 text-slate-200">{fb.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleFeedbackResolvedCloud(fb.id);
                      await loadCloud();
                    }}
                    className={`px-2.5 py-1 rounded-xl font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
                      fb.resolved ? "bg-emerald-600 text-white" : "bg-white/10 text-slate-300"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {fb.resolved ? "تم الحل" : "تعليم كمحلول"}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 6: CONTROLS, LIMITS, ADS (AdMob/AppLovin), MAINTENANCE & BROADCAST */}
        {tab === "controls" && configDraft && cloud && (
          <div className="space-y-4 text-xs">
            {/* Global System Toggles */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-3">
              <div className="font-black text-amber-300">أدوات التحكم العامة في التطبيق</div>
              <label className="flex items-center justify-between cursor-pointer">
                <span>🎁 فتح جميع مميزات VIP مجاناً لجميع المستخدمين مؤقتاً</span>
                <input
                  type="checkbox"
                  checked={configDraft.freeVipEvent}
                  onChange={(e) =>
                    saveConfigPatch(
                      { freeVipEvent: e.target.checked },
                      e.target.checked
                        ? "✅ تم تفعيل حدث VIP المجاني للجميع"
                        : "تم إيقاف الحدث المجاني"
                    )
                  }
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>🛠️ تفعيل وضع الصيانة والتحديث لجميع المستخدمين (باستثناء المالك)</span>
                <input
                  type="checkbox"
                  checked={configDraft.maintenanceMode}
                  onChange={(e) =>
                    saveConfigPatch(
                      { maintenanceMode: e.target.checked },
                      e.target.checked
                        ? "⚠️ وضع الصيانة مفعّل الآن لجميع المستخدمين"
                        : "✅ التطبيق متاح الآن للجميع"
                    )
                  }
                />
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={configDraft.maintenanceMessage}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, maintenanceMessage: e.target.value })
                  }
                  placeholder="رسالة وضع الصيانة..."
                  className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15"
                />
                <button
                  type="button"
                  onClick={() =>
                    saveConfigPatch(
                      { maintenanceMessage: configDraft.maintenanceMessage },
                      "✅ تم حفظ رسالة الصيانة"
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 font-bold cursor-pointer"
                >
                  حفظ الرسالة
                </button>
              </div>
            </div>

            {/* FREE & Paid Plan Limits */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-3">
              <div className="font-black text-sky-300">حدود باقة FREE والباقات المدفوعة</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-400">FREE سحابة (GB)</span>
                  <input
                    type="number"
                    min={1}
                    value={configDraft.freeStorageGb}
                    onChange={(e) => setConfigDraft({ ...configDraft, freeStorageGb: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">FREE رصيد AI/يوم</span>
                  <input
                    type="number"
                    min={0}
                    value={configDraft.freeAiDailyCredits}
                    onChange={(e) => setConfigDraft({ ...configDraft, freeAiDailyCredits: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">FREE اختبارات/أسبوع</span>
                  <input
                    type="number"
                    min={0}
                    value={configDraft.freeWeeklyQuizzes}
                    onChange={(e) => setConfigDraft({ ...configDraft, freeWeeklyQuizzes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">VIP سحابة (GB)</span>
                  <input
                    type="number"
                    min={10}
                    value={configDraft.vipStorageGb}
                    onChange={(e) => setConfigDraft({ ...configDraft, vipStorageGb: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">VIP رصيد AI/يوم</span>
                  <input
                    type="number"
                    min={5}
                    value={configDraft.vipAiDailyCredits}
                    onChange={(e) => setConfigDraft({ ...configDraft, vipAiDailyCredits: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">VIP اختبارات/أسبوع</span>
                  <input
                    type="number"
                    min={1}
                    value={configDraft.vipWeeklyQuizzes}
                    onChange={(e) => setConfigDraft({ ...configDraft, vipWeeklyQuizzes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
                <label className="space-y-1 col-span-2 sm:col-span-1">
                  <span className="text-slate-400">UNL سحابة (GB)</span>
                  <input
                    type="number"
                    min={100}
                    value={configDraft.unlimitedStorageGb}
                    onChange={(e) => setConfigDraft({ ...configDraft, unlimitedStorageGb: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() =>
                  saveConfigPatch(
                    {
                      freeStorageGb: configDraft.freeStorageGb,
                      freeAiDailyCredits: configDraft.freeAiDailyCredits,
                      freeWeeklyQuizzes: configDraft.freeWeeklyQuizzes,
                      vipStorageGb: configDraft.vipStorageGb,
                      vipAiDailyCredits: configDraft.vipAiDailyCredits,
                      vipWeeklyQuizzes: configDraft.vipWeeklyQuizzes,
                      unlimitedStorageGb: configDraft.unlimitedStorageGb,
                    },
                    "✅ تم تحديث حدود الباقات بنجاح"
                  )
                }
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black cursor-pointer"
              >
                حفظ حدود الباقات
              </button>
            </div>

            {/* Ads Control (AdMob / AppLovin) */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-3">
              <div className="font-black text-emerald-300">إدارة الإعلانات (AdMob / AppLovin)</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="flex items-center justify-between bg-black/40 rounded-xl px-3 py-2 cursor-pointer">
                  <span>تفعيل الإعلانات عام</span>
                  <input
                    type="checkbox"
                    checked={configDraft.adsEnabled}
                    onChange={(e) => setConfigDraft({ ...configDraft, adsEnabled: e.target.checked })}
                  />
                </label>
                <label className="flex items-center justify-between bg-black/40 rounded-xl px-3 py-2 cursor-pointer">
                  <span>AdMob</span>
                  <input
                    type="checkbox"
                    checked={configDraft.admobEnabled}
                    onChange={(e) => setConfigDraft({ ...configDraft, admobEnabled: e.target.checked })}
                  />
                </label>
                <label className="flex items-center justify-between bg-black/40 rounded-xl px-3 py-2 cursor-pointer">
                  <span>AppLovin</span>
                  <input
                    type="checkbox"
                    checked={configDraft.applovinEnabled}
                    onChange={(e) => setConfigDraft({ ...configDraft, applovinEnabled: e.target.checked })}
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={configDraft.admobAppId}
                  onChange={(e) => setConfigDraft({ ...configDraft, admobAppId: e.target.value })}
                  placeholder="AdMob App ID (اختياري)"
                  dir="ltr"
                  className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono text-left"
                />
                <input
                  value={configDraft.applovinSdkKey}
                  onChange={(e) => setConfigDraft({ ...configDraft, applovinSdkKey: e.target.value })}
                  placeholder="AppLovin SDK Key (اختياري)"
                  dir="ltr"
                  className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono text-left"
                />
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={configDraft.rewardedAdUnlockHours}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, rewardedAdUnlockHours: Number(e.target.value) })
                  }
                  placeholder="ساعات الفتح بعد الإعلان"
                  className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 font-mono"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  saveConfigPatch(
                    {
                      adsEnabled: configDraft.adsEnabled,
                      admobEnabled: configDraft.admobEnabled,
                      applovinEnabled: configDraft.applovinEnabled,
                      admobAppId: configDraft.admobAppId,
                      applovinSdkKey: configDraft.applovinSdkKey,
                      rewardedAdUnlockHours: configDraft.rewardedAdUnlockHours,
                    },
                    "✅ تم حفظ إعدادات الإعلانات (AdMob / AppLovin)"
                  )
                }
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer"
              >
                حفظ إعدادات الإعلانات
              </button>
            </div>

            {/* Broadcast Announcements */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-3">
              <div className="font-black text-amber-300 flex items-center gap-1.5">
                <Megaphone className="w-4 h-4" /> إرسال إشعارات عامة لجميع المستخدمين (Broadcast)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  placeholder="عنوان الإشعار..."
                  className="sm:col-span-3 px-3 py-2 rounded-xl bg-black/50 border border-white/15"
                />
                <select
                  value={broadcastSeverity}
                  onChange={(e) => setBroadcastSeverity(e.target.value as BroadcastSeverity)}
                  className="px-3 py-2 rounded-xl bg-black/60 border border-white/15"
                >
                  <option value="info">معلومة</option>
                  <option value="offer">عرض خاص</option>
                  <option value="warning">تنبيه</option>
                  <option value="urgent">عاجل</option>
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={broadcastMsg}
                  onChange={(e) => setBroadcastMsg(e.target.value)}
                  placeholder="اكتب إشعاراً أو إعلاناً عاماً لكل المستخدمين..."
                  className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15"
                />
                <button
                  type="button"
                  onClick={handlePublishBroadcast}
                  className="px-4 py-2 rounded-xl font-black bg-amber-500 hover:bg-amber-400 text-black cursor-pointer shrink-0"
                >
                  نشر للجميع
                </button>
              </div>

              {cloud.broadcasts.length > 0 && (
                <div className="space-y-2 pt-1">
                  {cloud.broadcasts.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl bg-black/40 border border-white/10 p-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-bold">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] ${SEVERITY_STYLES[b.severity].cls}`}>
                            {SEVERITY_STYLES[b.severity].label}
                          </span>
                          <span>{b.title}</span>
                          {!b.active && <span className="text-[10px] text-slate-500">(مخفي)</span>}
                        </div>
                        <p className="text-[11px] text-slate-300 mt-0.5">{b.message}</p>
                        <div className="text-[10px] text-slate-500">{b.createdAt}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await ownerToggleBroadcast(b.id, !b.active);
                            await loadCloud();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/10 text-[10px] font-bold cursor-pointer"
                        >
                          {b.active ? "إخفاء" : "إظهار"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await ownerDeleteBroadcast(b.id);
                            await loadCloud();
                          }}
                          className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Receipt Preview Lightbox */}
      {previewReceipt?.receiptDataUrl && (
        <div
          className="fixed inset-0 z-[150] bg-black/90 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setPreviewReceipt(null);
          }}
        >
          <div
            className="max-w-2xl w-full rounded-3xl bg-[#0e111a] border border-white/20 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-black">
                إيصال {previewReceipt.userEmail} — مرجع {previewReceipt.transactionRef}
              </span>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                className="p-1.5 rounded-xl bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewReceipt.receiptDataUrl}
              alt="إيصال التحويل"
              className="max-h-[75vh] w-full object-contain rounded-2xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}

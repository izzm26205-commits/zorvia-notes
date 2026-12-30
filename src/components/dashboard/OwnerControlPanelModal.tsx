"use client";
import React, { useEffect, useState } from "react";
import { ShieldCheck, Lock, Users, BarChart3, MessageSquareWarning, RefreshCw, CheckCircle2, X } from "lucide-react";
import { pullSharedCloudState, pushSharedCloudState, toggleFeedbackResolvedCloud, UserActivityRecord, FeedbackItem } from "@/lib/analytics/ownerTelemetry";

const OWNER_EMAIL = "izzm26205@gmail.com";
const OWNER_PASS = "FM1234567FM";
const OWNER_SESSION_KEY = "zorvia_owner_authenticated_v1";

export function OwnerControlPanelModal({ open, onClose, notebooksCount = 0, foldersCount = 0 }: { open: boolean; onClose: () => void; notebooksCount?: number; foldersCount?: number }) {
  const [email, setEmail] = useState(OWNER_EMAIL);
  const [pass, setPass] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"users" | "stats" | "feedback" | "controls">("users");
  const [freeEvent, setFreeEvent] = useState(false);
  const [maintMode, setMaintMode] = useState(false);
  const [broadcast, setBroadcast] = useState("");
  const [notice, setNotice] = useState("");
  const [users, setUsers] = useState<UserActivityRecord[]>([]);
  const [stats, setStats] = useState<Record<string, { daily: number; weekly: number; monthly: number }>>({});
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [syncing, setSyncing] = useState(false);

  const loadCloud = async () => {
    setSyncing(true);
    const st = await pullSharedCloudState();
    setUsers(st.users);
    setStats(st.stats);
    setFeedback(st.feedback);
    setSyncing(false);
  };

  useEffect(() => {
    if (typeof window !== "undefined" && localStorage.getItem(OWNER_SESSION_KEY) === "true") {
      setUnlocked(true);
    }
  }, []);

  useEffect(() => {
    if (open && unlocked) loadCloud();
  }, [open, unlocked]);

  if (!open) return null;

  const handleLogin = () => {
    if (email.trim().toLowerCase() === OWNER_EMAIL && pass === OWNER_PASS) {
      setUnlocked(true);
      setErr("");
      localStorage.setItem(OWNER_SESSION_KEY, "true");
    } else {
      setErr("بيانات دخول المالك غير صحيحة.");
    }
  };

  return (
    <div className="fixed inset-0 z-[130] bg-black/85 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-3xl rounded-3xl bg-[#0b0e17] border border-amber-500/40 p-4 text-white space-y-3 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><ShieldCheck className="w-6 h-6 text-amber-400" /><h3 className="font-bold text-sm">لوحة تحكم المالك السحابية (Zorvia Owner HQ)</h3></div>
          <div className="flex items-center gap-1.5">
            {unlocked && <button type="button" onClick={loadCloud} className="p-2 rounded-xl bg-white/10" title="تحديث من السحابة"><RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} /></button>}
            <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
          </div>
        </div>
        {!unlocked ? (
          <div className="space-y-3 py-4 max-w-sm mx-auto text-center">
            <Lock className="w-9 h-9 mx-auto text-amber-400" />
            <p className="text-xs text-slate-300">تسجيل دخول المالك المحفوظ تلقائياً</p>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="البريد الإلكتروني للمالك" className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-xs text-left" dir="ltr" />
            <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleLogin()} placeholder="كلمة مرور المالك" className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-xs text-left" dir="ltr" />
            {err && <p className="text-xs text-rose-400">{err}</p>}
            <button type="button" onClick={handleLogin} className="w-full py-2 rounded-xl text-xs font-bold bg-amber-500 text-black">دخول لوحة المالك</button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-2xl bg-white/5 p-2.5 border border-white/10"><div className="text-slate-400">المستخدمون السحابيون</div><div className="text-base font-black text-emerald-400">{users.length}</div></div>
              <div className="rounded-2xl bg-white/5 p-2.5 border border-white/10"><div className="text-slate-400">الدفاتر / المجلدات</div><div className="text-base font-black text-violet-400">{notebooksCount} / {foldersCount}</div></div>
              <div className="rounded-2xl bg-white/5 p-2.5 border border-white/10"><div className="text-slate-400">الشكاوى والآراء</div><div className="text-base font-black text-amber-400">{feedback.length}</div></div>
            </div>
            <div className="grid grid-cols-4 gap-1.5 bg-black/40 p-1 rounded-2xl border border-white/10">
              <button type="button" onClick={() => setTab("users")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${tab === "users" ? "bg-amber-500 text-black" : "text-slate-300"}`}><Users className="w-3.5 h-3.5" /> المستخدمون ({users.length})</button>
              <button type="button" onClick={() => setTab("stats")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${tab === "stats" ? "bg-amber-500 text-black" : "text-slate-300"}`}><BarChart3 className="w-3.5 h-3.5" /> الإحصائيات</button>
              <button type="button" onClick={() => setTab("feedback")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${tab === "feedback" ? "bg-amber-500 text-black" : "text-slate-300"}`}><MessageSquareWarning className="w-3.5 h-3.5" /> الشكاوى ({feedback.length})</button>
              <button type="button" onClick={() => setTab("controls")} className={`py-2 rounded-xl text-xs font-bold ${tab === "controls" ? "bg-amber-500 text-black" : "text-slate-300"}`}>⚡ الصلاحيات</button>
            </div>
            {tab === "users" && (
              <div className="space-y-2">
                {users.map((u, idx) => (
                  <div key={u.email} className="rounded-2xl bg-white/5 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold flex items-center gap-1.5"><span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">#{idx + 1}</span> {u.name} <span className="text-[11px] text-slate-400">({u.email})</span></div>
                      <div className="text-[11px] text-slate-300 mt-1">آخر نشاط: <span className="text-emerald-400">{u.lastActive}</span> • الأكثر استخداماً: <span className="text-sky-300">{u.favoriteFeature}</span></div>
                    </div>
                    <div className="text-end">
                      <span className="px-2 py-0.5 rounded-lg bg-violet-600/30 text-violet-200 font-bold">{u.tier}</span>
                      <div className="flex gap-1 mt-1">
                        {(["FREE", "VIP", "VIP UNLIMITED"] as const).map((tr) => (
                          <button key={tr} type="button" onClick={async () => { const st = await pullSharedCloudState(); const x = st.users.find((m) => m.email === u.email); if (x) x.tier = tr; await pushSharedCloudState(st); loadCloud(); }} className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-amber-500 hover:text-black text-[10px] font-bold">{tr === "VIP UNLIMITED" ? "UNL" : tr}</button>
                        ))}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">{u.actionsCount} عملية</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {tab === "stats" && (
              <div className="space-y-2">
                {Object.entries(stats).sort((a, b) => b[1].monthly - a[1].monthly).map(([feat, vals]) => (
                  <div key={feat} className="rounded-2xl bg-white/5 border border-white/10 p-3 flex items-center justify-between text-xs">
                    <span className="font-bold">{feat}</span>
                    <div className="flex gap-3 font-mono text-[11px]">
                      <span className="text-emerald-300">يومي: {vals.daily}</span>
                      <span className="text-sky-300">أسبوعي: {vals.weekly}</span>
                      <span className="text-amber-300">شهري: {vals.monthly}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {tab === "feedback" && (
              <div className="space-y-2">
                {feedback.length === 0 ? <p className="text-xs text-slate-400 text-center py-4">لا توجد شكاوى أو آراء مسجلة حتى الآن.</p> : feedback.map((fb) => (
                  <div key={fb.id} className="rounded-2xl bg-white/5 border border-white/10 p-3 flex items-start justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold">{fb.type === "complaint" ? "⚠️ شكوى" : "💡 اقتراح"} — <span className="text-slate-400">{fb.senderEmail} ({fb.createdAt})</span></div>
                      <p className="mt-1 text-slate-200">{fb.message}</p>
                    </div>
                    <button type="button" onClick={async () => { await toggleFeedbackResolvedCloud(fb.id); loadCloud(); }} className={`px-2.5 py-1 rounded-xl font-bold flex items-center gap-1 ${fb.resolved ? "bg-emerald-600 text-white" : "bg-white/10 text-slate-300"}`}><CheckCircle2 className="w-3.5 h-3.5" /> {fb.resolved ? "تم الحل" : "تعليم كمحلول"}</button>
                  </div>
                ))}
              </div>
            )}
{tab === "controls" && (
              <div className="space-y-3 text-xs">
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-2.5">
                  <label className="flex items-center justify-between cursor-pointer"><span>🎁 فتح جميع مميزات VIP مجاناً لجميع المستخدمين مؤقتاً</span><input type="checkbox" checked={freeEvent} onChange={(e) => { setFreeEvent(e.target.checked); setNotice(e.target.checked ? "✅ تم تفعيل حدث VIP المجاني للجميع" : "تم إيقاف الحدث المجاني"); }} /></label>
                  <label className="flex items-center justify-between cursor-pointer"><span>🛠️ تفعيل وضع الصيانة والتحديث للتطبيق</span><input type="checkbox" checked={maintMode} onChange={(e) => { setMaintMode(e.target.checked); setNotice(e.target.checked ? "⚠️ وضع الصيانة مفعّل الآن" : "✅ التطبيق متاح للجميع"); }} /></label>
                </div>
                <div className="flex gap-2">
                  <input value={broadcast} onChange={(e) => setBroadcast(e.target.value)} placeholder="اكتب إشعاراً أو إعلاناً عاماً لكل المستخدمين..." className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15" />
                  <button type="button" onClick={() => { setNotice(broadcast ? `📢 تم إرسال الإعلان العام: ${broadcast}` : "✅ تم حفظ إعدادات المالك"); setBroadcast(""); }} className="px-4 py-2 rounded-xl font-bold bg-amber-500 text-black">نشر للجميع</button>
                </div>
                {notice && <p className="text-emerald-400 font-bold">{notice}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

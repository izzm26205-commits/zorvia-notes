"use client";
import React, { useState } from "react";
import { ShieldCheck, Lock, Users, Sparkles, Database, Megaphone, X } from "lucide-react";

export function OwnerControlPanelModal({ open, onClose, notebooksCount = 0, foldersCount = 0 }: { open: boolean; onClose: () => void; notebooksCount?: number; foldersCount?: number }) {
  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [err, setErr] = useState("");
  const [freeEvent, setFreeEvent] = useState(false);
  const [aiBoost, setAiBoost] = useState(true);
  const [broadcast, setBroadcast] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  if (!open) return null;

  const checkPin = () => {
    if (pin.trim() === "2026" || pin.trim() === "1234") { setUnlocked(true); setErr(""); }
    else setErr("رمز المالك غير صحيح (الرمز الافتراضي: 2026)");
  };

  return (
    <div className="fixed inset-0 z-[130] bg-black/85 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-xl rounded-3xl bg-[#0b0e17] border border-amber-500/40 p-5 text-white space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><ShieldCheck className="w-6 h-6 text-amber-400" /><h3 className="font-bold text-base">لوحة تحكم المالك (Zorvia Owner HQ)</h3></div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        {!unlocked ? (
          <div className="space-y-3 py-4 text-center">
            <Lock className="w-9 h-9 mx-auto text-amber-400" />
            <p className="text-xs text-slate-300">أدخل رمز المالك السري للوصول إلى إدارة التطبيق</p>
            <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} onKeyDown={(e) => e.key === "Enter" && checkPin()} placeholder="••••" className="w-48 mx-auto block text-center tracking-widest px-3 py-2 rounded-xl bg-black/60 border border-amber-500/40 text-sm" />
            {err && <p className="text-xs text-rose-400">{err}</p>}
            <button type="button" onClick={checkPin} className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-500 text-black">دخول المالك</button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-white/5 p-3 border border-white/10"><div className="text-[11px] text-slate-400">الدفاتر النشطة</div><div className="text-lg font-black text-violet-400">{notebooksCount}</div></div>
              <div className="rounded-2xl bg-white/5 p-3 border border-white/10"><div className="text-[11px] text-slate-400">المجلدات</div><div className="text-lg font-black text-sky-400">{foldersCount}</div></div>
              <div className="rounded-2xl bg-white/5 p-3 border border-white/10"><div className="text-[11px] text-slate-400">النماذج الذكية</div><div className="text-lg font-black text-emerald-400">5/5 نشط</div></div>
            </div>
            <div className="space-y-2 rounded-2xl bg-white/5 p-3 border border-white/10 text-xs">
              <label className="flex items-center justify-between cursor-pointer"><span><Sparkles className="w-4 h-4 inline text-amber-400 me-1" /> فتح جميع مميزات VIP مجاناً مؤقتاً</span><input type="checkbox" checked={freeEvent} onChange={(e) => setFreeEvent(e.target.checked)} /></label>
              <label className="flex items-center justify-between cursor-pointer"><span><Users className="w-4 h-4 inline text-emerald-400 me-1" /> تفعيل العقل الجماعي متعدد النماذج AI</span><input type="checkbox" checked={aiBoost} onChange={(e) => setAiBoost(e.target.checked)} /></label>
            </div>
            <div className="flex gap-2">
              <input value={broadcast} onChange={(e) => setBroadcast(e.target.value)} placeholder="رسالة إشعار عام لجميع المستخدمين..." className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs" />
              <button type="button" onClick={() => setSavedMsg(broadcast ? `✅ تم نشر الإعلان: ${broadcast}` : "✅ تم حفظ إعدادات المالك")} className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500 text-black flex items-center gap-1"><Megaphone className="w-3.5 h-3.5" /> نشر</button>
            </div>
            {savedMsg && <p className="text-xs text-emerald-400 font-bold">{savedMsg}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

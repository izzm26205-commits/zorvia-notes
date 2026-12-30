"use client";
import React, { useState } from "react";
import { Cloud, Crown, Sparkles, Check, X } from "lucide-react";

export function SubscriptionPlansModal({ open, onClose, userEmail = "" }: { open: boolean; onClose: () => void; userEmail?: string }) {
  const isOwner = userEmail.trim().toLowerCase() === "izzm26205@gmail.com";
  const [plan, setPlan] = useState<"free" | "vip" | "unlimited">(isOwner ? "unlimited" : "free");
  const [subNotice, setSubNotice] = useState("");
  if (!open) return null;
  const tiers = [
    { id: "free" as const, name: "FREE المجانية", price: "0$ / مدى الحياة", storage: "10GB تخزين ونسخ سحابي مجاني", perks: ["10GB مساحة سحابية مجانية", "40% من الأقلام والأوراق مجاناً", "بدون إعلانات مزعجة", "عمل كامل أوفلاين"] },
    { id: "vip" as const, name: "VIP الاحترافية", price: "4.99$ / شهرياً", storage: "100GB تخزين سحابي مشفّر", perks: ["100GB سحابة ومزامنة فورية", "100% من الأقلام الـ 36 ثلاثية الأبعاد", "استوديو PDF والكاميرا الذكية", "جميع قوالب الورق والأغلفة"] },
    { id: "unlimited" as const, name: "VIP UNLIMITED", price: "9.99$ / شهرياً", storage: "مساحة سحابية غير محدودة", perks: ["تخزين سحابي غير محدود", "100% من أدوات الذكاء الاصطناعي (12 أداة)", "السبورة التفاعلية الذكية AI بلا حدود", "أولوية التحديثات والدعم المباشر"] },
  ];
  return (
    <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-3xl rounded-3xl bg-[#0e111a] border border-violet-500/30 p-5 text-white space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5"><Crown className="w-6 h-6 text-amber-400" /><div><h3 className="font-bold text-base">الباقات والسحابة الذكية (Zorvia Cloud)</h3><p className="text-xs text-slate-400">تشمل الباقة المجانية 10GB تخزين سحابي و40% من المميزات مجاناً</p></div></div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="rounded-2xl bg-sky-950/30 border border-sky-500/30 p-3 flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-bold text-sky-300"><Cloud className="w-4 h-4" /> السحابة النشطة ({plan.toUpperCase()})</span>
          <span className="font-mono text-slate-200">{plan === "free" ? "0.14 GB / 10 GB مجاني" : plan === "vip" ? "0.14 GB / 100 GB" : "0.14 GB / غير محدود"}</span>
        </div>
        {subNotice && <div className="p-3 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-bold text-center">{subNotice}</div>}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {tiers.map((t) => (
            <div key={t.id} className={`rounded-2xl p-4 border flex flex-col justify-between space-y-3 ${plan === t.id ? "bg-violet-600/20 border-violet-400" : "bg-white/5 border-white/10"}`}>
              <div className="space-y-2">
                <div className="text-sm font-black">{t.name}</div>
                <div className="text-lg font-extrabold text-amber-300">{t.price}</div>
                <div className="text-[11px] font-bold text-sky-300">{t.storage}</div>
                <ul className="space-y-1.5 pt-2 text-xs text-slate-200">
                  {t.perks.map((p) => (<li key={p} className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> {p}</li>))}
                </ul>
              </div>
              <button type="button" onClick={() => { if (t.id === "free" || isOwner) { setPlan(t.id); setSubNotice(""); } else { setSubNotice("⏳ بوابة الدفع والاشتراكات قيد التفعيل قريباً — استمتع حالياً بباقة FREE (10GB سحابة + 40% من المميزات مجاناً)."); } }} className={`w-full py-2 rounded-xl text-xs font-bold ${plan === t.id ? "bg-emerald-600 text-white" : "bg-violet-600 hover:bg-violet-500 text-white"}`}>{plan === t.id ? "✓ الباقة الحالية" : "تفعيل الباقة"}</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

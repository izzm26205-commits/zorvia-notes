"use client";
import React, { useState } from "react";
import { MessageSquarePlus, Send, X } from "lucide-react";
import { submitUserFeedbackCloud } from "@/lib/analytics/ownerTelemetry";

export function UserFeedbackModal({ open, onClose, userEmail = "" }: { open: boolean; onClose: () => void; userEmail?: string }) {
  const [type, setType] = useState<"suggestion" | "complaint">("suggestion");
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState(false);

  if (!open) return null;
  const handleSend = async () => {
    if (!msg.trim()) return;
    await submitUserFeedbackCloud({ senderEmail: userEmail || "مستخدم التطبيق", type, message: msg.trim() });
    setSent(true);
    setMsg("");
    setTimeout(() => { setSent(false); onClose(); }, 1100);
  };

  return (
    <div className="fixed inset-0 z-[130] bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-3xl bg-[#0e111a] border border-violet-500/30 p-5 text-white space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><MessageSquarePlus className="w-5 h-5 text-violet-400" /><h3 className="font-bold text-sm">إرسال رأي أو شكوى لإدارة Zorvia</h3></div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setType("suggestion")} className={`py-2 rounded-xl text-xs font-bold ${type === "suggestion" ? "bg-violet-600 text-white" : "bg-white/10 text-slate-300"}`}>💡 اقتراح تطوير</button>
          <button type="button" onClick={() => setType("complaint")} className={`py-2 rounded-xl text-xs font-bold ${type === "complaint" ? "bg-rose-600 text-white" : "bg-white/10 text-slate-300"}`}>⚠️ إبلاغ عن شكوى</button>
        </div>
        <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} placeholder="اكتب رسالتك هنا وستصل فوراً للوحة تحكم المالك..." className="w-full p-3 rounded-2xl bg-black/50 border border-white/15 text-xs" />
        {sent ? <p className="text-xs text-emerald-400 font-bold text-center">✅ تم إرسال رسالتك بنجاح إلى المالك!</p> : (
          <button type="button" onClick={handleSend} className="w-full py-2.5 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-500 flex items-center justify-center gap-1.5"><Send className="w-3.5 h-3.5" /> إرسال الآن</button>
        )}
      </div>
    </div>
  );
}

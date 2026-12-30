"use client";
import React, { useEffect, useRef, useState } from "react";
import { Presentation, Sparkles, Eraser, Trash2, Download, X } from "lucide-react";

export function AiInteractiveWhiteboardModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [prompt, setPrompt] = useState("");
  const [color, setColor] = useState("#38bdf8");
  const [erase, setErase] = useState(false);
  const [down, setDown] = useState(false);
  const [note, setNote] = useState("اكتب أي درس أو شكل هندسي وسأرسمه لك على السبورة فوراً!");

  const clear = () => {
    const c = ref.current; if (!c) return;
    const x = c.getContext("2d"); if (!x) return;
    x.fillStyle = "#081c15"; x.fillRect(0, 0, c.width, c.height);
  };
  useEffect(() => { if (open) setTimeout(clear, 40); }, [open]);

  const drawAi = (t: string) => {
    const c = ref.current; if (!c) return; clear();
    const x = c.getContext("2d"); if (!x) return;
    const q = t.toLowerCase(); x.lineWidth = 3; x.font = "bold 15px sans-serif";
    if (q.includes("مثلث") || q.includes("فيثاغورس")) {
      x.strokeStyle = "#38bdf8"; x.beginPath(); x.moveTo(180, 90); x.lineTo(180, 300); x.lineTo(480, 300); x.closePath(); x.stroke();
      x.fillStyle = "#fde047"; x.fillText("a=3", 130, 200); x.fillText("b=4", 310, 330); x.fillText("c=5 | a²+b²=c²", 340, 185);
      setNote("📐 تم رسم مثلث فيثاغورس القائم.");
    } else if (q.includes("دائر")) {
      x.strokeStyle = "#a78bfa"; x.beginPath(); x.arc(360, 195, 110, 0, 6.29); x.stroke();
      x.strokeStyle = "#f43f5e"; x.beginPath(); x.moveTo(360, 195); x.lineTo(470, 195); x.stroke();
      x.fillStyle = "#fde047"; x.fillText("نق (r) | المحيط = 2πr", 290, 338);
      setNote("⭕ تم رسم الدائرة ونصف القطر.");
    } else {
      x.strokeStyle = "#a78bfa"; x.strokeRect(260, 160, 200, 60);
      x.fillStyle = "#fff"; x.fillText(t.slice(0, 20) || "الدرس", 295, 195);
      [["المفهوم", 80, 65], ["القوانين", 490, 65], ["أمثلة", 80, 280], ["الخلاصة", 490, 280]].forEach(([l, bx, by]) => {
        x.strokeStyle = "#38bdf8"; x.strokeRect(Number(bx), Number(by), 145, 45);
        x.beginPath(); x.moveTo(360, 190); x.lineTo(Number(bx) + 72, Number(by) + 22); x.stroke();
        x.fillStyle = "#fde047"; x.fillText(String(l), Number(bx) + 35, Number(by) + 28);
      });
      setNote("🧠 تم رسم خريطة ذهنية تفاعلية للدرس.");
    }
  };

  if (!open) return null;
  const pt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 720, y: ((e.clientY - r.top) / r.height) * 380 };
  };
  return (
    <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-3xl rounded-3xl bg-[#0e111a] border border-emerald-500/30 p-4 text-white space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><Presentation className="w-5 h-5 text-emerald-400" /><h3 className="font-bold text-sm">السبورة التفاعلية الذكية بالـ AI</h3></div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["مثلث فيثاغورس القائم", "الدائرة ونصف القطر", "خريطة ذهنية للدرس"].map((tp) => (
            <button key={tp} type="button" onClick={() => { setPrompt(tp); drawAi(tp); }} className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-emerald-600/20 text-emerald-300 border border-emerald-500/30">{tp}</button>
          ))}
        </div>
        <div className="flex gap-2">
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="اطلب رسم شكل هندسي أو درس..." className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs" />
          <button type="button" onClick={() => drawAi(prompt)} className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> ارسم بالـ AI</button>
        </div>
        <canvas ref={ref} width={720} height={380} onPointerDown={(e) => { setDown(true); const p = pt(e); const x = ref.current?.getContext("2d"); if (x) { x.beginPath(); x.moveTo(p.x, p.y); } }} onPointerMove={(e) => { if (!down) return; const p = pt(e); const x = ref.current?.getContext("2d"); if (x) { x.strokeStyle = erase ? "#081c15" : color; x.lineWidth = erase ? 22 : 3; x.lineCap = "round"; x.lineTo(p.x, p.y); x.stroke(); } }} onPointerUp={() => setDown(false)} className="w-full rounded-2xl border border-emerald-500/30 touch-none cursor-crosshair" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {["#38bdf8", "#fde047", "#f43f5e", "#ffffff"].map((c) => (<button key={c} type="button" onClick={() => { setErase(false); setColor(c); }} style={{ backgroundColor: c }} className="w-6 h-6 rounded-full border border-white/40" />))}
            <button type="button" onClick={() => setErase((v) => !v)} className={`px-2.5 py-1 rounded-xl text-xs font-bold ${erase ? "bg-rose-600" : "bg-white/10"}`}><Eraser className="w-3.5 h-3.5 inline" /> ممحاة</button>
            <button type="button" onClick={clear} className="px-2.5 py-1 rounded-xl text-xs font-bold bg-white/10"><Trash2 className="w-3.5 h-3.5 inline" /> مسح</button>
          </div>
          <span className="text-[11px] text-emerald-300">{note}</span>
        </div>
      </div>
    </div>
  );
}

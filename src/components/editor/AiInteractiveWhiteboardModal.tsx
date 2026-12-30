"use client";
import React, { useEffect, useRef, useState } from "react";
import { Presentation, Sparkles, Eraser, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { ACADEMIC_STAGES, AcademicStage, runMultiModelEnsemble, speakAsHumanTeacher, stopTeacherVoice } from "@/lib/ai/zorviaMultiAiEngine";

export function AiInteractiveWhiteboardModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [prompt, setPrompt] = useState("");
  const [stage, setStage] = useState<AcademicStage>("secondary");
  const [color, setColor] = useState("#38bdf8");
  const [erase, setErase] = useState(false);
  const [down, setDown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [explanation, setExplanation] = useState("اختر مرحلتك الدراسية واكتب أي درس وسأرسمه وأشرحه بالصوت فوراً!");
  const [modelsUsed, setModelsUsed] = useState<string[]>(["Zorvia Local Core"]);

  const clear = () => {
    const c = ref.current; if (!c) return;
    const x = c.getContext("2d"); if (!x) return;
    x.fillStyle = "#081c15"; x.fillRect(0, 0, c.width, c.height);
  };
  useEffect(() => { if (open) setTimeout(clear, 40); else stopTeacherVoice(); }, [open]);

  const drawDiagram = (t: string) => {
    const c = ref.current; if (!c) return ""; clear();
    const x = c.getContext("2d"); if (!x) return "";
    const q = t.toLowerCase(); x.lineWidth = 3; x.font = "bold 15px sans-serif";
    if (q.includes("مثلث") || q.includes("فيثاغورس") || q.includes("triangle")) {
      x.strokeStyle = "#38bdf8"; x.beginPath(); x.moveTo(180, 90); x.lineTo(180, 300); x.lineTo(480, 300); x.closePath(); x.stroke();
      x.fillStyle = "#fde047"; x.fillText("a = 3", 120, 200); x.fillText("b = 4", 310, 330); x.fillText("c = 5 | a² + b² = c²", 340, 185);
      return "نظرية فيثاغورس في المثلث القائم الزاوية تنص على أن مربع طول الوتر يساوي مجموع مربعي طولي الضلعين القائمين.";
    }
    x.strokeStyle = "#a78bfa"; x.strokeRect(250, 160, 220, 60);
    x.fillStyle = "#fff"; x.fillText(t.slice(0, 22) || "الدرس", 280, 195);
    [["التعريف", 65, 65], ["القوانين", 480, 65], ["أمثلة", 65, 280], ["الخلاصة", 480, 280]].forEach(([l, bx, by]) => {
      x.strokeStyle = "#38bdf8"; x.strokeRect(Number(bx), Number(by), 165, 45);
      x.beginPath(); x.moveTo(360, 190); x.lineTo(Number(bx) + 82, Number(by) + 22); x.stroke();
      x.fillStyle = "#fde047"; x.fillText(String(l), Number(bx) + 35, Number(by) + 28);
    });
    return `شرح درس ${t}: نستعرض أولاً التعريف الأساسي، ثم القوانين، يليها الأمثلة التطبيقية والخلاصة.`;
  };

  const handleTeach = async (topicText: string) => {
    const cleanTopic = topicText.trim(); if (!cleanTopic) return;
    setLoading(true);
    const localSpeech = drawDiagram(cleanTopic);
    const res = await runMultiModelEnsemble({ topic: cleanTopic, stage, localFallback: localSpeech });
    setExplanation(res.answer); setModelsUsed(res.activeModels); setLoading(false);
    setSpeaking(true); speakAsHumanTeacher(res.answer, () => setSpeaking(false));
  };

  if (!open) return null;
  const pt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 720, y: ((e.clientY - r.top) / r.height) * 380 };
  };
  return (
    <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-3xl rounded-3xl bg-[#0e111a] border border-emerald-500/30 p-4 text-white space-y-3 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><Presentation className="w-5 h-5 text-emerald-400" /><h3 className="font-bold text-sm">السبورة التفاعلية والمعلم الصوتي AI</h3></div>
          <select value={stage} onChange={(e) => setStage(e.target.value as AcademicStage)} className="px-2.5 py-1 rounded-xl bg-black/60 border border-white/15 text-xs text-emerald-300 font-bold">
            {ACADEMIC_STAGES.map((st) => (<option key={st.id} value={st.id}>{st.label}</option>))}
          </select>
          <button type="button" onClick={() => { stopTeacherVoice(); onClose(); }} className="p-1.5 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex gap-2">
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="اكتب الدرس أو السؤال بأي لغة..." className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs" />
          <button type="button" disabled={loading} onClick={() => handleTeach(prompt)} className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> {loading ? "جاري الشرح..." : "ارسم واشرح"}</button>
        </div>
        <canvas ref={ref} width={720} height={340} onPointerDown={(e) => { setDown(true); const p = pt(e); const x = ref.current?.getContext("2d"); if (x) { x.beginPath(); x.moveTo(p.x, p.y); } }} onPointerMove={(e) => { if (!down) return; const p = pt(e); const x = ref.current?.getContext("2d"); if (x) { x.strokeStyle = erase ? "#081c15" : color; x.lineWidth = erase ? 22 : 3; x.lineCap = "round"; x.lineTo(p.x, p.y); x.stroke(); } }} onPointerUp={() => setDown(false)} className="w-full rounded-2xl border border-emerald-500/30 touch-none cursor-crosshair" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {["#38bdf8", "#fde047", "#f43f5e", "#ffffff"].map((c) => (<button key={c} type="button" onClick={() => { setErase(false); setColor(c); }} style={{ backgroundColor: c }} className="w-6 h-6 rounded-full border border-white/40" />))}
            <button type="button" onClick={() => setErase((v) => !v)} className={`px-2.5 py-1 rounded-xl text-xs font-bold ${erase ? "bg-rose-600" : "bg-white/10"}`}><Eraser className="w-3.5 h-3.5 inline" /> ممحاة</button>
            <button type="button" onClick={clear} className="px-2.5 py-1 rounded-xl text-xs font-bold bg-white/10"><Trash2 className="w-3.5 h-3.5 inline" /> مسح</button>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => { setSpeaking(true); speakAsHumanTeacher(explanation, () => setSpeaking(false)); }} className="px-2.5 py-1 rounded-xl text-xs font-bold bg-sky-600 flex items-center gap-1"><Volume2 className="w-3.5 h-3.5" /> {speaking ? "يشرح الآن..." : "استمع للشرح"}</button>
            <button type="button" onClick={() => { stopTeacherVoice(); setSpeaking(false); }} className="px-2.5 py-1 rounded-xl text-xs font-bold bg-white/10"><VolumeX className="w-3.5 h-3.5" /></button>
          </div>
        </div>
        <div className="rounded-2xl bg-emerald-950/30 border border-emerald-500/30 p-3 space-y-1">
          <div className="text-[10px] font-bold text-emerald-300">النماذج النشطة: {modelsUsed.join(" + ")}</div>
          <p className="text-xs leading-relaxed text-slate-100 whitespace-pre-wrap">{explanation}</p>
        </div>
      </div>
    </div>
  );
}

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
  const [explanation, setExplanation] = useState("اكتب عنوان الدرس أو المسألة وسأقسمها على السبورة إلى 4 لوحات منظمة وأشرحها لك بالصوت!");

  const clearBoard = () => {
    const c = ref.current; if (!c) return;
    const x = c.getContext("2d"); if (!x) return;
    x.fillStyle = "#071a14"; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = "rgba(255,255,255,0.12)"; x.lineWidth = 2; x.strokeRect(10, 10, c.width - 20, c.height - 20);
  };

  useEffect(() => { if (open) setTimeout(clearBoard, 40); else stopTeacherVoice(); }, [open]);

  const drawStructuredLesson = (title: string, bodyText: string) => {
    const c = ref.current; if (!c) return;
    clearBoard();
    const x = c.getContext("2d"); if (!x) return;

    // Header Banner
    x.fillStyle = "rgba(16, 185, 129, 0.2)";
    x.fillRect(24, 20, 672, 42);
    x.strokeStyle = "#34d399"; x.lineWidth = 2; x.strokeRect(24, 20, 672, 42);
    x.fillStyle = "#fde047"; x.font = "bold 17px sans-serif"; x.textAlign = "center";
    x.fillText(`📌 الدرس: ${title.slice(0, 42)}`, 360, 47);

    const lines = bodyText.split(/\n+/).map((l) => l.replace(/[*#•]/g, "").trim()).filter(Boolean);
    const cards = [
      { title: "1) المفهوم والتعريف", color: "#38bdf8", x: 24, y: 76, text: lines[0] || `شرح المفهوم الأساسي لـ ${title}` },
      { title: "2) القوانين والمبادئ", color: "#a78bfa", x: 368, y: 76, text: lines[1] || "تطبيق القواعد والعلاقات العلمية المعتمدة" },
      { title: "3) خطوات الحل والتحليل", color: "#fbbf24", x: 24, y: 215, text: lines[2] || "ترتيب المعطيات ثم التعويض المباشر بدقة" },
      { title: "4) الخلاصة والتطبيق", color: "#34d399", x: 368, y: 215, text: lines[3] || "النتيجة النهائية والتحقق من صحة الحل" },
    ];

    x.textAlign = "right";
    cards.forEach((cd) => {
      x.fillStyle = "rgba(255,255,255,0.04)";
      x.fillRect(cd.x, cd.y, 328, 124);
      x.strokeStyle = cd.color; x.lineWidth = 2; x.strokeRect(cd.x, cd.y, 328, 124);
      x.fillStyle = cd.color; x.font = "bold 14px sans-serif";
      x.fillText(cd.title, cd.x + 314, cd.y + 26);

      x.fillStyle = "#f8fafc"; x.font = "13px sans-serif";
      const words = cd.text.split(" ");
      let line = ""; let row = 0;
      for (const w of words) {
        if ((line + " " + w).length > 36) {
          x.fillText(line.trim(), cd.x + 314, cd.y + 52 + row * 22);
          line = w; row++;
          if (row >= 3) break;
        } else { line += " " + w; }
      }
      if (row < 3 && line.trim()) x.fillText(line.trim(), cd.x + 314, cd.y + 52 + row * 22);
    });
  };

  const handleTeach = async (topicText: string) => {
    const clean = topicText.trim(); if (!clean) return;
    setLoading(true);
    const res = await runMultiModelEnsemble({
      topic: `اشرح درس "${clean}" في 4 فقرات قصيرة مرقمة: التعريف، القوانين، خطوات الحل، الخلاصة.`,
      stage,
      localFallback: `التعريف الأساسي لدرس ${clean} يوضح الفكرة الجوهرية.\nالقوانين والعلاقات الرياضية والعلمية المرتبطة بالدرس.\nخطوات الحل المنظمة من المعطيات حتى الوصول للنتيجة.\nالخلاصة النهائية وأهم الملاحظات للامتحان.`,
    });
    drawStructuredLesson(clean, res.answer);
    setExplanation(res.answer);
    setLoading(false);
    setSpeaking(true);
    speakAsHumanTeacher(res.answer, () => setSpeaking(false));
  };

  if (!open) return null;
  const pt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 720, y: ((e.clientY - r.top) / r.height) * 355 };
  };

  return (
    <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-3xl rounded-3xl bg-[#0e111a] border border-emerald-500/30 p-4 text-white space-y-3 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><Presentation className="w-5 h-5 text-emerald-400" /><h3 className="font-bold text-sm">سبورة المعلم التفاعلية بالذكاء الاصطناعي</h3></div>
          <select value={stage} onChange={(e) => setStage(e.target.value as AcademicStage)} className="px-2.5 py-1 rounded-xl bg-black/60 border border-white/15 text-xs text-emerald-300 font-bold">
            {ACADEMIC_STAGES.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
          </select>
          <button type="button" onClick={() => { stopTeacherVoice(); onClose(); }} className="p-1.5 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex gap-2">
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="اكتب أي درس أو مسألة في أي مادة وسأقسمها على السبورة وأشرحها بالصوت..." className="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs" />
          <button type="button" disabled={loading} onClick={() => handleTeach(prompt)} className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> {loading ? "يشرح..." : "اشرح على السبورة"}</button>
        </div>
        <canvas ref={ref} width={720} height={355} onPointerDown={(e) => { setDown(true); const p = pt(e); const x = ref.current?.getContext("2d"); if (x) { x.beginPath(); x.moveTo(p.x, p.y); } }} onPointerMove={(e) => { if (!down) return; const p = pt(e); const x = ref.current?.getContext("2d"); if (x) { x.strokeStyle = erase ? "#071a14" : color; x.lineWidth = erase ? 22 : 3; x.lineCap = "round"; x.lineTo(p.x, p.y); x.stroke(); } }} onPointerUp={() => setDown(false)} className="w-full rounded-2xl border border-emerald-500/30 touch-none cursor-crosshair" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {["#38bdf8", "#fde047", "#f43f5e", "#ffffff"].map((c) => <button key={c} type="button" onClick={() => { setErase(false); setColor(c); }} style={{ backgroundColor: c }} className="w-6 h-6 rounded-full border border-white/40" />)}
            <button type="button" onClick={() => setErase((v) => !v)} className={`px-2.5 py-1 rounded-xl text-xs font-bold ${erase ? "bg-rose-600" : "bg-white/10"}`}><Eraser className="w-3.5 h-3.5 inline" /> ممحاة</button>
            <button type="button" onClick={clearBoard} className="px-2.5 py-1 rounded-xl text-xs font-bold bg-white/10"><Trash2 className="w-3.5 h-3.5 inline" /> مسح</button>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => { setSpeaking(true); speakAsHumanTeacher(explanation, () => setSpeaking(false)); }} className="px-2.5 py-1 rounded-xl text-xs font-bold bg-sky-600 flex items-center gap-1"><Volume2 className="w-3.5 h-3.5" /> {speaking ? "يشرح الآن..." : "استمع للشرح"}</button>
            <button type="button" onClick={() => { stopTeacherVoice(); setSpeaking(false); }} className="px-2.5 py-1 rounded-xl text-xs font-bold bg-white/10"><VolumeX className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      </div>
    </div>
  );
}

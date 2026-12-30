"use client";
import React, { useEffect, useRef, useState } from "react";
import { Presentation, Sparkles, Eraser, Trash2, Volume2, Play, Pause, SkipBack, SkipForward, RotateCcw, X } from "lucide-react";
import { ACADEMIC_STAGES, AcademicStage, runMultiModelEnsemble, speakAsHumanTeacher, stopTeacherVoice } from "@/lib/ai/zorviaMultiAiEngine";

interface LessonScene { index: number; title: string; accent: string; points: string[]; narration: string; }

function buildTimelineScenes(topic: string, rawText: string): LessonScene[] {
  const cleanLines = rawText.split(/\n+/).map((l) => l.replace(/[*#•\-]/g, "").trim()).filter((l) => l.length > 3);
  const colors = ["#38bdf8", "#a78bfa", "#fbbf24", "#34d399"];
  const titles = ["1) المفهوم الأساسي", "2) القوانين والمبادئ", "3) خطوات الحل", "4) الخلاصة والتطبيق"];
  const scenes: LessonScene[] = [];
  for (let i = 0; i < 4; i++) {
    const chunk = cleanLines.slice(i * 2, i * 2 + 2);
    const pts = chunk.length ? chunk : [cleanLines[i] || `شرح المحور ${i + 1} في ${topic}`];
    scenes.push({ index: i, title: titles[i], accent: colors[i], points: pts, narration: `${titles[i]}. ${pts.join(". ")}` });
  }
  return scenes;
}

export function AiInteractiveWhiteboardModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [prompt, setPrompt] = useState("");
  const [stage, setStage] = useState<AcademicStage>("secondary");
  const [color, setColor] = useState("#38bdf8");
  const [erase, setErase] = useState(false);
  const [down, setDown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scenes, setScenes] = useState<LessonScene[]>([]);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [revealStep, setRevealStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [rate, setRate] = useState(1.0);

  const renderSceneBoard = (list: LessonScene[], active: number, step: number) => {
    const c = ref.current; if (!c) return;
    const x = c.getContext("2d"); if (!x) return;
    x.fillStyle = "#071a14"; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = "rgba(255,255,255,0.14)"; x.lineWidth = 2; x.strokeRect(10, 10, c.width - 20, c.height - 20);
    if (!list.length) return;
    const sc = list[active] || list[0];
    x.fillStyle = "rgba(16,185,129,0.18)"; x.fillRect(24, 20, 752, 42);
    x.strokeStyle = sc.accent; x.strokeRect(24, 20, 752, 42);
    x.fillStyle = "#fde047"; x.font = "bold 17px sans-serif"; x.textAlign = "center";
    x.fillText(`المشهد ${active + 1} من ${list.length}: ${sc.title}`, 400, 47);

    x.textAlign = "right";
    sc.points.slice(0, Math.max(1, step)).forEach((pt, idx) => {
      const y = 84 + idx * 125;
      x.fillStyle = "rgba(255,255,255,0.05)"; x.fillRect(30, y, 740, 106);
      x.strokeStyle = sc.accent; x.strokeRect(30, y, 740, 106);
      x.fillStyle = sc.accent; x.font = "bold 14px sans-serif";
      x.fillText(`• النقطة ${idx + 1}:`, 754, y + 26);
      x.fillStyle = "#f8fafc"; x.font = "14px sans-serif";
      x.fillText(pt.slice(0, 88), 754, y + 56);
      if (pt.length > 88) x.fillText(pt.slice(88, 176), 754, y + 84);
    });
  };

  useEffect(() => {
    if (!open) { stopTeacherVoice(); return; }
    setTimeout(() => renderSceneBoard(scenes, sceneIdx, revealStep), 40);
  }, [open, scenes, sceneIdx, revealStep]);

  const playScene = (list: LessonScene[], idx: number) => {
    const sc = list[idx]; if (!sc) return;
    setSceneIdx(idx); setRevealStep(1); setIsPlaying(true);
    setTimeout(() => setRevealStep(2), 1400);
    speakAsHumanTeacher(sc.narration, () => {
      setIsPlaying(false);
      if (idx + 1 < list.length) playScene(list, idx + 1);
    }, rate);
  };

  const handleTeach = async () => {
    const clean = prompt.trim(); if (!clean) return;
    setLoading(true); stopTeacherVoice();
    const res = await runMultiModelEnsemble({
      topic: `اشرح "${clean}" في 8 نقاط قصيرة واضحة مرتبة كـ 4 مشاهد تعليمية متتابعة.`,
      stage,
      localFallback: `المفهوم الأساسي لـ ${clean}.\nأهميته وتطبيقاته في الدراسة.\nالقوانين والعلاقات العلمية الحاكمة.\nشروط تطبيق القوانين بدقة.\nتحديد المعطيات والمطلوب في المسألة.\nخطوات الحل بالترتيب المنطقي.\nالنتيجة النهائية والتحقق منها.\nملخص سريع للمراجعة.`,
    });
    const built = buildTimelineScenes(clean, res.answer);
    setScenes(built); setLoading(false);
    playScene(built, 0);
  };

  if (!open) return null;
  const pt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 800, y: ((e.clientY - r.top) / r.height) * 380 };
  };

  return (
    <div className="fixed inset-0 z-[130] bg-[#060911] flex flex-col p-3 sm:p-4 text-white space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 px-3 py-2 rounded-2xl border border-emerald-500/30">
        <div className="flex items-center gap-2"><Presentation className="w-5 h-5 text-emerald-400" /><h3 className="font-bold text-sm">وضع التدريس بالسبورة التفاعلية (Full-Screen)</h3></div>
        <div className="flex items-center gap-2">
          <select value={stage} onChange={(e) => setStage(e.target.value as AcademicStage)} className="px-2.5 py-1 rounded-xl bg-black/60 border border-white/15 text-xs text-emerald-300 font-bold">
            {ACADEMIC_STAGES.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
          </select>
          <button type="button" onClick={() => { stopTeacherVoice(); onClose(); }} className="px-3 py-1.5 rounded-xl bg-rose-600/80 text-xs font-bold flex items-center gap-1"><X className="w-4 h-4" /> خروج</button>
        </div>
      </div>
      <div className="flex gap-2">
        <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="اكتب عنوان درس أو سؤالاً أو نصاً وسأشرحه لك مشهداً بمشهد بالصوت والسبورة..." className="flex-1 px-3 py-2 rounded-xl bg-black/60 border border-white/15 text-xs" />
        <button type="button" disabled={loading} onClick={handleTeach} className="px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> {loading ? "يجهز الدرس..." : "ابدأ الشرح"}</button>
      </div>
      <canvas ref={ref} width={800} height={380} onPointerDown={(e) => { setDown(true); const p = pt(e); const x = ref.current?.getContext("2d"); if (x) { x.beginPath(); x.moveTo(p.x, p.y); } }} onPointerMove={(e) => { if (!down) return; const p = pt(e); const x = ref.current?.getContext("2d"); if (x) { x.strokeStyle = erase ? "#071a14" : color; x.lineWidth = erase ? 22 : 3; x.lineCap = "round"; x.lineTo(p.x, p.y); x.stroke(); } }} onPointerUp={() => setDown(false)} className="flex-1 w-full rounded-2xl border border-emerald-500/35 touch-none cursor-crosshair object-contain" />
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 px-3 py-2 rounded-2xl border border-white/10">
        <div className="flex items-center gap-1.5">
          {["#38bdf8", "#fde047", "#f43f5e", "#ffffff"].map((c) => <button key={c} type="button" onClick={() => { setErase(false); setColor(c); }} style={{ backgroundColor: c }} className="w-6 h-6 rounded-full border border-white/40" />)}
          <button type="button" onClick={() => setErase((v) => !v)} className={`px-2.5 py-1 rounded-xl text-xs font-bold ${erase ? "bg-rose-600" : "bg-white/10"}`}><Eraser className="w-3.5 h-3.5 inline" /> ممحاة</button>
          <button type="button" onClick={() => renderSceneBoard(scenes, sceneIdx, revealStep)} className="px-2.5 py-1 rounded-xl text-xs font-bold bg-white/10"><Trash2 className="w-3.5 h-3.5 inline" /> مسح الرسم</button>
        </div>
        {scenes.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={sceneIdx <= 0} onClick={() => { stopTeacherVoice(); playScene(scenes, sceneIdx - 1); }} className="p-1.5 rounded-xl bg-white/10 disabled:opacity-40" title="المشهد السابق"><SkipBack className="w-4 h-4" /></button>
            <button type="button" onClick={() => { if (isPlaying) { stopTeacherVoice(); setIsPlaying(false); } else playScene(scenes, sceneIdx); }} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 flex items-center gap-1">{isPlaying ? <><Pause className="w-3.5 h-3.5" /> إيقاف</> : <><Play className="w-3.5 h-3.5" /> استئناف</>}</button>
            <button type="button" onClick={() => { stopTeacherVoice(); playScene(scenes, sceneIdx); }} className="p-1.5 rounded-xl bg-white/10" title="إعادة المشهد"><RotateCcw className="w-4 h-4" /></button>
            <button type="button" disabled={sceneIdx + 1 >= scenes.length} onClick={() => { stopTeacherVoice(); playScene(scenes, sceneIdx + 1); }} className="p-1.5 rounded-xl bg-white/10 disabled:opacity-40" title="المشهد التالي"><SkipForward className="w-4 h-4" /></button>
            <button type="button" onClick={() => setRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 0.8 : 1))} className="px-2 py-1 rounded-xl text-[11px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">{rate}x</button>
          </div>
        )}
      </div>
    </div>
  );
}

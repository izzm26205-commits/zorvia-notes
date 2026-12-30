"use client";
import React, { useState } from "react";
import { Sparkles, Copy, Check, Volume2, BookOpen, X } from "lucide-react";
import { ACADEMIC_STAGES, AcademicStage, runMultiModelEnsemble, speakAsHumanTeacher } from "@/lib/ai/zorviaMultiAiEngine";

const SUBJECTS = [
  "جميع المواد (كشف تلقائي ذكي)",
  "الرياضيات والإحصاء",
  "الفيزياء والهندسة",
  "الكيمياء والأحياء والطب",
  "الحاسبات والذكاء الاصطناعي",
  "اللغة العربية والنحو والأدب",
  "اللغات الأجنبية",
  "التاريخ والجغرافيا والفلسفة",
  "التجارة والاقتصاد والقانون",
];

const MODES = [
  { id: "solve", label: "🧠 حل وشرح أي سؤال", desc: "حل تفصيلي خطوة بخطوة في أي مادة" },
  { id: "explain", label: "📖 شرح درس كامل", desc: "شرح مبسط مع الأمثلة والقوانين" },
  { id: "summary", label: "📝 تلخيص ذكي مركز", desc: "أهم النقاط والنتائج بدون حشو" },
  { id: "quiz", label: "🎯 أسئلة وبطاقات استذكار", desc: "اختبار تفاعلي وأسئلة مراجعة" },
  { id: "mindmap", label: "🗺️ خريطة مفاهيم", desc: "تقسيم هرمي منظم لأفكار الدرس" },
  { id: "translate", label: "🌐 ترجمة وصياغة أكاديمية", desc: "ترجمة دقيقة أو إعادة صياغة احترافية" },
];

export function ZorviaAiSuiteModal({ open, onClose, notebookTitle = "الدفتر" }: { open: boolean; onClose: () => void; notebookTitle?: string }) {
  const [mode, setMode] = useState("solve");
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [stage, setStage] = useState<AcademicStage>("secondary");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleRun = async () => {
    const q = question.trim() || notebookTitle;
    const modeLabel = MODES.find((m) => m.id === mode)?.label || "شرح";
    setLoading(true);
    const prompt = `المطلوب: ${modeLabel}\nالمادة: ${subject}\nالسؤال أو المحتوى: ${q}`;
    const res = await runMultiModelEnsemble({
      topic: prompt,
      stage,
      localFallback: `📌 ${modeLabel} (${subject}):\n\nالموضوع: ${q}\n• الفكرة الأساسية: تحليل العناصر الرئيسية للموضوع وربطها بالقواعد العلمية المعتمدة.\n• الخطوات التطبيقية: ترتيب الحل من المعطيات إلى القانون ثم النتيجة النهائية بدقة.\n• الخلاصة: مراجعة النقاط الجوهرية لضمان الفهم الكامل.`,
    });
    setAnswer(`${res.answer}\n\n⚡ العقول المشاركة: ${res.activeModels.join(" + ")}`);
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-3 sm:p-4" onClick={onClose}>
      <div className="w-full max-w-3xl rounded-3xl bg-[#0e111a] border border-violet-500/30 p-5 text-white space-y-4 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><Sparkles className="w-5 h-5 text-violet-400" /><h3 className="font-bold text-base">مساعد Zorvia AI الأكاديمي الشامل</h3></div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="flex items-center gap-2 bg-black/50 border border-white/15 rounded-2xl px-3 py-2">
            <BookOpen className="w-4 h-4 text-sky-400 shrink-0" />
            <select value={subject} onChange={(e) => setSubject(e.target.value)} className="bg-transparent text-xs font-bold text-sky-200 w-full outline-none">
              {SUBJECTS.map((sb) => <option key={sb} value={sb} className="bg-[#0e111a]">{sb}</option>)}
            </select>
          </div>
          <select value={stage} onChange={(e) => setStage(e.target.value as AcademicStage)} className="bg-black/50 border border-white/15 rounded-2xl px-3 py-2 text-xs font-bold text-emerald-300 outline-none">
            {ACADEMIC_STAGES.map((st) => <option key={st.id} value={st.id} className="bg-[#0e111a]">{st.label}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {MODES.map((m) => (
            <button key={m.id} type="button" onClick={() => setMode(m.id)} className={`p-2.5 rounded-2xl border text-start transition ${mode === m.id ? "bg-violet-600/30 border-violet-400" : "bg-white/5 border-white/10 hover:bg-white/10"}`}>
              <div className="text-xs font-extrabold">{m.label}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{m.desc}</div>
            </button>
          ))}
        </div>

        <textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={3} placeholder="اكتب أي سؤال أو مسألة أو نص درس في أي مادة وبأي لغة..." className="w-full p-3 rounded-2xl bg-black/50 border border-white/15 text-xs leading-relaxed" />

        <button type="button" disabled={loading} onClick={handleRun} className="w-full py-2.5 rounded-2xl text-xs font-black bg-gradient-to-r from-violet-600 to-sky-600 hover:opacity-95">
          {loading ? "⏳ جاري التحليل عبر 5 نماذج ذكاء اصطناعي..." : "✨ تنفيذ بالذكاء الاصطناعي الجماعي"}
        </button>

        {answer && (
          <div className="rounded-2xl bg-white/5 border border-white/15 p-4 space-y-3">
            <p className="text-xs leading-relaxed whitespace-pre-wrap text-slate-100">{answer}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { navigator.clipboard.writeText(answer); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/15 flex items-center gap-1">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} نسخ الإجابة</button>
              <button type="button" onClick={() => speakAsHumanTeacher(answer)} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 flex items-center gap-1"><Volume2 className="w-3.5 h-3.5" /> استمع للشرح بصوت المعلم</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

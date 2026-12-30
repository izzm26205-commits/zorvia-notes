"use client";
import React, { useState } from "react";
import { runMultiModelEnsemble, speakAsHumanTeacher } from "@/lib/ai/zorviaMultiAiEngine";
import { Sparkles, BookOpen, Brain, Calculator, Languages, Copy, Check, X, Wand2 } from "lucide-react";

interface ZorviaAiSuiteModalProps {
  open: boolean;
  onClose: () => void;
  notebookTitle?: string;
}

const AI_TOOLS = [
  { id: "summary", group: "التلخيص", label: "تلخيص شامل للمحاضرة", desc: "استخلاص أهم الأفكار والنقاط الجوهرية في نقاط مركزة" },
  { id: "terms", group: "التلخيص", label: "استخراج المصطلحات", desc: "قائمة منظمة بالمصطلحات العلمية وتعريفاتها" },
  { id: "simplify", group: "التلخيص", label: "تبسيط الشرح", desc: "إعادة شرح الدرس بأسلوب مبسط وسهل الفهم" },
  { id: "flashcards", group: "الاستذكار", label: "بطاقات استذكار (Flashcards)", desc: "تحويل المحتوى إلى بطاقات سؤال وجواب للمراجعة" },
  { id: "quiz", group: "الاستذكار", label: "اختبار تفاعلي سريع", desc: "توليد أسئلة اختيار من متعدد مع الإجابات" },
  { id: "mindmap", group: "الاستذكار", label: "خريطة مفاهيم هرمية", desc: "تقسيم الموضوع إلى عناوين رئيسية وفرعية" },
  { id: "ocr", group: "الكتابة والرياضيات", label: "تنسيق خط اليد إلى نص", desc: "تحويل الملاحظات المكتوبة إلى فقرات مرتبة" },
  { id: "math", group: "الكتابة والرياضيات", label: "حل المعادلات خطوة بخطوة", desc: "تحليل المعادلة وشرح خطوات الحل بالتفصيل" },
  { id: "formula", group: "الكتابة والرياضيات", label: "شرح القوانين والمعادلات", desc: "توضيح رموز القانون ومتى يُستخدم في المسائل" },
  { id: "translate", group: "اللغة والصياغة", label: "ترجمة أكاديمية (عربي ⇄ EN)", desc: "ترجمة دقيقة تحافظ على المصطلحات العلمية" },
  { id: "proofread", group: "اللغة والصياغة", label: "تدقيق لغوي وإملائي", desc: "تصحيح الأخطاء الإملائية وتحسين صياغة الجمل" },
  { id: "plan", group: "اللغة والصياغة", label: "خطة مذاكرة وجدول مهام", desc: "تحويل الدرس إلى خطة مراجعة قابلة للتنفيذ" },
];

function runLocalSmartEngine(toolId: string, text: string, title: string): string {
  const clean = text.trim() || `محتوى دفتر: ${title}`;
  const lines = clean.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (toolId === "summary") {
    return `📌 ملخص (${title}):\n` + lines.slice(0, 5).map((l, i) => `${i + 1}. ${l}`).join("\n") + "\n\n✅ الخلاصة: تم تنظيم الأفكار الأساسية للمراجعة السريعة.";
  }
  if (toolId === "flashcards") {
    return lines.slice(0, 4).map((l, i) => `🃏 بطاقة #${i + 1}:\n• السؤال: ما المقصود بـ "${l.slice(0, 45)}..."؟\n• الإجابة: ${l}`).join("\n\n");
  }
  if (toolId === "quiz") {
    return `📝 اختبار سريع على (${title}):\n1) أي مما يلي يعبر بدقة عن الفكرة الأساسية في النص؟\n   أ) ${lines[0] || clean}\n   ب) مفهوم غير مرتبط بالدرس\n   ✅ الإجابة الصحيحة: (أ)`;
  }
  if (toolId === "math") {
    return `🧮 تحليل المسألة (${clean}):\n1. تحديد المعطيات والمتغيرات في المعادلة.\n2. تبسيط الحدود المتشابهة وترتيب المعادلة.\n3. التحقق من صحة الناتج النهائي بالتعويض المباشر.`;
  }
  return `✨ نتيجة أداة (${AI_TOOLS.find((t) => t.id === toolId)?.label}):\n\n${lines.map((l) => `• ${l}`).join("\n")}`;
}

export function ZorviaAiSuiteModal({ open, onClose, notebookTitle = "Zorvia Notebook" }: ZorviaAiSuiteModalProps) {
  const [selectedTool, setSelectedTool] = useState<string>("summary");
  const [inputText, setInputText] = useState<string>("");
  const [outputText, setOutputText] = useState<string>("");
  const [copied, setCopied] = useState(false);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] bg-black/75 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-3xl bg-[#0e111a] border border-violet-500/30 p-5 text-white shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-violet-400" />
            <div>
              <h3 className="font-bold text-base">مساعد Zorvia AI الذكي (12 أداة احترافية)</h3>
              <p className="text-xs text-slate-400">تلخيص، بطاقات استذكار، حل معادلات، اختبارات، وترجمة فورية</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {AI_TOOLS.map((tool) => (
            <button key={tool.id} type="button" onClick={() => setSelectedTool(tool.id)} className={`p-2.5 rounded-2xl border text-start transition ${selectedTool === tool.id ? "bg-violet-600/25 border-violet-400 text-white" : "bg-white/5 border-white/10 text-slate-300 hover:border-white/25"}`}>
              <div className="text-[10px] font-bold text-violet-300">{tool.group}</div>
              <div className="text-xs font-bold mt-0.5">{tool.label}</div>
            </button>
          ))}
        </div>
        <textarea value={inputText} onChange={(e) => setInputText(e.target.value)} rows={3} placeholder="اكتب أو الصق نص المحاضرة أو المعادلة هنا..." className="w-full p-3 rounded-2xl bg-black/50 border border-white/15 text-xs text-white" />
        <button type="button" onClick={() => runMultiModelEnsemble({ topic: inputText || notebookTitle, stage: "secondary", localFallback: runLocalSmartEngine(selectedTool, inputText, notebookTitle) }).then((r) => setOutputText(r.answer + "\n\n⚡ " + r.activeModels.join(" + ")))} className="w-full py-2.5 rounded-2xl text-xs font-bold bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:opacity-95 flex items-center justify-center gap-1.5 shadow-lg">
          <Wand2 className="w-4 h-4" /> تشغيل الأداة الذكية الآن
        </button>
        {outputText && (
          <div className="rounded-2xl bg-violet-950/30 border border-violet-500/40 p-3.5 space-y-2">
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-100">{outputText}</pre>
            <button type="button" onClick={() => { navigator.clipboard?.writeText(outputText); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 flex items-center gap-1.5">
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />} نسخ النتيجة للورقة
            </button>
            <button type="button" onClick={() => speakAsHumanTeacher(outputText)} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600">🔊 استمع للشرح</button>
          </div>
        )}
      </div>
    </div>
  );
}

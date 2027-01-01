"use client";
import React, { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Copy,
  Check,
  Volume2,
  Square,
  BookOpen,
  X,
  Send,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  ACADEMIC_STAGES,
  AcademicStage,
  ChatMessage,
  cleanTextForNaturalSpeech,
  detectTextLanguage,
  pickBestHumanVoice,
  runMultiModelEnsemble,
  sanitizeAiResponseMarkdown,
  speakAsHumanTeacher,
  splitTextIntoNaturalChunks,
  stopTeacherVoice,
  unlockTeacherAudio,
  waitForSystemVoices,
} from "@/lib/ai/zorviaMultiAiEngine";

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

interface UiMessage extends ChatMessage {
  id: string;
  models?: string[];
  usedFallback?: boolean;
}

const SUP_TO_ASCII: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁺": "+",
  "⁻": "−",
  "⁼": "=",
  "⁽": "(",
  "⁾": ")",
  "ⁿ": "n",
  "ⁱ": "i",
  "ˣ": "x",
  "ʸ": "y",
  "ᵃ": "a",
  "ᵇ": "b",
  "ᶜ": "c",
  "ᵏ": "k",
  "ᵐ": "m",
};

const SUB_TO_ASCII: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "₊": "+",
  "₋": "−",
  "₌": "=",
  "₍": "(",
  "₎": ")",
};

function decodeSupRun(raw: string): string {
  return raw
    .split("")
    .map((ch) => SUP_TO_ASCII[ch] ?? ch)
    .join("");
}

function decodeSubRun(raw: string): string {
  return raw
    .split("")
    .map((ch) => SUB_TO_ASCII[ch] ?? ch)
    .join("");
}

/**
 * Renders scientific equations, chemical formulas, charges, exponents, and states of matter
 * using real textbook HTML <sup> and <sub> elements with proper LTR direction.
 */
function renderScientificText(text: string, keyPrefix: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  // Matches: superscript runs, subscript runs, or chemical states of matter (aq)|(g)|(s)|(l)
  const tokenRe =
    /([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱˣʸᵃᵇᶜᵏᵐ]+)|([₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎]+)|(\((?:aq|g|s|l)\))/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  let i = 0;

  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > lastIdx) {
      out.push(
        <React.Fragment key={`${keyPrefix}-t-${i++}`}>
          {text.slice(lastIdx, m.index)}
        </React.Fragment>
      );
    }

    if (m[1]) {
      out.push(
        <sup
          key={`${keyPrefix}-sup-${i++}`}
          dir="ltr"
          className="text-[0.72em] leading-none font-bold text-amber-200 align-super inline-block mx-[0.5px]"
        >
          {decodeSupRun(m[1])}
        </sup>
      );
    } else if (m[2]) {
      out.push(
        <sub
          key={`${keyPrefix}-sub-${i++}`}
          dir="ltr"
          className="text-[0.72em] leading-none font-semibold text-sky-200 align-sub inline-block"
        >
          {decodeSubRun(m[2])}
        </sub>
      );
    } else if (m[3]) {
      out.push(
        <sub
          key={`${keyPrefix}-st-${i++}`}
          dir="ltr"
          className="text-[0.68em] leading-none font-semibold text-emerald-300/95 align-sub inline-block mx-[0.5px]"
        >
          {m[3]}
        </sub>
      );
    }

    lastIdx = m.index + m[0].length;
  }

  if (lastIdx < text.length) {
    out.push(
      <React.Fragment key={`${keyPrefix}-end`}>
        {text.slice(lastIdx)}
      </React.Fragment>
    );
  }

  return out;
}

function renderInlineFormatted(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(...renderScientificText(text.slice(lastIndex, match.index), `p${key++}`));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-extrabold text-amber-200">
          {renderScientificText(token.slice(2, -2), `b${key}`)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key++}
          dir="ltr"
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-sky-500/20 border border-sky-400/30 text-sky-100 font-semibold text-[11.5px] inline-block"
        >
          {renderScientificText(token.slice(1, -1), `c${key}`)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(...renderScientificText(text.slice(lastIndex), `e${key++}`));
  }
  return parts;
}

function FormattedAnswer({ content }: { content: string }) {
  const blocks: React.ReactNode[] = [];
  const sanitized = sanitizeAiResponseMarkdown(content);
  const lines = sanitized.split("\n");
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Fenced code / equation block
    if (line.startsWith("```")) {
      const codeLines: string[] = [];
      const lang = line.slice(3).trim();
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing fence
      blocks.push(
        <div
          key={key++}
          className="my-2 rounded-xl overflow-hidden border border-sky-500/30 bg-[#070a12]"
        >
          {lang && (
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-300 bg-sky-500/10 border-b border-sky-500/20">
              {lang}
            </div>
          )}
          <pre
            dir="ltr"
            className="p-3 overflow-x-auto text-[11px] leading-relaxed font-mono text-emerald-200 whitespace-pre"
          >
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Headings
    if (line.startsWith("### ")) {
      blocks.push(
        <h5 key={key++} className="text-xs font-extrabold text-sky-300 mt-3 mb-1">
          {renderInlineFormatted(line.slice(4))}
        </h5>
      );
      i += 1;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(
        <h4
          key={key++}
          className="text-[13px] font-extrabold text-violet-200 mt-3.5 mb-1.5 pb-1 border-b border-violet-500/25 flex items-center gap-1.5"
        >
          <span className="inline-block w-1.5 h-3.5 rounded-full bg-violet-400 shrink-0" />
          <span>{renderInlineFormatted(line.slice(3))}</span>
        </h4>
      );
      i += 1;
      continue;
    }
    if (line.startsWith("# ")) {
      blocks.push(
        <h3 key={key++} className="text-sm font-black text-white mt-3 mb-1.5">
          {renderInlineFormatted(line.slice(2))}
        </h3>
      );
      i += 1;
      continue;
    }

    // Numbered list group
    if (/^\d+[.)]\s+/.test(line)) {
      const items: { num: string; text: string }[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        const m = lines[i].trim().match(/^(\d+)[.)]\s+(.*)$/);
        if (m) items.push({ num: m[1], text: m[2] });
        i += 1;
      }
      blocks.push(
        <ol key={key++} className="space-y-1.5 my-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed text-slate-100">
              <span className="mt-0.5 min-w-[20px] h-5 px-1 rounded-md bg-violet-500/25 border border-violet-400/30 text-violet-200 text-[10px] font-extrabold flex items-center justify-center shrink-0">
                {item.num}
              </span>
              <span className="flex-1">{renderInlineFormatted(item.text)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Bullet list group
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={key++} className="space-y-1 my-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed text-slate-100">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
              <span className="flex-1">{renderInlineFormatted(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Blockquote
    if (line.startsWith("> ")) {
      blocks.push(
        <blockquote
          key={key++}
          className="my-1.5 px-3 py-2 rounded-xl bg-amber-500/10 border-s-2 border-amber-400 text-xs text-amber-100 leading-relaxed"
        >
          {renderInlineFormatted(line.slice(2))}
        </blockquote>
      );
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line)) {
      blocks.push(<hr key={key++} className="my-2 border-white/10" />);
      i += 1;
      continue;
    }

    // Regular paragraph
    blocks.push(
      <p key={key++} className="text-xs leading-relaxed text-slate-100 my-1">
        {renderInlineFormatted(line)}
      </p>
    );
    i += 1;
  }

  return <div className="space-y-1">{blocks}</div>;
}

export function ZorviaAiSuiteModal({
  open,
  onClose,
  notebookTitle = "الدفتر",
}: {
  open: boolean;
  onClose: () => void;
  notebookTitle?: string;
}) {
  const [mode, setMode] = useState("solve");
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [stage, setStage] = useState<AcademicStage>("secondary");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const speechTokenRef = useRef(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const stopAllSpeech = () => {
    speechTokenRef.current += 1;
    setSpeakingId(null);
    try {
      stopTeacherVoice();
    } catch {
      // Silent error handling
    }
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Silent error handling
    }
  };

  useEffect(() => {
    if (!open) {
      stopAllSpeech();
    }
    return () => {
      stopAllSpeech();
    };
  }, [open]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  if (!open) return null;

  const speakMessage = async (msgId: string, rawText: string) => {
    if (speakingId === msgId) {
      stopAllSpeech();
      return;
    }

    stopAllSpeech();
    unlockTeacherAudio();
    const token = speechTokenRef.current;
    setSpeakingId(msgId);

    try {
      const detectedLang = detectTextLanguage(rawText);
      const isAr = detectedLang.startsWith("ar");
      const targetLang = isAr ? "ar-SA" : detectedLang;
      const cleanText = cleanTextForNaturalSpeech(rawText, targetLang);
      if (!cleanText) {
        if (speechTokenRef.current === token) setSpeakingId(null);
        return;
      }

      const chunks = splitTextIntoNaturalChunks(cleanText, 120);
      const hasWebSpeech =
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof SpeechSynthesisUtterance !== "undefined";

      if (hasWebSpeech && chunks.length > 0) {
        const voices = await waitForSystemVoices(500);
        if (speechTokenRef.current !== token) return;

        // Prefer ar-SA or ar-EG voice for Arabic
        const preferredVoice = isAr
          ? pickBestHumanVoice(voices, "ar-EG") || pickBestHumanVoice(voices, "ar-SA")
          : pickBestHumanVoice(voices, targetLang);

        const canUseNative = preferredVoice !== null || voices.length === 0;

        if (canUseNative) {
          let nativeFailed = false;
          for (const chunk of chunks) {
            if (speechTokenRef.current !== token) return;
            const ok = await new Promise<boolean>((resolve) => {
              let settled = false;
              let started = false;
              const finish = (result: boolean) => {
                if (settled) return;
                settled = true;
                clearTimeout(startGuard);
                clearTimeout(maxGuard);
                resolve(result);
              };

              const startGuard = setTimeout(() => {
                if (!started) {
                  try {
                    window.speechSynthesis.cancel();
                  } catch {
                    // Silent
                  }
                  finish(false);
                }
              }, 2600);

              const maxGuard = setTimeout(() => finish(started), Math.max(5000, chunk.length * 140 + 3000));

              try {
                const synth = window.speechSynthesis;
                if (synth.paused) synth.resume();
                const utter = new SpeechSynthesisUtterance(chunk);
                utter.lang = preferredVoice?.lang || targetLang;
                if (preferredVoice) utter.voice = preferredVoice;
                utter.rate = isAr ? 0.96 : 1.0;
                utter.pitch = 1.0;
                utter.volume = 1;
                utter.onstart = () => {
                  started = true;
                  clearTimeout(startGuard);
                };
                utter.onend = () => finish(true);
                utter.onerror = (ev) => {
                  if (ev.error === "interrupted" || ev.error === "canceled") {
                    finish(true);
                  } else {
                    finish(false);
                  }
                };
                synth.speak(utter);
              } catch {
                finish(false);
              }
            });

            if (!ok) {
              nativeFailed = true;
              break;
            }
          }

          if (!nativeFailed) {
            if (speechTokenRef.current === token) setSpeakingId(null);
            return;
          }
        }
      }

      // Silent fallback to teacherSpeechEngine.ts (no error messages shown to user)
      if (speechTokenRef.current === token) {
        speakAsHumanTeacher(rawText, () => {
          if (speechTokenRef.current === token) setSpeakingId(null);
        });
      }
    } catch {
      if (speechTokenRef.current === token) setSpeakingId(null);
    }
  };

  const handleCopy = (id: string, text: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleRun = async (overrideQuestion?: string) => {
    const rawQ = (overrideQuestion ?? question).trim() || notebookTitle;
    if (!rawQ || loading) return;

    const modeLabel = MODES.find((m) => m.id === mode)?.label || "شرح";
    const userMsg: UiMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: rawQ,
    };

    const historyPayload: ChatMessage[] = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideQuestion) setQuestion("");
    setLoading(true);

    try {
      const prompt = `المطلوب: ${modeLabel}\nالمادة: ${subject}\nالسؤال أو المحتوى: ${rawQ}`;
      const res = await runMultiModelEnsemble({
        topic: prompt,
        rawQuery: rawQ,
        subject,
        mode,
        stage,
        history: historyPayload,
      });

      const assistantMsg: UiMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: res.answer,
        models: res.activeModels,
        usedFallback: res.usedFallback,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            "## تعذّر الاتصال المؤقت\nيرجى التحقق من اتصال الإنترنت ثم الضغط على زر إعادة المحاولة لإرسال السؤال مجدداً.",
          models: ["Offline Fallback"],
          usedFallback: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    stopAllSpeech();
    setMessages([]);
  };

  const handleClose = () => {
    stopAllSpeech();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-3xl rounded-3xl bg-[#0e111a] border border-violet-500/30 p-4 sm:p-5 text-white flex flex-col gap-3.5 max-h-[92vh] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base truncate">
                مساعد Zorvia AI الأكاديمي الشامل
              </h3>
              <p className="text-[10px] text-slate-400 truncate">
                ذكاء اصطناعي سحابي مباشر مع ذاكرة سياق المحادثة
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                title="محادثة جديدة"
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-bold flex items-center gap-1 text-slate-200 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">محادثة جديدة</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 shrink-0">
          <div className="flex items-center gap-2 bg-black/50 border border-white/15 rounded-2xl px-3 py-2">
            <BookOpen className="w-4 h-4 text-sky-400 shrink-0" />
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="bg-transparent text-xs font-bold text-sky-200 w-full outline-none"
            >
              {SUBJECTS.map((sb) => (
                <option key={sb} value={sb} className="bg-[#0e111a]">
                  {sb}
                </option>
              ))}
            </select>
          </div>
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value as AcademicStage)}
            className="bg-black/50 border border-white/15 rounded-2xl px-3 py-2 text-xs font-bold text-emerald-300 outline-none"
          >
            {ACADEMIC_STAGES.map((st) => (
              <option key={st.id} value={st.id} className="bg-[#0e111a]">
                {st.label}
              </option>
            ))}
          </select>
        </div>

        {/* Mode selector (compact when chatting) */}
        <div
          className={`grid gap-1.5 shrink-0 ${
            messages.length > 0 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-3"
          }`}
        >
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`p-2 rounded-2xl border text-start transition ${
                mode === m.id
                  ? "bg-violet-600/30 border-violet-400"
                  : "bg-white/5 border-white/10 hover:bg-white/10"
              }`}
            >
              <div className="text-[11px] font-extrabold leading-tight">{m.label}</div>
              {messages.length === 0 && (
                <div className="text-[10px] text-slate-400 mt-0.5">{m.desc}</div>
              )}
            </button>
          ))}
        </div>

        {/* Conversation history */}
        {messages.length > 0 && (
          <div className="flex-1 min-h-[160px] overflow-y-auto space-y-3 pe-1">
            {messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-se-md bg-violet-600/30 border border-violet-400/30 px-3.5 py-2.5 text-xs leading-relaxed text-white whitespace-pre-wrap">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              const isSpeaking = speakingId === msg.id;
              const isCopied = copiedId === msg.id;

              return (
                <div
                  key={msg.id}
                  className="rounded-2xl bg-white/5 border border-white/12 p-3.5 sm:p-4 space-y-2.5"
                >
                  <FormattedAnswer content={msg.content} />

                  <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white/10 hover:bg-white/20 flex items-center gap-1 transition"
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {isCopied ? "تم النسخ" : "نسخ الإجابة"}
                      </button>

                      {isSpeaking ? (
                        <button
                          type="button"
                          onClick={stopAllSpeech}
                          className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-rose-600 hover:bg-rose-500 flex items-center gap-1 transition"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          إيقاف القراءة
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => speakMessage(msg.id, msg.content)}
                          className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-sky-600 hover:bg-sky-500 flex items-center gap-1 transition"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          استمع للشرح
                        </button>
                      )}

                      {msg.usedFallback && (
                        <button
                          type="button"
                          onClick={() => {
                            const prevUser = [...messages]
                              .reverse()
                              .find((m) => m.role === "user");
                            if (prevUser) void handleRun(prevUser.content);
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-600/30 border border-amber-400/40 text-amber-200 hover:bg-amber-600/40 flex items-center gap-1 transition"
                        >
                          <RotateCcw className="w-3 h-3" />
                          إعادة المحاولة
                        </button>
                      )}
                    </div>

                    {msg.models && msg.models.length > 0 && (
                      <span className="text-[10px] font-semibold text-slate-400">
                        ⚡ {msg.models.join(" + ")}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="rounded-2xl bg-white/5 border border-violet-500/25 p-3.5 flex items-center gap-2.5 text-xs text-violet-200">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-violet-400 animate-pulse" />
                <span>جاري إعداد شرح أكاديمي مفصل عبر الذكاء الاصطناعي السحابي...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        )}

        {/* Composer */}
        <div className="space-y-2 shrink-0">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleRun();
              }
            }}
            rows={messages.length > 0 ? 2 : 3}
            placeholder={
              messages.length > 0
                ? 'اطرح سؤال متابعة مثل "اشرح النقطة الثانية أكثر" أو "أعطني مثالاً آخر"...'
                : "اكتب أي سؤال علمي أو رياضي أو برمجي أو نص درس بأي لغة..."
            }
            className="w-full p-3 rounded-2xl bg-black/50 border border-white/15 focus:border-violet-400/70 outline-none text-xs leading-relaxed resize-none"
          />

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleRun()}
            className="w-full py-2.5 rounded-2xl text-xs font-black bg-gradient-to-r from-violet-600 to-sky-600 hover:opacity-95 disabled:opacity-60 flex items-center justify-center gap-2 transition"
          >
            <Send className="w-3.5 h-3.5" />
            {loading
              ? "جاري التحليل والشرح التفصيلي..."
              : messages.length > 0
              ? "إرسال سؤال المتابعة"
              : "✨ اشرح بالذكاء الاصطناعي السحابي"}
          </button>
        </div>
      </div>
    </div>
  );
}

export type AcademicStage =

  | "primary" | "prep" | "secondary"
  | "uni_engineering" | "uni_medicine" | "uni_cs" | "uni_science" | "uni_commerce" | "uni_arts";

export const ACADEMIC_STAGES: { id: AcademicStage; label: string }[] = [
  { id: "primary", label: "المرحلة الابتدائية" },
  { id: "prep", label: "المرحلة الإعدادية" },
  { id: "secondary", label: "المرحلة الثانوية" },
  { id: "uni_engineering", label: "الجامعة — كلية الهندسة" },
  { id: "uni_medicine", label: "الجامعة — الطب والصيدلة" },
  { id: "uni_cs", label: "الجامعة — الحاسبات والذكاء الاصطناعي" },
  { id: "uni_science", label: "الجامعة — العلوم الأساسية" },
  { id: "uni_commerce", label: "الجامعة — التجارة والاقتصاد" },
  { id: "uni_arts", label: "الجامعة — الآداب والحقوق" },
];

export function detectTextLanguage(text: string): string {
  if (/[؀-ۿ]/.test(text)) return "ar-SA";
  if (/[Ѐ-ӿ]/.test(text)) return "ru-RU";
  if (/[一-鿿]/.test(text)) return "zh-CN";
  if (/[぀-ヿ]/.test(text)) return "ja-JP";
  if (/[àâçéèêëîïôûùüÿñæœ]/i.test(text)) return "fr-FR";
  if (/[äöüß]/i.test(text)) return "de-DE";
  return "en-US";
}

export function cleanTextForNaturalSpeech(raw: string, lang: string): string {
  let s = raw
    .replace(/[*#_`~>|•📌📐⭕⚛️🌧️🧠🃏✅📝🧮✨📚]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (lang.startsWith("ar")) {
    s = s
      .replace(/a²\s*\+\s*b²\s*=\s*c²/gi, "مربع الضلع الأول زائد مربع الضلع الثاني يساوي مربع الوتر")
      .replace(/2πr/gi, "اثنين ط نق")
      .replace(/πr²/gi, "ط نق تربيع")
      .replace(/=/g, " يساوي ")
      .replace(/\+/g, " زائد ");
  }
  return s;
}

export function speakAsHumanTeacher(rawText: string, onEnd?: () => void, rateMultiplier = 1) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const lang = detectTextLanguage(rawText);
  const clean = cleanTextForNaturalSpeech(rawText, lang);
  if (!clean) return;
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = lang;
  utter.rate = (lang.startsWith("ar") ? 0.96 : 1.0) * rateMultiplier;
  utter.pitch = 1.02;
  const voices = window.speechSynthesis.getVoices();
  const prefix = lang.slice(0, 2).toLowerCase();
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  const best =
    matching.find((v) => /natural|neural|google|microsoft|premium|enhanced/i.test(v.name)) ||
    matching[0];
  if (best) utter.voice = best;
  if (onEnd) utter.onend = onEnd;
  window.speechSynthesis.speak(utter);
}

export function stopTeacherVoice() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

async function queryFreeModel(prompt: string, model: string): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  try {
    const res = await fetch("https://pollinations.ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        messages: [
          { role: "system", content: "You are an expert academic professor covering all school and university curricula. Respond accurately in the exact same language as the user's input, with zero spelling mistakes and clear structured explanations." },
          { role: "user", content: prompt },
        ],
        model,
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = await res.json();
    const txt = data?.choices?.[0]?.message?.content || "";
    return typeof txt === "string" && txt.trim().length > 10 ? txt.trim() : "";
  } catch {
    clearTimeout(timer);
    return "";
  }
}

async function queryWikiCurriculum(topic: string, isAr: boolean): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const host = isAr ? "ar.wikipedia.org" : "en.wikipedia.org";
    const res = await fetch(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(topic.slice(0, 60))}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = await res.json();
    return data?.extract ? String(data.extract).trim() : "";
  } catch {
    clearTimeout(timer);
    return "";
  }
}

export async function runMultiModelEnsemble(opts: {
  topic: string;
  stage: AcademicStage;
  localFallback: string;
}): Promise<{ answer: string; activeModels: string[] }> {
  const stageName = ACADEMIC_STAGES.find((s) => s.id === opts.stage)?.label || "المناهج الدراسية";
  const isAr = /[؀-ۿ]/.test(opts.topic);
  const fullPrompt = `Academic Stage: ${stageName}
Topic/Question: ${opts.topic}
Provide a precise, clear explanation matching the user's language.`;

  const [m1, m2, m3, wiki] = await Promise.all([
    queryFreeModel(fullPrompt, "openai"),
    queryFreeModel(fullPrompt, "mistral"),
    queryFreeModel(fullPrompt, "llama"),
    queryWikiCurriculum(opts.topic, isAr),
  ]);

  const activeModels: string[] = ["Zorvia Local Core"];
  const candidates: string[] = [];
  if (m1) { activeModels.push("OpenAI-Free"); candidates.push(m1); }
  if (m2) { activeModels.push("Mistral-Academic"); candidates.push(m2); }
  if (m3) { activeModels.push("Llama-Science"); candidates.push(m3); }
  if (wiki) { activeModels.push("Wiki-Curriculum"); }

  if (candidates.length === 0 && !wiki) {
    return { answer: opts.localFallback, activeModels };
  }
  candidates.sort((a, b) => b.length - a.length);
  let merged = candidates[0] || wiki;
  if (wiki && candidates.length > 0 && !merged.includes(wiki.slice(0, 25))) {
    merged += `

📚 مرجع المنهج:
${wiki.slice(0, 320)}`;
  }
  return { answer: merged, activeModels };
}

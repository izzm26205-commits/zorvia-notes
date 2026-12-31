export type VoicePlaybackMode = "native" | "network" | "visual-sync";

export interface SpeechSegmentInput {
  id: string;
  text: string;
  boardItemIndex: number | null;
}

export interface SpeechControllerCallbacks {
  onSegmentStart?: (segmentIndex: number, boardItemIndex: number | null) => void;
  onModeChange?: (mode: VoicePlaybackMode) => void;
  onSpeakingChange?: (speaking: boolean) => void;
  onErrorNotice?: (message: string | null) => void;
  onComplete?: () => void;
}

export function detectTextLanguage(text: string): string {
  if (/[\u0600-\u06FF]/.test(text)) return "ar-SA";
  if (/[\u0400-\u04FF]/.test(text)) return "ru-RU";
  if (/[\u4E00-\u9FFF]/.test(text)) return "zh-CN";
  if (/[\u3040-\u30FF]/.test(text)) return "ja-JP";
  if (/[àâçéèêëîïôûùüÿñæœ]/i.test(text)) return "fr-FR";
  if (/[äöüß]/i.test(text)) return "de-DE";
  return "en-US";
}

export function cleanTextForNaturalSpeech(raw: string, lang: string): string {
  let s = raw
    .replace(/[*#_`~>|•📌📐⭕⚛️🌧️🧠🃏✅📝🧮✨📚⭐🗺️⚖️🎯💡🔥]/g, " ")
    .replace(/\[([^\]]+)\]/g, " $1 ")
    .replace(/\s+/g, " ")
    .trim();

  if (lang.startsWith("ar")) {
    s = s
      .replace(/a²\s*\+\s*b²\s*=\s*c²/gi, "مربع الضلع الأول زائد مربع الضلع الثاني يساوي مربع الوتر")
      .replace(/2πr/gi, "اثنين ط نق")
      .replace(/πr²/gi, "ط نق تربيع")
      .replace(/²/g, " تربيع ")
      .replace(/³/g, " تكعيب ")
      .replace(/√/g, " الجذر التربيعي لـ ")
      .replace(/π/g, " ط ")
      .replace(/Δ/g, " دلتا ")
      .replace(/∑/g, " مجموع ")
      .replace(/∫/g, " تكامل ")
      .replace(/∞/g, " ما لا نهاية ")
      .replace(/≠/g, " لا يساوي ")
      .replace(/≤/g, " أصغر من أو يساوي ")
      .replace(/≥/g, " أكبر من أو يساوي ")
      .replace(/→|⇒/g, " يؤدي إلى ")
      .replace(/=/g, " يساوي ")
      .replace(/\+/g, " زائد ")
      .replace(/×/g, " ضرب ")
      .replace(/÷/g, " على ")
      .replace(/%/g, " بالمئة ");
  } else {
    s = s
      .replace(/²/g, " squared ")
      .replace(/³/g, " cubed ")
      .replace(/√/g, " square root of ")
      .replace(/π/g, " pi ")
      .replace(/Δ/g, " delta ")
      .replace(/≠/g, " not equal to ")
      .replace(/≤/g, " less than or equal to ")
      .replace(/≥/g, " greater than or equal to ")
      .replace(/→|⇒/g, " leads to ")
      .replace(/=/g, " equals ")
      .replace(/\+/g, " plus ")
      .replace(/×/g, " times ")
      .replace(/÷/g, " divided by ");
  }

  return s.replace(/\s+/g, " ").trim();
}

/**
 * Splits long text into natural phrases (<= maxChars) so Android WebView
 * never truncates Web Speech API utterances after ~15 seconds.
 */
export function splitTextIntoNaturalChunks(text: string, maxChars = 115): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const rawSentences = clean
    .split(/(?<=[.!?؟،؛:\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of rawSentences) {
    if (sentence.length <= maxChars) {
      chunks.push(sentence);
      continue;
    }
    const words = sentence.split(/\s+/);
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        chunks.push(current);
        current = word;
      }
    }
    if (current) chunks.push(current);
  }

  return chunks;
}

function scoreVoice(voice: SpeechSynthesisVoice, targetLang: string): number {
  const vLang = voice.lang.toLowerCase();
  const tLang = targetLang.toLowerCase();
  const prefix = tLang.slice(0, 2);
  if (!vLang.startsWith(prefix)) return -1;

  let score = 10;
  if (vLang === tLang) score += 20;
  if (prefix === "ar" && (vLang.includes("sa") || vLang.includes("eg") || vLang.includes("ae"))) {
    score += 12;
  }
  if (/natural|neural|wavenet|online/i.test(voice.name)) score += 60;
  if (/google|microsoft|apple|samsung|premium|enhanced/i.test(voice.name)) score += 40;
  if (/salma|shakir|zariyah|hamed|maged|tarik|laila|aria|jenny|guy/i.test(voice.name)) score += 25;
  if (!voice.localService) score += 10;
  return score;
}

export async function waitForSystemVoices(timeoutMs = 450): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const synth = window.speechSynthesis;
  const immediate = synth.getVoices();
  if (immediate.length > 0) return immediate;

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.("voiceschanged", onVoices);
      resolve(synth.getVoices());
    };
    const onVoices = () => finish();
    synth.addEventListener?.("voiceschanged", onVoices);
    setTimeout(finish, timeoutMs);
  });
}

export function pickBestHumanVoice(
  voices: SpeechSynthesisVoice[],
  lang: string
): SpeechSynthesisVoice | null {
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const s = scoreVoice(v, lang);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return best;
}

export class TeacherSpeechController {
  private segments: SpeechSegmentInput[] = [];
  private callbacks: SpeechControllerCallbacks = {};
  private rate = 1.0;
  private segIdx = 0;
  private paused = false;
  private stopped = true;
  private runToken = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private activeTimer: ReturnType<typeof setTimeout> | null = null;
  private voiceMode: VoicePlaybackMode = "native";

  constructor(callbacks: SpeechControllerCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getMode(): VoicePlaybackMode {
    return this.voiceMode;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setRate(newRate: number) {
    const clamped = Math.max(0.65, Math.min(1.5, newRate));
    if (Math.abs(clamped - this.rate) < 0.01) return;
    this.rate = clamped;
    if (!this.stopped && !this.paused) {
      this.cancelActiveUtteranceOnly();
      this.runToken += 1;
      void this.playFromCurrentSegment(this.runToken);
    }
  }

  public start(segments: SpeechSegmentInput[], rate = 1.0) {
    this.stop();
    this.segments = segments.filter((s) => s.text.trim().length > 0);
    this.rate = Math.max(0.65, Math.min(1.5, rate));
    this.segIdx = 0;
    this.paused = false;
    this.stopped = false;
    this.runToken += 1;
    this.callbacks.onErrorNotice?.(null);
    void this.playFromCurrentSegment(this.runToken);
  }

  public pause() {
    if (this.stopped || this.paused) return;
    this.paused = true;
    this.runToken += 1;
    this.cancelActiveUtteranceOnly();
    this.callbacks.onSpeakingChange?.(false);
  }

  public resume() {
    if (this.stopped || !this.paused) return;
    this.paused = false;
    this.runToken += 1;
    void this.playFromCurrentSegment(this.runToken);
  }

  public retryVoice() {
    if (this.stopped) return;
    this.paused = false;
    this.runToken += 1;
    this.cancelActiveUtteranceOnly();
    this.callbacks.onErrorNotice?.(null);
    void this.playFromCurrentSegment(this.runToken);
  }

  public stop() {
    this.stopped = true;
    this.paused = false;
    this.runToken += 1;
    this.cancelActiveUtteranceOnly();
    this.callbacks.onSpeakingChange?.(false);
  }

  private cancelActiveUtteranceOnly() {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = "";
      } catch {
        // Ignore cleanup errors
      }
      this.activeAudio = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore Web Speech cancel errors
      }
    }
  }

  private setMode(mode: VoicePlaybackMode) {
    if (this.voiceMode !== mode) {
      this.voiceMode = mode;
      this.callbacks.onModeChange?.(mode);
    }
  }

  private async playFromCurrentSegment(token: number) {
    if (this.stopped || this.paused || token !== this.runToken) return;

    while (this.segIdx < this.segments.length) {
      if (this.stopped || this.paused || token !== this.runToken) return;

      const seg = this.segments[this.segIdx];
      this.callbacks.onSegmentStart?.(this.segIdx, seg.boardItemIndex);
      this.callbacks.onSpeakingChange?.(true);

      const lang = detectTextLanguage(seg.text);
      const clean = cleanTextForNaturalSpeech(seg.text, lang);
      const chunks = splitTextIntoNaturalChunks(clean, 115);

      for (const chunk of chunks) {
        if (this.stopped || this.paused || token !== this.runToken) return;
        await this.speakSingleChunk(chunk, lang, token);
      }

      if (this.stopped || this.paused || token !== this.runToken) return;
      this.segIdx += 1;
    }

    if (!this.stopped && !this.paused && token === this.runToken) {
      this.stopped = true;
      this.callbacks.onSpeakingChange?.(false);
      this.callbacks.onComplete?.();
    }
  }

  private async speakSingleChunk(text: string, lang: string, token: number): Promise<void> {
    if (this.stopped || this.paused || token !== this.runToken) return;

    // 1) Try native Web Speech API if available and has matching voice (or voices list is unknown/empty)
    const hasWebSpeech = typeof window !== "undefined" && "speechSynthesis" in window;
    if (hasWebSpeech) {
      const voices = await waitForSystemVoices(350);
      if (this.stopped || this.paused || token !== this.runToken) return;
      const bestVoice = pickBestHumanVoice(voices, lang);
      const canUseNative = bestVoice !== null || voices.length === 0;

      if (canUseNative) {
        const nativeOk = await this.speakNativeChunk(text, lang, bestVoice, token);
        if (nativeOk || this.stopped || this.paused || token !== this.runToken) {
          return;
        }
      } else {
        // System has voices, but zero voices for this language (e.g. Arabic missing in Android WebView)
        this.setMode("network");
      }
    }

    // 2) Network TTS Audio fallback (/api/tts)
    const networkOk = await this.speakNetworkAudioChunk(text, lang, token);
    if (networkOk || this.stopped || this.paused || token !== this.runToken) {
      return;
    }

    // 3) Visual-Sync Timed Pacing Fallback (never leaves board frozen or silent-stalled)
    this.setMode("visual-sync");
    const isAr = lang.startsWith("ar");
    this.callbacks.onErrorNotice?.(
      isAr
        ? "تعذر العثور على صوت عربي في الجهاز أو الشبكة — الشرح المرئي المتزامن يعمل تلقائياً."
        : "Device/network speech unavailable — synchronized visual pacing is active."
    );
    await this.waitVisualSyncDuration(text, token);
  }

  private speakNativeChunk(
    text: string,
    lang: string,
    voice: SpeechSynthesisVoice | null,
    token: number
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.stopped || this.paused || token !== this.runToken) {
        resolve(false);
        return;
      }
      try {
        const synth = window.speechSynthesis;
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang;
        if (voice) utter.voice = voice;
        utter.rate = (lang.startsWith("ar") ? 0.96 : 1.0) * this.rate;
        utter.pitch = 1.02;

        let done = false;
        const finish = (ok: boolean) => {
          if (done) return;
          done = true;
          if (this.activeTimer) {
            clearTimeout(this.activeTimer);
            this.activeTimer = null;
          }
          resolve(ok);
        };

        // Watchdog so Android WebView cannot hang forever if onend never fires
        const maxWait = Math.max(4500, Math.min(22000, Math.round((text.length * 140) / this.rate) + 3500));
        this.activeTimer = setTimeout(() => finish(true), maxWait);

        utter.onstart = () => {
          this.setMode("native");
        };
        utter.onend = () => finish(true);
        utter.onerror = (ev) => {
          // If interrupted by pause/stop, return cleanly without error fallback
          if (this.stopped || this.paused || token !== this.runToken || ev.error === "interrupted" || ev.error === "canceled") {
            finish(true);
            return;
          }
          finish(false);
        };

        synth.speak(utter);
      } catch {
        resolve(false);
      }
    });
  }

  private speakNetworkAudioChunk(text: string, lang: string, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.stopped || this.paused || token !== this.runToken || typeof Audio === "undefined") {
        resolve(false);
        return;
      }
      const tl = lang.slice(0, 2).toLowerCase();
      const url = `/api/tts?tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(text)}`;
      const audio = new Audio(url);
      audio.playbackRate = Math.max(0.75, Math.min(1.5, this.rate));
      this.activeAudio = audio;

      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        if (this.activeTimer) {
          clearTimeout(this.activeTimer);
          this.activeTimer = null;
        }
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        resolve(ok);
      };

      const maxWait = Math.max(5000, Math.min(22000, Math.round((text.length * 140) / this.rate) + 4000));
      this.activeTimer = setTimeout(() => finish(false), maxWait);

      audio.onplay = () => {
        this.setMode("network");
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);

      audio.play().catch(() => finish(false));
    });
  }

  private waitVisualSyncDuration(text: string, token: number): Promise<void> {
    return new Promise((resolve) => {
      if (this.stopped || this.paused || token !== this.runToken) {
        resolve();
        return;
      }
      const baseMs = Math.max(1500, Math.min(7200, text.length * 68));
      const scaledMs = Math.round(baseMs / this.rate);
      this.activeTimer = setTimeout(() => {
        this.activeTimer = null;
        resolve();
      }, scaledMs);
    });
  }
}

// Singleton compatibility helpers for simple one-shot callers (e.g. ZorviaAiSuiteModal)
let simpleController: TeacherSpeechController | null = null;

export function speakAsHumanTeacher(rawText: string, onEnd?: () => void, rateMultiplier = 1) {
  if (typeof window === "undefined") return;
  if (simpleController) simpleController.stop();
  simpleController = new TeacherSpeechController({
    onComplete: onEnd,
  });
  simpleController.start(
    [{ id: "single", text: rawText, boardItemIndex: null }],
    rateMultiplier
  );
}

export function stopTeacherVoice() {
  if (simpleController) {
    simpleController.stop();
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

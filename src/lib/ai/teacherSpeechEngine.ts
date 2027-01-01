import { sanitizeBoardText } from "@/lib/ai/responseSanitizer";
import { fetchWithResilience } from "@/lib/net/resilientFetch";

export type VoicePlaybackMode = "native" | "network" | "visual-sync" | "muted";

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
  onAudioBlocked?: (blocked: boolean) => void;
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
  let s = sanitizeBoardText(raw)
    .replace(/[*#_`~>|•📌📐⭕⚛️🌧️🧠🃏✅📝🧮✨📚⭐🗺️⚖️🎯💡🔥🧑‍🏫✓←→]/g, " ")
    .replace(/\[([^\]]+)\]/g, " $1 ")
    .replace(/[{}]/g, " ")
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
      .replace(/≈/g, " يساوي تقريباً ")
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
      .replace(/≈/g, " approximately equal to ")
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
 * Splits long text into short natural sentences (<= maxChars) so Android WebView
 * and mobile browsers never truncate Web Speech API utterances after ~15 seconds.
 */
export function splitTextIntoNaturalChunks(text: string, maxChars = 100): string[] {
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
  if (prefix === "ar" && (vLang.includes("eg") || vLang.includes("sa") || vLang.includes("ae"))) {
    score += 14;
  }
  if (/natural|neural|wavenet|online/i.test(voice.name)) score += 60;
  if (/google|microsoft|apple|samsung|premium|enhanced/i.test(voice.name)) score += 40;
  if (/salma|shakir|zariyah|hamed|maged|tarik|laila|aria|jenny|guy/i.test(voice.name)) score += 25;
  if (!voice.localService) score += 10;
  return score;
}

export async function waitForSystemVoices(timeoutMs = 500): Promise<SpeechSynthesisVoice[]> {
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

// Persistent silent WAV (1 frame of silence) used to unlock HTMLAudioElement inside a user gesture
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

let sharedAudioCtx: AudioContext | null = null;
let sharedAudioEl: HTMLAudioElement | null = null;
let audioUnlockedOnce = false;

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!sharedAudioEl) {
    const el = new Audio();
    el.preload = "auto";
    el.setAttribute("playsinline", "true");
    sharedAudioEl = el;
  }
  return sharedAudioEl;
}

/**
 * Call inside a user click/tap gesture so Android WebView, iOS Safari, and desktop
 * browsers unlock SpeechSynthesis, AudioContext, and a persistent HTMLAudioElement
 * so audio remains audible even after async AI requests finish.
 */
export function unlockTeacherAudio(): void {
  if (typeof window === "undefined") return;

  // 1) Unlock & keep persistent Web AudioContext resumed
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === "suspended") {
        sharedAudioCtx.resume().catch(() => {});
      }
      const buffer = sharedAudioCtx.createBuffer(1, 1, 22050);
      const source = sharedAudioCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(sharedAudioCtx.destination);
      source.start(0);
    }
  } catch {
    // Ignore AudioContext unlock issues
  }

  // 2) Unlock & keep a persistent HTMLAudioElement ready for cloud TTS playback
  try {
    const el = getSharedAudioElement();
    if (el && !audioUnlockedOnce) {
      const prevSrc = el.src;
      if (!prevSrc || prevSrc === SILENT_WAV_DATA_URI) {
        el.src = SILENT_WAV_DATA_URI;
        el.muted = false;
        el.volume = 0.01;
        const p = el.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            audioUnlockedOnce = true;
            try {
              el.pause();
              el.currentTime = 0;
              el.volume = 1;
            } catch {
              // Ignore
            }
          }).catch(() => {
            el.volume = 1;
          });
        } else {
          el.volume = 1;
        }
      }
    }
  } catch {
    // Ignore HTMLAudioElement unlock issues
  }

  // 3) Unlock SpeechSynthesis cleanly
  try {
    if ("speechSynthesis" in window) {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      if (!synth.speaking) {
        const prime = new SpeechSynthesisUtterance("");
        prime.volume = 0;
        prime.rate = 1;
        synth.speak(prime);
      }
    }
  } catch {
    // Ignore SpeechSynthesis unlock issues
  }
}

export class TeacherSpeechController {
  private segments: SpeechSegmentInput[] = [];
  private callbacks: SpeechControllerCallbacks = {};
  private rate = 1.0;
  private muted = false;
  private segIdx = 0;
  private chunkIdx = 0;
  private lastReportedSeg = -1;
  private paused = false;
  private stopped = true;
  private runToken = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private activeTimer: ReturnType<typeof setTimeout> | null = null;
  private startWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private keepAliveInterval: ReturnType<typeof setInterval> | null = null;
  private voiceMode: VoicePlaybackMode = "native";
  private nativeArabicUnavailable = false;
  private prefetchedUrls = new Set<string>();

  constructor(callbacks: SpeechControllerCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getMode(): VoicePlaybackMode {
    return this.voiceMode;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean) {
    if (this.muted === muted) return;
    this.muted = muted;
    if (muted) {
      this.setMode("muted");
      if (!this.stopped && !this.paused) {
        this.cancelActiveUtteranceOnly();
        this.runToken += 1;
        this.callbacks.onSpeakingChange?.(false);
        void this.playFromCurrentPosition(this.runToken);
      }
    } else {
      this.callbacks.onAudioBlocked?.(false);
      this.callbacks.onErrorNotice?.(null);
      this.setMode("native");
      if (!this.stopped && !this.paused) {
        this.cancelActiveUtteranceOnly();
        this.runToken += 1;
        void this.playFromCurrentPosition(this.runToken);
      }
    }
  }

  public setRate(newRate: number) {
    const clamped = Math.max(0.65, Math.min(1.5, newRate));
    if (Math.abs(clamped - this.rate) < 0.01) return;
    this.rate = clamped;
    if (this.activeAudio) {
      try {
        this.activeAudio.playbackRate = Math.max(0.75, Math.min(1.5, clamped));
      } catch {
        // Ignore
      }
    }
    if (!this.stopped && !this.paused && !this.muted) {
      this.cancelActiveUtteranceOnly();
      this.runToken += 1;
      void this.playFromCurrentPosition(this.runToken);
    }
  }

  public start(segments: SpeechSegmentInput[], rate = 1.0, muted = false) {
    this.stop();
    this.segments = segments.filter((s) => s.text.trim().length > 0);
    this.rate = Math.max(0.65, Math.min(1.5, rate));
    this.muted = muted;
    this.segIdx = 0;
    this.chunkIdx = 0;
    this.lastReportedSeg = -1;
    this.paused = false;
    this.stopped = false;
    this.runToken += 1;
    this.callbacks.onAudioBlocked?.(false);
    this.callbacks.onErrorNotice?.(null);
    if (muted) {
      this.setMode("muted");
    }
    void this.playFromCurrentPosition(this.runToken);
  }

  public jumpToSegment(targetSegmentIndex: number) {
    if (this.segments.length === 0) return;
    const clamped = Math.max(0, Math.min(this.segments.length - 1, targetSegmentIndex));
    this.segIdx = clamped;
    this.chunkIdx = 0;
    this.lastReportedSeg = -1;
    this.stopped = false;
    this.paused = false;
    this.runToken += 1;
    this.cancelActiveUtteranceOnly();
    void this.playFromCurrentPosition(this.runToken);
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
    void this.playFromCurrentPosition(this.runToken);
  }

  public retryVoice() {
    if (this.stopped) return;
    unlockTeacherAudio();
    this.muted = false;
    this.paused = false;
    this.runToken += 1;
    this.cancelActiveUtteranceOnly();
    this.callbacks.onAudioBlocked?.(false);
    this.callbacks.onErrorNotice?.(null);
    this.setMode("native");
    void this.playFromCurrentPosition(this.runToken);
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
    if (this.startWatchdogTimer) {
      clearTimeout(this.startWatchdogTimer);
      this.startWatchdogTimer = null;
    }
    if (this.keepAliveInterval) {
      clearInterval(this.keepAliveInterval);
      this.keepAliveInterval = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.onplay = null;
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.pause();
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

  private async waitMs(ms: number, token: number): Promise<boolean> {
    if (ms <= 0) return !this.stopped && !this.paused && token === this.runToken;
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        if (this.activeTimer === t) this.activeTimer = null;
        resolve(!this.stopped && !this.paused && token === this.runToken);
      }, ms);
      this.activeTimer = t;
    });
  }

  private async playFromCurrentPosition(token: number) {
    if (this.stopped || this.paused || token !== this.runToken) return;

    while (this.segIdx < this.segments.length) {
      if (this.stopped || this.paused || token !== this.runToken) return;

      const seg = this.segments[this.segIdx];
      if (this.lastReportedSeg !== this.segIdx) {
        this.lastReportedSeg = this.segIdx;
        this.callbacks.onSegmentStart?.(this.segIdx, seg.boardItemIndex);
      }

      const lang = detectTextLanguage(seg.text);
      const clean = cleanTextForNaturalSpeech(seg.text, lang);
      const chunks = splitTextIntoNaturalChunks(clean, 100);

      if (this.muted) {
        this.callbacks.onSpeakingChange?.(false);
        this.setMode("muted");
        while (this.chunkIdx < chunks.length) {
          if (this.stopped || this.paused || token !== this.runToken) return;
          await this.waitVisualSyncDuration(chunks[this.chunkIdx], token);
          if (this.stopped || this.paused || token !== this.runToken) return;
          this.chunkIdx += 1;
        }
      } else {
        this.callbacks.onSpeakingChange?.(true);
        while (this.chunkIdx < chunks.length) {
          if (this.stopped || this.paused || token !== this.runToken) return;
          // Prefetch next chunk's cloud audio in background for seamless transitions
          const nextChunk = chunks[this.chunkIdx + 1];
          if (nextChunk) {
            this.prefetchNetworkAudio(nextChunk, lang);
          }
          await this.speakSingleChunk(chunks[this.chunkIdx], lang, token);
          if (this.stopped || this.paused || token !== this.runToken) return;
          this.chunkIdx += 1;
        }
      }

      if (this.stopped || this.paused || token !== this.runToken) return;
      this.segIdx += 1;
      this.chunkIdx = 0;

      // Tiny natural breathing pause between steps
      if (this.segIdx < this.segments.length) {
        await this.waitMs(220, token);
      }
    }

    if (!this.stopped && !this.paused && token === this.runToken) {
      this.stopped = true;
      this.callbacks.onSpeakingChange?.(false);
      this.callbacks.onComplete?.();
    }
  }

  private buildTtsCandidateUrls(text: string, lang: string): string[] {
    const tl = (lang || "ar").toLowerCase().replace(/[^a-z-]/g, "").slice(0, 5) || "ar";
    const baseTl = tl.startsWith("ar") ? "ar" : tl.slice(0, 2);
    const q = text.trim().slice(0, 190);
    if (!q) return [];
    const encodedQ = encodeURIComponent(q);
    return [
      `/api/tts?lang=${encodeURIComponent(baseTl)}&text=${encodedQ}`,
      `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(baseTl)}&q=${encodedQ}`,
      `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(baseTl)}&q=${encodedQ}`,
    ];
  }

  private prefetchNetworkAudio(text: string, lang: string): void {
    if (typeof window === "undefined" || typeof fetch === "undefined") return;
    const urls = this.buildTtsCandidateUrls(text, lang);
    const proxyUrl = urls[0];
    if (!proxyUrl || this.prefetchedUrls.has(proxyUrl)) return;
    // Cap tracked prefetch keys to prevent unbounded growth during long lectures
    if (this.prefetchedUrls.size >= 60) {
      const oldest = this.prefetchedUrls.values().next().value;
      if (oldest) this.prefetchedUrls.delete(oldest);
    }
    this.prefetchedUrls.add(proxyUrl);
    fetchWithResilience(proxyUrl, { method: "GET" }, { timeoutMs: 6500, retries: 1, retryDelayMs: 250 })
      .then((res) => {
        if (!res.ok) this.prefetchedUrls.delete(proxyUrl);
      })
      .catch(() => {
        this.prefetchedUrls.delete(proxyUrl);
      });
  }

  private async speakSingleChunk(text: string, lang: string, token: number): Promise<void> {
    if (this.stopped || this.paused || token !== this.runToken) return;
    const isAr = lang.startsWith("ar");

    // 1) Try native Web Speech API ONLY if a real matching voice is installed on the device
    // (For Arabic on Android WebView, voices are often missing or silent — skip straight to Cloud TTS!)
    const hasWebSpeech = typeof window !== "undefined" && "speechSynthesis" in window;
    if (hasWebSpeech && !(isAr && this.nativeArabicUnavailable)) {
      const voices = await waitForSystemVoices(350);
      if (this.stopped || this.paused || token !== this.runToken) return;
      const bestVoice = isAr
        ? pickBestHumanVoice(voices, "ar-EG") || pickBestHumanVoice(voices, "ar-SA")
        : pickBestHumanVoice(voices, lang);

      // Only attempt native speech when a genuine matching voice exists
      // (When voices.length === 0 or no Arabic voice exists, go directly to Cloud TTS!)
      if (bestVoice !== null) {
        const nativeOk = await this.speakNativeChunk(text, lang, bestVoice, token);
        if (nativeOk || this.stopped || this.paused || token !== this.runToken) {
          return;
        }
        if (isAr) {
          this.nativeArabicUnavailable = true;
        }
      } else if (isAr) {
        this.nativeArabicUnavailable = true;
      }
    }

    // 2) Free Cloud Arabic TTS Audio (same-origin /api/tts proxy + direct fallbacks)
    this.setMode("network");
    const networkResult = await this.speakNetworkAudioChunk(text, lang, token);
    if (networkResult === "played" || this.stopped || this.paused || token !== this.runToken) {
      return;
    }

    // 3) Silent Visual-Sync Timed Pacing Fallback (never freezes board)
    this.setMode("visual-sync");
    this.callbacks.onSpeakingChange?.(false);
    this.callbacks.onErrorNotice?.(null);
    if (networkResult === "blocked") {
      this.callbacks.onAudioBlocked?.(true);
    }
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

      let done = false;
      let started = false;
      let startedAt = 0;

      const clearLocalTimers = () => {
        if (this.activeTimer) {
          clearTimeout(this.activeTimer);
          this.activeTimer = null;
        }
        if (this.startWatchdogTimer) {
          clearTimeout(this.startWatchdogTimer);
          this.startWatchdogTimer = null;
        }
        if (this.keepAliveInterval) {
          clearInterval(this.keepAliveInterval);
          this.keepAliveInterval = null;
        }
      };

      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        clearLocalTimers();
        resolve(ok);
      };

      // Small yield after cancel() prevents Android WebView from dropping the utterance
      setTimeout(() => {
        if (done || this.stopped || this.paused || token !== this.runToken) {
          finish(false);
          return;
        }
        try {
          const synth = window.speechSynthesis;
          if (synth.paused) {
            try {
              synth.resume();
            } catch {
              // Ignore
            }
          }

          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = voice?.lang || lang;
          if (voice) utter.voice = voice;
          utter.rate = Math.max(0.65, Math.min(1.5, (lang.startsWith("ar") ? 0.96 : 1.0) * this.rate));
          utter.pitch = 1.0;
          utter.volume = 1;

          // If onstart never fires in 1.8s (silent/broken Android WebView TTS), fall back immediately to Cloud TTS
          this.startWatchdogTimer = setTimeout(() => {
            if (!started && !done) {
              try {
                synth.cancel();
              } catch {
                // Ignore
              }
              finish(false);
            }
          }, 1800);

          // Hard completion watchdog so WebView can never hang if onend never fires
          const maxWait = Math.max(
            4200,
            Math.min(17000, Math.round((text.length * 130) / this.rate) + 2800)
          );
          this.activeTimer = setTimeout(() => finish(started), maxWait);

          utter.onstart = () => {
            started = true;
            startedAt = Date.now();
            if (this.startWatchdogTimer) {
              clearTimeout(this.startWatchdogTimer);
              this.startWatchdogTimer = null;
            }
            this.callbacks.onAudioBlocked?.(false);
            this.setMode("native");
            // Keep-alive prevents Chromium/WebView from pausing silently around 14s
            this.keepAliveInterval = setInterval(() => {
              try {
                if (synth.speaking && synth.paused && !this.paused) {
                  synth.resume();
                }
              } catch {
                // Ignore
              }
            }, 4000);
          };

          utter.onend = () => {
            const elapsedMs = startedAt > 0 ? Date.now() - startedAt : 0;
            // Detect fake/silent Android WebView TTS that finishes instantly without speaking
            if (text.length > 10 && elapsedMs > 0 && elapsedMs < 140) {
              finish(false);
              return;
            }
            finish(true);
          };

          utter.onerror = (ev) => {
            if (
              this.stopped ||
              this.paused ||
              token !== this.runToken ||
              ev.error === "interrupted" ||
              ev.error === "canceled"
            ) {
              finish(true);
              return;
            }
            finish(false);
          };

          synth.speak(utter);
        } catch {
          finish(false);
        }
      }, 45);
    });
  }

  private async speakNetworkAudioChunk(
    text: string,
    lang: string,
    token: number
  ): Promise<"played" | "blocked" | "failed"> {
    const urls = this.buildTtsCandidateUrls(text, lang);
    let sawBlocked = false;

    for (const url of urls) {
      if (this.stopped || this.paused || token !== this.runToken) return "failed";
      const status = await this.playSingleAudioUrl(url, text.length, token);
      if (status === "played") return "played";
      if (status === "blocked") {
        sawBlocked = true;
        break; // Autoplay blocked by browser — retrying another URL won't unblock it
      }
    }

    return sawBlocked ? "blocked" : "failed";
  }

  private playSingleAudioUrl(
    url: string,
    textLength: number,
    token: number
  ): Promise<"played" | "blocked" | "failed"> {
    return new Promise((resolve) => {
      if (this.stopped || this.paused || token !== this.runToken || typeof Audio === "undefined") {
        resolve("failed");
        return;
      }

      const audio = getSharedAudioElement() || new Audio();
      audio.onplay = null;
      audio.onended = null;
      audio.onerror = null;

      try {
        audio.pause();
      } catch {
        // Ignore
      }

      audio.src = url;
      audio.preload = "auto";
      audio.muted = false;
      audio.volume = 1;
      audio.playbackRate = Math.max(0.75, Math.min(1.5, this.rate));
      if ("preservesPitch" in audio) {
        (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = true;
      }
      this.activeAudio = audio;

      let done = false;
      const finish = (status: "played" | "blocked" | "failed") => {
        if (done) return;
        done = true;
        if (this.activeTimer) {
          clearTimeout(this.activeTimer);
          this.activeTimer = null;
        }
        audio.onplay = null;
        audio.onended = null;
        audio.onerror = null;
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        resolve(status);
      };

      const maxWait = Math.max(
        5200,
        Math.min(19000, Math.round((textLength * 135) / this.rate) + 4000)
      );
      this.activeTimer = setTimeout(() => finish("failed"), maxWait);

      audio.onplay = () => {
        this.callbacks.onAudioBlocked?.(false);
        this.callbacks.onErrorNotice?.(null);
        this.callbacks.onSpeakingChange?.(true);
        this.setMode("network");
      };
      audio.onended = () => finish("played");
      audio.onerror = () => finish("failed");

      try {
        audio.load();
      } catch {
        // Ignore
      }

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err: unknown) => {
          const name = err instanceof Error ? err.name : "";
          finish(name === "NotAllowedError" ? "blocked" : "failed");
        });
      }
    });
  }

  private waitVisualSyncDuration(text: string, token: number): Promise<void> {
    return new Promise((resolve) => {
      if (this.stopped || this.paused || token !== this.runToken) {
        resolve();
        return;
      }
      const baseMs = Math.max(1500, Math.min(6800, text.length * 64));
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
  unlockTeacherAudio();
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

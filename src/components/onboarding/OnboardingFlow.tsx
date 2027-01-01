"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Brush,
  Cloud,
  FileSpreadsheet,
  HardDrive,
  Layers,
  PenTool,
  RotateCcw,
  Sparkles,
  Wand2,
} from "lucide-react";
import { AppBrandLogo } from "@/components/shared/AppBrandLogo";
import { ThemeAndLangControls } from "@/components/shared/ThemeAndLangControls";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppStore } from "@/store/useAppStore";

type DemoBrush = "fountain" | "calligraphy" | "watercolor" | "neon";
type DemoTemplate = "cornell" | "math" | "planner" | "luxury";

export function OnboardingFlow() {
  const { t, isRTL } = useTranslation();
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const theme = useAppStore((s) => s.theme);

  const [step, setStep] = useState(0);
  const [activeBrush, setActiveBrush] = useState<DemoBrush>("neon");
  const [activeTemplate, setActiveTemplate] = useState<DemoTemplate>("cornell");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const totalSlides = 3;
  const slide = t.onboarding.slides[step];

  // Seed a sample brushstroke on Slide 1 mount/reset
  const drawSampleWave = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Neon purple wave
    ctx.shadowColor = "#a855f7";
    ctx.shadowBlur = 16;
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 24; x <= w - 24; x += 4) {
      const progress = (x - 24) / (w - 48);
      const y =
        h * 0.52 +
        Math.sin(progress * Math.PI * 3.2) * (h * 0.22) * (1 - progress * 0.25);
      if (x === 24) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Crisp inner core
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  };

  useEffect(() => {
    if (step !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawSampleWave(ctx, canvas.width, canvas.height);
  }, [step, theme]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPointRef.current = getPointerPos(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPointRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    const pt = getPointerPos(e);
    const prev = lastPointRef.current;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (activeBrush === "fountain") {
      ctx.strokeStyle = theme === "dark" ? "#f5f3ff" : "#1e1b4b";
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = 0.95;
    } else if (activeBrush === "calligraphy") {
      ctx.strokeStyle = "#8b5cf6";
      ctx.lineWidth = 7;
      ctx.globalAlpha = 0.92;
    } else if (activeBrush === "watercolor") {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 14;
      ctx.globalAlpha = 0.28;
    } else {
      ctx.shadowColor = "#a855f7";
      ctx.shadowBlur = 14;
      ctx.strokeStyle = "#d8b4fe";
      ctx.lineWidth = 4;
    }

    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const clearPreviewCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const NextArrow = isRTL ? ArrowLeft : ArrowRight;
  const PrevArrow = isRTL ? ArrowRight : ArrowLeft;

  return (
    <main className="zorvia-aura-bg min-h-screen w-full flex flex-col justify-between px-4 py-5 sm:px-8 sm:py-7 relative z-10">
      {/* Top Bar */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AppBrandLogo size="sm" />
          <div className="hidden sm:block">
            <div className="text-sm font-extrabold tracking-widest flex items-center gap-1.5">
              <span>{t.brand.first}</span>
              <span className="text-violet-400">{t.brand.second}</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {t.onboarding.stepLabel} {step + 1} {t.onboarding.of} {totalSlides}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeAndLangControls compact />
          <button
            type="button"
            onClick={completeOnboarding}
            className="h-9 px-4 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] zorvia-glass cursor-pointer transition-colors"
          >
            {t.common.skip}
          </button>
        </div>
      </header>

      {/* Center Slide Card */}
      <section className="w-full max-w-5xl mx-auto my-auto py-6">
        <div className="zorvia-glass rounded-[32px] p-5 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
          {/* Interactive Visual Stage */}
          <div className="lg:col-span-6 order-1">
            {step === 0 && (
              <div className="rounded-3xl p-4 sm:p-5 bg-gradient-to-br from-violet-950/60 via-[#0d071d] to-indigo-950/50 border border-violet-500/30 shadow-inner">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-violet-300 flex items-center gap-1.5">
                    <PenTool className="w-3.5 h-3.5" />
                    {t.onboarding.tryBrushLabel}
                  </span>
                  <button
                    type="button"
                    onClick={clearPreviewCanvas}
                    className="text-[11px] text-violet-300/80 hover:text-white flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {typeof document !== "undefined" && document.documentElement.lang === "ar" ? "إعادة تعيين" : "Reset"}
                  </button>
                </div>

                <canvas
                  ref={canvasRef}
                  width={480}
                  height={210}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-44 sm:h-52 rounded-2xl bg-[#070412]/90 border border-violet-500/20 touch-none cursor-crosshair"
                />

                <div className="grid grid-cols-4 gap-2 mt-3">
                  {(
                    [
                      { id: "fountain", label: slide.highlights[0], color: "bg-slate-200 text-slate-900" },
                      { id: "calligraphy", label: slide.highlights[1], color: "bg-violet-500 text-white" },
                      { id: "watercolor", label: slide.highlights[2], color: "bg-sky-400 text-slate-950" },
                      { id: "neon", label: slide.highlights[3], color: "bg-fuchsia-500 text-white" },
                    ] as const
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setActiveBrush(b.id)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-semibold transition-all cursor-pointer truncate border ${
                        activeBrush === b.id
                          ? "border-violet-400 bg-violet-600/35 text-white shadow-[0_0_16px_rgba(139,92,246,0.45)]"
                          : "border-white/10 bg-white/5 text-violet-200/80 hover:bg-white/10"
                      }`}
                    >
                      <span className={`inline-block w-2 h-2 rounded-full me-1.5 ${b.color.split(" ")[0]}`} />
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="rounded-3xl p-5 bg-gradient-to-br from-indigo-950/60 via-[#0d071d] to-violet-950/50 border border-violet-500/30">
                {/* Interactive Template Preview Sheet */}
                <div
                  className={`h-52 sm:h-56 rounded-2xl p-4 relative overflow-hidden border transition-all duration-300 ${
                    activeTemplate === "luxury"
                      ? "bg-gradient-to-br from-[#1d142f] to-[#120b20] border-amber-400/35"
                      : "bg-[#090517] border-violet-400/25"
                  }`}
                >
                  {activeTemplate === "cornell" && (
                    <div className="h-full w-full flex flex-col gap-2">
                      <div className="h-7 border-b border-violet-400/35 flex items-center justify-between text-[11px] text-violet-300 font-semibold">
                        <span>CORNELL NOTES · LECTURE 04</span>
                        <span>2026</span>
                      </div>
                      <div className="flex-1 grid grid-cols-12 gap-2">
                        <div className="col-span-4 border-e border-violet-400/30 pe-2 space-y-2 pt-1">
                          <div className="h-2.5 w-4/5 rounded bg-violet-400/30" />
                          <div className="h-2 w-3/5 rounded bg-violet-400/20" />
                          <div className="h-2.5 w-5/6 rounded bg-violet-400/30 mt-3" />
                        </div>
                        <div className="col-span-8 ps-2 space-y-2.5 pt-1">
                          <div className="h-2 w-full rounded bg-white/15" />
                          <div className="h-2 w-11/12 rounded bg-white/10" />
                          <div className="h-2 w-4/5 rounded bg-white/15" />
                          <div className="h-2 w-full rounded bg-white/10" />
                        </div>
                      </div>
                      <div className="h-8 border-t border-violet-400/35 pt-1.5 flex items-center gap-2">
                        <span className="text-[10px] uppercase tracking-wider text-violet-300 font-semibold">
                          Summary
                        </span>
                        <div className="h-2 flex-1 rounded bg-violet-500/25" />
                      </div>
                    </div>
                  )}

                  {activeTemplate === "math" && (
                    <div
                      className="h-full w-full rounded-xl p-3 flex flex-col justify-between"
                      style={{
                        backgroundImage:
                          "linear-gradient(rgba(139,92,246,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(139,92,246,0.18) 1px, transparent 1px)",
                        backgroundSize: "20px 20px",
                      }}
                    >
                      <span className="text-[11px] font-mono text-sky-300 bg-[#090517]/80 px-2 py-0.5 rounded w-fit">
                        ∫ f(x) dx = F(b) − F(a)
                      </span>
                      <div className="text-[11px] text-violet-200/80 bg-[#090517]/85 px-2.5 py-1 rounded-lg w-fit">
                        5mm Precision Engineering Grid
                      </div>
                    </div>
                  )}

                  {activeTemplate === "planner" && (
                    <div className="h-full w-full grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                        <div className="text-[11px] font-bold text-emerald-300">
                          Today&apos;s Focus
                        </div>
                        <div className="h-2 w-full rounded bg-emerald-400/25" />
                        <div className="h-2 w-3/4 rounded bg-white/15" />
                        <div className="h-2 w-5/6 rounded bg-white/15" />
                      </div>
                      <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                        <div className="text-[11px] font-bold text-violet-300">
                          Time Blocks
                        </div>
                        <div className="h-5 rounded bg-violet-500/25 border border-violet-400/30" />
                        <div className="h-5 rounded bg-sky-500/20 border border-sky-400/25" />
                      </div>
                    </div>
                  )}

                  {activeTemplate === "luxury" && (
                    <div className="h-full w-full flex flex-col justify-between p-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-amber-300">
                          Obsidian Gold Texture
                        </span>
                        <Sparkles className="w-4 h-4 text-amber-300" />
                      </div>
                      <div className="space-y-3">
                        <div className="h-px bg-amber-300/25" />
                        <div className="h-px bg-amber-300/20" />
                        <div className="h-px bg-amber-300/25" />
                        <div className="h-px bg-amber-300/20" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2 mt-3">
                  {(
                    [
                      { id: "cornell", label: slide.highlights[0] },
                      { id: "math", label: slide.highlights[1] },
                      { id: "planner", label: slide.highlights[2] },
                      { id: "luxury", label: slide.highlights[3] },
                    ] as const
                  ).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setActiveTemplate(tpl.id)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-semibold transition-all cursor-pointer truncate border ${
                        activeTemplate === tpl.id
                          ? "border-violet-400 bg-violet-600/35 text-white shadow-[0_0_16px_rgba(139,92,246,0.45)]"
                          : "border-white/10 bg-white/5 text-violet-200/80 hover:bg-white/10"
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="rounded-3xl p-5 bg-gradient-to-br from-violet-950/70 via-[#0e0720] to-emerald-950/40 border border-violet-500/30 space-y-4">
                <div className="rounded-2xl p-4 bg-[#070412]/80 border border-violet-400/25 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-700 flex items-center justify-center text-white shadow-lg">
                      <Cloud className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white">
                        Google Drive · 10 GB Free
                      </div>
                      <div className="text-xs text-violet-300/80">
                        drive.file · Encrypted Local-First Sync
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    FREE
                  </span>
                </div>

                <div className="rounded-2xl p-4 bg-[#070412]/80 border border-amber-400/25 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                      <Wand2 className="w-4 h-4" />
                      <span>Zorvia AI Study Tutor</span>
                    </div>
                    <span className="text-[11px] text-violet-200/80 font-medium">
                      2 Daily Credits
                    </span>
                  </div>
                  <p className="text-xs text-violet-100/85 leading-relaxed">
                    Instantly convert handwritten lecture pages into structured flashcards, summaries, and clean study guides.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl p-3 bg-white/5 border border-white/10 flex items-center gap-2.5">
                    <HardDrive className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="text-xs font-medium text-violet-100">
                      {slide.highlights[2]}
                    </span>
                  </div>
                  <div className="rounded-2xl p-3 bg-white/5 border border-white/10 flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-violet-400 shrink-0" />
                    <span className="text-xs font-medium text-violet-100">
                      {slide.highlights[3]}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Copy & Controls */}
          <div className="lg:col-span-6 order-2 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-700 dark:text-violet-300 text-xs font-semibold">
                {step === 0 && <Brush className="w-3.5 h-3.5" />}
                {step === 1 && <Layers className="w-3.5 h-3.5" />}
                {step === 2 && <FileSpreadsheet className="w-3.5 h-3.5" />}
                <span>{slide.badge}</span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[var(--text-primary)] leading-tight">
                {slide.title}
              </h1>

              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                {slide.subtitle}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {slide.highlights.map((item) => (
                  <span
                    key={item}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-pill)] border border-[var(--border-glass)] text-[var(--text-primary)]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>

            {/* Slide Indicators + Navigation */}
            <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {[0, 1, 2].map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => setStep(idx)}
                    className={`h-2.5 rounded-full transition-all cursor-pointer ${
                      step === idx
                        ? "w-8 bg-gradient-to-r from-violet-500 to-purple-400 shadow-[0_0_12px_rgba(139,92,246,0.6)]"
                        : "w-2.5 bg-violet-500/25 hover:bg-violet-500/45"
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2.5">
                {step > 0 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                    className="h-11 px-4 rounded-2xl zorvia-glass text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <PrevArrow className="w-4 h-4" />
                    <span>{t.common.back}</span>
                  </button>
                )}

                {step < totalSlides - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.min(totalSlides - 1, s + 1))}
                    className="zorvia-btn-primary h-11 px-6 rounded-2xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <span>{t.common.next}</span>
                    <NextArrow className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={completeOnboarding}
                    className="zorvia-btn-primary h-11 px-6 rounded-2xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <span>{t.common.getStarted}</span>
                    <NextArrow className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="text-center text-xs text-[var(--text-muted)]">
        {t.auth.entitlementPreview}
      </footer>
    </main>
  );
}

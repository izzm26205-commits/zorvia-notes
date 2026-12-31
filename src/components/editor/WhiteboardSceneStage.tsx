"use client";

import React, { useCallback, useEffect, useRef } from "react";
import {
  ArrowDown,
  BookOpen,
  CheckCircle2,
  Compass,
  FlaskConical,
  Lightbulb,
  Sparkles,
  Star,
} from "lucide-react";
import type { BoardItem, DiagramKind, LessonScene } from "@/lib/ai/whiteboardTypes";

export type StudentDrawTool = "none" | "pen" | "eraser";

interface StudentStroke {
  tool: "pen" | "eraser";
  color: string;
  widthRatio: number;
  points: Array<{ x: number; y: number }>;
}

interface WhiteboardSceneStageProps {
  scene: LessonScene;
  totalScenes: number;
  language: "ar" | "en";
  revealedCount: number;
  activeItemIndex: number | null;
  activeSubtitle: string;
  drawTool: StudentDrawTool;
  penColor: string;
  clearSignal: number;
}

function DiagramGraphic({
  diagramType,
  nodes,
  accent,
}: {
  diagramType: DiagramKind;
  nodes: Array<{ label: string; value?: string }>;
  accent: string;
}) {
  const n0 = nodes[0]?.label || "A";
  const n1 = nodes[1]?.label || "B";
  const n2 = nodes[2]?.label || "C";
  const n3 = nodes[3]?.label || "D";

  if (diagramType === "triangle") {
    return (
      <svg viewBox="0 0 340 185" className="w-full max-w-[340px] h-auto mx-auto select-none">
        <defs>
          <marker id="wb-arrow-tri" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L0,6 L7,3 z" fill={accent} />
          </marker>
        </defs>
        <polygon
          points="75,148 255,148 75,38"
          fill="rgba(56,189,248,0.08)"
          stroke={accent}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Right-angle square */}
        <polyline points="75,130 93,130 93,148" fill="none" stroke="#fbbf24" strokeWidth="2" />
        {/* Labels */}
        <text x="52" y="96" fill="#e2e8f0" fontSize="12" fontWeight="700" textAnchor="middle">
          {n0.slice(0, 18)}
        </text>
        <text x="165" y="170" fill="#e2e8f0" fontSize="12" fontWeight="700" textAnchor="middle">
          {n1.slice(0, 20)}
        </text>
        <text x="182" y="84" fill="#fbbf24" fontSize="12" fontWeight="800" textAnchor="middle">
          {n2.slice(0, 20)}
        </text>
      </svg>
    );
  }

  if (diagramType === "circle") {
    return (
      <svg viewBox="0 0 320 180" className="w-full max-w-[320px] h-auto mx-auto select-none">
        <circle cx="160" cy="90" r="64" fill="rgba(52,211,153,0.07)" stroke={accent} strokeWidth="2.8" />
        <line x1="160" y1="90" x2="224" y2="90" stroke="#fbbf24" strokeWidth="2.4" strokeDasharray="4 3" />
        <circle cx="160" cy="90" r="4" fill="#fbbf24" />
        <text x="192" y="82" fill="#fbbf24" fontSize="11.5" fontWeight="700" textAnchor="middle">
          {n0.slice(0, 14)}
        </text>
        <text x="160" y="18" fill="#e2e8f0" fontSize="11.5" fontWeight="700" textAnchor="middle">
          {n1.slice(0, 24)}
        </text>
        <text x="160" y="173" fill="#94a3b8" fontSize="11" fontWeight="600" textAnchor="middle">
          {n2.slice(0, 26)}
        </text>
      </svg>
    );
  }

  if (diagramType === "axes") {
    return (
      <svg viewBox="0 0 340 185" className="w-full max-w-[340px] h-auto mx-auto select-none">
        <line x1="40" y1="150" x2="310" y2="150" stroke="#94a3b8" strokeWidth="2" />
        <line x1="65" y1="170" x2="65" y2="20" stroke="#94a3b8" strokeWidth="2" />
        <path
          d="M 65 142 Q 150 120 280 35"
          fill="none"
          stroke={accent}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="165" cy="96" r="4.5" fill="#fbbf24" />
        <text x="165" y="82" fill="#fbbf24" fontSize="11" fontWeight="700" textAnchor="middle">
          {n2.slice(0, 18)}
        </text>
        <text x="296" y="166" fill="#cbd5e1" fontSize="11" fontWeight="700" textAnchor="end">
          {n0.slice(0, 18)}
        </text>
        <text x="72" y="28" fill="#cbd5e1" fontSize="11" fontWeight="700" textAnchor="start">
          {n1.slice(0, 18)}
        </text>
      </svg>
    );
  }

  if (diagramType === "wave") {
    return (
      <svg viewBox="0 0 340 170" className="w-full max-w-[340px] h-auto mx-auto select-none">
        <line x1="20" y1="90" x2="320" y2="90" stroke="rgba(148,163,184,0.45)" strokeDasharray="4 4" strokeWidth="1.5" />
        <path
          d="M 25 90 Q 62 24, 100 90 T 175 90 T 250 90 T 320 90"
          fill="none"
          stroke={accent}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <line x1="62" y1="57" x2="62" y2="90" stroke="#fbbf24" strokeWidth="1.8" />
        <text x="62" y="45" fill="#fbbf24" fontSize="11" fontWeight="700" textAnchor="middle">
          {n0.slice(0, 16)}
        </text>
        <text x="175" y="148" fill="#e2e8f0" fontSize="11" fontWeight="700" textAnchor="middle">
          {n1.slice(0, 22)}
        </text>
      </svg>
    );
  }

  if (diagramType === "atom") {
    return (
      <svg viewBox="0 0 320 180" className="w-full max-w-[320px] h-auto mx-auto select-none">
        <ellipse cx="160" cy="90" rx="90" ry="34" transform="rotate(-24 160 90)" fill="none" stroke={accent} strokeWidth="2" opacity="0.85" />
        <ellipse cx="160" cy="90" rx="90" ry="34" transform="rotate(24 160 90)" fill="none" stroke="#34d399" strokeWidth="2" opacity="0.85" />
        <circle cx="160" cy="90" r="16" fill="#fbbf24" fillOpacity="0.22" stroke="#fbbf24" strokeWidth="2.4" />
        <text x="160" y="94" fill="#fef08a" fontSize="10.5" fontWeight="800" textAnchor="middle">
          {n0.slice(0, 10)}
        </text>
        <text x="60" y="42" fill="#cbd5e1" fontSize="10.5" fontWeight="700" textAnchor="middle">
          {n1.slice(0, 16)}
        </text>
        <text x="260" y="145" fill="#cbd5e1" fontSize="10.5" fontWeight="700" textAnchor="middle">
          {n2.slice(0, 16)}
        </text>
      </svg>
    );
  }

  if (diagramType === "cycle") {
    return (
      <svg viewBox="0 0 340 185" className="w-full max-w-[340px] h-auto mx-auto select-none">
        <defs>
          <marker id="wb-arrow-cyc" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
            <path d="M0,0 L0,6 L6,3 z" fill="#fbbf24" />
          </marker>
        </defs>
        <path d="M 195 36 A 64 64 0 0 1 236 108" fill="none" stroke="#fbbf24" strokeWidth="2" markerEnd="url(#wb-arrow-cyc)" />
        <path d="M 212 142 A 64 64 0 0 1 124 142" fill="none" stroke="#fbbf24" strokeWidth="2" markerEnd="url(#wb-arrow-cyc)" />
        <path d="M 104 108 A 64 64 0 0 1 145 36" fill="none" stroke="#fbbf24" strokeWidth="2" markerEnd="url(#wb-arrow-cyc)" />
        <rect x="115" y="12" width="110" height="32" rx="10" fill="rgba(56,189,248,0.16)" stroke={accent} strokeWidth="1.8" />
        <text x="170" y="32" fill="#f8fafc" fontSize="11" fontWeight="700" textAnchor="middle">{n0.slice(0, 16)}</text>
        <rect x="210" y="112" width="112" height="32" rx="10" fill="rgba(52,211,153,0.16)" stroke="#34d399" strokeWidth="1.8" />
        <text x="266" y="132" fill="#f8fafc" fontSize="11" fontWeight="700" textAnchor="middle">{n1.slice(0, 16)}</text>
        <rect x="18" y="112" width="112" height="32" rx="10" fill="rgba(251,191,36,0.16)" stroke="#fbbf24" strokeWidth="1.8" />
        <text x="74" y="132" fill="#f8fafc" fontSize="11" fontWeight="700" textAnchor="middle">{n2.slice(0, 16)}</text>
      </svg>
    );
  }

  // Default: "flow" or "hierarchy" connected nodes
  const list = nodes.slice(0, 4);
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 py-2">
      {list.map((nd, idx) => (
        <React.Fragment key={idx}>
          <div
            className="px-3 py-2 rounded-xl border text-center min-w-[90px] max-w-[160px]"
            style={{
              backgroundColor: "rgba(15, 23, 42, 0.72)",
              borderColor: idx === 0 ? accent : "rgba(148, 163, 184, 0.35)",
            }}
          >
            <div className="text-xs font-bold text-slate-100">{nd.label}</div>
            {nd.value && <div className="text-[10.5px] text-slate-300 mt-0.5">{nd.value}</div>}
          </div>
          {idx < list.length - 1 && (
            <span className="text-amber-300 font-black text-sm px-0.5">→</span>
          )}
        </React.Fragment>
      ))}
      {list.length === 0 && (
        <div className="text-xs text-slate-300">{n3}</div>
      )}
    </div>
  );
}

function renderBoardItemCard(
  item: BoardItem,
  idx: number,
  isActive: boolean,
  accent: string,
  language: "ar" | "en",
  nextItemIsStep: boolean
) {
  const activeRingStyle: React.CSSProperties = isActive
    ? {
        borderColor: accent,
        boxShadow: `0 0 0 2px ${accent}55, 0 12px 28px -10px ${accent}55`,
      }
    : {};

  return (
    <div key={item.id} className="w-full">
      <div
        className={`rounded-2xl border p-3.5 sm:p-4 transition-all duration-500 animate-[fadeInUp_0.38s_ease-out] ${
          isActive
            ? "bg-white/[0.08] scale-[1.01]"
            : "bg-white/[0.035] border-white/15 opacity-95"
        }`}
        style={activeRingStyle}
      >
        {item.kind === "concept" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${accent}26`, color: accent }}
                >
                  <Lightbulb className="w-4 h-4" />
                </span>
                <h4 className="font-extrabold text-sm sm:text-base text-slate-50">
                  {item.title}
                </h4>
              </div>
              {item.tag && (
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold border"
                  style={{
                    backgroundColor: `${accent}18`,
                    borderColor: `${accent}50`,
                    color: accent,
                  }}
                >
                  {item.tag}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-200 ps-9">
              {item.body}
            </p>
          </div>
        )}

        {item.kind === "formula" && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold text-amber-300">
                {item.label}
              </span>
            </div>
            <div
              dir="ltr"
              className="rounded-xl bg-[#04090c] border-2 border-amber-400/60 px-4 py-3 text-center font-mono text-base sm:text-xl font-black text-amber-200 tracking-wide shadow-inner overflow-x-auto"
            >
              {item.formula}
            </div>
            {item.variables && item.variables.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {item.variables.map((v, vIdx) => (
                  <span
                    key={vIdx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-[11px] text-slate-200"
                  >
                    <code dir="ltr" className="font-mono font-bold text-sky-300">
                      {v.symbol}
                    </code>
                    <span className="text-slate-400">=</span>
                    <span>{v.meaning}</span>
                  </span>
                ))}
              </div>
            )}
            {item.note && (
              <p className="text-[11px] text-emerald-300/90 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{item.note}</span>
              </p>
            )}
          </div>
        )}

        {item.kind === "step" && (
          <div className="flex items-start gap-3">
            <div
              className="w-8 h-8 rounded-full font-black text-xs sm:text-sm flex items-center justify-center shrink-0 border-2"
              style={{
                backgroundColor: `${accent}24`,
                borderColor: accent,
                color: "#ffffff",
              }}
            >
              {item.stepNumber}
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="font-extrabold text-xs sm:text-sm text-sky-200">
                {item.title}
              </div>
              <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                {item.content}
              </p>
              {item.math && (
                <div
                  dir="ltr"
                  className="inline-block mt-1 px-3 py-1.5 rounded-lg bg-[#050a0e] border border-sky-400/40 font-mono text-xs sm:text-sm font-bold text-sky-300"
                >
                  {item.math}
                </div>
              )}
            </div>
          </div>
        )}

        {item.kind === "comparison" && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-emerald-400 shrink-0" />
              <h4 className="font-extrabold text-xs sm:text-sm text-emerald-200">
                {item.title}
              </h4>
            </div>
            <div className="overflow-x-auto rounded-xl border border-white/15">
              <table className="w-full text-[11px] sm:text-xs border-collapse">
                <thead>
                  <tr className="bg-white/10 text-slate-100">
                    <th className="p-2 text-start font-bold border-b border-white/10">
                      {language === "ar" ? "المعيار" : "Aspect"}
                    </th>
                    <th className="p-2 text-start font-bold text-sky-300 border-b border-white/10">
                      {item.leftTitle}
                    </th>
                    <th className="p-2 text-start font-bold text-amber-300 border-b border-white/10">
                      {item.rightTitle}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {item.rows.map((r, rIdx) => (
                    <tr key={rIdx} className={rIdx % 2 === 0 ? "bg-white/[0.02]" : "bg-transparent"}>
                      <td className="p-2 font-semibold text-slate-300 border-b border-white/5">
                        {r.aspect}
                      </td>
                      <td className="p-2 text-slate-100 border-b border-white/5">{r.left}</td>
                      <td className="p-2 text-slate-100 border-b border-white/5">{r.right}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {item.kind === "diagram" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-cyan-200 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                {item.title}
              </span>
            </div>
            <div className="rounded-xl bg-[#050b0e] border border-white/10 p-3">
              <DiagramGraphic
                diagramType={item.diagramType}
                nodes={item.nodes}
                accent={accent}
              />
            </div>
            <p className="text-[11px] sm:text-xs text-slate-300 text-center">{item.caption}</p>
          </div>
        )}

        {item.kind === "summary" && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <h4 className="font-extrabold text-sm text-emerald-200">{item.title}</h4>
            </div>
            <ul className="space-y-1.5 ps-1">
              {item.bullets.map((b, bIdx) => (
                <li key={bIdx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-100">
                  <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <div className="rounded-xl bg-amber-500/15 border border-amber-400/50 p-3 flex items-start gap-2.5">
              <Star className="w-4 h-4 text-amber-300 fill-amber-300 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-100 font-bold leading-relaxed">
                <span className="text-amber-300">
                  {language === "ar" ? "القاعدة الذهبية: " : "Golden Rule: "}
                </span>
                {item.goldenRule}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Visual Connector Arrow between sequential steps */}
      {item.kind === "step" && nextItemIsStep && (
        <div className="flex items-center justify-center py-1 text-amber-300/90">
          <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-400/25 text-[10px] font-bold">
            <ArrowDown className="w-3.5 h-3.5 animate-bounce" />
            {item.arrowLabel && <span>{item.arrowLabel}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export function WhiteboardSceneStage({
  scene,
  totalScenes,
  language,
  revealedCount,
  activeItemIndex,
  activeSubtitle,
  drawTool,
  penColor,
  clearSignal,
}: WhiteboardSceneStageProps) {
  const isAr = language === "ar";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<StudentStroke[]>([]);
  const activeStrokeRef = useRef<StudentStroke | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const redrawStudentInk = useCallback(() => {
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const drawOne = (st: StudentStroke) => {
      if (st.points.length === 0) return;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(2, st.widthRatio * w);
      if (st.tool === "eraser") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = st.color;
      }
      ctx.beginPath();
      const first = st.points[0];
      ctx.moveTo(first.x * w, first.y * h);
      for (let i = 1; i < st.points.length; i++) {
        const pt = st.points[i];
        ctx.lineTo(pt.x * w, pt.y * h);
      }
      if (st.points.length === 1) {
        ctx.lineTo(first.x * w + 0.5, first.y * h + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    };

    for (const st of strokesRef.current) drawOne(st);
    if (activeStrokeRef.current) drawOne(activeStrokeRef.current);
  }, []);

  useEffect(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    redrawStudentInk();
  }, [clearSignal, redrawStudentInk]);

  useEffect(() => {
    const box = containerRef.current;
    const canvas = inkCanvasRef.current;
    if (!box || !canvas) return;

    const syncSize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(100, Math.round(box.clientWidth * dpr));
      const ch = Math.max(100, Math.round(box.clientHeight * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
        redrawStudentInk();
      }
    };

    syncSize();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncSize);
    ro.observe(box);
    return () => ro.disconnect();
  }, [redrawStudentInk]);

  const toNorm = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const visibleItems = scene.boardItems.slice(0, Math.max(0, revealedCount));

  return (
    <div
      ref={containerRef}
      dir={isAr ? "rtl" : "ltr"}
      className="relative flex-1 min-h-0 rounded-2xl border border-emerald-400/25 overflow-hidden flex flex-col shadow-2xl"
      style={{
        background:
          "radial-gradient(circle at 25% 18%, rgba(16, 65, 58, 0.36) 0%, rgba(9, 20, 22, 0.96) 52%, #060d10 100%)",
      }}
    >
      {/* Chalkboard Content Scroller */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 sm:px-6 sm:py-5 space-y-3">
        {/* Scene Header Banner */}
        <div
          className="rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 transition-all"
          style={{
            backgroundColor: `${scene.accent}18`,
            borderColor: `${scene.accent}66`,
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-black text-slate-950 shrink-0"
              style={{ backgroundColor: scene.accent }}
            >
              {isAr
                ? `المشهد ${scene.index + 1} / ${totalScenes}`
                : `Scene ${scene.index + 1} / ${totalScenes}`}
            </span>
            <h3 className="font-extrabold text-sm sm:text-lg text-amber-200 truncate">
              {scene.title}
            </h3>
          </div>
          <span className="text-[11px] text-slate-300 font-semibold">
            {isAr
              ? `${visibleItems.length} / ${scene.boardItems.length} عناصر`
              : `${visibleItems.length} / ${scene.boardItems.length} items`}
          </span>
        </div>

        {/* Progressive Revealed Board Items */}
        {visibleItems.length === 0 ? (
          <div className="py-10 text-center text-xs sm:text-sm text-slate-300 animate-pulse">
            {isAr ? "يستعد المعلم للكتابة على السبورة..." : "Teacher is preparing to write on the board..."}
          </div>
        ) : (
          <div className="space-y-2.5 max-w-4xl mx-auto">
            {visibleItems.map((item, idx) => {
              const nextIsStep =
                idx + 1 < visibleItems.length &&
                visibleItems[idx + 1]?.kind === "step";
              return renderBoardItemCard(
                item,
                idx,
                activeItemIndex === idx,
                scene.accent,
                language,
                nextIsStep
              );
            })}
          </div>
        )}
      </div>

      {/* Live Teacher Subtitle Strip */}
      {activeSubtitle && (
        <div className="shrink-0 bg-black/55 border-t border-white/10 px-4 py-2 text-center">
          <p className="text-xs sm:text-[13px] text-slate-100 font-medium leading-relaxed line-clamp-2">
            {activeSubtitle}
          </p>
        </div>
      )}

      {/* Transparent Student Ink Overlay Canvas */}
      <canvas
        ref={inkCanvasRef}
        onPointerDown={(e) => {
          if (drawTool === "none") return;
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          } catch {
            // Ignore synthetic capture failures
          }
          pointerIdRef.current = e.pointerId;
          activeStrokeRef.current = {
            tool: drawTool === "eraser" ? "eraser" : "pen",
            color: penColor,
            widthRatio: drawTool === "eraser" ? 0.022 : 0.0042,
            points: [toNorm(e)],
          };
          redrawStudentInk();
        }}
        onPointerMove={(e) => {
          if (drawTool === "none" || pointerIdRef.current !== e.pointerId || !activeStrokeRef.current) {
            return;
          }
          e.stopPropagation();
          activeStrokeRef.current.points.push(toNorm(e));
          redrawStudentInk();
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          try {
            e.currentTarget.releasePointerCapture?.(e.pointerId);
          } catch {
            // Ignore
          }
          pointerIdRef.current = null;
          if (activeStrokeRef.current) {
            strokesRef.current.push(activeStrokeRef.current);
            activeStrokeRef.current = null;
            redrawStudentInk();
          }
        }}
        onPointerCancel={() => {
          pointerIdRef.current = null;
          activeStrokeRef.current = null;
          redrawStudentInk();
        }}
        style={{ touchAction: drawTool === "none" ? "auto" : "none" }}
        className={`absolute inset-0 w-full h-full ${
          drawTool === "none"
            ? "pointer-events-none"
            : "pointer-events-auto cursor-crosshair"
        }`}
      />
    </div>
  );
}

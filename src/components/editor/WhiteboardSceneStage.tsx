"use client";

import React, { useCallback, useEffect, useRef } from "react";
import {
  ArrowDown,
  BookOpen,
  CheckCircle2,
  Compass,
  Eraser,
  Eye,
  FlaskConical,
  Lightbulb,
  PenTool,
  Radio,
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
  titleRevealed: boolean;
  isTitleActive: boolean;
  revealedCount: number;
  activeItemIndex: number | null;
  activeSubtitle: string;
  isSpeaking: boolean;
  isPaused: boolean;
  drawTool: StudentDrawTool;
  penColor: string;
  clearSignal: number;
  undoSignal: number;
  onRevealAll?: () => void;
  onJumpToItem?: (itemIdx: number) => void;
}

function DiagramGraphic({
  diagramType,
  nodes,
  isAr,
}: {
  diagramType: DiagramKind;
  nodes: Array<{ label: string; value?: string }>;
  isAr: boolean;
}) {
  const n0 = nodes[0]?.label || (isAr ? "ضلع أ" : "A");
  const n1 = nodes[1]?.label || (isAr ? "ضلع ب" : "B");
  const n2 = nodes[2]?.label || (isAr ? "الوتر ج" : "C");
  const n3 = nodes[3]?.label || (isAr ? "النتيجة" : "Result");

  if (diagramType === "triangle") {
    return (
      <svg viewBox="0 0 360 190" className="w-full max-w-[360px] h-auto mx-auto select-none">
        <polygon
          points="80,152 270,152 80,36"
          fill="rgba(56,189,248,0.09)"
          stroke="#38bdf8"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <polyline points="80,132 100,132 100,152" fill="none" stroke="#fbbf24" strokeWidth="2.2" />
        <circle cx="80" cy="36" r="3.5" fill="#34d399" />
        <circle cx="270" cy="152" r="3.5" fill="#34d399" />
        <circle cx="80" cy="152" r="3.5" fill="#fbbf24" />
        <text x="48" y="96" fill="#f8fafc" fontSize="12" fontWeight="700" textAnchor="middle">
          {n0.slice(0, 18)}
        </text>
        <text x="175" y="176" fill="#f8fafc" fontSize="12" fontWeight="700" textAnchor="middle">
          {n1.slice(0, 22)}
        </text>
        <text x="196" y="82" fill="#fbbf24" fontSize="12.5" fontWeight="800" textAnchor="middle">
          {n2.slice(0, 22)}
        </text>
      </svg>
    );
  }

  if (diagramType === "circle") {
    return (
      <svg viewBox="0 0 340 186" className="w-full max-w-[340px] h-auto mx-auto select-none">
        <circle cx="170" cy="92" r="64" fill="rgba(52,211,153,0.07)" stroke="#38bdf8" strokeWidth="2.8" />
        <line x1="170" y1="92" x2="234" y2="92" stroke="#fbbf24" strokeWidth="2.6" strokeDasharray="5 3" />
        <circle cx="170" cy="92" r="4.5" fill="#fbbf24" />
        <text x="202" y="82" fill="#fbbf24" fontSize="11.5" fontWeight="800" textAnchor="middle">
          {n0.slice(0, 14)}
        </text>
        <text x="170" y="18" fill="#f8fafc" fontSize="11.5" fontWeight="700" textAnchor="middle">
          {n1.slice(0, 24)}
        </text>
        <text x="170" y="176" fill="#34d399" fontSize="11.5" fontWeight="700" textAnchor="middle">
          {n2.slice(0, 26)}
        </text>
      </svg>
    );
  }

  if (diagramType === "axes") {
    return (
      <svg viewBox="0 0 360 190" className="w-full max-w-[360px] h-auto mx-auto select-none">
        <line x1="40" y1="152" x2="322" y2="152" stroke="#94a3b8" strokeWidth="2" />
        <line x1="68" y1="172" x2="68" y2="18" stroke="#94a3b8" strokeWidth="2" />
        <line x1="68" y1="94" x2="172" y2="94" stroke="rgba(52,211,153,0.45)" strokeWidth="1.4" strokeDasharray="4 4" />
        <line x1="172" y1="94" x2="172" y2="152" stroke="rgba(52,211,153,0.45)" strokeWidth="1.4" strokeDasharray="4 4" />
        <path
          d="M 68 144 Q 154 118 296 32"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="172" cy="94" r="5" fill="#fbbf24" />
        <text x="172" y="78" fill="#fbbf24" fontSize="11.5" fontWeight="800" textAnchor="middle">
          {n2.slice(0, 18)}
        </text>
        <text x="314" y="170" fill="#f8fafc" fontSize="11" fontWeight="700" textAnchor="end">
          {n0.slice(0, 18)}
        </text>
        <text x="76" y="28" fill="#f8fafc" fontSize="11" fontWeight="700" textAnchor="start">
          {n1.slice(0, 18)}
        </text>
      </svg>
    );
  }

  if (diagramType === "wave") {
    return (
      <svg viewBox="0 0 360 176" className="w-full max-w-[360px] h-auto mx-auto select-none">
        <line x1="20" y1="92" x2="340" y2="92" stroke="rgba(148,163,184,0.45)" strokeDasharray="4 4" strokeWidth="1.5" />
        <path
          d="M 24 92 Q 64 22, 104 92 T 184 92 T 264 92 T 336 92"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line x1="64" y1="57" x2="64" y2="92" stroke="#fbbf24" strokeWidth="2.2" />
        <circle cx="64" cy="57" r="3.5" fill="#fbbf24" />
        <text x="64" y="42" fill="#fbbf24" fontSize="11.5" fontWeight="800" textAnchor="middle">
          {n0.slice(0, 18)}
        </text>
        <text x="184" y="152" fill="#34d399" fontSize="11.5" fontWeight="700" textAnchor="middle">
          {n1.slice(0, 24)}
        </text>
      </svg>
    );
  }

  if (diagramType === "atom") {
    return (
      <svg viewBox="0 0 340 184" className="w-full max-w-[340px] h-auto mx-auto select-none">
        <ellipse cx="170" cy="92" rx="96" ry="34" transform="rotate(-24 170 92)" fill="none" stroke="#38bdf8" strokeWidth="2.2" opacity="0.9" />
        <ellipse cx="170" cy="92" rx="96" ry="34" transform="rotate(24 170 92)" fill="none" stroke="#34d399" strokeWidth="2.2" opacity="0.9" />
        <circle cx="170" cy="92" r="18" fill="rgba(251,191,36,0.2)" stroke="#fbbf24" strokeWidth="2.4" />
        <circle cx="256" cy="56" r="4.5" fill="#38bdf8" />
        <circle cx="84" cy="128" r="4.5" fill="#34d399" />
        <text x="170" y="96" fill="#fde68a" fontSize="11" fontWeight="800" textAnchor="middle">
          {n0.slice(0, 12)}
        </text>
        <text x="64" y="38" fill="#f8fafc" fontSize="11" fontWeight="700" textAnchor="middle">
          {n1.slice(0, 18)}
        </text>
        <text x="274" y="152" fill="#34d399" fontSize="11" fontWeight="700" textAnchor="middle">
          {n2.slice(0, 18)}
        </text>
      </svg>
    );
  }

  if (diagramType === "cycle") {
    return (
      <svg viewBox="0 0 360 190" className="w-full max-w-[360px] h-auto mx-auto select-none">
        <defs>
          <marker id="wb-arrow-cyc" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto">
            <path d="M0,0 L0,6 L6,3 z" fill="#fbbf24" />
          </marker>
        </defs>
        <path d="M 205 38 A 66 66 0 0 1 248 110" fill="none" stroke="#fbbf24" strokeWidth="2.2" markerEnd="url(#wb-arrow-cyc)" />
        <path d="M 224 146 A 66 66 0 0 1 132 146" fill="none" stroke="#fbbf24" strokeWidth="2.2" markerEnd="url(#wb-arrow-cyc)" />
        <path d="M 110 110 A 66 66 0 0 1 153 38" fill="none" stroke="#fbbf24" strokeWidth="2.2" markerEnd="url(#wb-arrow-cyc)" />
        <rect x="122" y="12" width="116" height="34" rx="11" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" strokeWidth="2" />
        <text x="180" y="33" fill="#f8fafc" fontSize="11.5" fontWeight="700" textAnchor="middle">{n0.slice(0, 18)}</text>
        <rect x="220" y="116" width="118" height="34" rx="11" fill="rgba(52,211,153,0.16)" stroke="#34d399" strokeWidth="2" />
        <text x="279" y="137" fill="#f8fafc" fontSize="11.5" fontWeight="700" textAnchor="middle">{n1.slice(0, 18)}</text>
        <rect x="22" y="116" width="118" height="34" rx="11" fill="rgba(251,191,36,0.14)" stroke="#fbbf24" strokeWidth="2" />
        <text x="81" y="137" fill="#fde68a" fontSize="11.5" fontWeight="700" textAnchor="middle">{n2.slice(0, 18)}</text>
      </svg>
    );
  }

  // Flow / Hierarchy connected cards with crisp semantic arrows
  const list = nodes.slice(0, 4);
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 py-2.5">
      {list.map((nd, idx) => {
        const isLast = idx === list.length - 1;
        const borderColor = idx === 0 ? "#38bdf8" : isLast ? "#34d399" : "#fbbf24";
        const bgColor =
          idx === 0
            ? "rgba(56,189,248,0.11)"
            : isLast
              ? "rgba(52,211,153,0.12)"
              : "rgba(251,191,36,0.09)";
        return (
          <React.Fragment key={idx}>
            <div
              className="px-3.5 py-2.5 rounded-xl border text-center min-w-[96px] max-w-[175px]"
              style={{ backgroundColor: bgColor, borderColor: `${borderColor}88` }}
            >
              <div className="text-xs font-extrabold text-[#f8fafc]">{nd.label}</div>
              {nd.value && <div className="text-[11px] text-slate-300 mt-0.5">{nd.value}</div>}
            </div>
            {!isLast && (
              <span className="text-[#fbbf24] font-black text-base px-0.5" aria-hidden="true">
                {isAr ? "←" : "→"}
              </span>
            )}
          </React.Fragment>
        );
      })}
      {list.length === 0 && <div className="text-xs text-slate-300">{n3}</div>}
    </div>
  );
}

function BoardItemCard({
  item,
  isActive,
  isSpeaking,
  language,
  nextItemIsStep,
  cardRef,
  onClick,
}: {
  item: BoardItem;
  isActive: boolean;
  isSpeaking: boolean;
  language: "ar" | "en";
  nextItemIsStep: boolean;
  cardRef: (el: HTMLDivElement | null) => void;
  onClick?: () => void;
}) {
  const isAr = language === "ar";
  const isResultCard = item.kind === "summary";
  const isFormulaCard = item.kind === "formula";

  const baseBorder = isResultCard
    ? "border-emerald-400/45 bg-emerald-500/[0.06]"
    : isFormulaCard
      ? "border-sky-400/45 bg-sky-500/[0.06]"
      : "border-white/12 bg-white/[0.035]";

  return (
    <div ref={cardRef} className="w-full wb-chalk-in">
      <div
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={(e) => {
          if (onClick && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onClick();
          }
        }}
        className={`relative rounded-2xl border p-3.5 sm:p-5 transition-all duration-300 ${
          onClick ? "cursor-pointer hover:bg-white/[0.06]" : ""
        } ${
          isActive
            ? "bg-[#0d222b]/95 border-sky-400/90 wb-active-glow scale-[1.008]"
            : baseBorder
        }`}
      >
        {/* Active Narration Pill */}
        {isActive && (
          <div
            className="absolute -top-2.5 end-4 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border shadow-lg"
            style={{
              backgroundColor: "#08242e",
              borderColor: isSpeaking ? "rgba(52,211,153,0.8)" : "rgba(56,189,248,0.65)",
              color: isSpeaking ? "#6ee7b7" : "#7dd3fc",
            }}
          >
            <Radio className={`w-3 h-3 ${isSpeaking ? "animate-pulse" : ""}`} />
            <span>{isAr ? (isSpeaking ? "يشرح الآن" : "العنصر الحالي") : isSpeaking ? "Explaining now" : "Active"}</span>
          </div>
        )}

        {/* CONCEPT CARD */}
        {item.kind === "concept" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/35 text-[#fbbf24] flex items-center justify-center shrink-0">
                  <Lightbulb className="w-4 h-4" />
                </span>
                <h4 className="font-extrabold text-sm sm:text-base text-[#fde68a]">
                  {item.title}
                </h4>
              </div>
              {item.tag && (
                <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-sky-400/12 border border-sky-400/35 text-[#7dd3fc]">
                  {item.tag}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-[15px] leading-relaxed text-[#f8fafc] ps-10">
              {item.body}
            </p>
          </div>
        )}

        {/* FORMULA / LAW BOX (Cyan Semantic Color) */}
        {item.kind === "formula" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-sky-400/15 border border-sky-400/40 flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4 text-[#38bdf8]" />
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-[#fbbf24]">
                {item.label}
              </span>
            </div>
            <div
              dir="ltr"
              className="rounded-xl bg-[#041016] border-2 border-[#38bdf8]/65 px-4 py-3.5 text-center font-mono text-base sm:text-2xl font-black text-[#7dd3fc] tracking-wide shadow-[inset_0_2px_16px_rgba(56,189,248,0.12)] overflow-x-auto"
            >
              {item.formula}
            </div>
            {item.variables && item.variables.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-0.5">
                {item.variables.map((v, vIdx) => (
                  <span
                    key={vIdx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0a1d26] border border-sky-400/25 text-[11px] sm:text-xs text-[#f8fafc]"
                  >
                    <code dir="ltr" className="font-mono font-extrabold text-[#38bdf8]">
                      {v.symbol}
                    </code>
                    <span className="text-slate-400">=</span>
                    <span>{v.meaning}</span>
                  </span>
                ))}
              </div>
            )}
            {item.note && (
              <p className="text-[11.5px] sm:text-xs text-[#6ee7b7] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{item.note}</span>
              </p>
            )}
          </div>
        )}

        {/* NUMBERED STEP CARD */}
        {item.kind === "step" && (
          <div className="flex items-start gap-3">
            <div
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full font-black text-xs sm:text-sm flex items-center justify-center shrink-0 border-2 transition-colors ${
                isActive
                  ? "bg-[#38bdf8] border-[#7dd3fc] text-[#051117]"
                  : "bg-emerald-500/15 border-[#34d399]/70 text-[#6ee7b7]"
              }`}
            >
              {item.stepNumber}
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="font-extrabold text-xs sm:text-[15px] text-[#fde68a]">
                {item.title}
              </div>
              <p className="text-xs sm:text-sm text-[#f8fafc] leading-relaxed">
                {item.content}
              </p>
              {item.math && (
                <div
                  dir="ltr"
                  className="inline-block mt-1 px-3.5 py-1.5 rounded-xl bg-[#041016] border border-[#38bdf8]/45 font-mono text-xs sm:text-base font-bold text-[#7dd3fc] max-w-full overflow-x-auto"
                >
                  {item.math}
                </div>
              )}
            </div>
          </div>
        )}

        {/* COMPARISON TABLE */}
        {item.kind === "comparison" && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#34d399] shrink-0" />
              <h4 className="font-extrabold text-xs sm:text-sm text-[#fde68a]">
                {item.title}
              </h4>
            </div>
            <div className="overflow-x-auto rounded-xl border border-white/15 bg-[#041016]/80">
              <table className="w-full text-[11px] sm:text-xs border-collapse">
                <thead>
                  <tr className="bg-white/[0.06]">
                    <th className="p-2.5 text-start font-bold text-[#f8fafc] border-b border-white/10">
                      {isAr ? "المعيار" : "Aspect"}
                    </th>
                    <th className="p-2.5 text-start font-extrabold text-[#38bdf8] border-b border-white/10">
                      {item.leftTitle}
                    </th>
                    <th className="p-2.5 text-start font-extrabold text-[#34d399] border-b border-white/10">
                      {item.rightTitle}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {item.rows.map((r, rIdx) => (
                    <tr key={rIdx} className={rIdx % 2 === 0 ? "bg-white/[0.02]" : "bg-transparent"}>
                      <td className="p-2.5 font-bold text-[#fde68a] border-b border-white/5">
                        {r.aspect}
                      </td>
                      <td className="p-2.5 text-[#f8fafc] border-b border-white/5">{r.left}</td>
                      <td className="p-2.5 text-[#f8fafc] border-b border-white/5">{r.right}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VISUAL DIAGRAM */}
        {item.kind === "diagram" && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#38bdf8] shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold text-[#fde68a]">
                {item.title}
              </span>
            </div>
            <div className="rounded-xl bg-[#041016] border border-[#38bdf8]/25 p-3 sm:p-4">
              <DiagramGraphic
                diagramType={item.diagramType}
                nodes={item.nodes}
                isAr={isAr}
              />
            </div>
            <p className="text-[11.5px] sm:text-xs text-[#6ee7b7] text-center font-medium">
              {item.caption}
            </p>
          </div>
        )}

        {/* SUMMARY / RESULT CARD (Emerald Semantic Color) */}
        {item.kind === "summary" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#34d399] shrink-0" />
              <h4 className="font-extrabold text-sm sm:text-base text-[#6ee7b7]">{item.title}</h4>
            </div>
            <ul className="space-y-2 ps-1">
              {item.bullets.map((b, bIdx) => (
                <li key={bIdx} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#f8fafc]">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[#34d399] flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">
                    ✓
                  </span>
                  <span className="leading-relaxed">{b}</span>
                </li>
              ))}
            </ul>
            <div className="rounded-xl bg-amber-400/12 border border-[#fbbf24]/55 p-3 sm:p-3.5 flex items-start gap-2.5">
              <Star className="w-4 h-4 text-[#fbbf24] fill-[#fbbf24] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-[#fef3c7] font-bold leading-relaxed">
                <span className="text-[#fbbf24]">
                  {isAr ? "القاعدة الذهبية: " : "Golden Rule: "}
                </span>
                {item.goldenRule}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Visual Connector Arrow Between Sequential Steps */}
      {item.kind === "step" && nextItemIsStep && (
        <div className="flex items-center justify-center py-1.5">
          <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#0c2028] border border-[#fbbf24]/35 text-[10.5px] font-bold text-[#fde68a]">
            <ArrowDown className="w-3.5 h-3.5 text-[#fbbf24]" />
            {item.arrowLabel ? (
              <span>{item.arrowLabel}</span>
            ) : (
              <span>{isAr ? "الخطوة التالية" : "Next step"}</span>
            )}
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
  titleRevealed,
  isTitleActive,
  revealedCount,
  activeItemIndex,
  activeSubtitle,
  isSpeaking,
  isPaused,
  drawTool,
  penColor,
  clearSignal,
  undoSignal,
  onRevealAll,
  onJumpToItem,
}: WhiteboardSceneStageProps) {
  const isAr = language === "ar";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesBySceneRef = useRef<Map<string, StudentStroke[]>>(new Map());
  const activeStrokeRef = useRef<StudentStroke | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const itemRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const sceneIdRef = useRef<string>(scene.id);
  const prevClearRef = useRef(clearSignal);
  const prevUndoRef = useRef(undoSignal);

  useEffect(() => {
    sceneIdRef.current = scene.id;
  }, [scene.id]);

  const getSceneStrokes = useCallback((sid: string): StudentStroke[] => {
    const existing = strokesBySceneRef.current.get(sid);
    if (existing) return existing;
    const arr: StudentStroke[] = [];
    strokesBySceneRef.current.set(sid, arr);
    return arr;
  }, []);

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
      ctx.lineWidth = Math.max(2.2, st.widthRatio * w);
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
        ctx.lineTo(first.x * w + 0.6, first.y * h + 0.6);
      }
      ctx.stroke();
      ctx.restore();
    };

    const currentStrokes = getSceneStrokes(sceneIdRef.current);
    for (const st of currentStrokes) drawOne(st);
    if (activeStrokeRef.current) drawOne(activeStrokeRef.current);
  }, [getSceneStrokes]);

  // Redraw ink whenever scene changes
  useEffect(() => {
    activeStrokeRef.current = null;
    pointerIdRef.current = null;
    redrawStudentInk();
  }, [scene.id, redrawStudentInk]);

  // Clear current scene's ink only when clearSignal increments
  useEffect(() => {
    if (clearSignal !== prevClearRef.current) {
      prevClearRef.current = clearSignal;
      strokesBySceneRef.current.set(sceneIdRef.current, []);
      activeStrokeRef.current = null;
      redrawStudentInk();
    }
  }, [clearSignal, redrawStudentInk]);

  // Undo last stroke on current scene when undoSignal increments
  useEffect(() => {
    if (undoSignal !== prevUndoRef.current) {
      prevUndoRef.current = undoSignal;
      const list = getSceneStrokes(sceneIdRef.current);
      if (list.length > 0) {
        list.pop();
        redrawStudentInk();
      }
    }
  }, [undoSignal, getSceneStrokes, redrawStudentInk]);

  // Keep canvas DPR synced cleanly with container resize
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

  // Auto-scroll smoothly to currently explained board item when not drawing
  useEffect(() => {
    if (drawTool !== "none" || activeItemIndex === null) return;
    const el = itemRefs.current.get(activeItemIndex);
    if (!el) return;
    const timer = window.setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 90);
    return () => window.clearTimeout(timer);
  }, [activeItemIndex, revealedCount, drawTool, scene.id]);

  const toNorm = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const visibleItems = scene.boardItems.slice(0, Math.max(0, revealedCount));
  const hasHiddenItems = revealedCount < scene.boardItems.length;

  return (
    <div
      ref={containerRef}
      dir={isAr ? "rtl" : "ltr"}
      className="relative flex-1 min-h-0 rounded-2xl sm:rounded-3xl overflow-hidden flex flex-col border border-sky-400/25 shadow-[0_0_48px_-16px_rgba(56,189,248,0.28),inset_0_0_0_1px_rgba(52,211,153,0.12)]"
      style={{
        backgroundColor: "#071318",
        backgroundImage:
          "radial-gradient(circle at 22% 14%, rgba(56,189,248,0.10) 0%, transparent 48%), radial-gradient(circle at 82% 84%, rgba(52,211,153,0.09) 0%, transparent 46%)",
      }}
    >
      {/* Active Student Ink Mode Indicator */}
      {drawTool !== "none" && (
        <div className="pointer-events-none absolute top-3 end-3 z-20 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#071318]/92 border border-sky-400/50 text-[11px] font-bold text-[#7dd3fc] shadow-lg backdrop-blur">
          {drawTool === "eraser" ? (
            <>
              <Eraser className="w-3.5 h-3.5 text-rose-400" />
              <span>{isAr ? "وضع الممحاة نشط" : "Eraser active"}</span>
            </>
          ) : (
            <>
              <PenTool className="w-3.5 h-3.5" style={{ color: penColor }} />
              <span>{isAr ? "ارسم على السبورة الآن" : "Drawing mode"}</span>
            </>
          )}
        </div>
      )}

      {/* Main Scrollable Smartboard Stage */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 sm:px-7 sm:py-6 space-y-3.5 scroll-smooth">
        {/* Scene Header / Progressive Title Reveal */}
        {titleRevealed && (
          <div
            className={`max-w-4xl mx-auto rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 transition-all duration-500 wb-chalk-in ${
              isTitleActive
                ? "bg-[#0c2430] border-[#fbbf24]/75 shadow-[0_0_24px_-6px_rgba(251,191,36,0.38)]"
                : "bg-[#0a1c24]/90 border-white/12"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-[#fbbf24] text-[#071318] shrink-0">
                {isAr
                  ? `المشهد ${scene.index + 1} من ${totalScenes}`
                  : `Scene ${scene.index + 1} / ${totalScenes}`}
              </span>
              <h3 className="font-black text-sm sm:text-xl text-[#fbbf24] leading-snug">
                {scene.title}
              </h3>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Mini Progress Dots */}
              <div className="flex items-center gap-1" aria-hidden="true">
                {scene.boardItems.map((it, idx) => {
                  const revealed = idx < revealedCount;
                  const active = idx === activeItemIndex;
                  return (
                    <span
                      key={it.id}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        active
                          ? "w-5 bg-[#38bdf8]"
                          : revealed
                            ? "w-2 bg-[#34d399]"
                            : "w-2 bg-white/15"
                      }`}
                    />
                  );
                })}
              </div>

              {hasHiddenItems && onRevealAll && (
                <button
                  type="button"
                  onClick={onRevealAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-[10.5px] font-bold text-[#7dd3fc] cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  <span>{isAr ? "إظهار الكل" : "Show all"}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Progressive Revealed Board Items */}
        {visibleItems.length === 0 ? (
          <div className="max-w-4xl mx-auto py-12 flex flex-col items-center justify-center gap-3 text-center">
            <div className="w-11 h-11 rounded-2xl bg-sky-400/12 border border-sky-400/35 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-[#38bdf8] animate-pulse" />
            </div>
            <p className="text-xs sm:text-sm text-[#f8fafc]/80 font-medium">
              {isAr
                ? "يبدأ المعلم الآن في كتابة عناصر المشهد تدريجياً..."
                : "Teacher is preparing to write the scene step by step..."}
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-w-4xl mx-auto pb-4">
            {visibleItems.map((item, idx) => {
              const nextIsStep =
                idx + 1 < visibleItems.length &&
                visibleItems[idx + 1]?.kind === "step";
              return (
                <BoardItemCard
                  key={item.id}
                  item={item}
                  isActive={activeItemIndex === idx}
                  isSpeaking={isSpeaking && !isPaused}
                  language={language}
                  nextItemIsStep={nextIsStep}
                  cardRef={(el) => {
                    if (el) itemRefs.current.set(idx, el);
                    else itemRefs.current.delete(idx);
                  }}
                  onClick={onJumpToItem ? () => onJumpToItem(idx) : undefined}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Live Teacher Subtitle Strip */}
      {activeSubtitle && (
        <div className="shrink-0 bg-[#041016]/90 border-t border-sky-400/20 px-4 py-2.5 flex items-center justify-center gap-2.5">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isSpeaking && !isPaused
                ? "bg-[#34d399] animate-pulse"
                : isPaused
                  ? "bg-[#fbbf24]"
                  : "bg-slate-500"
            }`}
          />
          <p className="text-xs sm:text-[13.5px] text-[#f8fafc] font-medium leading-relaxed text-center line-clamp-2 max-w-4xl">
            {activeSubtitle}
          </p>
        </div>
      )}

      {/* Per-Scene Transparent Student Ink Canvas */}
      <canvas
        ref={inkCanvasRef}
        onPointerDown={(e) => {
          if (drawTool === "none") return;
          e.stopPropagation();
          if (pointerIdRef.current !== null && pointerIdRef.current !== e.pointerId) return;
          try {
            e.currentTarget.setPointerCapture?.(e.pointerId);
          } catch {
            // Ignore synthetic capture failures
          }
          pointerIdRef.current = e.pointerId;
          activeStrokeRef.current = {
            tool: drawTool === "eraser" ? "eraser" : "pen",
            color: penColor,
            widthRatio: drawTool === "eraser" ? 0.024 : 0.0044,
            points: [toNorm(e)],
          };
          redrawStudentInk();
        }}
        onPointerMove={(e) => {
          if (
            drawTool === "none" ||
            pointerIdRef.current !== e.pointerId ||
            !activeStrokeRef.current
          ) {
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
            const list = getSceneStrokes(sceneIdRef.current);
            list.push(activeStrokeRef.current);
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
        className={`absolute inset-0 w-full h-full z-10 ${
          drawTool === "none"
            ? "pointer-events-none"
            : "pointer-events-auto cursor-crosshair"
        }`}
      />
    </div>
  );
}

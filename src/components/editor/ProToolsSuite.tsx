"use client";
import React, { useState, useRef, useEffect } from "react";
import { Sparkles, X, EyeOff, Trash2, Lock } from "lucide-react";

export type ProToolId = "none"|"laser"|"study_tape"|"ruler"|"shapes"|"protractor"|"compass"|"layers"|"lasso"|"ocr"|"stickers"|"tables"|"equations"|"links";
interface TapeItem { id: string; x: number; y: number; w: number; h: number; color: string; revealed: boolean; }
interface Props { locale: "ar"|"en"; isVip: boolean; onRequestUnlock?: (f: string) => void; onActivateTextTool?: () => void; }
const TAPE_COLORS = ["#f59e0b", "#3b82f6", "#10b981", "#ec4899", "#8b5cf6"];
const LASER_COLORS = ["#ef4444", "#22c55e", "#3b82f6", "#eab308"];
export function ProToolsSuite({ locale, isVip, onRequestUnlock, onActivateTextTool }: Props) {
  const isAr = locale === "ar";
  const [open, setOpen] = useState(false);
  const [tool, setTool] = useState<ProToolId>("none");
  const [lCol, setLCol] = useState("#ef4444");
  const lRef = useRef<HTMLCanvasElement | null>(null);
  const lPts = useRef<{ x: number; y: number; t: number }[]>([]);
  const lDown = useRef(false);
  const [tapes, setTapes] = useState<TapeItem[]>([]);
  const [tCol, setTCol] = useState("#f59e0b");
  const [dTape, setDTape] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [ruler, setRuler] = useState({ x: 160, y: 240, angle: 0 });
  const rDrag = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    if (tool !== "laser") return;
    let raf = 0;
    const loop = () => {
      const c = lRef.current;
      if (c) {
        if (c.width !== window.innerWidth || c.height !== window.innerHeight) { c.width = window.innerWidth; c.height = window.innerHeight; }
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, c.width, c.height);
          const now = performance.now();
          lPts.current = lPts.current.filter((p) => now - p.t < 1400);
          for (let i = 1; i < lPts.current.length; i++) {
            const a = Math.max(0, 1 - (now - lPts.current[i].t) / 1400);
            ctx.beginPath(); ctx.moveTo(lPts.current[i-1].x, lPts.current[i-1].y); ctx.lineTo(lPts.current[i].x, lPts.current[i].y);
            ctx.strokeStyle = lCol; ctx.globalAlpha = a; ctx.lineWidth = Math.max(2, 8 * a); ctx.lineCap = "round"; ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [tool, lCol]);
  const list = [
    { id: "laser" as const, ar: "مؤشر الليزر", en: "Laser", vip: false, ok: true },
    { id: "study_tape" as const, ar: "شريط المذاكرة", en: "Study Tape", vip: false, ok: true },
    { id: "ruler" as const, ar: "المسطرة", en: "Ruler", vip: false, ok: true },
    { id: "shapes" as const, ar: "أشكال ذكية", en: "Shapes", vip: false, ok: false },
    { id: "layers" as const, ar: "الطبقات", en: "Layers", vip: false, ok: false },
    { id: "lasso" as const, ar: "التحديد الحر", en: "Lasso", vip: false, ok: false },
    { id: "protractor" as const, ar: "المنقلة", en: "Protractor", vip: true, ok: false },
    { id: "compass" as const, ar: "الفرجار", en: "Compass", vip: true, ok: false },
    { id: "ocr" as const, ar: "خط اليد لنص", en: "OCR", vip: true, ok: false },
    { id: "stickers" as const, ar: "الملصقات", en: "Stickers", vip: true, ok: false },
    { id: "tables" as const, ar: "الجداول", en: "Tables", vip: true, ok: false },
    { id: "equations" as const, ar: "معادلات رياضية", en: "Equations", vip: true, ok: false },
    { id: "links" as const, ar: "روابط وقصاصات", en: "Links", vip: true, ok: false },
  ];
  return (
    <>
      {tool === "laser" && (
        <div className="fixed inset-0 z-[36] cursor-crosshair touch-none" onPointerDown={(e) => { lDown.current = true; lPts.current.push({ x: e.clientX, y: e.clientY, t: performance.now() }); }} onPointerMove={(e) => { if (lDown.current) lPts.current.push({ x: e.clientX, y: e.clientY, t: performance.now() }); }} onPointerUp={() => { lDown.current = false; }}>
          <canvas ref={lRef} className="w-full h-full pointer-events-none" />
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 text-white border border-white/15">
            {LASER_COLORS.map((c) => (<button key={c} type="button" onClick={() => setLCol(c)} className={"w-5 h-5 rounded-full " + (lCol === c ? "ring-2 ring-white" : "")} style={{ backgroundColor: c }} />))}
            <button type="button" onClick={() => setTool("none")} className="ms-2 px-2 py-0.5 text-xs rounded-full bg-white/20">{isAr ? "إنهاء" : "Done"}</button>
          </div>
        </div>
      )}
      {tapes.map((tp) => (
        <div key={tp.id} onClick={() => setTapes((p) => p.map((x) => x.id === tp.id ? { ...x, revealed: !x.revealed } : x))} style={{ left: tp.x, top: tp.y, width: tp.w, height: tp.h, backgroundColor: tp.revealed ? "transparent" : tp.color, borderColor: tp.color }} className="fixed z-[34] rounded border-2 border-dashed cursor-pointer flex items-center justify-center group">
          {!tp.revealed ? <EyeOff className="w-3.5 h-3.5 text-white" /> : <button type="button" onClick={(e) => { e.stopPropagation(); setTapes((p) => p.filter((x) => x.id !== tp.id)); }} className="opacity-0 group-hover:opacity-100 p-1 rounded bg-rose-600 text-white"><Trash2 className="w-3 h-3" /></button>}
        </div>
      ))}
      {tool === "study_tape" && (
        <div className="fixed inset-0 z-[35] cursor-crosshair touch-none" onPointerDown={(e) => setDTape({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY })} onPointerMove={(e) => { if (dTape) setDTape({ ...dTape, x1: e.clientX, y1: e.clientY }); }} onPointerUp={() => { if (dTape) { setTapes((p) => [...p, { id: String(Date.now()), x: Math.min(dTape.x0, dTape.x1), y: Math.min(dTape.y0, dTape.y1), w: Math.max(60, Math.abs(dTape.x1 - dTape.x0)), h: Math.max(26, Math.abs(dTape.y1 - dTape.y0)), color: tCol, revealed: false }]); setDTape(null); } }}>
          {dTape && <div style={{ left: Math.min(dTape.x0, dTape.x1), top: Math.min(dTape.y0, dTape.y1), width: Math.abs(dTape.x1 - dTape.x0), height: Math.max(24, Math.abs(dTape.y1 - dTape.y0)), backgroundColor: tCol }} className="fixed rounded opacity-80 pointer-events-none" />}
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 text-white border border-white/15">
            {TAPE_COLORS.map((c) => (<button key={c} type="button" onClick={() => setTCol(c)} className={"w-5 h-5 rounded-full " + (tCol === c ? "ring-2 ring-white" : "")} style={{ backgroundColor: c }} />))}
            <button type="button" onClick={() => setTool("none")} className="ms-2 px-2 py-0.5 text-xs rounded-full bg-white/20">{isAr ? "إنهاء" : "Done"}</button>
          </div>
        </div>
      )}
      {tool === "ruler" && (
        <div style={{ left: ruler.x, top: ruler.y, transform: "rotate(" + ruler.angle + "deg)" }} onPointerDown={(e) => { rDrag.current = { dx: e.clientX - ruler.x, dy: e.clientY - ruler.y }; }} onPointerMove={(e) => { if (rDrag.current) setRuler((p) => ({ ...p, x: e.clientX - rDrag.current!.dx, y: e.clientY - rDrag.current!.dy })); }} onPointerUp={() => { rDrag.current = null; }} className="fixed z-[38] w-96 h-12 rounded-lg bg-sky-500/25 backdrop-blur-md border-2 border-sky-500 shadow-xl cursor-move select-none flex items-center justify-between px-3">
          <span className="text-xs font-bold text-sky-900 dark:text-sky-100">{ruler.angle}°</span>
          <div className="flex items-center gap-1">
            <button type="button" onClick={(e) => { e.stopPropagation(); setRuler((p) => ({ ...p, angle: (p.angle - 15 + 360) % 360 })); }} className="px-2 py-0.5 text-xs rounded bg-sky-600 text-white">-15°</button>
            <button type="button" onClick={(e) => { e.stopPropagation(); setRuler((p) => ({ ...p, angle: (p.angle + 15) % 360 })); }} className="px-2 py-0.5 text-xs rounded bg-sky-600 text-white">+15°</button>
            <button type="button" onClick={(e) => { e.stopPropagation(); setTool("none"); }} className="p-1 rounded bg-rose-600 text-white"><X className="w-3 h-3" /></button>
          </div>
        </div>
      )}
      {open && (
        <div className="fixed bottom-20 right-4 z-[44] w-64 rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl p-2.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[var(--text-primary)]">{isAr ? "الأدوات الاحترافية (15)" : "Pro Study Tools (15)"}</span>
            <button type="button" onClick={() => setOpen(false)} className="p-1 text-[var(--text-muted)]"><X className="w-3.5 h-3.5" /></button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto">
            {list.map((t) => (
              <button key={t.id} type="button" onClick={() => { if (t.vip && !isVip) { onRequestUnlock?.(isAr ? t.ar : t.en); return; } if (!t.ok) { onActivateTextTool?.(); setOpen(false); return; } setTool((p) => p === t.id ? "none" : t.id); setOpen(false); }} className={"flex items-center justify-between px-2 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer " + (tool === t.id ? "bg-violet-600 text-white border-violet-500" : "bg-[var(--bg-input)]/70 text-[var(--text-primary)] border-[var(--border-subtle)]")}>
                <span className="truncate">{isAr ? t.ar : t.en}</span>
                {t.vip && !isVip && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} title={isAr ? "الأدوات الاحترافية" : "Pro Tools"} className={"fixed bottom-6 right-4 z-[43] w-11 h-11 rounded-full flex items-center justify-center shadow-lg border cursor-pointer " + (tool !== "none" || open ? "bg-violet-600 text-white border-violet-400" : "bg-[var(--bg-surface)]/95 text-violet-500 border-[var(--border-subtle)]")}>
        <Sparkles className="w-5 h-5" />
      </button>
    </>
  );
}

"use client";
import React, { useRef, useState } from "react";
import { FileText, Upload, PlusCircle, Eraser, X } from "lucide-react";

interface StudyPage { id: string; label: string; bgImage?: string; }

export function PdfStudioModal({ open, onClose, notebookTitle = "دفتر PDF" }: { open: boolean; onClose: () => void; notebookTitle?: string }) {
  const [pages, setPages] = useState<StudyPage[]>([{ id: "p1", label: "صفحة المذاكرة 1" }]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [penColor, setPenColor] = useState("#ef4444");
  const [erasing, setErasing] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const canvasMap = useRef<Record<string, HTMLCanvasElement | null>>({});

  if (!open) return null;

  const handleImportPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoadingPdf(true);
    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com{pdfjs.version}/build/pdf.worker.min.mjs`;
      const buf = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: buf }).promise;
      const loaded: StudyPage[] = [];
      const count = Math.min(doc.numPages, 25);
      for (let i = 1; i <= count; i++) {
        const page = await doc.getPage(i);
        const viewport = page.getViewport({ scale: 1.4 });
        const c = document.createElement("canvas");
        c.width = viewport.width; c.height = viewport.height;
        const ctx = c.getContext("2d");
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport, canvas: c }).promise;
          loaded.push({ id: `pdf_${Date.now()}_${i}`, label: `PDF ص ${i}`, bgImage: c.toDataURL("image/jpeg", 0.88) });
        }
      }
      if (loaded.length) { setPages(loaded); setActiveIdx(0); }
    } catch { alert("تعذر قراءة ملف PDF، تأكد أنه غير محمي بكلمة مرور."); }
    setLoadingPdf(false);
  };

  const insertBlankPage = (side: "left" | "right") => {
    const newPage: StudyPage = { id: `blank_${Date.now()}`, label: "صفحة شرح فارغة" };
    const pos = side === "left" ? activeIdx : activeIdx + 1;
    const next = [...pages];
    next.splice(pos, 0, newPage);
    setPages(next);
    setActiveIdx(pos);
  };

  const curPage = pages[activeIdx] || pages[0];
  const getPt = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 800, y: ((e.clientY - r.top) / r.height) * 1050 };
  };

  return (
    <div className="fixed inset-0 z-[120] bg-black/85 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-4xl rounded-3xl bg-[#0e111a] border border-amber-500/30 p-4 text-white space-y-3 max-h-[94vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><FileText className="w-5 h-5 text-amber-400" /><h3 className="font-bold text-sm">دفتر واستوديو PDF التفاعلي ({notebookTitle})</h3></div>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 text-black cursor-pointer flex items-center gap-1"><Upload className="w-3.5 h-3.5" /> {loadingPdf ? "جاري الفتح..." : "استيراد PDF"}<input type="file" accept="application/pdf" onChange={handleImportPdf} className="hidden" /></label>
            <button type="button" onClick={() => insertBlankPage("right")} className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600/25 text-emerald-300 border border-emerald-500/40 flex items-center gap-1"><PlusCircle className="w-3.5 h-3.5" /> صفحة فارغة يميناً</button>
            <button type="button" onClick={() => insertBlankPage("left")} className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-sky-600/25 text-sky-300 border border-sky-500/40 flex items-center gap-1"><PlusCircle className="w-3.5 h-3.5" /> صفحة فارغة يساراً</button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {["#ef4444", "#2563eb", "#16a34a", "#f59e0b", "#111827"].map((c) => (
              <button key={c} type="button" onClick={() => { setErasing(false); setPenColor(c); }} style={{ backgroundColor: c }} className={`w-6 h-6 rounded-full border-2 ${!erasing && penColor === c ? "border-white scale-110" : "border-white/30"}`} />
            ))}
            <button type="button" onClick={() => setErasing((v) => !v)} className={`px-2.5 py-1 rounded-xl text-xs font-bold ${erasing ? "bg-rose-600" : "bg-white/10"}`}><Eraser className="w-3.5 h-3.5 inline" /> ممحاة</button>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto max-w-[60vw]">
            {pages.map((p, idx) => (
              <button key={p.id} type="button" onClick={() => setActiveIdx(idx)} className={`px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap ${idx === activeIdx ? "bg-amber-500 text-black" : "bg-white/10 text-slate-300"}`}>{p.label}</button>
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-auto flex justify-center bg-black/50 rounded-2xl p-2">
          <div className="relative w-full max-w-2xl bg-white rounded-xl overflow-hidden shadow-2xl" style={{ aspectRatio: "800 / 1050" }}>
            {curPage?.bgImage ? <img src={curPage.bgImage} alt={curPage.label} className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none" /> : <div className="absolute inset-0 pointer-events-none" style={{ backgroundImage: "linear-gradient(#e2e8f0 1px, transparent 1px)", backgroundSize: "100% 34px" }} />}
            <canvas key={curPage?.id} ref={(el) => { if (curPage) canvasMap.current[curPage.id] = el; }} width={800} height={1050} onPointerDown={(e) => { setDrawing(true); const p = getPt(e); const ctx = canvasMap.current[curPage.id]?.getContext("2d"); if (ctx) { ctx.beginPath(); ctx.moveTo(p.x, p.y); } }} onPointerMove={(e) => { if (!drawing) return; const p = getPt(e); const ctx = canvasMap.current[curPage.id]?.getContext("2d"); if (ctx) { ctx.globalCompositeOperation = erasing ? "destination-out" : "source-over"; ctx.strokeStyle = penColor; ctx.lineWidth = erasing ? 26 : 3.5; ctx.lineCap = "round"; ctx.lineTo(p.x, p.y); ctx.stroke(); } }} onPointerUp={() => setDrawing(false)} className="relative z-10 w-full h-full touch-none cursor-crosshair" />
          </div>
        </div>
      </div>
    </div>
  );
}

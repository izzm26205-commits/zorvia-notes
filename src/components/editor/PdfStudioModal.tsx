"use client";
import React, { useEffect, useRef, useState } from "react";
import { FileText, Upload, ChevronRight, ChevronLeft, FolderPlus, Lock, Download, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createNotebook, createPage, getNotebookPages, updatePage } from "@/lib/db/workspaceService";
import { getZorviaDb } from "@/lib/db/zorviaDb";

export function PdfStudioModal({ open, onClose, notebookId, notebookTitle }: { open: boolean; onClose: () => void; notebookId?: string; notebookTitle?: string }) {
  const router = useRouter();
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [fileName, setFileName] = useState("");
  const [numPages, setNumPages] = useState(0);
  const [curPage, setCurPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [importPct, setImportPct] = useState(0);
  const [errMsg, setErrMsg] = useState("");
  const [needPassword, setNeedPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [pendingBuffer, setPendingBuffer] = useState<ArrayBuffer | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<any>(null);

  const openPdfBuffer = async (buf: ArrayBuffer, name: string, pwd?: string) => {
    setLoading(true); setErrMsg(""); setNeedPassword(false);
    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const doc = await pdfjs.getDocument({ data: buf.slice(0), password: pwd }).promise;
      setPdfDoc(doc); setFileName(name.replace(/\.pdf$/i, "") || "مستند PDF"); setNumPages(doc.numPages); setCurPage(1);
    } catch (e: any) {
      if (e?.name === "PasswordException") { setNeedPassword(true); setPendingBuffer(buf); setErrMsg("الملف محمي بكلمة مرور."); }
      else setErrMsg(`تعذر قراءة PDF: ${e?.message || "ملف غير صالح"}`);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!open || !pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        if (renderTaskRef.current) { try { renderTaskRef.current.cancel(); } catch {} }
        const page = await pdfDoc.getPage(curPage);
        if (cancelled || !canvasRef.current) return;
        const viewport = page.getViewport({ scale: 1.5 });
        const c = canvasRef.current; c.width = viewport.width; c.height = viewport.height;
        const ctx = c.getContext("2d"); if (!ctx) return;
        const task = page.render({ canvasContext: ctx, viewport, canvas: c });
        renderTaskRef.current = task;
        await task.promise;
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [open, pdfDoc, curPage]);

  const handleOpenAsRealNotebook = async () => {
    if (!pdfDoc || progressText) return;
    try {
      const { notebook: nb } = await createNotebook({ title: fileName || "دفتر PDF", coverDesignId: "midnight-gold", templateId: "blank" });
      const maxPages = Math.min(numPages, 60);
      for (let i = 1; i <= maxPages; i++) {
        setProgressText(`تجهيز صفحة ${i}/${maxPages}...`); setImportPct(Math.round((i / maxPages) * 100));
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: 1.5 });
        const c = document.createElement("canvas"); c.width = viewport.width; c.height = viewport.height;
        const ctx = c.getContext("2d");
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport, canvas: c }).promise;
          const pg = await createPage({ notebookId: nb.id, templateId: "blank", backgroundColor: "#ffffff" });
          await updatePage(pg.id, { pdfBackgroundDataUrl: c.toDataURL("image/jpeg", 0.88) });
        }
      }
      onClose(); router.push(`/notebook/${nb.id}`);
    } catch { setErrMsg("تعذر إنشاء الدفتر."); }
    setProgressText(""); setImportPct(0);
  };

  const handleExportFullPdf = async () => {
    try {
      setProgressText("تصدير PDF...");
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ orientation: "portrait", unit: "px", format: [794, 1123] });
      if (notebookId) {
        const allPages = await getNotebookPages(notebookId);
        for (let i = 0; i < allPages.length; i++) {
          if (i > 0) doc.addPage([794, 1123], "portrait");
          const pg = allPages[i];
          if (pg.pdfBackgroundDataUrl) doc.addImage(pg.pdfBackgroundDataUrl, "JPEG", 0, 0, 794, 1123);
          const db = await getZorviaDb(); const strokes = await (db as any).getAllFromIndex("strokes", "by-page", pg.id);
          if (strokes.length) {
            const c = document.createElement("canvas"); c.width = 794; c.height = 1123;
            const ctx = c.getContext("2d");
            if (ctx) {
              for (const st of strokes) {
                if (!st.points || st.points.length < 2) continue;
                ctx.strokeStyle = st.color || "#111827"; ctx.lineWidth = st.size || 2.5; ctx.lineCap = "round";
                ctx.beginPath(); ctx.moveTo(st.points[0].x, st.points[0].y);
                for (let k = 1; k < st.points.length; k++) ctx.lineTo(st.points[k].x, st.points[k].y);
                ctx.stroke();
              }
              doc.addImage(c.toDataURL("image/png"), "PNG", 0, 0, 794, 1123);
            }
          }
        }
        doc.save(`${(notebookTitle || "Zorvia-Notes").replace(/\s+/g, "-")}-Annotated.pdf`);
      } else if (pdfDoc) {
        for (let i = 1; i <= Math.min(numPages, 60); i++) {
          if (i > 1) doc.addPage([794, 1123], "portrait");
          const page = await pdfDoc.getPage(i); const vp = page.getViewport({ scale: 1.4 });
          const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
          const ctx = c.getContext("2d");
          if (ctx) { await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise; doc.addImage(c.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 794, 1123); }
        }
        doc.save(`${(fileName || "Document").replace(/\s+/g, "-")}-Zorvia.pdf`);
      }
    } catch { setErrMsg("تعذر تصدير PDF."); }
    setProgressText(""); setImportPct(0);
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] bg-black/85 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-4xl rounded-3xl bg-[#0e111a] border border-amber-500/30 p-4 text-white space-y-3 max-h-[94vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><FileText className="w-5 h-5 text-amber-400" /><h3 className="font-bold text-sm">نظام فتح وتحرير وتصدير PDF المتكامل</h3></div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-3 py-2 rounded-xl text-xs font-extrabold bg-amber-500 text-black cursor-pointer flex items-center gap-1"><Upload className="w-4 h-4" /> {loading ? "جاري الفتح..." : "استيراد PDF"}<input type="file" accept="application/pdf,.pdf" onChange={async (e) => { const f = e.target.files?.[0]; if (f) await openPdfBuffer(await f.arrayBuffer(), f.name); }} className="hidden" /></label>
            {pdfDoc && <button type="button" onClick={handleOpenAsRealNotebook} className="px-3 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 text-white flex items-center gap-1"><FolderPlus className="w-4 h-4" /> {progressText || "فتح في دفتر للكتابة بالأقلام الـ 36"}</button>}
            {(notebookId || pdfDoc) && <button type="button" onClick={handleExportFullPdf} className="px-3 py-2 rounded-xl text-xs font-extrabold bg-sky-600 text-white flex items-center gap-1"><Download className="w-4 h-4" /> تصدير PDF كامل</button>}
            <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
          </div>
        </div>
        {needPassword && pendingBuffer && (
          <div className="flex items-center gap-2 bg-amber-950/40 border border-amber-500/40 p-2.5 rounded-2xl">
            <Lock className="w-4 h-4 text-amber-400" /><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="كلمة مرور PDF..." className="flex-1 px-3 py-1.5 rounded-xl bg-black/60 border border-white/15 text-xs" /><button type="button" onClick={() => openPdfBuffer(pendingBuffer, fileName, password)} className="px-4 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-bold">فتح</button>
          </div>
        )}
        {importPct > 0 && (<div className="w-full bg-white/10 rounded-full h-2 overflow-hidden"><div className="bg-emerald-500 h-full transition-all" style={{ width: `${importPct}%` }} /></div>)}
        {errMsg && <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-200 text-xs font-bold text-center">{errMsg}</div>}
        {pdfDoc ? (
          <>
            <div className="flex items-center justify-between bg-black/40 px-3 py-2 rounded-2xl text-xs">
              <span className="font-bold text-amber-300 truncate max-w-[45%]">{fileName}</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={curPage <= 1} onClick={() => setCurPage((p) => Math.max(1, p - 1))} className="p-1.5 rounded-xl bg-white/10"><ChevronRight className="w-4 h-4" /></button>
                <span className="font-mono font-bold">صفحة {curPage} / {numPages}</span>
                <button type="button" disabled={curPage >= numPages} onClick={() => setCurPage((p) => Math.min(numPages, p + 1))} className="p-1.5 rounded-xl bg-white/10"><ChevronLeft className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-950 rounded-2xl p-3 flex justify-center"><canvas ref={canvasRef} className="max-w-full h-auto rounded-xl bg-white" /></div>
          </>
        ) : <div className="flex-1 min-h-[240px] rounded-2xl border-2 border-dashed border-amber-500/30 flex items-center justify-center p-6 text-center text-xs text-slate-300">استورد أي ملف PDF أوفلاين، أو افتحه داخل دفتر للكتابة بالأقلام الـ 36 وإضافة صفحات جانبية، أو صدّر دفترك الحالي كملف PDF متكامل.</div>}
      </div>
    </div>
  );
}

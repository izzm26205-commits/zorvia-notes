"use client";
import React, { useEffect, useRef, useState } from "react";
import { FileText, Upload, ChevronRight, ChevronLeft, FolderPlus, Lock, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createNotebook, createPage, updatePage } from "@/lib/db/workspaceService";

export function PdfStudioModal({ open, onClose }: { open: boolean; onClose: () => void; notebookTitle?: string }) {
  const router = useRouter();
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [fileName, setFileName] = useState("");
  const [numPages, setNumPages] = useState(0);
  const [curPage, setCurPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [importingToBook, setImportingToBook] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [needPassword, setNeedPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [pendingBuffer, setPendingBuffer] = useState<ArrayBuffer | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<any>(null);

  const openPdfBuffer = async (buf: ArrayBuffer, name: string, pwd?: string) => {
    setLoading(true);
    setErrMsg("");
    setNeedPassword(false);
    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const doc = await pdfjs.getDocument({ data: buf.slice(0), password: pwd }).promise;
      setPdfDoc(doc);
      setFileName(name.replace(/\.pdf$/i, "") || "مستند PDF");
      setNumPages(doc.numPages);
      setCurPage(1);
    } catch (e: any) {
      if (e?.name === "PasswordException") {
        setNeedPassword(true);
        setPendingBuffer(buf);
        setErrMsg("هذا الملف محمي بكلمة مرور — أدخل كلمة المرور لفتحه.");
      } else {
        setErrMsg(`تعذر قراءة ملف PDF: ${e?.message || "تأكد من سلامة الملف"}`);
      }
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
        const c = canvasRef.current;
        c.width = viewport.width; c.height = viewport.height;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        const task = page.render({ canvasContext: ctx, viewport, canvas: c });
        renderTaskRef.current = task;
        await task.promise;
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [open, pdfDoc, curPage]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    await openPdfBuffer(buf, file.name);
  };

  const handleOpenAsRealNotebook = async () => {
    if (!pdfDoc || importingToBook) return;
    setImportingToBook(true);
    try {
      const { notebook: nb } = await createNotebook({ title: fileName || "دفتر PDF", coverDesignId: "midnight-gold", templateId: "blank" });
      const maxPages = Math.min(numPages, 60);
      for (let i = 1; i <= maxPages; i++) {
        setProgressText(`جاري تجهيز صفحة ${i} من ${maxPages}...`);
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: 1.5 });
        const c = document.createElement("canvas");
        c.width = viewport.width; c.height = viewport.height;
        const ctx = c.getContext("2d");
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport, canvas: c }).promise;
          const dataUrl = c.toDataURL("image/jpeg", 0.88);
          const pg = await createPage({ notebookId: nb.id, templateId: "blank", backgroundColor: "#ffffff" });
          await updatePage(pg.id, { pdfBackgroundDataUrl: dataUrl });
        }
      }
      onClose();
      router.push(`/notebook/${nb.id}`);
    } catch { setErrMsg("حدث خطأ أثناء إنشاء الدفتر."); }
    setImportingToBook(false);
    setProgressText("");
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-black/85 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-4xl rounded-3xl bg-[#0e111a] border border-amber-500/30 p-4 text-white space-y-3 max-h-[94vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><FileText className="w-5 h-5 text-amber-400" /><h3 className="font-bold text-sm">نظام استيراد وتحرير PDF المتكامل</h3></div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-amber-500 text-black cursor-pointer flex items-center gap-1.5">
              <Upload className="w-4 h-4" /> {loading ? "جاري التحليل..." : "اختر ملف PDF من الجهاز"}
              <input type="file" accept="application/pdf,.pdf" onChange={handleFileChange} className="hidden" />
            </label>
            {pdfDoc && (
              <button type="button" disabled={importingToBook} onClick={handleOpenAsRealNotebook} className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 shadow-lg">
                <FolderPlus className="w-4 h-4" /> {importingToBook ? progressText : "فتح في دفتر للكتابة بالأقلام الـ 36"}
              </button>
            )}
            <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
          </div>
        </div>
        {needPassword && pendingBuffer && (
          <div className="flex items-center gap-2 bg-amber-950/40 border border-amber-500/40 p-3 rounded-2xl">
            <Lock className="w-4 h-4 text-amber-400" />
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="أدخل كلمة مرور ملف PDF..." className="flex-1 px-3 py-1.5 rounded-xl bg-black/60 border border-white/15 text-xs" />
            <button type="button" onClick={() => openPdfBuffer(pendingBuffer, fileName, password)} className="px-4 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-bold">فتح</button>
          </div>
        )}
        {errMsg && <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-bold text-center">{errMsg}</div>}
        {pdfDoc ? (
          <>
            <div className="flex items-center justify-between bg-black/40 px-3 py-2 rounded-2xl border border-white/10 text-xs">
              <span className="font-bold text-amber-300 truncate max-w-[45%]">{fileName}</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={curPage <= 1} onClick={() => setCurPage((p) => Math.max(1, p - 1))} className="p-1.5 rounded-xl bg-white/10 disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
                <span className="font-mono font-bold">صفحة {curPage} / {numPages}</span>
                <button type="button" disabled={curPage >= numPages} onClick={() => setCurPage((p) => Math.min(numPages, p + 1))} className="p-1.5 rounded-xl bg-white/10 disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-950 rounded-2xl p-3 flex justify-center">
              <canvas ref={canvasRef} className="max-w-full h-auto rounded-xl shadow-2xl bg-white" />
            </div>
          </>
        ) : (
          <div className="flex-1 min-h-[260px] rounded-2xl border-2 border-dashed border-amber-500/30 flex flex-col items-center justify-center text-center p-6 space-y-2">
            <FileText className="w-10 h-10 text-amber-400/70" />
            <p className="text-sm font-bold text-slate-200">استورد أي مذكرة أو كتاب PDF</p>
            <p className="text-xs text-slate-400 max-w-md">يفتح فوراً أوفلاين، ويمكنك فتحه داخل دفتر Zorvia Notes الحقيقي للكتابة عليه بالأقلام الـ 36 وإضافة صفحات فارغة يميناً ويساراً.</p>
          </div>
        )}
      </div>
    </div>
  );
}

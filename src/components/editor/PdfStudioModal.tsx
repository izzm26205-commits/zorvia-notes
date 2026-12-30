"use client";
import React, { useState } from "react";
import { FileText, Upload, Printer, ExternalLink, Trash2, X } from "lucide-react";

interface PdfStudioModalProps {
  open: boolean;
  onClose: () => void;
  notebookTitle?: string;
}

export function PdfStudioModal({ open, onClose, notebookTitle = "Zorvia Notebook" }: PdfStudioModalProps) {
  const [pdfUrl, setPdfUrl] = useState<string>("");
  const [pdfName, setPdfName] = useState<string>("");

  const handlePdfSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(URL.createObjectURL(file));
    setPdfName(file.name);
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] bg-black/75 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-3xl bg-[#0e111a] border border-white/15 p-5 text-white shadow-2xl space-y-4 max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-amber-400" />
            <div>
              <h3 className="font-bold text-base">استوديو استيراد وتصدير PDF</h3>
              <p className="text-xs text-slate-400">استعرض ملفات PDF أو صدّر دفترك الحالي كـ PDF عالي الدقة</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="px-4 py-2 rounded-2xl text-xs font-bold bg-amber-600 hover:bg-amber-500 flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-4 h-4" /> استيراد ملف PDF
            <input type="file" accept="application/pdf" onChange={handlePdfSelect} className="hidden" />
          </label>
          <button type="button" onClick={() => { onClose(); setTimeout(() => window.print(), 200); }} className="px-4 py-2 rounded-2xl text-xs font-bold bg-violet-600 hover:bg-violet-500 flex items-center gap-1.5">
            <Printer className="w-4 h-4" /> تصدير الدفتر الحالي كـ PDF ({notebookTitle})
          </button>
          {pdfUrl && (
            <>
              <a href={pdfUrl} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-2xl text-xs font-bold bg-white/10 hover:bg-white/20 flex items-center gap-1"><ExternalLink className="w-3.5 h-3.5" /> فتح ملء الشاشة</a>
              <button type="button" onClick={() => { URL.revokeObjectURL(pdfUrl); setPdfUrl(""); setPdfName(""); }} className="p-2 rounded-2xl bg-rose-500/20 text-rose-300"><Trash2 className="w-4 h-4" /></button>
            </>
          )}
        </div>
        {pdfUrl ? (
          <div className="flex-1 min-h-[380px] rounded-2xl overflow-hidden border border-white/15 bg-black">
            <iframe src={pdfUrl} title={pdfName} className="w-full h-[420px]" />
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/15 bg-black/30 p-8 text-center text-xs text-slate-400">
            اختر أي ملف PDF من جهازك لاستعراضه هنا، أو اضغط على زر التصدير لحفظ دفترك الحالي كملف PDF.
          </div>
        )}
      </div>
    </div>
  );
}

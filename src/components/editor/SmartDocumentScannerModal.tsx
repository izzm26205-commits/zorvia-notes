"use client";
import React, { useEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon, RotateCw, Download, Check, X, Sparkles } from "lucide-react";

interface SmartDocumentScannerModalProps {
  open: boolean;
  onClose: () => void;
}

export function SmartDocumentScannerModal({ open, onClose }: SmartDocumentScannerModalProps) {
  const [rawDataUrl, setRawDataUrl] = useState<string>("");
  const [filterMode, setFilterMode] = useState<"original" | "vivid" | "document">("document");
  const [rotation, setRotation] = useState<number>(0);
  const [processedUrl, setProcessedUrl] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState<string>("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!open || rawDataUrl) { stopCamera(); return; }
    let active = true;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!active) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      } catch {
        setStatusMsg("يمكنك رفع صورة للسبورة أو الكتاب مباشرة من المعرض.");
      }
    })();
    return () => { active = false; stopCamera(); };
  }, [open, rawDataUrl]);

  useEffect(() => {
    if (!rawDataUrl) return;
    const img = new window.Image();
    img.onload = () => {
      const swap = rotation % 180 !== 0;
      const cw = swap ? img.height : img.width;
      const ch = swap ? img.width : img.height;
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      if (filterMode === "document") ctx.filter = "grayscale(100%) contrast(170%) brightness(115%)";
      else if (filterMode === "vivid") ctx.filter = "contrast(125%) saturate(130%) brightness(105%)";
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();
      setProcessedUrl(canvas.toDataURL("image/jpeg", 0.92));
    };
    img.src = rawDataUrl;
  }, [rawDataUrl, filterMode, rotation]);

  const captureFrame = () => {
    const v = videoRef.current;
    if (!v) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth || 1280;
    c.height = v.videoHeight || 720;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, c.width, c.height);
    setRawDataUrl(c.toDataURL("image/jpeg", 0.95));
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] bg-black/75 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-3xl bg-[#0e111a] border border-white/15 p-5 text-white shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Camera className="w-6 h-6 text-sky-400" />
            <div>
              <h3 className="font-bold text-base">الكاميرا الذكية للسبورة والكتب</h3>
              <p className="text-xs text-slate-400">تصوير وتنقية المستندات والسبورة بتباين عالٍ</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        {!rawDataUrl ? (
          <div className="space-y-3">
            <div className="relative rounded-2xl overflow-hidden bg-black border border-white/10 aspect-video flex items-center justify-center">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-6 border-2 border-dashed border-sky-400/70 rounded-xl pointer-events-none" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={captureFrame} className="py-2.5 rounded-2xl text-xs font-bold bg-sky-600 hover:bg-sky-500 flex items-center justify-center gap-1.5"><Camera className="w-4 h-4" /> التقاط صورة</button>
              <label className="py-2.5 rounded-2xl text-xs font-bold bg-white/10 hover:bg-white/15 flex items-center justify-center gap-1.5 cursor-pointer">
                <ImageIcon className="w-4 h-4" /> اختيار من الجهاز
                <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => setRawDataUrl(String(r.result || "")); r.readAsDataURL(f); }} className="hidden" />
              </label>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl overflow-hidden bg-black border border-white/15 flex items-center justify-center max-h-72">
              <img src={processedUrl || rawDataUrl} alt="Scanned" className="max-h-72 object-contain" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={() => setFilterMode("document")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${filterMode === "document" ? "bg-sky-600 text-white" : "bg-white/10 text-slate-300"}`}><Sparkles className="w-3.5 h-3.5" /> سبورة ناصعة</button>
              <button type="button" onClick={() => setFilterMode("vivid")} className={`py-2 rounded-xl text-xs font-bold ${filterMode === "vivid" ? "bg-sky-600 text-white" : "bg-white/10 text-slate-300"}`}>ألوان واضحة</button>
              <button type="button" onClick={() => setFilterMode("original")} className={`py-2 rounded-xl text-xs font-bold ${filterMode === "original" ? "bg-sky-600 text-white" : "bg-white/10 text-slate-300"}`}>الأصلية</button>
            </div>
            <div className="flex flex-wrap gap-2 justify-between">
              <button type="button" onClick={() => setRotation((r) => (r + 90) % 360)} className="px-3 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 flex items-center gap-1"><RotateCw className="w-3.5 h-3.5" /> تدوير 90°</button>
              <button type="button" onClick={() => { setRawDataUrl(""); setProcessedUrl(""); }} className="px-3 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20">إعادة التقاط</button>
              <a href={processedUrl || rawDataUrl} download="zorvia-scan.jpg" className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> حفظ الصورة</a>
            </div>
          </div>
        )}
        {statusMsg && <p className="text-xs text-sky-300 text-center">{statusMsg}</p>}
      </div>
    </div>
  );
}

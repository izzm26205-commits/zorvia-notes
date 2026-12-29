"use client";
import React, { useEffect, useRef, useState } from "react";
import { QrCode, Camera, Image as ImageIcon, Copy, ExternalLink, Wifi, Check, X, Sparkles } from "lucide-react";

interface BarcodeQrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onInsertText?: (text: string) => void;
}

export function BarcodeQrScannerModal({ open, onClose, onInsertText }: BarcodeQrScannerModalProps) {
  const [tab, setTab] = useState<"camera" | "image" | "generate">("camera");
  const [result, setResult] = useState<string>("");
  const [format, setFormat] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [qrInput, setQrInput] = useState("https://vercel.app");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!open || tab !== "camera") { stopCamera(); return; }
    let active = true;
    let rafId = 0;
    const start = async () => {
      try {
        setStatusMsg("جاري تشغيل الكاميرا...");
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!active) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
        const Detector = (window as unknown as { BarcodeDetector?: new () => { detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue: string; format: string }>> } }).BarcodeDetector;
        if (!Detector) { setStatusMsg("استخدم المسح من صورة أو توليد QR."); return; }
        setStatusMsg("وجّه الكاميرا نحو أي رمز QR أو باركود...");
        const detector = new Detector();
        const tick = async () => {
          if (!active || !videoRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const codes = await detector.detect(videoRef.current);
              if (codes && codes.length > 0) { setResult(codes[0].rawValue); setFormat(codes[0].format || "CODE"); setStatusMsg("تم الالتقاط بنجاح!"); }
            }
          } catch {}
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch { setStatusMsg("تعذّر الوصول للكاميرا — استخدم المسح من صورة."); }
    };
    start();
    return () => { active = false; cancelAnimationFrame(rafId); stopCamera(); };
  }, [open, tab]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const Detector = (window as unknown as { BarcodeDetector?: new () => { detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue: string; format: string }>> } }).BarcodeDetector;
      if (!Detector) { setStatusMsg("متصفحك لا يدعم قراءة الباركود من الصور."); return; }
      const bmp = await createImageBitmap(file);
      const codes = await new Detector().detect(bmp);
      if (codes.length > 0) { setResult(codes[0].rawValue); setFormat(codes[0].format || "IMAGE_CODE"); setStatusMsg("تم استخراج الرمز بنجاح!"); }
      else setStatusMsg("لم يتم العثور على رمز QR أو باركود واضح.");
    } catch { setStatusMsg("خطأ أثناء قراءة الصورة."); }
  };

  if (!open) return null;
  const isUrl = /^https?:\/\//i.test(result.trim());
  const wifiMatch = result.match(/^WIFI:.*?S:([^;]+);.*?P:([^;]*);/i);
  return (
    <div className="fixed inset-0 z-[120] bg-black/75 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-3xl bg-[#0e111a] border border-white/15 p-5 text-white shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-6 h-6 text-violet-400" />
            <div>
              <h3 className="font-bold text-base">قارئ ومولّد الباركود و QR الشامل</h3>
              <p className="text-xs text-slate-400">مسح بالكاميرا أو من صورة أو توليد رمز QR</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-3 gap-2 bg-black/40 p-1 rounded-2xl border border-white/10">
          <button type="button" onClick={() => setTab("camera")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${tab === "camera" ? "bg-violet-600 text-white" : "text-slate-300"}`}><Camera className="w-3.5 h-3.5" /> الكاميرا</button>
          <button type="button" onClick={() => setTab("image")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${tab === "image" ? "bg-violet-600 text-white" : "text-slate-300"}`}><ImageIcon className="w-3.5 h-3.5" /> من صورة</button>
          <button type="button" onClick={() => setTab("generate")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${tab === "generate" ? "bg-violet-600 text-white" : "text-slate-300"}`}><Sparkles className="w-3.5 h-3.5" /> توليد QR</button>
        </div>
        {tab === "camera" && (
          <div className="relative rounded-2xl overflow-hidden bg-black border border-white/10 aspect-video flex items-center justify-center">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            <div className="absolute inset-8 border-2 border-violet-400/70 rounded-2xl pointer-events-none" />
          </div>
        )}
        {tab === "image" && (
          <label className="block rounded-2xl border-2 border-dashed border-violet-500/40 bg-violet-950/10 p-6 text-center cursor-pointer hover:border-violet-400">
            <ImageIcon className="w-8 h-8 mx-auto mb-2 text-violet-400" />
            <span className="text-sm font-bold block">اضغط لاختيار صورة تحتوي على QR أو باركود</span>
            <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
          </label>
        )}
        {tab === "generate" && (
          <div className="space-y-3">
            <input type="text" value={qrInput} onChange={(e) => setQrInput(e.target.value)} placeholder="اكتب الرابط أو النص هنا..." className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-sm text-white" />
            {qrInput.trim() && (
              <div className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-white text-black">
                <img src={`https://qrserver.com{encodeURIComponent(qrInput.trim())}`} alt="QR" className="w-40 h-40" />
                <span className="text-[11px] font-mono text-slate-600 break-all text-center">{qrInput.trim()}</span>
              </div>
            )}
          </div>
        )}
        {statusMsg && <p className="text-xs text-violet-300 text-center">{statusMsg}</p>}
        {result && (
          <div className="rounded-2xl bg-emerald-950/30 border border-emerald-500/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">{format}</span>
              {wifiMatch && <span className="text-xs text-sky-300 flex items-center gap-1"><Wifi className="w-3.5 h-3.5" /> {wifiMatch[1]} | {wifiMatch[2]}</span>}
            </div>
            <p className="text-sm font-mono break-all bg-black/40 p-2.5 rounded-xl border border-white/10">{result}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { navigator.clipboard?.writeText(result); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 flex items-center gap-1.5">{copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />} نسخ</button>
              {isUrl && <a href={result.trim()} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 flex items-center gap-1.5"><ExternalLink className="w-3.5 h-3.5" /> فتح</a>}
              {onInsertText && <button type="button" onClick={() => { onInsertText(result); onClose(); }} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-500">+ نسخ للورقة</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

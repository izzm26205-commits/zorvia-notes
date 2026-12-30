"use client";
import React, { useEffect, useRef, useState } from "react";
import { QrCode, Camera, Image as ImageIcon, Sparkles, Copy, Check, ExternalLink, X } from "lucide-react";
import jsQR from "jsqr";

export function BarcodeQrScannerModal({ open, onClose, onInsertToPage, onInsertText }: { open: boolean; onClose: () => void; onInsertToPage?: (text: string) => void; onInsertText?: (text: string) => void }) {
  const [tab, setTab] = useState<"camera" | "image" | "generate">("camera");
  const [result, setResult] = useState("");
  const [genText, setGenText] = useState("");
  const [copied, setCopied] = useState(false);
  const [camErr, setCamErr] = useState("");
  const [camTrigger, setCamTrigger] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || tab !== "camera") return;
    let active = true;
    let stream: MediaStream | null = null;
    let raf = 0;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" } })
      .then((s) => {
        if (!active) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}); }
        const scanTick = () => {
          if (!active) return;
          const v = videoRef.current; const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth; c.height = v.videoHeight;
            const ctx = c.getContext("2d");
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code && code.data) setResult(code.data);
            }
          }
          raf = requestAnimationFrame(scanTick);
        };
        raf = requestAnimationFrame(scanTick);
      })
      .catch(() => setCamErr("يرجى السماح بصلاحية الكاميرا أو استخدام خيار (من صورة)."));
    return () => { active = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [open, tab, camTrigger]);

  if (!open) return null;

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(data.data, data.width, data.height);
      setResult(code?.data || "لم يتم العثور على رمز QR واضح في هذه الصورة.");
    };
    img.src = URL.createObjectURL(file);
  };

  const qrImgUrl = genText.trim() ? `https://qrserver.com{encodeURIComponent(genText.trim())}` : "";

  return (
    <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-3xl bg-[#0e111a] border border-violet-500/30 p-5 text-white space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><QrCode className="w-5 h-5 text-violet-400" /><h3 className="font-bold text-sm">قارئ ومولّد QR الحقيقي</h3></div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => setTab("camera")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${tab === "camera" ? "bg-violet-600" : "bg-white/10"}`}><Camera className="w-3.5 h-3.5" /> الكاميرا</button>
          <button type="button" onClick={() => setTab("image")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${tab === "image" ? "bg-violet-600" : "bg-white/10"}`}><ImageIcon className="w-3.5 h-3.5" /> من صورة</button>
          <button type="button" onClick={() => setTab("generate")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${tab === "generate" ? "bg-violet-600" : "bg-white/10"}`}><Sparkles className="w-3.5 h-3.5" /> توليد QR</button>
        </div>
        {tab === "camera" && (camErr ? <p className="text-xs text-amber-300 text-center py-6">{camErr}</p> : <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border border-white/15"><video ref={videoRef} playsInline muted className="w-full h-full object-cover" /><canvas ref={canvasRef} className="hidden" /></div>)}
        {tab === "image" && <label className="block p-6 rounded-2xl border-2 border-dashed border-violet-500/40 text-center cursor-pointer hover:bg-white/5 text-xs">اضغط لاختيار صورة تحتوي على كود QR لقراءتها فوراً<input type="file" accept="image/*" onChange={handleImageFile} className="hidden" /></label>}
        {tab === "generate" && (
          <div className="space-y-3 text-center">
            <input value={genText} onChange={(e) => setGenText(e.target.value)} placeholder="اكتب أي رابط أو نص لتوليد رمز QR حقيقي..." className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-white/15 text-xs" />
            {qrImgUrl && <div className="p-4 rounded-2xl bg-white inline-block mx-auto"><img src={qrImgUrl} alt="Generated QR" className="w-44 h-44" /></div>}
          </div>
        )}
        {result && (
          <div className="p-3 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 space-y-2 text-xs">
            <div className="font-bold text-emerald-300">✅ تم فك التشفير:</div>
            <div className="break-all text-white select-all">{result}</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { navigator.clipboard.writeText(result); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="px-3 py-1.5 rounded-xl bg-white/15 font-bold flex items-center gap-1">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} نسخ</button>
              {result.startsWith("http") && <a href={result} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl bg-sky-600 font-bold flex items-center gap-1"><ExternalLink className="w-3.5 h-3.5" /> فتح الرابط</a>}
              {(onInsertToPage || onInsertText) && <button type="button" onClick={() => { (onInsertToPage || onInsertText)?.(result); onClose(); }} className="px-3 py-1.5 rounded-xl bg-violet-600 font-bold">إدراج في الصفحة</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

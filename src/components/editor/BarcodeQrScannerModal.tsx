"use client";
import React, { useEffect, useRef, useState } from "react";
import { QrCode, Camera, Image as ImageIcon, Sparkles, Copy, Check, ExternalLink, Download, ShieldAlert, Wifi, Phone, Mail, MapPin, User, Eye, EyeOff, RefreshCw, X } from "lucide-react";
import jsQR from "jsqr";

interface ParsedQr {
  kind: "url" | "wifi" | "tel" | "email" | "vcard" | "geo" | "text";
  title: string;
  raw: string;
  domain?: string;
  isInsecureHttp?: boolean;
  wifi?: { ssid: string; auth: string; password: string };
  vcard?: { name: string; phone: string; email: string };
}

function parseQrContent(raw: string): ParsedQr {
  const s = raw.trim();
  if (/^https?:\/\//i.test(s)) {
    let domain = "";
    try { domain = new URL(s).hostname; } catch {}
    return { kind: "url", title: "رابط إلكتروني (URL)", raw: s, domain, isInsecureHttp: s.toLowerCase().startsWith("http://") };
  }
  if (/^WIFI:/i.test(s)) {
    return {
      kind: "wifi",
      title: "شبكة اتصال لاسلكية (Wi-Fi)",
      raw: s,
      wifi: {
        ssid: s.match(/S:([^;]*)/i)?.[1] || "غير محدد",
        auth: s.match(/T:([^;]*)/i)?.[1] || "WPA",
        password: s.match(/P:([^;]*)/i)?.[1] || "",
      },
    };
  }
  if (/^tel:/i.test(s)) return { kind: "tel", title: "رقم هاتف", raw: s.replace(/^tel:/i, "") };
  if (/^mailto:/i.test(s)) return { kind: "email", title: "بريد إلكتروني", raw: s.replace(/^mailto:/i, "") };
  if (/^BEGIN:VCARD/i.test(s)) {
    return {
      kind: "vcard",
      title: "بطاقة جهة اتصال (vCard)",
      raw: s,
      vcard: {
        name: s.match(/FN:([^\r\n]*)/i)?.[1] || "جهة اتصال",
        phone: s.match(/TEL[^:]*:([^\r\n]*)/i)?.[1] || "",
        email: s.match(/EMAIL[^:]*:([^\r\n]*)/i)?.[1] || "",
      },
    };
  }
  if (/^geo:/i.test(s)) return { kind: "geo", title: "موقع جغرافي", raw: s.replace(/^geo:/i, "") };
  return { kind: "text", title: "محتوى نصي", raw: s };
}

export function BarcodeQrScannerModal({ open, onClose, onInsertToPage, onInsertText }: { open: boolean; onClose: () => void; onInsertToPage?: (text: string) => void; onInsertText?: (text: string) => void }) {
  const [tab, setTab] = useState<"camera" | "image" | "generate">("camera");
  const [parsed, setParsed] = useState<ParsedQr | null>(null);
  const [showWifiPwd, setShowWifiPwd] = useState(false);
  const [confirmUrl, setConfirmUrl] = useState(false);
  const [copied, setCopied] = useState(false);
  const [camErr, setCamErr] = useState("");
  const [camTrigger, setCamTrigger] = useState(0);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [torchOn, setTorchOn] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const [genType, setGenType] = useState<"text" | "wifi" | "tel">("text");
  const [genText, setGenText] = useState("");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPwd, setWifiPwd] = useState("");
  const [wifiAuth, setWifiAuth] = useState("WPA");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastCodeRef = useRef("");

  useEffect(() => {
    if (!open || tab !== "camera") return;
    let active = true; let stream: MediaStream | null = null; let raf = 0;
    lastCodeRef.current = "";
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing } })
      .then((s) => {
        if (!active) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s; streamRef.current = s;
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
              if (code && code.data && code.data !== lastCodeRef.current) {
                lastCodeRef.current = code.data;
                setConfirmUrl(false); setShowWifiPwd(false);
                setParsed(parseQrContent(code.data));
              }
            }
          }
          raf = requestAnimationFrame(scanTick);
        };
        raf = requestAnimationFrame(scanTick);
      })
      .catch(() => setCamErr("يرجى الموافقة على إذن الكاميرا أو استخدام خيار (من صورة)."));
    return () => { active = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [open, tab, camTrigger, facing]);
  if (!open) return null;

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const ctx = c.getContext("2d"); if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(data.data, data.width, data.height);
      setParsed(code?.data ? parseQrContent(code.data) : { kind: "text", title: "تنبيه", raw: "لم يتم العثور على رمز QR في الصورة." });
    };
    img.src = URL.createObjectURL(file);
  };

  const payload = genType === "wifi" ? (wifiSsid.trim() ? `WIFI:T:${wifiAuth};S:${wifiSsid.trim()};P:${wifiPwd};;` : "") : genType === "tel" ? (genText.trim() ? `tel:${genText.trim()}` : "") : genText.trim();
  const qrImgUrl = payload ? `https://qrserver.com{encodeURIComponent(payload)}` : "";
  const copyVal = (txt: string) => { navigator.clipboard.writeText(txt); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  return (
    <div className="fixed inset-0 z-[120] bg-black/85 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-lg rounded-3xl bg-[#0e111a] border border-violet-500/35 p-5 text-white space-y-4 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><QrCode className="w-5 h-5 text-violet-400" /><h3 className="font-bold text-sm">نظام QR Code المتكامل</h3></div>
          <button type="button" onClick={onClose} className="p-2 rounded-xl bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => setTab("camera")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${tab === "camera" ? "bg-violet-600" : "bg-white/10"}`}><Camera className="w-3.5 h-3.5" /> الكاميرا</button>
          <button type="button" onClick={() => setTab("image")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${tab === "image" ? "bg-violet-600" : "bg-white/10"}`}><ImageIcon className="w-3.5 h-3.5" /> من صورة</button>
          <button type="button" onClick={() => setTab("generate")} className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 ${tab === "generate" ? "bg-violet-600" : "bg-white/10"}`}><Sparkles className="w-3.5 h-3.5" /> إنشاء QR</button>
        </div>
        {tab === "camera" && (camErr ? (
          <div className="text-center py-6 space-y-3 bg-white/5 rounded-2xl p-4">
            <p className="text-xs text-amber-300">{camErr}</p>
            <button type="button" onClick={() => { setCamErr(""); setCamTrigger((n) => n + 1); }} className="px-4 py-2 rounded-xl bg-violet-600 text-xs font-bold">طلب إذن وتشغيل الكاميرا</button>
          </div>
        ) : (
          <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border border-white/15">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center"><div className="w-44 h-44 border-2 border-violet-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" /></div>
            <button type="button" onClick={async () => { const track = streamRef.current?.getVideoTracks?.()[0]; if (track) { const next = !torchOn; try { await (track as any).applyConstraints({ advanced: [{ torch: next }] }); setTorchOn(next); } catch {} } }} className="absolute bottom-2 left-2 px-2.5 py-1 rounded-xl bg-black/70 border border-white/20 text-[11px] font-bold">{torchOn ? "🔦 إيقاف الفلاش" : "🔦 فلاش"}</button>
            <button type="button" onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))} className="absolute bottom-2 right-2 px-2.5 py-1 rounded-xl bg-black/70 border border-white/20 text-[11px] font-bold">🔄 تبديل الكاميرا</button>
            <canvas ref={canvasRef} className="hidden" />
          </div>
        ))}
        {tab === "image" && <label className="block p-7 rounded-2xl border-2 border-dashed border-violet-500/40 text-center cursor-pointer hover:bg-white/5 text-xs">اضغط لاختيار صورة تحتوي على كود QR<input type="file" accept="image/*" onChange={handleImageFile} className="hidden" /></label>}
        {tab === "generate" && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <button type="button" onClick={() => setGenType("text")} className={`py-1.5 rounded-xl font-bold ${genType === "text" ? "bg-sky-600" : "bg-white/10"}`}>رابط أو نص</button>
              <button type="button" onClick={() => setGenType("wifi")} className={`py-1.5 rounded-xl font-bold ${genType === "wifi" ? "bg-sky-600" : "bg-white/10"}`}>Wi-Fi</button>
              <button type="button" onClick={() => setGenType("tel")} className={`py-1.5 rounded-xl font-bold ${genType === "tel" ? "bg-sky-600" : "bg-white/10"}`}>هاتف</button>
            </div>
            {genType === "wifi" ? (
              <div className="space-y-2">
                <input value={wifiSsid} onChange={(e) => setWifiSsid(e.target.value)} placeholder="اسم الشبكة (SSID)..." className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs" />
                <input value={wifiPwd} onChange={(e) => setWifiPwd(e.target.value)} placeholder="كلمة المرور..." className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs" />
                <select value={wifiAuth} onChange={(e) => setWifiAuth(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs"><option value="WPA">WPA/WPA2</option><option value="WEP">WEP</option><option value="nopass">بدون كلمة مرور</option></select>
              </div>
            ) : <input value={genText} onChange={(e) => setGenText(e.target.value)} placeholder="اكتب الرابط أو النص هنا..." className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-white/15 text-xs" />}
            {qrImgUrl && (
              <div className="text-center space-y-2">
                <div className="p-3 rounded-2xl bg-white inline-block"><img src={qrImgUrl} alt="QR" className="w-44 h-44" /></div>
                <div className="flex justify-center gap-2">
                  <a href={qrImgUrl} download="zorvia-qr.png" target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl bg-emerald-600 text-xs font-bold flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PNG</a>
                  <button type="button" onClick={() => copyVal(payload)} className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-bold flex items-center gap-1">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} نسخ</button>
                </div>
              </div>
            )}
          </div>
        )}
        {parsed && (
          <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 space-y-2 text-xs">
            <div className="flex items-center justify-between"><span className="font-bold text-emerald-300">{parsed.title}</span><button type="button" onClick={() => { setParsed(null); lastCodeRef.current = ""; }} className="text-[11px] text-slate-300 flex items-center gap-1"><RefreshCw className="w-3 h-3" /> جديد</button></div>
            {parsed.kind === "wifi" && parsed.wifi && (
              <div className="space-y-1 bg-black/40 p-2 rounded-xl">
                <div><Wifi className="w-3.5 h-3.5 inline text-sky-400" /> الشبكة: <b>{parsed.wifi.ssid}</b></div>
                <div className="flex items-center justify-between"><span>الرمز: <b>{showWifiPwd ? (parsed.wifi.password || "بدون") : "********"}</b></span><button type="button" onClick={() => setShowWifiPwd((v) => !v)} className="px-2 py-0.5 rounded bg-white/10">{showWifiPwd ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}</button></div>
              </div>
            )}
            {parsed.kind === "vcard" && parsed.vcard && <div className="bg-black/40 p-2 rounded-xl"><User className="w-3.5 h-3.5 inline text-violet-400" /> <b>{parsed.vcard.name}</b> {parsed.vcard.phone} {parsed.vcard.email}</div>}
            {parsed.kind === "url" && <div className="text-sky-300">النطاق: <b>{parsed.domain}</b> {parsed.isInsecureHttp && <span className="text-amber-300"><ShieldAlert className="w-3.5 h-3.5 inline" /> HTTP غير مشفر</span>}</div>}
            <div className="break-all text-white/90 bg-black/30 p-2 rounded-xl select-all">{parsed.raw}</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => copyVal(parsed.raw)} className="px-3 py-1.5 rounded-xl bg-white/15 font-bold flex items-center gap-1">{copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} نسخ</button>
              {parsed.kind === "url" && (!confirmUrl ? <button type="button" onClick={() => setConfirmUrl(true)} className="px-3 py-1.5 rounded-xl bg-sky-600 font-bold flex items-center gap-1"><ExternalLink className="w-3.5 h-3.5" /> فتح الرابط</button> : <a href={parsed.raw} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl bg-amber-500 text-black font-bold">تأكيد الفتح ({parsed.domain})</a>)}
              {parsed.kind === "tel" && <a href={`tel:${parsed.raw}`} className="px-3 py-1.5 rounded-xl bg-emerald-600 font-bold flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> اتصال</a>}
              {parsed.kind === "email" && <a href={`mailto:${parsed.raw}`} className="px-3 py-1.5 rounded-xl bg-sky-600 font-bold flex items-center gap-1"><Mail className="w-3.5 h-3.5" /> بريد</a>}
              {parsed.kind === "geo" && <a href={`https://google.com{encodeURIComponent(parsed.raw)}`} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl bg-emerald-600 font-bold flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> خريطة</a>}
              {(onInsertToPage || onInsertText) && <button type="button" onClick={() => { (onInsertToPage || onInsertText)?.(parsed.raw); onClose(); }} className="px-3 py-1.5 rounded-xl bg-violet-600 font-bold">إدراج</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

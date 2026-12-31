"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  QrCode,
  Camera,
  Image as ImageIcon,
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  Download,
  ShieldAlert,
  Wifi,
  Phone,
  Mail,
  MapPin,
  User,
  Eye,
  EyeOff,
  RefreshCw,
  X,
  Share2,
  MessageSquare,
  Calendar,
  Barcode,
  FileText,
  Zap,
  ZapOff,
  SwitchCamera,
  AlertTriangle,
  Upload,
} from "lucide-react";
import jsQR from "jsqr";
import QRCode from "qrcode";

type QrKind =
  | "url"
  | "wifi"
  | "vcard"
  | "tel"
  | "email"
  | "geo"
  | "sms"
  | "calendar"
  | "product"
  | "text";

interface ParsedQr {
  kind: QrKind;
  title: string;
  raw: string;
  formatLabel?: string;
  domain?: string;
  isInsecureHttp?: boolean;
  suspiciousUrlReason?: string;
  wifi?: { ssid: string; auth: string; password: string; hidden?: boolean };
  vcard?: { name: string; phone: string; email: string; org?: string; title?: string };
  email?: { to: string; subject?: string; body?: string };
  sms?: { phone: string; body?: string };
  geo?: { lat: string; lng: string };
  calendar?: { summary: string; dtStart?: string; dtEnd?: string; location?: string };
}

type CameraErrorKind = "permission" | "not_found" | "busy" | "unsupported" | "unknown";

interface CameraErrorState {
  kind: CameraErrorKind;
  message: string;
}

interface NativeBarcodeResult {
  rawValue: string;
  format?: string;
}

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<NativeBarcodeResult[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: {
      new (options?: { formats?: string[] }): NativeBarcodeDetector;
      getSupportedFormats?: () => Promise<string[]>;
    };
  }
}

function parseQrContent(raw: string, detectedFormat?: string): ParsedQr {
  const s = raw.trim();

  // 1. URL (http / https)
  if (/^https?:\/\//i.test(s)) {
    let domain = "";
    let suspiciousUrlReason: string | undefined;
    try {
      const u = new URL(s);
      domain = u.hostname;
      if (u.username || u.password) {
        suspiciousUrlReason = "يحتوي الرابط على بيانات دخول مضمّنة (@) وقد يكون مضللاً.";
      } else if (/^\d{1,3}(\.\d{1,3}){3}$/.test(domain)) {
        suspiciousUrlReason = "الرابط يشير إلى عنوان IP مباشر بدلاً من اسم نطاق.";
      }
    } catch {
      suspiciousUrlReason = "صيغة الرابط غير قياسية.";
    }
    return {
      kind: "url",
      title: "رابط إلكتروني (URL)",
      raw: s,
      formatLabel: detectedFormat,
      domain,
      isInsecureHttp: s.toLowerCase().startsWith("http://"),
      suspiciousUrlReason,
    };
  }

  // 2. Wi-Fi
  if (/^WIFI:/i.test(s)) {
    const ssid = s.match(/S:([^;]*)/i)?.[1] || "غير محدد";
    const auth = s.match(/T:([^;]*)/i)?.[1] || "WPA";
    const password = s.match(/P:([^;]*)/i)?.[1] || "";
    const hidden = /H:true/i.test(s);
    return {
      kind: "wifi",
      title: "شبكة اتصال لاسلكية (Wi-Fi)",
      raw: s,
      formatLabel: detectedFormat,
      wifi: { ssid, auth, password, hidden },
    };
  }

  // 3. vCard / MeCard
  if (/^BEGIN:VCARD/i.test(s)) {
    return {
      kind: "vcard",
      title: "بطاقة جهة اتصال (vCard)",
      raw: s,
      formatLabel: detectedFormat,
      vcard: {
        name: s.match(/FN:([^\r\n]*)/i)?.[1]?.trim() || s.match(/N:([^\r\n;]*)/i)?.[1]?.trim() || "جهة اتصال",
        phone: s.match(/TEL[^:]*:([^\r\n]*)/i)?.[1]?.trim() || "",
        email: s.match(/EMAIL[^:]*:([^\r\n]*)/i)?.[1]?.trim() || "",
        org: s.match(/ORG:([^\r\n]*)/i)?.[1]?.trim() || "",
        title: s.match(/TITLE:([^\r\n]*)/i)?.[1]?.trim() || "",
      },
    };
  }
  if (/^MECARD:/i.test(s)) {
    return {
      kind: "vcard",
      title: "بطاقة جهة اتصال (MeCard)",
      raw: s,
      formatLabel: detectedFormat,
      vcard: {
        name: s.match(/N:([^;]*)/i)?.[1]?.trim() || "جهة اتصال",
        phone: s.match(/TEL:([^;]*)/i)?.[1]?.trim() || "",
        email: s.match(/EMAIL:([^;]*)/i)?.[1]?.trim() || "",
      },
    };
  }

  // 4. Phone (tel:)
  if (/^tel:/i.test(s)) {
    return {
      kind: "tel",
      title: "رقم هاتف",
      raw: s.replace(/^tel:/i, "").trim(),
      formatLabel: detectedFormat,
    };
  }

  // 5. Email (mailto: / MATMSG: / plain email)
  if (/^mailto:/i.test(s)) {
    const withoutScheme = s.replace(/^mailto:/i, "");
    const [toPart, queryPart] = withoutScheme.split("?");
    const params = new URLSearchParams(queryPart || "");
    return {
      kind: "email",
      title: "بريد إلكتروني",
      raw: toPart || s,
      formatLabel: detectedFormat,
      email: {
        to: toPart || "",
        subject: params.get("subject") || undefined,
        body: params.get("body") || undefined,
      },
    };
  }
  if (/^MATMSG:/i.test(s)) {
    const to = s.match(/TO:([^;]*)/i)?.[1] || "";
    const subject = s.match(/SUB:([^;]*)/i)?.[1] || undefined;
    const body = s.match(/BODY:([^;]*)/i)?.[1] || undefined;
    return {
      kind: "email",
      title: "بريد إلكتروني",
      raw: to || s,
      formatLabel: detectedFormat,
      email: { to, subject, body },
    };
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) {
    return {
      kind: "email",
      title: "بريد إلكتروني",
      raw: s,
      formatLabel: detectedFormat,
      email: { to: s },
    };
  }

  // 6. Geo location (geo:lat,lng)
  if (/^geo:/i.test(s)) {
    const coords = s.replace(/^geo:/i, "").split("?")[0].split(",");
    return {
      kind: "geo",
      title: "موقع جغرافي",
      raw: s.replace(/^geo:/i, ""),
      formatLabel: detectedFormat,
      geo: {
        lat: coords[0]?.trim() || "",
        lng: coords[1]?.trim() || "",
      },
    };
  }

  // 7. SMS (sms: / smsto:)
  if (/^(sms|smsto):/i.test(s)) {
    const clean = s.replace(/^(sms|smsto):/i, "");
    const [phonePart, ...rest] = clean.split(":");
    return {
      kind: "sms",
      title: "رسالة نصية (SMS)",
      raw: clean,
      formatLabel: detectedFormat,
      sms: {
        phone: phonePart.split("?")[0].trim(),
        body: rest.join(":").trim() || undefined,
      },
    };
  }

  // 8. Calendar event (VEVENT / VCALENDAR)
  if (/BEGIN:VEVENT/i.test(s) || /BEGIN:VCALENDAR/i.test(s)) {
    return {
      kind: "calendar",
      title: "حدث تقويم (Calendar)",
      raw: s,
      formatLabel: detectedFormat,
      calendar: {
        summary: s.match(/SUMMARY:([^\r\n]*)/i)?.[1]?.trim() || "حدث مجدول",
        dtStart: s.match(/DTSTART[^:]*:([^\r\n]*)/i)?.[1]?.trim(),
        dtEnd: s.match(/DTEND[^:]*:([^\r\n]*)/i)?.[1]?.trim(),
        location: s.match(/LOCATION:([^\r\n]*)/i)?.[1]?.trim(),
      },
    };
  }

  // 9. Product Barcode (EAN / UPC / Code128 / pure numeric barcode)
  const isBarcodeFormat =
    detectedFormat &&
    ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "codabar"].includes(
      detectedFormat.toLowerCase()
    );
  if (isBarcodeFormat || /^\d{8,14}$/.test(s)) {
    return {
      kind: "product",
      title: "باركود منتج / رقم تسلسلي",
      raw: s,
      formatLabel: detectedFormat || "BARCODE",
    };
  }

  // 10. Plain Text
  return {
    kind: "text",
    title: "محتوى نصي",
    raw: s,
    formatLabel: detectedFormat,
  };
}

function classifyCameraError(err: unknown): CameraErrorState {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return {
      kind: "unsupported",
      message: "المتصفح أو البيئة الحالية لا تدعم تشغيل الكاميرا مباشرة. يمكنك استخدام تبويب (من صورة).",
    };
  }
  const e = err as { name?: string; message?: string } | undefined;
  const name = e?.name || "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return {
      kind: "permission",
      message: "تم رفض إذن الوصول إلى الكاميرا. يرجى السماح بالإذن من إعدادات التطبيق أو المتصفح ثم المحاولة مجدداً.",
    };
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return {
      kind: "not_found",
      message: "لم يتم العثور على كاميرا متاحة على هذا الجهاز. يمكنك فحص الرموز عبر تبويب (من صورة).",
    };
  }
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
    return {
      kind: "busy",
      message: "الكاميرا مشغولة حالياً بواسطة تطبيق آخر أو تعذّر بدء البث. أغلق التطبيقات الأخرى وأعد المحاولة.",
    };
  }
  return {
    kind: "unknown",
    message: "تعذّر تشغيل الكاميرا. تأكد من الصلاحيات أو استخدم خيار (قراءة من صورة).",
  };
}

export function BarcodeQrScannerModal({
  open,
  onClose,
  onInsertToPage,
  onInsertText,
}: {
  open: boolean;
  onClose: () => void;
  onInsertToPage?: (text: string) => void;
  onInsertText?: (text: string) => void;
}) {
  const [tab, setTab] = useState<"camera" | "image" | "generate">("camera");
  const [parsed, setParsed] = useState<ParsedQr | null>(null);
  const [imageError, setImageError] = useState<string>("");
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>("");
  const [showWifiPwd, setShowWifiPwd] = useState(false);
  const [confirmUrl, setConfirmUrl] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sharedNotice, setSharedNotice] = useState(false);

  // Camera states
  const [camErr, setCamErr] = useState<CameraErrorState | null>(null);
  const [camLoading, setCamLoading] = useState(false);
  const [camTrigger, setCamTrigger] = useState(0);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [engineLabel, setEngineLabel] = useState<"BarcodeDetector + jsQR" | "jsQR">("jsQR");

  // Generator states (NO default URL)
  const [genType, setGenType] = useState<"url" | "text" | "tel" | "email" | "wifi">("url");
  const [genText, setGenText] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPwd, setWifiPwd] = useState("");
  const [wifiAuth, setWifiAuth] = useState<"WPA" | "WEP" | "nopass">("WPA");
  const [qrSize, setQrSize] = useState<number>(240);
  const [qrDarkColor, setQrDarkColor] = useState("#0f172a");
  const [qrLightColor, setQrLightColor] = useState("#ffffff");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectorRef = useRef<NativeBarcodeDetector | null>(null);
  const lastCodeRef = useRef<string>("");

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  // Initialize native BarcodeDetector if supported
  useEffect(() => {
    let cancelled = false;
    async function initDetector() {
      if (typeof window !== "undefined" && typeof window.BarcodeDetector === "function") {
        try {
          const supported = window.BarcodeDetector.getSupportedFormats
            ? await window.BarcodeDetector.getSupportedFormats()
            : ["qr_code", "ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e"];
          const desired = [
            "qr_code",
            "ean_13",
            "ean_8",
            "code_128",
            "code_39",
            "upc_a",
            "upc_e",
            "data_matrix",
            "aztec",
            "pdf417",
          ].filter((f) => supported.includes(f));
          if (!cancelled) {
            detectorRef.current = new window.BarcodeDetector(
              desired.length > 0 ? { formats: desired } : undefined
            );
            setEngineLabel("BarcodeDetector + jsQR");
          }
        } catch {
          if (!cancelled) {
            detectorRef.current = null;
            setEngineLabel("jsQR");
          }
        }
      } else {
        detectorRef.current = null;
        setEngineLabel("jsQR");
      }
    }
    initDetector();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDetectedCode = useCallback((rawValue: string, format?: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed || trimmed === lastCodeRef.current) return;
    lastCodeRef.current = trimmed;
    setConfirmUrl(false);
    setShowWifiPwd(false);
    setParsed(parseQrContent(trimmed, format));
  }, []);

  // On-demand camera lifecycle
  useEffect(() => {
    if (!open || tab !== "camera") {
      stopCameraStream();
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCamErr(classifyCameraError(null));
      return;
    }

    let active = true;
    let raf = 0;
    let busyDetecting = false;
    lastCodeRef.current = "";
    setCamErr(null);
    setCamLoading(true);

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = s;
        setCamLoading(false);

        const track = s.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === "function") {
          try {
            const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
            setTorchSupported(Boolean(caps?.torch));
          } catch {
            setTorchSupported(false);
          }
        }

        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => {});
        }

        const scanTick = async () => {
          if (!active) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA && !busyDetecting) {
            busyDetecting = true;
            try {
              let found = false;
              if (detectorRef.current) {
                try {
                  const results = await detectorRef.current.detect(v);
                  if (results && results.length > 0 && results[0].rawValue) {
                    handleDetectedCode(results[0].rawValue, results[0].format);
                    found = true;
                  }
                } catch {
                  // Fallback silently to jsQR below
                }
              }

              if (!found && active) {
                c.width = v.videoWidth;
                c.height = v.videoHeight;
                const ctx = c.getContext("2d", { willReadFrequently: true });
                if (ctx && c.width > 0 && c.height > 0) {
                  ctx.drawImage(v, 0, 0, c.width, c.height);
                  const imgData = ctx.getImageData(0, 0, c.width, c.height);
                  const code = jsQR(imgData.data, imgData.width, imgData.height, {
                    inversionAttempts: "attemptBoth",
                  });
                  if (code && code.data) {
                    handleDetectedCode(code.data, "qr_code");
                  }
                }
              }
            } finally {
              busyDetecting = false;
            }
          }
          if (active) {
            raf = requestAnimationFrame(scanTick);
          }
        };

        raf = requestAnimationFrame(scanTick);
      })
      .catch((err) => {
        if (!active) return;
        setCamLoading(false);
        setCamErr(classifyCameraError(err));
      });

    return () => {
      active = false;
      cancelAnimationFrame(raf);
      stopCameraStream();
    };
  }, [open, tab, camTrigger, facing, handleDetectedCode, stopCameraStream]);

  // Real local QR generation
  const qrPayload = useMemo(() => {
    if (genType === "wifi") {
      if (!wifiSsid.trim()) return "";
      const esc = (v: string) => v.replace(/([\\;,:])/g, "\\$1");
      return `WIFI:T:${wifiAuth};S:${esc(wifiSsid.trim())};P:${wifiAuth === "nopass" ? "" : esc(wifiPwd)};;`;
    }
    if (genType === "tel") {
      return genText.trim() ? `tel:${genText.trim()}` : "";
    }
    if (genType === "email") {
      if (!genText.trim()) return "";
      const subj = emailSubject.trim() ? `?subject=${encodeURIComponent(emailSubject.trim())}` : "";
      return `mailto:${genText.trim()}${subj}`;
    }
    return genText.trim();
  }, [genType, genText, emailSubject, wifiSsid, wifiPwd, wifiAuth]);

  useEffect(() => {
    let cancelled = false;
    if (!qrPayload) {
      setQrDataUrl("");
      return;
    }
    QRCode.toDataURL(qrPayload, {
      width: qrSize,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: qrDarkColor,
        light: qrLightColor,
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload, qrSize, qrDarkColor, qrLightColor]);

  // Clean up object URL on unmount or change
  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  if (!open) return null;

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setImageError("");
    setParsed(null);
    lastCodeRef.current = "";

    const objUrl = URL.createObjectURL(file);
    setImagePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return objUrl;
    });

    const img = new Image();
    img.onload = async () => {
      try {
        // 1. Try native BarcodeDetector first if available
        if (detectorRef.current) {
          try {
            const results = await detectorRef.current.detect(img);
            if (results && results.length > 0 && results[0].rawValue) {
              setConfirmUrl(false);
              setShowWifiPwd(false);
              setParsed(parseQrContent(results[0].rawValue, results[0].format));
              return;
            }
          } catch {
            // Fall through to jsQR
          }
        }

        // 2. Fallback to jsQR
        const c = document.createElement("canvas");
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        const ctx = c.getContext("2d");
        if (!ctx || c.width === 0 || c.height === 0) {
          setImageError("تعذّر قراءة أبعاد الصورة المرفوعة.");
          return;
        }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        const code = jsQR(data.data, data.width, data.height, {
          inversionAttempts: "attemptBoth",
        });

        if (code?.data?.trim()) {
          setConfirmUrl(false);
          setShowWifiPwd(false);
          setParsed(parseQrContent(code.data, "qr_code"));
        } else {
          setImageError("لم يتم العثور على رمز QR صالح أو باركود مقروء في هذه الصورة. تأكد من وضوح الرمز والإضاءة.");
        }
      } catch {
        setImageError("حدث خطأ أثناء تحليل الصورة. يرجى تجربة صورة أخرى.");
      }
    };
    img.onerror = () => {
      setImageError("تعذّر تحميل الملف كصورة صالحة.");
    };
    img.src = objUrl;
  };

  const copyVal = (txt: string, key = "main") => {
    navigator.clipboard?.writeText(txt).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const shareVal = async (txt: string, title: string) => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: txt });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    copyVal(txt, "share");
    setSharedNotice(true);
    setTimeout(() => setSharedNotice(false), 1600);
  };

  const handleCloseModal = () => {
    stopCameraStream();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3"
      onClick={handleCloseModal}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-[#0e111a] border border-violet-500/35 p-5 text-white space-y-4 max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-500/15 border border-violet-500/30">
              <QrCode className="w-5 h-5 text-violet-400" />
            </div>
            <div>
              <h3 className="font-bold text-sm">نظام QR &amp; Barcode المتكامل</h3>
              <p className="text-[10px] text-slate-400">محرك القراءة: {engineLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="إغلاق"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              setTab("camera");
              setImageError("");
            }}
            className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              tab === "camera" ? "bg-violet-600 text-white" : "bg-white/10 hover:bg-white/15 text-slate-200"
            }`}
          >
            <Camera className="w-3.5 h-3.5" /> الكاميرا
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("image");
              setImageError("");
            }}
            className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              tab === "image" ? "bg-violet-600 text-white" : "bg-white/10 hover:bg-white/15 text-slate-200"
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" /> قراءة من صورة
          </button>
          <button
            type="button"
            onClick={() => setTab("generate")}
            className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              tab === "generate" ? "bg-violet-600 text-white" : "bg-white/10 hover:bg-white/15 text-slate-200"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> إنشاء QR
          </button>
        </div>

        {/* TAB 1: Live Camera */}
        {tab === "camera" &&
          (camErr ? (
            <div className="text-center py-6 space-y-3 bg-white/5 border border-amber-500/30 rounded-2xl p-4">
              <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
              <p className="text-xs text-amber-200 leading-relaxed">{camErr.message}</p>
              <div className="flex flex-wrap justify-center gap-2">
                {camErr.kind !== "unsupported" && (
                  <button
                    type="button"
                    onClick={() => {
                      setCamErr(null);
                      setCamTrigger((n) => n + 1);
                    }}
                    className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> إعادة المحاولة
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab("image")}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> قراءة من صورة
                </button>
              </div>
            </div>
          ) : (
            <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border border-white/15">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              {camLoading && (
                <div className="absolute inset-0 bg-black/70 flex items-center justify-center text-xs text-slate-300">
                  جاري تشغيل الكاميرا...
                </div>
              )}
              {/* Visual scan frame */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="relative w-44 h-44 rounded-2xl border-2 border-violet-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
                  <span className="absolute -top-0.5 -left-0.5 w-4 h-4 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
                  <span className="absolute -bottom-0.5 -left-0.5 w-4 h-4 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />
                </div>
              </div>
              {/* Controls */}
              <button
                type="button"
                onClick={handleToggleTorch}
                disabled={!torchSupported}
                title={torchSupported ? "تبديل الفلاش" : "الفلاش غير مدعوم على هذه الكاميرا"}
                className={`absolute bottom-2.5 left-2.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-colors ${
                  torchOn
                    ? "bg-amber-500 text-black border-amber-400"
                    : torchSupported
                      ? "bg-black/75 border-white/20 text-white hover:bg-black/90"
                      : "bg-black/40 border-white/10 text-white/40 cursor-not-allowed"
                }`}
              >
                {torchOn ? <ZapOff className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
                {torchOn ? "إيقاف الفلاش" : "فلاش"}
              </button>
              <button
                type="button"
                onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
                className="absolute bottom-2.5 right-2.5 px-2.5 py-1.5 rounded-xl bg-black/75 hover:bg-black/90 border border-white/20 text-[11px] font-bold flex items-center gap-1"
              >
                <SwitchCamera className="w-3.5 h-3.5" />
                {facing === "environment" ? "أمامية" : "خلفية"}
              </button>
              <canvas ref={canvasRef} className="hidden" />
            </div>
          ))}

        {/* TAB 2: Decode from Image */}
        {tab === "image" && (
          <div className="space-y-3">
            <label className="block p-6 rounded-2xl border-2 border-dashed border-violet-500/40 text-center cursor-pointer hover:bg-white/5 transition-colors space-y-2">
              <Upload className="w-7 h-7 text-violet-400 mx-auto" />
              <div className="text-xs font-bold">اضغط لاختيار صورة تحتوي على رمز QR أو باركود</div>
              <div className="text-[11px] text-slate-400">يدعم PNG, JPG, WebP بدون الحاجة للكاميرا</div>
              <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
            </label>
            {imagePreviewUrl && (
              <div className="flex justify-center">
                <img
                  src={imagePreviewUrl}
                  alt="معاينة الصورة"
                  className="max-h-36 rounded-xl border border-white/15 object-contain"
                />
              </div>
            )}
            {imageError && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{imageError}</span>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Real Offline QR Generator */}
        {tab === "generate" && (
          <div className="space-y-3">
            <div className="grid grid-cols-5 gap-1.5 text-[11px]">
              {(
                [
                  ["url", "رابط"],
                  ["text", "نص"],
                  ["tel", "هاتف"],
                  ["email", "بريد"],
                  ["wifi", "Wi-Fi"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setGenType(key)}
                  className={`py-1.5 rounded-xl font-bold transition-colors ${
                    genType === key ? "bg-sky-600 text-white" : "bg-white/10 hover:bg-white/15 text-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {genType === "wifi" ? (
              <div className="space-y-2">
                <input
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  placeholder="اسم الشبكة (SSID)..."
                  className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs focus:outline-none focus:border-sky-500"
                />
                <input
                  value={wifiPwd}
                  onChange={(e) => setWifiPwd(e.target.value)}
                  placeholder="كلمة المرور..."
                  disabled={wifiAuth === "nopass"}
                  className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs focus:outline-none focus:border-sky-500 disabled:opacity-40"
                />
                <select
                  value={wifiAuth}
                  onChange={(e) => setWifiAuth(e.target.value as "WPA" | "WEP" | "nopass")}
                  className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs focus:outline-none"
                >
                  <option value="WPA">WPA / WPA2</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">بدون كلمة مرور</option>
                </select>
              </div>
            ) : genType === "email" ? (
              <div className="space-y-2">
                <input
                  type="email"
                  value={genText}
                  onChange={(e) => setGenText(e.target.value)}
                  placeholder="البريد الإلكتروني (مثال: name@domain.com)..."
                  className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs focus:outline-none focus:border-sky-500"
                />
                <input
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="الموضوع (اختياري)..."
                  className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>
            ) : genType === "text" ? (
              <textarea
                rows={3}
                value={genText}
                onChange={(e) => setGenText(e.target.value)}
                placeholder="اكتب النص المراد تحويله إلى QR..."
                className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs focus:outline-none focus:border-sky-500 resize-none"
              />
            ) : (
              <input
                type={genType === "tel" ? "tel" : "url"}
                value={genText}
                onChange={(e) => setGenText(e.target.value)}
                placeholder={genType === "tel" ? "أدخل رقم الهاتف..." : "أدخل الرابط (https://...)"}
                className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-white/15 text-xs focus:outline-none focus:border-sky-500"
              />
            )}

            {/* Size & Colors */}
            <div className="grid grid-cols-3 gap-2 text-[11px] bg-white/5 p-2.5 rounded-2xl border border-white/10">
              <label className="flex flex-col gap-1">
                <span className="text-slate-400">الحجم</span>
                <select
                  value={qrSize}
                  onChange={(e) => setQrSize(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg bg-black/60 border border-white/15 text-xs"
                >
                  <option value={180}>180 px</option>
                  <option value={240}>240 px</option>
                  <option value={320}>320 px</option>
                  <option value={400}>400 px</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-slate-400">لون الرمز</span>
                <div className="flex items-center gap-1.5 bg-black/60 border border-white/15 rounded-lg px-2 py-1">
                  <input
                    type="color"
                    value={qrDarkColor}
                    onChange={(e) => setQrDarkColor(e.target.value)}
                    className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-[10px] font-mono">{qrDarkColor}</span>
                </div>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-slate-400">لون الخلفية</span>
                <div className="flex items-center gap-1.5 bg-black/60 border border-white/15 rounded-lg px-2 py-1">
                  <input
                    type="color"
                    value={qrLightColor}
                    onChange={(e) => setQrLightColor(e.target.value)}
                    className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-[10px] font-mono">{qrLightColor}</span>
                </div>
              </label>
            </div>

            {/* Live Preview */}
            {qrDataUrl ? (
              <div className="text-center space-y-2.5 pt-1">
                <div
                  className="p-3 rounded-2xl inline-block border border-white/20 shadow-lg"
                  style={{ backgroundColor: qrLightColor }}
                >
                  <img
                    src={qrDataUrl}
                    alt="رمز QR المُنشأ"
                    className="mx-auto"
                    style={{ width: Math.min(qrSize, 200), height: Math.min(qrSize, 200) }}
                  />
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <a
                    href={qrDataUrl}
                    download="zorvia-qr.png"
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> تنزيل PNG
                  </a>
                  <button
                    type="button"
                    onClick={() => copyVal(qrPayload, "gen")}
                    className="px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5"
                  >
                    {copiedKey === "gen" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    نسخ البيانات
                  </button>
                  {(onInsertToPage || onInsertText) && (
                    <button
                      type="button"
                      onClick={() => {
                        (onInsertToPage || onInsertText)?.(qrPayload);
                        handleCloseModal();
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold"
                    >
                      إدراج في الصفحة
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-5 text-xs text-slate-400 bg-white/5 rounded-2xl border border-white/10">
                أدخل البيانات أعلاه لمعاينة رمز QR فورياً
              </div>
            )}
          </div>
        )}

        {/* Smart Parsed Result Card (10 Types) */}
        {parsed && tab !== "generate" && (
          <div className="p-4 rounded-2xl bg-emerald-950/35 border border-emerald-500/40 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-bold text-emerald-300">{parsed.title}</span>
                {parsed.formatLabel && (
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-slate-300">
                    {parsed.formatLabel}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setParsed(null);
                  lastCodeRef.current = "";
                  setConfirmUrl(false);
                  setShowWifiPwd(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] text-slate-200 flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> مسح جديد
              </button>
            </div>

            {/* Type: URL */}
            {parsed.kind === "url" && (
              <div className="space-y-1.5 bg-black/40 p-2.5 rounded-xl border border-white/10">
                <div className="text-sky-300">
                  النطاق (Domain): <b className="font-mono">{parsed.domain || "غير معروف"}</b>
                </div>
                {parsed.isInsecureHttp && (
                  <div className="text-amber-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>تحذير أمني: هذا الرابط يستخدم HTTP غير مشفر.</span>
                  </div>
                )}
                {parsed.suspiciousUrlReason && (
                  <div className="text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{parsed.suspiciousUrlReason}</span>
                  </div>
                )}
              </div>
            )}

            {/* Type: Wi-Fi */}
            {parsed.kind === "wifi" && parsed.wifi && (
              <div className="space-y-1.5 bg-black/40 p-2.5 rounded-xl border border-white/10">
                <div className="flex items-center justify-between">
                  <span>
                    <Wifi className="w-3.5 h-3.5 inline text-sky-400 ml-1" />
                    الشبكة: <b>{parsed.wifi.ssid}</b>
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px]">{parsed.wifi.auth}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>
                    كلمة المرور:{" "}
                    <b className="font-mono">
                      {showWifiPwd ? parsed.wifi.password || "بدون كلمة مرور" : "••••••••"}
                    </b>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowWifiPwd((v) => !v)}
                      className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20"
                      title={showWifiPwd ? "إخفاء" : "إظهار"}
                    >
                      {showWifiPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    {parsed.wifi.password && (
                      <button
                        type="button"
                        onClick={() => copyVal(parsed.wifi!.password, "wifi_pwd")}
                        className="px-2 py-1 rounded-lg bg-sky-600/80 hover:bg-sky-500 text-[10px] font-bold flex items-center gap-1"
                      >
                        {copiedKey === "wifi_pwd" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        نسخ الباسوورد
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Type: vCard */}
            {parsed.kind === "vcard" && parsed.vcard && (
              <div className="bg-black/40 p-2.5 rounded-xl border border-white/10 space-y-1">
                <div>
                  <User className="w-3.5 h-3.5 inline text-violet-400 ml-1" />
                  <b>{parsed.vcard.name}</b>
                  {parsed.vcard.title && <span className="text-slate-400"> — {parsed.vcard.title}</span>}
                </div>
                {parsed.vcard.org && <div className="text-slate-300">المؤسسة: {parsed.vcard.org}</div>}
                {parsed.vcard.phone && <div className="font-mono text-emerald-300">{parsed.vcard.phone}</div>}
                {parsed.vcard.email && <div className="font-mono text-sky-300">{parsed.vcard.email}</div>}
              </div>
            )}

            {/* Type: Email */}
            {parsed.kind === "email" && parsed.email && (
              <div className="bg-black/40 p-2.5 rounded-xl border border-white/10 space-y-1">
                <div>
                  <Mail className="w-3.5 h-3.5 inline text-sky-400 ml-1" />
                  <b>{parsed.email.to}</b>
                </div>
                {parsed.email.subject && <div className="text-slate-300">الموضوع: {parsed.email.subject}</div>}
                {parsed.email.body && <div className="text-slate-400">{parsed.email.body}</div>}
              </div>
            )}

            {/* Type: SMS */}
            {parsed.kind === "sms" && parsed.sms && (
              <div className="bg-black/40 p-2.5 rounded-xl border border-white/10 space-y-1">
                <div>
                  <MessageSquare className="w-3.5 h-3.5 inline text-emerald-400 ml-1" />
                  إلى: <b className="font-mono">{parsed.sms.phone}</b>
                </div>
                {parsed.sms.body && <div className="text-slate-300">{parsed.sms.body}</div>}
              </div>
            )}

            {/* Type: Geo */}
            {parsed.kind === "geo" && parsed.geo && (
              <div className="bg-black/40 p-2.5 rounded-xl border border-white/10">
                <MapPin className="w-3.5 h-3.5 inline text-emerald-400 ml-1" />
                الإحداثيات: <b className="font-mono">{parsed.geo.lat}, {parsed.geo.lng}</b>
              </div>
            )}

            {/* Type: Calendar */}
            {parsed.kind === "calendar" && parsed.calendar && (
              <div className="bg-black/40 p-2.5 rounded-xl border border-white/10 space-y-1">
                <div>
                  <Calendar className="w-3.5 h-3.5 inline text-violet-400 ml-1" />
                  <b>{parsed.calendar.summary}</b>
                </div>
                {parsed.calendar.dtStart && <div className="text-slate-300">البداية: {parsed.calendar.dtStart}</div>}
                {parsed.calendar.location && <div className="text-slate-300">المكان: {parsed.calendar.location}</div>}
              </div>
            )}

            {/* Type: Product Barcode */}
            {parsed.kind === "product" && (
              <div className="bg-black/40 p-2.5 rounded-xl border border-white/10">
                <Barcode className="w-3.5 h-3.5 inline text-amber-400 ml-1" />
                الرقم المسجل: <b className="font-mono">{parsed.raw}</b>
              </div>
            )}

            {/* Type: Text */}
            {parsed.kind === "text" && (
              <div className="bg-black/40 p-2.5 rounded-xl border border-white/10 flex items-center gap-1.5 text-slate-300">
                <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>نص عادي جاهز للنسخ أو الإدراج</span>
              </div>
            )}

            {/* Raw content */}
            <div className="break-all text-white/90 bg-black/30 p-2.5 rounded-xl select-all font-mono text-[11px]">
              {parsed.raw}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => copyVal(parsed.raw, "main")}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 font-bold flex items-center gap-1"
              >
                {copiedKey === "main" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                نسخ
              </button>

              <button
                type="button"
                onClick={() => shareVal(parsed.raw, parsed.title)}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 font-bold flex items-center gap-1"
              >
                <Share2 className="w-3.5 h-3.5" />
                {sharedNotice ? "تم النسخ للمشاركة" : "مشاركة"}
              </button>

              {parsed.kind === "url" &&
                (!confirmUrl ? (
                  <button
                    type="button"
                    onClick={() => setConfirmUrl(true)}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 font-bold flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> فتح الرابط
                  </button>
                ) : (
                  <a
                    href={parsed.raw}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> تأكيد الفتح ({parsed.domain})
                  </a>
                ))}

              {parsed.kind === "tel" && (
                <a
                  href={`tel:${parsed.raw}`}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold flex items-center gap-1"
                >
                  <Phone className="w-3.5 h-3.5" /> اتصال
                </a>
              )}

              {parsed.kind === "email" && (
                <a
                  href={`mailto:${parsed.email?.to || parsed.raw}`}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 font-bold flex items-center gap-1"
                >
                  <Mail className="w-3.5 h-3.5" /> إرسال بريد
                </a>
              )}

              {parsed.kind === "sms" && parsed.sms && (
                <a
                  href={`sms:${parsed.sms.phone}`}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold flex items-center gap-1"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> إرسال رسالة
                </a>
              )}

              {parsed.kind === "geo" && parsed.geo && (
                <a
                  href={`https://www.google.com/maps?q=${encodeURIComponent(`${parsed.geo.lat},${parsed.geo.lng}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold flex items-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5" /> فتح في الخريطة
                </a>
              )}

              {(onInsertToPage || onInsertText) && (
                <button
                  type="button"
                  onClick={() => {
                    (onInsertToPage || onInsertText)?.(parsed.raw);
                    handleCloseModal();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 font-bold"
                >
                  إدراج في الصفحة
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  QrCode,
  Camera,
  Image as ImageIcon,
  Sparkles,
  Copy,
  Check,
  CheckCircle2,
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
  Link2,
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
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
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
  const [camReady, setCamReady] = useState(false);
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
    setCamReady(false);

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
          videoRef.current.play().then(() => {
            if (active) setCamReady(true);
          }).catch(() => {});
        }

        const scanTick = async () => {
          if (!active) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState >= 2 && v.videoWidth > 0 && !busyDetecting) {
            setCamReady((prev) => (prev ? prev : true));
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
        setCamReady(false);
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

  if (!open || !mounted) return null;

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

  const renderKindIcon = (kind: QrKind) => {
    switch (kind) {
      case "url":
        return <Link2 className="w-4 h-4 text-sky-300" />;
      case "wifi":
        return <Wifi className="w-4 h-4 text-cyan-300" />;
      case "vcard":
        return <User className="w-4 h-4 text-emerald-300" />;
      case "tel":
        return <Phone className="w-4 h-4 text-emerald-300" />;
      case "email":
        return <Mail className="w-4 h-4 text-sky-300" />;
      case "sms":
        return <MessageSquare className="w-4 h-4 text-emerald-300" />;
      case "geo":
        return <MapPin className="w-4 h-4 text-rose-300" />;
      case "calendar":
        return <Calendar className="w-4 h-4 text-amber-300" />;
      case "product":
        return <Barcode className="w-4 h-4 text-amber-300" />;
      default:
        return <FileText className="w-4 h-4 text-slate-300" />;
    }
  };

  const renderModeSwitcher = (floating: boolean) => (
    <div
      className={`p-1 rounded-full border ${
        floating
          ? "inline-flex items-center bg-[#090d16]/72 border-white/18 backdrop-blur-md shadow-[0_12px_36px_rgba(0,0,0,0.55)]"
          : "w-full grid grid-cols-3 items-center bg-white/[0.06] border-white/12"
      }`}
    >
      <button
        type="button"
        onClick={() => {
          setTab("camera");
          setImageError("");
        }}
        className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
          tab === "camera"
            ? "bg-white text-slate-950 shadow-sm"
            : "text-white/75 hover:text-white hover:bg-white/10"
        }`}
      >
        <Camera className="w-3.5 h-3.5 shrink-0" />
        <span>الكاميرا</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setTab("image");
          setImageError("");
        }}
        className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
          tab === "image"
            ? "bg-white text-slate-950 shadow-sm"
            : "text-white/75 hover:text-white hover:bg-white/10"
        }`}
      >
        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
        <span>من صورة</span>
      </button>
      <button
        type="button"
        onClick={() => setTab("generate")}
        className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
          tab === "generate"
            ? "bg-white text-slate-950 shadow-sm"
            : "text-white/75 hover:text-white hover:bg-white/10"
        }`}
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        <span>إنشاء QR</span>
      </button>
    </div>
  );

  const isResultBottomSheet = tab === "camera";
  const resultCard =
    parsed && tab !== "generate" ? (
      <div
        dir="rtl"
        className={
          isResultBottomSheet
            ? "pointer-events-auto w-full max-w-lg rounded-t-[28px] sm:rounded-[28px] bg-[#0b101b]/95 border-t sm:border border-white/16 backdrop-blur-xl shadow-[0_-18px_64px_rgba(0,0,0,0.78)] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3.5 text-xs text-white max-h-[72dvh] overflow-y-auto qr-sheet-up"
            : "p-4 rounded-2xl bg-[#101827]/95 border border-emerald-400/35 space-y-3.5 text-xs text-white shadow-[0_14px_36px_-12px_rgba(0,0,0,0.6)]"
        }
      >
        {isResultBottomSheet && (
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-1" aria-hidden="true" />
        )}

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              {renderKindIcon(parsed.kind)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-sm text-white truncate">{parsed.title}</span>
                {parsed.formatLabel && (
                  <span className="px-1.5 py-0.5 rounded-md bg-white/10 border border-white/10 text-[10px] font-mono text-emerald-300 uppercase">
                    {parsed.formatLabel}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-emerald-300/90 flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>تمت القراءة بنجاح</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setParsed(null);
              lastCodeRef.current = "";
              setConfirmUrl(false);
              setShowWifiPwd(false);
            }}
            className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/12 text-[11px] font-bold text-slate-100 flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>مسح جديد</span>
          </button>
        </div>

        {/* Type: URL */}
        {parsed.kind === "url" && (
          <div className="space-y-2 bg-white/[0.04] p-3 rounded-2xl border border-white/10">
            <div className="flex items-center justify-between gap-2 text-sky-200">
              <span className="text-slate-400">النطاق (Domain)</span>
              <b className="font-mono text-sky-300 truncate" dir="ltr">
                {parsed.domain || "غير معروف"}
              </b>
            </div>
            {parsed.isInsecureHttp && (
              <div className="text-amber-200 bg-amber-500/12 border border-amber-400/30 rounded-xl px-2.5 py-2 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span>تحذير أمني: هذا الرابط يستخدم HTTP غير مشفر.</span>
              </div>
            )}
            {parsed.suspiciousUrlReason && (
              <div className="text-rose-200 bg-rose-500/12 border border-rose-400/30 rounded-xl px-2.5 py-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{parsed.suspiciousUrlReason}</span>
              </div>
            )}
          </div>
        )}

        {/* Type: Wi-Fi */}
        {parsed.kind === "wifi" && parsed.wifi && (
          <div className="space-y-2.5 bg-white/[0.04] p-3 rounded-2xl border border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="text-slate-400">الشبكة:</span>
                <b className="text-white" dir="ltr">{parsed.wifi.ssid}</b>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/10 text-[10px] font-mono text-slate-200">
                {parsed.wifi.auth}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/8">
              <span className="min-w-0 truncate">
                <span className="text-slate-400">كلمة المرور: </span>
                <b className="font-mono text-white" dir="ltr">
                  {showWifiPwd ? parsed.wifi.password || "بدون كلمة مرور" : "••••••••"}
                </b>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowWifiPwd((v) => !v)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 cursor-pointer"
                  title={showWifiPwd ? "إخفاء" : "إظهار"}
                >
                  {showWifiPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                {parsed.wifi.password && (
                  <button
                    type="button"
                    onClick={() => copyVal(parsed.wifi!.password, "wifi_pwd")}
                    className="px-2.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === "wifi_pwd" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>نسخ الباسوورد</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Type: vCard */}
        {parsed.kind === "vcard" && parsed.vcard && (
          <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <b className="text-white">{parsed.vcard.name}</b>
              {parsed.vcard.title && <span className="text-slate-400">— {parsed.vcard.title}</span>}
            </div>
            {parsed.vcard.org && <div className="text-slate-300">المؤسسة: {parsed.vcard.org}</div>}
            {parsed.vcard.phone && (
              <div className="font-mono text-emerald-300 text-right" dir="ltr">
                {parsed.vcard.phone}
              </div>
            )}
            {parsed.vcard.email && (
              <div className="font-mono text-sky-300 text-right" dir="ltr">
                {parsed.vcard.email}
              </div>
            )}
          </div>
        )}

        {/* Type: Email */}
        {parsed.kind === "email" && parsed.email && (
          <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <b dir="ltr" className="text-white truncate">{parsed.email.to}</b>
            </div>
            {parsed.email.subject && <div className="text-slate-300">الموضوع: {parsed.email.subject}</div>}
            {parsed.email.body && <div className="text-slate-400">{parsed.email.body}</div>}
          </div>
        )}

        {/* Type: SMS */}
        {parsed.kind === "sms" && parsed.sms && (
          <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-slate-400">إلى:</span>
              <b className="font-mono text-white" dir="ltr">{parsed.sms.phone}</b>
            </div>
            {parsed.sms.body && <div className="text-slate-300">{parsed.sms.body}</div>}
          </div>
        )}

        {/* Type: Geo */}
        {parsed.kind === "geo" && parsed.geo && (
          <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="text-slate-400">الإحداثيات:</span>
            <b className="font-mono text-white" dir="ltr">
              {parsed.geo.lat}, {parsed.geo.lng}
            </b>
          </div>
        )}

        {/* Type: Calendar */}
        {parsed.kind === "calendar" && parsed.calendar && (
          <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <b className="text-white">{parsed.calendar.summary}</b>
            </div>
            {parsed.calendar.dtStart && <div className="text-slate-300">البداية: {parsed.calendar.dtStart}</div>}
            {parsed.calendar.location && <div className="text-slate-300">المكان: {parsed.calendar.location}</div>}
          </div>
        )}

        {/* Type: Product Barcode */}
        {parsed.kind === "product" && (
          <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 flex items-center gap-1.5">
            <Barcode className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-slate-400">الرقم المسجل:</span>
            <b className="font-mono text-white" dir="ltr">{parsed.raw}</b>
          </div>
        )}

        {/* Type: Text */}
        {parsed.kind === "text" && (
          <div className="bg-white/[0.04] p-3 rounded-2xl border border-white/10 flex items-center gap-2 text-slate-300">
            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>نص عادي جاهز للنسخ أو الإدراج</span>
          </div>
        )}

        {/* Raw content */}
        <div
          dir="ltr"
          className="break-all text-left text-slate-100/95 bg-black/45 border border-white/10 px-3.5 py-2.5 rounded-2xl select-all font-mono text-[11px] leading-relaxed max-h-24 overflow-y-auto"
        >
          {parsed.raw}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => copyVal(parsed.raw, "main")}
            className="flex-1 min-w-[92px] px-3.5 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/12 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {copiedKey === "main" ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>نسخ</span>
          </button>

          <button
            type="button"
            onClick={() => shareVal(parsed.raw, parsed.title)}
            className="flex-1 min-w-[92px] px-3.5 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/12 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{sharedNotice ? "تم النسخ للمشاركة" : "مشاركة"}</span>
          </button>

          {parsed.kind === "url" &&
            (!confirmUrl ? (
              <button
                type="button"
                onClick={() => setConfirmUrl(true)}
                className="flex-1 min-w-[120px] px-3.5 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>فتح الرابط</span>
              </button>
            ) : (
              <a
                href={parsed.raw}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[140px] px-3.5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">تأكيد الفتح ({parsed.domain})</span>
              </a>
            ))}

          {parsed.kind === "tel" && (
            <a
              href={`tel:${parsed.raw}`}
              className="flex-1 min-w-[110px] px-3.5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>اتصال</span>
            </a>
          )}

          {parsed.kind === "email" && (
            <a
              href={`mailto:${parsed.email?.to || parsed.raw}`}
              className="flex-1 min-w-[115px] px-3.5 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>إرسال بريد</span>
            </a>
          )}

          {parsed.kind === "sms" && parsed.sms && (
            <a
              href={`sms:${parsed.sms.phone}`}
              className="flex-1 min-w-[115px] px-3.5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>إرسال رسالة</span>
            </a>
          )}

          {parsed.kind === "geo" && parsed.geo && (
            <a
              href={`https://www.google.com/maps?q=${encodeURIComponent(`${parsed.geo.lat},${parsed.geo.lng}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-[125px] px-3.5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>فتح في الخريطة</span>
            </a>
          )}

          {(onInsertToPage || onInsertText) && (
            <button
              type="button"
              onClick={() => {
                (onInsertToPage || onInsertText)?.(parsed.raw);
                handleCloseModal();
              }}
              className="w-full px-4 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-[0_6px_22px_rgba(16,185,129,0.28)]"
            >
              <Check className="w-4 h-4" />
              <span>إدراج في الصفحة</span>
            </button>
          )}
        </div>
      </div>
    ) : null;

  // Full-Screen Camera Viewfinder (Portal z-[140])
  if (tab === "camera") {
    return createPortal(
      <div
        className="fixed inset-0 z-[140] h-[100dvh] w-full bg-[#04070d] text-white overflow-hidden select-none"
        dir="rtl"
      >
        {/* Full-bleed Live Camera Stream */}
        {!camErr && (
          <div className="absolute inset-0 bg-[#04070d]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedData={() => setCamReady(true)}
              onPlaying={() => setCamReady(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />
          </div>
        )}

        {/* Camera Error Fallback Surface */}
        {camErr && (
          <div className="absolute inset-0 flex items-center justify-center p-5 bg-[radial-gradient(circle_at_50%_30%,#111927_0%,#05080f_70%)]">
            <div className="w-full max-w-sm rounded-[28px] bg-[#0c121e]/92 border border-amber-400/28 p-6 text-center space-y-4 shadow-[0_24px_64px_rgba(0,0,0,0.7)]">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-7 h-7 text-amber-400" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-bold text-sm text-white">تعذّر تشغيل الكاميرا</h4>
                <p className="text-xs text-slate-300 leading-relaxed">{camErr.message}</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {camErr.kind !== "unsupported" && (
                  <button
                    type="button"
                    onClick={() => {
                      setCamErr(null);
                      setCamReady(false);
                      setCamTrigger((n) => n + 1);
                    }}
                    className="px-4 py-2.5 rounded-full bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>إعادة المحاولة</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab("image")}
                  className="px-4 py-2.5 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>قراءة من صورة</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Central Scan Reticle Overlay with Dimmed Surroundings */}
        {!camErr && (
          <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center pb-14 pt-10">
            {/* Status pill above frame */}
            <div className="mb-4 min-h-[28px] flex items-center justify-center">
              {parsed ? (
                <div className="px-3.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 backdrop-blur-md text-[11px] font-bold text-emerald-200 flex items-center gap-1.5 shadow-[0_6px_24px_rgba(16,185,129,0.28)]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>تم التعرّف على الرمز</span>
                </div>
              ) : null}
            </div>

            {/* 264-280px Central Cutout Frame */}
            <div
              className={`relative w-[264px] h-[264px] sm:w-[280px] sm:h-[280px] rounded-[28px] overflow-visible shadow-[0_0_0_9999px_rgba(3,6,12,0.58)] border ${
                parsed ? "border-emerald-400/60 bg-emerald-400/8" : "border-white/18"
              }`}
            >
              {/* Luminous Corner Brackets */}
              <div className={`absolute inset-0 pointer-events-none ${parsed ? "" : "qr-corner-glow"}`}>
                <span
                  className={`absolute -top-[1.5px] -left-[1.5px] w-11 h-11 border-t-[4px] border-l-[4px] rounded-tl-[28px] ${
                    parsed ? "border-emerald-400" : "border-emerald-300"
                  }`}
                />
                <span
                  className={`absolute -top-[1.5px] -right-[1.5px] w-11 h-11 border-t-[4px] border-r-[4px] rounded-tr-[28px] ${
                    parsed ? "border-emerald-400" : "border-emerald-300"
                  }`}
                />
                <span
                  className={`absolute -bottom-[1.5px] -left-[1.5px] w-11 h-11 border-b-[4px] border-l-[4px] rounded-bl-[28px] ${
                    parsed ? "border-emerald-400" : "border-cyan-300"
                  }`}
                />
                <span
                  className={`absolute -bottom-[1.5px] -right-[1.5px] w-11 h-11 border-b-[4px] border-r-[4px] rounded-br-[28px] ${
                    parsed ? "border-emerald-400" : "border-cyan-300"
                  }`}
                />
              </div>

              {/* Sleek Zorvia QR emblem shown only until the very first camera frame renders */}
              {!camReady && !parsed && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 opacity-80">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500/25 to-emerald-500/20 border border-white/15 flex items-center justify-center shadow-[0_0_24px_rgba(124,58,237,0.3)]">
                    <QrCode className="w-6 h-6 text-violet-200" />
                  </div>
                  <span className="text-[10px] font-bold tracking-[0.18em] text-white/60 uppercase">
                    Zorvia QR
                  </span>
                </div>
              )}

              {/* Animated Smooth Laser Scan Line */}
              {!parsed && (
                <div className="absolute inset-2 overflow-hidden rounded-[22px]">
                  <div className="qr-scan-line absolute inset-x-3 h-[2px]">
                    <div className="h-full w-full rounded-full bg-gradient-to-r from-transparent via-emerald-300 to-transparent shadow-[0_0_16px_2px_rgba(52,211,153,0.85)]" />
                    <div className="absolute -top-8 inset-x-0 h-8 bg-gradient-to-t from-emerald-400/22 via-cyan-400/6 to-transparent" />
                  </div>
                </div>
              )}
            </div>

            {/* Subtle Instruction Pill Below Frame */}
            {!parsed && (
              <p className="mt-5 px-4 py-1.5 rounded-full bg-black/52 border border-white/12 backdrop-blur-md text-xs font-medium text-white/90 shadow-lg">
                وجّه الكاميرا نحو رمز QR أو الباركود
              </p>
            )}
          </div>
        )}

        {/* Top Floating Bar */}
        <header className="absolute inset-x-0 top-0 z-20 px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-3 pointer-events-none">
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="إغلاق"
            className="pointer-events-auto w-11 h-11 rounded-full bg-[#090d16]/68 hover:bg-[#101726]/88 border border-white/18 backdrop-blur-md flex items-center justify-center text-white shadow-[0_8px_28px_rgba(0,0,0,0.45)] cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="pointer-events-auto px-4 py-2 rounded-full bg-[#090d16]/65 border border-white/15 backdrop-blur-md flex flex-col items-center shadow-[0_8px_28px_rgba(0,0,0,0.4)]">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  camErr
                    ? "bg-amber-400"
                    : "bg-emerald-400 animate-pulse"
                }`}
              />
              <h3 className="font-bold text-xs sm:text-sm text-white leading-none">
                ماسح QR &amp; الباركود
              </h3>
            </div>
            <p className="text-[10px] text-white/60 leading-none mt-1">{engineLabel}</p>
          </div>

          <div className="w-11 h-11 shrink-0" aria-hidden="true" />
        </header>

        {/* Bottom Floating Controls (hidden while Result Bottom Sheet is open) */}
        {!parsed && (
          <footer className="absolute inset-x-0 bottom-0 z-20 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-6 flex flex-col items-center gap-4 bg-gradient-to-t from-black/70 via-black/28 to-transparent pointer-events-none">
            {!camErr && (
              <div className="flex items-start justify-center gap-10 pointer-events-auto">
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleTorch}
                    disabled={!torchSupported}
                    title={torchSupported ? "تبديل الفلاش" : "الفلاش غير مدعوم على هذه الكاميرا"}
                    className={`w-13 h-13 rounded-full border backdrop-blur-md flex items-center justify-center transition-colors shadow-[0_10px_28px_rgba(0,0,0,0.48)] ${
                      torchOn
                        ? "bg-amber-400 text-slate-950 border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.55)] cursor-pointer"
                        : torchSupported
                          ? "bg-[#090d16]/72 border-white/20 text-white hover:bg-[#11192a]/90 cursor-pointer"
                          : "bg-black/38 border-white/10 text-white/35 cursor-not-allowed"
                    }`}
                  >
                    {torchOn ? <ZapOff className="w-5 h-5" /> : <Zap className="w-5 h-5" />}
                  </button>
                  <span className="text-[11px] font-semibold text-white/80">
                    {torchOn ? "إيقاف الفلاش" : "فلاش"}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
                    className="w-13 h-13 rounded-full bg-[#090d16]/72 hover:bg-[#11192a]/90 border border-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-[0_10px_28px_rgba(0,0,0,0.48)] cursor-pointer transition-colors"
                  >
                    <SwitchCamera className="w-5 h-5" />
                  </button>
                  <span className="text-[11px] font-semibold text-white/80">
                    {facing === "environment" ? "أمامية" : "خلفية"}
                  </span>
                </div>
              </div>
            )}

            <div className="pointer-events-auto">{renderModeSwitcher(true)}</div>
          </footer>
        )}

        {/* Bottom Sheet Result Card (when a code is scanned) */}
        {parsed && (
          <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center pointer-events-none px-0 sm:px-4 sm:pb-4">
            {resultCard}
          </div>
        )}
      </div>,
      document.body
    );
  }

  // Image Decode & QR Generator Tabs (Portal z-[140])
  return createPortal(
    <div
      className="fixed inset-0 z-[140] bg-[#050811]/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
      onClick={handleCloseModal}
    >
      <div
        className="w-full max-w-lg rounded-[28px] bg-[#0b101b]/96 border border-white/14 p-5 text-white space-y-4 max-h-[92dvh] overflow-y-auto shadow-[0_28px_80px_-16px_rgba(0,0,0,0.9)]"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">نظام QR &amp; Barcode المتكامل</h3>
              <p className="text-[11px] text-slate-400">محرك القراءة: {engineLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/12 flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        {renderModeSwitcher(false)}

        {/* TAB 2: Decode from Image */}
        {tab === "image" && (
          <div className="space-y-3.5">
            <label className="block p-7 rounded-[24px] border-2 border-dashed border-white/20 hover:border-emerald-400/50 bg-white/[0.03] hover:bg-white/[0.05] text-center cursor-pointer transition-colors space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/12 flex items-center justify-center mx-auto">
                <Upload className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="text-xs font-bold text-white">
                اضغط لاختيار صورة تحتوي على رمز QR أو باركود
              </div>
              <div className="text-[11px] text-slate-400">
                يدعم PNG, JPG, WebP بدون الحاجة للكاميرا
              </div>
              <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
            </label>
            {imagePreviewUrl && (
              <div className="flex justify-center p-3 rounded-2xl bg-black/40 border border-white/10">
                <img
                  src={imagePreviewUrl}
                  alt="معاينة الصورة"
                  className="max-h-40 rounded-xl object-contain"
                />
              </div>
            )}
            {imageError && (
              <div className="p-3.5 rounded-2xl bg-rose-950/55 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{imageError}</span>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Real Offline QR Generator */}
        {tab === "generate" && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-5 gap-1.5 text-[11px] bg-white/[0.05] p-1 rounded-2xl border border-white/10">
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
                  className={`py-2 rounded-xl font-bold transition-colors cursor-pointer ${
                    genType === key
                      ? "bg-sky-500 text-slate-950 shadow-sm"
                      : "hover:bg-white/10 text-slate-300"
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
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-black/45 border border-white/12 text-xs focus:outline-none focus:border-sky-400"
                />
                <input
                  value={wifiPwd}
                  onChange={(e) => setWifiPwd(e.target.value)}
                  placeholder="كلمة المرور..."
                  disabled={wifiAuth === "nopass"}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-black/45 border border-white/12 text-xs focus:outline-none focus:border-sky-400 disabled:opacity-40"
                />
                <select
                  value={wifiAuth}
                  onChange={(e) => setWifiAuth(e.target.value as "WPA" | "WEP" | "nopass")}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-black/45 border border-white/12 text-xs focus:outline-none focus:border-sky-400"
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
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-black/45 border border-white/12 text-xs focus:outline-none focus:border-sky-400"
                />
                <input
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="الموضوع (اختياري)..."
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-black/45 border border-white/12 text-xs focus:outline-none focus:border-sky-400"
                />
              </div>
            ) : genType === "text" ? (
              <textarea
                rows={3}
                value={genText}
                onChange={(e) => setGenText(e.target.value)}
                placeholder="اكتب النص المراد تحويله إلى QR..."
                className="w-full px-3.5 py-2.5 rounded-2xl bg-black/45 border border-white/12 text-xs focus:outline-none focus:border-sky-400 resize-none"
              />
            ) : (
              <input
                type={genType === "tel" ? "tel" : "url"}
                value={genText}
                onChange={(e) => setGenText(e.target.value)}
                placeholder={genType === "tel" ? "أدخل رقم الهاتف..." : "أدخل الرابط (https://...)"}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-black/45 border border-white/12 text-xs focus:outline-none focus:border-sky-400"
              />
            )}

            {/* Size & Colors */}
            <div className="grid grid-cols-3 gap-2 text-[11px] bg-white/[0.04] p-3 rounded-2xl border border-white/10">
              <label className="flex flex-col gap-1.5">
                <span className="text-slate-400">الحجم</span>
                <select
                  value={qrSize}
                  onChange={(e) => setQrSize(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-xl bg-black/55 border border-white/12 text-xs focus:outline-none"
                >
                  <option value={180}>180 px</option>
                  <option value={240}>240 px</option>
                  <option value={320}>320 px</option>
                  <option value={400}>400 px</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-slate-400">لون الرمز</span>
                <div className="flex items-center gap-1.5 bg-black/55 border border-white/12 rounded-xl px-2 py-1">
                  <input
                    type="color"
                    value={qrDarkColor}
                    onChange={(e) => setQrDarkColor(e.target.value)}
                    className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-[10px] font-mono" dir="ltr">{qrDarkColor}</span>
                </div>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-slate-400">لون الخلفية</span>
                <div className="flex items-center gap-1.5 bg-black/55 border border-white/12 rounded-xl px-2 py-1">
                  <input
                    type="color"
                    value={qrLightColor}
                    onChange={(e) => setQrLightColor(e.target.value)}
                    className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-[10px] font-mono" dir="ltr">{qrLightColor}</span>
                </div>
              </label>
            </div>

            {/* Live Preview */}
            {qrDataUrl ? (
              <div className="text-center space-y-3.5 pt-1">
                <div
                  className="p-3.5 rounded-[24px] inline-block border border-white/20 shadow-[0_14px_40px_rgba(0,0,0,0.45)]"
                  style={{ backgroundColor: qrLightColor }}
                >
                  <img
                    src={qrDataUrl}
                    alt="رمز QR المُنشأ"
                    className="mx-auto rounded-lg"
                    style={{ width: Math.min(qrSize, 200), height: Math.min(qrSize, 200) }}
                  />
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <a
                    href={qrDataUrl}
                    download="zorvia-qr.png"
                    className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تنزيل PNG</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => copyVal(qrPayload, "gen")}
                    className="px-4 py-2 rounded-full bg-white/12 hover:bg-white/20 border border-white/12 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {copiedKey === "gen" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>نسخ البيانات</span>
                  </button>
                  {(onInsertToPage || onInsertText) && (
                    <button
                      type="button"
                      onClick={() => {
                        (onInsertToPage || onInsertText)?.(qrPayload);
                        handleCloseModal();
                      }}
                      className="px-4 py-2 rounded-full bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold cursor-pointer transition-colors"
                    >
                      إدراج في الصفحة
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-6 text-xs text-slate-400 bg-white/[0.03] rounded-2xl border border-white/10">
                أدخل البيانات أعلاه لمعاينة رمز QR فورياً
              </div>
            )}
          </div>
        )}

        {/* Smart Parsed Result Card (10 Types) for Image Tab */}
        {resultCard}
      </div>
    </div>,
    document.body
  );
}

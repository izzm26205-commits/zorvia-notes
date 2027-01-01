import { fetchWithResilience } from "@/lib/net/resilientFetch";

export type GoogleDriveSourceType =
  | "drive"
  | "document"
  | "presentation"
  | "spreadsheets";

export interface ParsedGoogleDriveLink {
  fileId: string;
  sourceType: GoogleDriveSourceType;
  directDownloadUrl: string;
}

export type GoogleDriveImportErrorCode =
  | "INVALID_LINK"
  | "PRIVATE_FILE"
  | "NOT_FOUND"
  | "QUOTA_EXCEEDED"
  | "NOT_PDF"
  | "TOO_LARGE"
  | "TIMEOUT"
  | "PICKER_NOT_CONFIGURED"
  | "PICKER_CANCELLED"
  | "NETWORK_ERROR"
  | "UPSTREAM_ERROR";

export class GoogleDriveImportError extends Error {
  code: GoogleDriveImportErrorCode;
  constructor(code: GoogleDriveImportErrorCode, message: string) {
    super(message);
    this.name = "GoogleDriveImportError";
    this.code = code;
  }
}

const FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

/**
 * Parses common Google Drive share links into a normalized file ID + direct download URL.
 * Supports:
 * - https://drive.google.com/file/d/<ID>/view?usp=sharing
 * - https://drive.google.com/file/d/<ID>/edit
 * - https://drive.google.com/file/d/<ID>/preview
 * - https://drive.google.com/open?id=<ID>
 * - https://drive.google.com/uc?id=<ID>&export=download
 * - https://drive.usercontent.google.com/download?id=<ID>...
 * - https://docs.google.com/(document|presentation|spreadsheets)/d/<ID>/...
 * - Bare Google Drive file IDs
 */
export function parseGoogleDriveLink(rawInput: string): ParsedGoogleDriveLink | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (FILE_ID_RE.test(trimmed)) {
    return {
      fileId: trimmed,
      sourceType: "drive",
      directDownloadUrl: buildGoogleDriveDirectDownloadUrl(trimmed, "drive"),
    };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate) && /(drive|docs)\.google\.com/i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (
    host !== "drive.google.com" &&
    host !== "drive.usercontent.google.com" &&
    host !== "docs.google.com"
  ) {
    return null;
  }

  const docsMatch = url.pathname.match(
    /\/(document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]{10,120})/
  );
  if (docsMatch) {
    const sourceType = docsMatch[1] as GoogleDriveSourceType;
    const fileId = docsMatch[2];
    return {
      fileId,
      sourceType,
      directDownloadUrl: buildGoogleDriveDirectDownloadUrl(fileId, sourceType),
    };
  }

  const fileMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,120})/);
  if (fileMatch) {
    const fileId = fileMatch[1];
    return {
      fileId,
      sourceType: "drive",
      directDownloadUrl: buildGoogleDriveDirectDownloadUrl(fileId, "drive"),
    };
  }

  const queryId = url.searchParams.get("id");
  if (queryId && FILE_ID_RE.test(queryId.trim())) {
    const fileId = queryId.trim();
    return {
      fileId,
      sourceType: "drive",
      directDownloadUrl: buildGoogleDriveDirectDownloadUrl(fileId, "drive"),
    };
  }

  return null;
}

export function buildGoogleDriveDirectDownloadUrl(
  fileId: string,
  sourceType: GoogleDriveSourceType = "drive"
): string {
  const id = encodeURIComponent(fileId);
  if (sourceType === "document") {
    return `https://docs.google.com/document/d/${id}/export?format=pdf`;
  }
  if (sourceType === "presentation") {
    return `https://docs.google.com/presentation/d/${id}/export/pdf`;
  }
  if (sourceType === "spreadsheets") {
    return `https://docs.google.com/spreadsheets/d/${id}/export?format=pdf`;
  }
  return `https://drive.google.com/uc?export=download&id=${id}`;
}

export interface DriveDownloadProgress {
  loadedBytes: number;
  totalBytes: number | null;
  percent: number;
  label: string;
}

function formatMb(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const MAX_PDF_BYTES = 100 * 1024 * 1024; // 100 MB safety ceiling
const ALLOWED_GOOGLE_HOSTS = [
  "drive.google.com",
  "drive.usercontent.google.com",
  "docs.google.com",
  "accounts.google.com",
];

function isAllowedGoogleHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (ALLOWED_GOOGLE_HOSTS.includes(host)) return true;
  return (
    host.endsWith(".googleusercontent.com") ||
    host.endsWith(".drive.google.com")
  );
}

function buildDownloadCandidates(
  fileId: string,
  sourceType: GoogleDriveSourceType
): string[] {
  const id = encodeURIComponent(fileId);
  if (sourceType === "document") {
    return [`https://docs.google.com/document/d/${id}/export?format=pdf`];
  }
  if (sourceType === "presentation") {
    return [`https://docs.google.com/presentation/d/${id}/export/pdf`];
  }
  if (sourceType === "spreadsheets") {
    return [`https://docs.google.com/spreadsheets/d/${id}/export?format=pdf`];
  }
  return [
    `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,
    `https://drive.google.com/uc?export=download&id=${id}&confirm=t`,
  ];
}

function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 8) return false;
  const limit = Math.min(bytes.byteLength - 5, 1024);
  for (let i = 0; i <= limit; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

function extractFilenameFromDisposition(disposition: string | null): string | null {
  if (!disposition) return null;
  const utf8Match = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ""));
    } catch {
      return utf8Match[1].trim();
    }
  }
  const basicMatch = disposition.match(/filename\s*=\s*"?([^";]+)"?/i);
  if (basicMatch?.[1]) {
    return basicMatch[1].trim();
  }
  return null;
}

function extractVirusScanConfirmUrl(html: string, baseUrl: string): string | null {
  const formActionMatch = html.match(/<form[^>]+action="([^"]+)"/i);
  if (formActionMatch?.[1]) {
    const rawAction = formActionMatch[1].replace(/&amp;/g, "&");
    try {
      const target = new URL(rawAction, baseUrl);
      if (isAllowedGoogleHost(target.hostname)) {
        const inputRe = /<input[^>]+type="hidden"[^>]*name="([^"]+)"[^>]*value="([^"]*)"/gi;
        let match: RegExpExecArray | null;
        while ((match = inputRe.exec(html)) !== null) {
          target.searchParams.set(match[1], match[2]);
        }
        if (target.searchParams.has("confirm") || target.searchParams.has("uuid")) {
          return target.toString();
        }
      }
    } catch {
      // ignore malformed action
    }
  }

  const confirmHref = html.match(/href="(\/uc\?export=download[^"]*confirm=[^"]+)"/i);
  if (confirmHref?.[1]) {
    try {
      const url = new URL(confirmHref[1].replace(/&amp;/g, "&"), "https://drive.google.com");
      if (isAllowedGoogleHost(url.hostname)) return url.toString();
    } catch {
      // ignore
    }
  }
  return null;
}

function classifyHtmlFailure(html: string, finalUrl: string): {
  code: GoogleDriveImportErrorCode;
  error: string;
} {
  const lower = html.toLowerCase();
  const urlLower = finalUrl.toLowerCase();

  if (
    urlLower.includes("accounts.google.com") ||
    lower.includes("servicelogin") ||
    lower.includes("you need access") ||
    lower.includes("request access") ||
    lower.includes("sign in to continue") ||
    lower.includes("تسجيل الدخول") ||
    lower.includes("طلب الوصول") ||
    lower.includes("تحتاج إلى إذن")
  ) {
    return {
      code: "PRIVATE_FILE",
      error:
        "هذا الملف خاص وغير مشارك للعامة. افتح الملف في Google Drive واضغط (مشاركة ← وصول عام ← أي شخص لديه الرابط ← عارض) ثم أعد المحاولة.",
    };
  }

  if (
    lower.includes("quota exceeded") ||
    lower.includes("too many users have viewed or downloaded") ||
    lower.includes("download quota")
  ) {
    return {
      code: "QUOTA_EXCEEDED",
      error:
        "تم تجاوز حد التحميل المؤقت من Google Drive لهذا الملف. حاول لاحقاً أو حمّل الملف على جهازك ثم استورده أوفلاين.",
    };
  }

  if (
    lower.includes("file not found") ||
    lower.includes("sorry, the file you have requested does not exist")
  ) {
    return {
      code: "NOT_FOUND",
      error: "تعذر العثور على الملف في Google Drive. تأكد من صحة الرابط وأن الملف لم يُحذف.",
    };
  }

  return {
    code: "NOT_PDF",
    error:
      "الملف المرتبط ليس PDF عاماً جاهزاً للتحميل المباشر. تأكد أنه ملف PDF وأن صلاحية المشاركة (أي شخص لديه الرابط).",
  };
}

async function readResponseBytesWithProgress(
  res: Response,
  maxBytes: number,
  onProgress?: (progress: DriveDownloadProgress) => void
): Promise<Uint8Array> {
  const contentLengthHeader = res.headers.get("Content-Length");
  const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : null;
  const hasKnownTotal = Boolean(totalBytes && Number.isFinite(totalBytes) && totalBytes > 0);
  if (hasKnownTotal && totalBytes! > maxBytes) {
    throw new GoogleDriveImportError(
      "TOO_LARGE",
      "حجم ملف PDF يتجاوز الحد المسموح للاستيراد عبر الرابط (100 ميجابايت). حمّله على جهازك ثم استورده أوفلاين."
    );
  }

  if (!res.body) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new GoogleDriveImportError(
        "TOO_LARGE",
        "حجم ملف PDF يتجاوز الحد المسموح للاستيراد عبر الرابط (100 ميجابايت). حمّله على جهازك ثم استورده أوفلاين."
      );
    }
    return new Uint8Array(ab);
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    loadedBytes += value.byteLength;
    if (loadedBytes > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      throw new GoogleDriveImportError(
        "TOO_LARGE",
        "حجم ملف PDF يتجاوز الحد المسموح للاستيراد عبر الرابط (100 ميجابايت). حمّله على جهازك ثم استورده أوفلاين."
      );
    }
    chunks.push(value);
    const pct = hasKnownTotal
      ? Math.min(96, Math.max(12, Math.round((loadedBytes / totalBytes!) * 92)))
      : Math.min(90, 15 + Math.round(loadedBytes / (512 * 1024)) * 4);
    onProgress?.({
      loadedBytes,
      totalBytes: hasKnownTotal ? totalBytes : null,
      percent: pct,
      label: hasKnownTotal
        ? `جاري تنزيل الملف (${formatMb(loadedBytes)} / ${formatMb(totalBytes!)})...`
        : `جاري تنزيل الملف (${formatMb(loadedBytes)})...`,
    });
  }

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export async function fetchGoogleDrivePdfByLink(
  rawUrlOrId: string,
  onProgress?: (progress: DriveDownloadProgress) => void,
  signal?: AbortSignal
): Promise<{
  buffer: ArrayBuffer;
  fileName: string;
  fileId: string;
  byteSize: number;
}> {
  const parsed = parseGoogleDriveLink(rawUrlOrId);
  if (!parsed) {
    throw new GoogleDriveImportError(
      "INVALID_LINK",
      "الرابط غير صالح. الصق رابط مشاركة Google Drive مثل: https://drive.google.com/file/d/.../view"
    );
  }

  onProgress?.({
    loadedBytes: 0,
    totalBytes: null,
    percent: 8,
    label: "جاري الاتصال بـ Google Drive والتحقق من صلاحية الرابط...",
  });

  const candidates = buildDownloadCandidates(parsed.fileId, parsed.sourceType);
  let lastError: GoogleDriveImportError = new GoogleDriveImportError(
    "UPSTREAM_ERROR",
    "تعذر تحميل الملف من Google Drive. تأكد أن الرابط عام ومتاح للجميع أو استورد الملف مباشرة من الجهاز."
  );

  for (const candidate of candidates) {
    let currentUrl = candidate;

    for (let attempt = 0; attempt < 2; attempt++) {
      let res: Response;
      try {
        res = await fetchWithResilience(
          currentUrl,
          {
            method: "GET",
            signal,
            cache: "no-store",
          },
          {
            timeoutMs: 25000,
            retries: 1,
            retryDelayMs: 400,
            retryStatuses: [408, 429, 500, 502, 503, 504],
          }
        );
      } catch (err) {
        if (signal?.aborted) {
          throw new GoogleDriveImportError("PICKER_CANCELLED", "تم إلغاء التنزيل.");
        }
        lastError = new GoogleDriveImportError(
          "NETWORK_ERROR",
          "تعذر تحميل الملف مباشرة من Google Drive (قد يمنع المتصفح التنزيل المباشر بسبب CORS). افتح الرابط في المتصفح لتحميله أو استورده مباشرة من الجهاز."
        );
        break;
      }

      if (res.url && res.url.toLowerCase().includes("accounts.google.com")) {
        throw new GoogleDriveImportError(
          "PRIVATE_FILE",
          "هذا الملف خاص ويطلب تسجيل الدخول في Google. اجعل صلاحية المشاركة (أي شخص لديه الرابط ← عارض) ثم أعد المحاولة."
        );
      }

      if (res.status === 401 || res.status === 403) {
        lastError = new GoogleDriveImportError(
          "PRIVATE_FILE",
          "هذا الملف خاص وغير مشارك للعامة. اجعل المشاركة في Google Drive (أي شخص لديه الرابط ← عارض)."
        );
        break;
      }

      if (res.status === 404) {
        throw new GoogleDriveImportError(
          "NOT_FOUND",
          "لم يُعثر على الملف في Google Drive. تأكد من أن الرابط صحيح والملف موجود."
        );
      }

      if (!res.ok) {
        lastError = new GoogleDriveImportError(
          "UPSTREAM_ERROR",
          `أعاد Google Drive حالة خطأ (${res.status}). تأكد من أن الملف عام ثم أعد المحاولة.`
        );
        continue;
      }

      const bytes = await readResponseBytesWithProgress(res, MAX_PDF_BYTES, onProgress);

      if (hasPdfMagicHeader(bytes)) {
        const rawName =
          extractFilenameFromDisposition(res.headers.get("Content-Disposition")) ||
          `Google-Drive-${parsed.fileId.slice(0, 8)}.pdf`;
        const fileName = rawName.toLowerCase().endsWith(".pdf")
          ? rawName
          : `${rawName}.pdf`;

        onProgress?.({
          loadedBytes: bytes.byteLength,
          totalBytes: bytes.byteLength,
          percent: 100,
          label: "اكتمل تنزيل ملف PDF بنجاح!",
        });

        const cleanCopy = bytes.slice();
        return {
          buffer: cleanCopy.buffer,
          fileName,
          fileId: parsed.fileId,
          byteSize: cleanCopy.byteLength,
        };
      }

      const previewText = new TextDecoder("utf-8", { fatal: false }).decode(
        bytes.slice(0, Math.min(bytes.byteLength, 24_000))
      );
      if (attempt === 0) {
        const confirmUrl = extractVirusScanConfirmUrl(previewText, res.url || currentUrl);
        if (confirmUrl) {
          currentUrl = confirmUrl;
          continue;
        }
      }

      const classified = classifyHtmlFailure(previewText, res.url || currentUrl);
      lastError = new GoogleDriveImportError(classified.code, classified.error);
      if (
        classified.code === "PRIVATE_FILE" ||
        classified.code === "QUOTA_EXCEEDED" ||
        classified.code === "NOT_FOUND"
      ) {
        throw lastError;
      }
      break;
    }
  }

  throw lastError;
}

// =======================================================
// Optional Free Google Picker API Integration (OAuth GIS)
// =======================================================

export function isGooglePickerConfigured(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID &&
      process.env.NEXT_PUBLIC_GOOGLE_API_KEY
  );
}

function loadExternalScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "true") {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Script load failed")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    script.onerror = () => reject(new Error("Script load failed"));
    document.head.appendChild(script);
  });
}

interface GooglePickerWindow {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (cfg: {
          client_id: string;
          scope: string;
          callback: (resp: { access_token?: string; error?: string }) => void;
          error_callback?: (err: unknown) => void;
        }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
      };
    };
    picker?: {
      Action: { PICKED: string; CANCEL: string };
      ViewId: { DOCS: string };
      DocsView: new (viewId: string) => {
        setMimeTypes: (mimes: string) => unknown;
        setIncludeFolders: (flag: boolean) => unknown;
        setSelectFolderEnabled: (flag: boolean) => unknown;
      };
      PickerBuilder: new () => {
        addView: (view: unknown) => unknown;
        setOAuthToken: (token: string) => unknown;
        setDeveloperKey: (key: string) => unknown;
        setTitle: (title: string) => unknown;
        setCallback: (
          cb: (data: {
            action: string;
            docs?: Array<{ id: string; name?: string; mimeType?: string }>;
          }) => void
        ) => unknown;
        build: () => { setVisible: (visible: boolean) => void };
      };
    };
  };
  gapi?: {
    load: (api: string, cb: () => void) => void;
  };
}

/**
 * Opens Google's free Picker UI when NEXT_PUBLIC_GOOGLE_CLIENT_ID and NEXT_PUBLIC_GOOGLE_API_KEY
 * are configured. Downloads the selected PDF directly with the user's OAuth bearer token.
 */
export async function openGoogleDrivePicker(
  onProgress?: (progress: DriveDownloadProgress) => void
): Promise<{
  buffer: ArrayBuffer;
  fileName: string;
  fileId: string;
  byteSize: number;
}> {
  const { getGoogleClientId, getValidGoogleAccessToken, saveGoogleAccessToken } = await import(
    "@/lib/auth/authService"
  );
  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || getGoogleClientId();
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY?.trim();
  if (!clientId || !apiKey) {
    throw new GoogleDriveImportError(
      "PICKER_NOT_CONFIGURED",
      "منتقي Google المباشر غير مفعّل في هذا النطاق حالياً. يمكنك الاستيراد فوراً ومجاناً عبر لصق رابط مشاركة Google Drive العام في الحقل المجاور."
    );
  }

  onProgress?.({
    loadedBytes: 0,
    totalBytes: null,
    percent: 10,
    label: "جاري تشغيل منتقي Google Drive...",
  });

  await Promise.all([
    loadExternalScript("https://accounts.google.com/gsi/client"),
    loadExternalScript("https://apis.google.com/js/api.js"),
  ]);

  const win = window as unknown as GooglePickerWindow;
  if (!win.gapi || !win.google?.accounts?.oauth2) {
    throw new GoogleDriveImportError(
      "UPSTREAM_ERROR",
      "تعذر تحميل مكتبات Google Drive. تأكد من الاتصال بالإنترنت أو استخدم لصق الرابط المباشر."
    );
  }

  await new Promise<void>((resolve) => {
    win.gapi!.load("picker", () => resolve());
  });

  let accessToken = await getValidGoogleAccessToken();
  if (!accessToken) {
    accessToken = await new Promise<string>((resolve, reject) => {
      const client = (
        win.google!.accounts!.oauth2!.initTokenClient as unknown as (cfg: {
          client_id: string;
          scope: string;
          ux_mode: "popup";
          prompt: string;
          include_granted_scopes: boolean;
          callback: (resp: { access_token?: string; expires_in?: number | string; error?: string; error_description?: string }) => void;
          error_callback?: (err: unknown) => void;
        }) => { requestAccessToken: (opts?: { prompt?: string }) => void }
      )({
        client_id: clientId,
        scope: "https://www.googleapis.com/auth/drive.file",
        ux_mode: "popup",
        prompt: "select_account",
        include_granted_scopes: true,
        callback: (resp) => {
          if (resp.access_token) {
            const expSec = Number(resp.expires_in);
            const expiresAt =
              Number.isFinite(expSec) && expSec > 0
                ? Date.now() + expSec * 1000
                : Date.now() + 3600 * 1000;
            void saveGoogleAccessToken(resp.access_token, expiresAt);
            resolve(resp.access_token);
          } else {
            reject(
              new GoogleDriveImportError(
                "PICKER_CANCELLED",
                resp.error_description || "تم إلغاء تسجيل الدخول إلى Google Drive."
              )
            );
          }
        },
        error_callback: () => {
          reject(
            new GoogleDriveImportError(
              "PICKER_CANCELLED",
              "تم إغلاق نافذة تسجيل الدخول إلى Google Drive."
            )
          );
        },
      });
      client.requestAccessToken({ prompt: "select_account" });
    });
  }

  const picked = await new Promise<{ id: string; name: string }>((resolve, reject) => {
    const pickerApi = win.google?.picker;
    if (!pickerApi) {
      reject(
        new GoogleDriveImportError("UPSTREAM_ERROR", "تعذر فتح نافذة Google Picker.")
      );
      return;
    }
    const view = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
    view.setMimeTypes("application/pdf");
    view.setIncludeFolders(true);
    view.setSelectFolderEnabled(false);

    const builder = new pickerApi.PickerBuilder();
    builder.addView(view);
    builder.setOAuthToken(accessToken);
    builder.setDeveloperKey(apiKey);
    builder.setTitle("اختر ملف PDF من Google Drive");
    builder.setCallback((data) => {
      if (data.action === pickerApi.Action.PICKED && data.docs?.[0]) {
        const doc = data.docs[0];
        resolve({ id: doc.id, name: doc.name || "Google-Drive.pdf" });
      } else if (data.action === pickerApi.Action.CANCEL) {
        reject(
          new GoogleDriveImportError("PICKER_CANCELLED", "تم إلغاء اختيار الملف.")
        );
      }
    });
    builder.build().setVisible(true);
  });

  onProgress?.({
    loadedBytes: 0,
    totalBytes: null,
    percent: 45,
    label: `جاري تنزيل "${picked.name}" من Google Drive...`,
  });

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(picked.id)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new GoogleDriveImportError(
      res.status === 403 ? "PRIVATE_FILE" : "UPSTREAM_ERROR",
      res.status === 403
        ? "تعذر الوصول إلى هذا الملف في Google Drive."
        : "تعذر تنزيل الملف المحدد من Google Drive."
    );
  }

  const buffer = await res.arrayBuffer();
  onProgress?.({
    loadedBytes: buffer.byteLength,
    totalBytes: buffer.byteLength,
    percent: 100,
    label: "اكتمل تنزيل ملف PDF بنجاح!",
  });

  return {
    buffer,
    fileName: picked.name.toLowerCase().endsWith(".pdf")
      ? picked.name
      : `${picked.name}.pdf`,
    fileId: picked.id,
    byteSize: buffer.byteLength,
  };
}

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

  const proxyUrl = `/api/pdf-proxy?fileId=${encodeURIComponent(
    parsed.fileId
  )}&type=${encodeURIComponent(parsed.sourceType)}`;

  let res: Response;
  try {
    res = await fetch(proxyUrl, {
      method: "GET",
      signal,
      cache: "no-store",
    });
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") {
      throw new GoogleDriveImportError("PICKER_CANCELLED", "تم إلغاء التنزيل.");
    }
    throw new GoogleDriveImportError(
      "NETWORK_ERROR",
      "تعذر الاتصال بخادم التطبيق لتنزيل الملف. تأكد من اتصالك بالإنترنت أو استورد الملف مباشرة من الجهاز."
    );
  }

  if (!res.ok) {
    let code: GoogleDriveImportErrorCode = "UPSTREAM_ERROR";
    let message =
      "تعذر تحميل الملف من Google Drive. تأكد أن الرابط عام ومتاح للجميع.";
    try {
      const json = (await res.json()) as { code?: string; error?: string };
      if (json.error) message = json.error;
      if (
        json.code === "PRIVATE_FILE" ||
        json.code === "NOT_FOUND" ||
        json.code === "QUOTA_EXCEEDED" ||
        json.code === "NOT_PDF" ||
        json.code === "TOO_LARGE" ||
        json.code === "TIMEOUT" ||
        json.code === "INVALID_LINK"
      ) {
        code = json.code;
      }
    } catch {
      if (res.status === 403) {
        code = "PRIVATE_FILE";
        message =
          "هذا الملف خاص وغير مشارك للعامة. اجعل المشاركة في Google Drive (أي شخص لديه الرابط ← عارض).";
      } else if (res.status === 404) {
        code = "NOT_FOUND";
        message = "لم يُعثر على الملف في Google Drive.";
      }
    }
    throw new GoogleDriveImportError(code, message);
  }

  const rawFileNameHeader = res.headers.get("X-Pdf-Filename");
  let fileName = `Google-Drive-${parsed.fileId.slice(0, 8)}.pdf`;
  if (rawFileNameHeader) {
    try {
      fileName = decodeURIComponent(rawFileNameHeader);
    } catch {
      fileName = rawFileNameHeader;
    }
  }

  const contentLengthHeader = res.headers.get("Content-Length");
  const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : null;
  const hasKnownTotal = Boolean(totalBytes && Number.isFinite(totalBytes) && totalBytes > 0);

  let buffer: ArrayBuffer;
  if (res.body) {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loadedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      chunks.push(value);
      loadedBytes += value.byteLength;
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
    buffer = merged.buffer;
  } else {
    buffer = await res.arrayBuffer();
  }

  onProgress?.({
    loadedBytes: buffer.byteLength,
    totalBytes: buffer.byteLength,
    percent: 100,
    label: "اكتمل تنزيل ملف PDF بنجاح!",
  });

  return {
    buffer,
    fileName,
    fileId: parsed.fileId,
    byteSize: buffer.byteLength,
  };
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
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;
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

  const accessToken = await new Promise<string>((resolve, reject) => {
    const client = win.google!.accounts!.oauth2!.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/drive.readonly",
      callback: (resp) => {
        if (resp.access_token) {
          resolve(resp.access_token);
        } else {
          reject(
            new GoogleDriveImportError(
              "PICKER_CANCELLED",
              "تم إلغاء تسجيل الدخول إلى Google Drive."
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
    client.requestAccessToken();
  });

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

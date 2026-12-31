import { NextResponse } from "next/server";

const MAX_PDF_BYTES = 100 * 1024 * 1024; // 100 MB safety ceiling
const FETCH_TIMEOUT_MS = 45_000;
const FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

type GoogleSourceType = "drive" | "document" | "presentation" | "spreadsheets";

interface ParsedGoogleSource {
  fileId: string;
  sourceType: GoogleSourceType;
}

const ALLOWED_REDIRECT_HOSTS = [
  "drive.google.com",
  "drive.usercontent.google.com",
  "docs.google.com",
  "accounts.google.com",
];

function isAllowedGoogleHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (ALLOWED_REDIRECT_HOSTS.includes(host)) return true;
  return (
    host.endsWith(".googleusercontent.com") ||
    host.endsWith(".drive.google.com")
  );
}

function parseGoogleDriveSource(rawUrl: string | null, rawFileId: string | null, rawType: string | null): ParsedGoogleSource | null {
  if (rawFileId) {
    const cleanId = rawFileId.trim();
    if (!FILE_ID_RE.test(cleanId)) return null;
    const t = rawType?.trim();
    const sourceType: GoogleSourceType =
      t === "document" || t === "presentation" || t === "spreadsheets"
        ? t
        : "drive";
    return { fileId: cleanId, sourceType };
  }

  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (FILE_ID_RE.test(trimmed)) {
    return { fileId: trimmed, sourceType: "drive" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.toLowerCase();
  if (
    host !== "drive.google.com" &&
    host !== "drive.usercontent.google.com" &&
    host !== "docs.google.com"
  ) {
    return null;
  }

  const docsMatch = parsed.pathname.match(
    /\/(document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]{10,120})/
  );
  if (docsMatch) {
    return {
      fileId: docsMatch[2],
      sourceType: docsMatch[1] as GoogleSourceType,
    };
  }

  const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,120})/);
  if (fileMatch) {
    return { fileId: fileMatch[1], sourceType: "drive" };
  }

  const queryId = parsed.searchParams.get("id");
  if (queryId && FILE_ID_RE.test(queryId.trim())) {
    return { fileId: queryId.trim(), sourceType: "drive" };
  }

  return null;
}

function buildDownloadCandidates(src: ParsedGoogleSource): string[] {
  const id = encodeURIComponent(src.fileId);
  if (src.sourceType === "document") {
    return [`https://docs.google.com/document/d/${id}/export?format=pdf`];
  }
  if (src.sourceType === "presentation") {
    return [`https://docs.google.com/presentation/d/${id}/export/pdf`];
  }
  if (src.sourceType === "spreadsheets") {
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
  // Modern Google Drive large-file confirmation form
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

  // Fallback legacy confirm= link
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
  status: number;
  code: "PRIVATE_FILE" | "QUOTA_EXCEEDED" | "NOT_FOUND" | "NOT_PDF";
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
      status: 403,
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
      status: 429,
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
      status: 404,
      code: "NOT_FOUND",
      error: "تعذر العثور على الملف في Google Drive. تأكد من صحة الرابط وأن الملف لم يُحذف.",
    };
  }

  return {
    status: 415,
    code: "NOT_PDF",
    error:
      "الملف المرتبط ليس PDF عاماً جاهزاً للتحميل المباشر. تأكد أنه ملف PDF وأن صلاحية المشاركة (أي شخص لديه الرابط).",
  };
}

async function fetchWithSafeRedirects(
  startUrl: string,
  signal: AbortSignal,
  maxRedirects = 6
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = new URL(currentUrl);
    if (!isAllowedGoogleHost(parsed.hostname)) {
      throw new Error("DISALLOWED_HOST");
    }

    const res = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; ZorviaNotesPdfImporter/1.0; +https://zorvia-notes.app)",
        Accept: "application/pdf,application/octet-stream,text/html;q=0.8,*/*;q=0.5",
      },
      cache: "no-store",
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        return { response: res, finalUrl: currentUrl };
      }
      const nextUrl = new URL(location, currentUrl);
      if (nextUrl.hostname.toLowerCase() === "accounts.google.com") {
        // Return a synthetic marker so caller reports PRIVATE_FILE clearly
        return { response: res, finalUrl: nextUrl.toString() };
      }
      if (!isAllowedGoogleHost(nextUrl.hostname)) {
        throw new Error("DISALLOWED_HOST");
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  throw new Error("TOO_MANY_REDIRECTS");
}

async function readBodyWithLimit(res: Response, maxBytes: number): Promise<Uint8Array | null> {
  const lenHeader = res.headers.get("content-length");
  if (lenHeader) {
    const declared = parseInt(lenHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return null;
    }
  }

  if (!res.body) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) return null;
    return new Uint8Array(ab);
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      return null;
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const parsed = parseGoogleDriveSource(
    searchParams.get("url"),
    searchParams.get("fileId"),
    searchParams.get("type")
  );

  if (!parsed) {
    return NextResponse.json(
      {
        code: "INVALID_LINK",
        error:
          "الرابط غير صالح. يرجى لصق رابط مشاركة Google Drive صحيح مثل: https://drive.google.com/file/d/.../view",
      },
      { status: 400 }
    );
  }

  const candidates = buildDownloadCandidates(parsed);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);

  try {
    let lastFailure: { status: number; code: string; error: string } = {
      status: 502,
      code: "UPSTREAM_ERROR",
      error: "تعذر تحميل الملف من Google Drive. تأكد من اتصالك بالإنترنت وصلاحية الرابط.",
    };

    for (const candidate of candidates) {
      let currentUrl = candidate;

      // Allow one extra pass if Google Drive serves a virus-scan confirmation page
      for (let attempt = 0; attempt < 2; attempt++) {
        const { response, finalUrl } = await fetchWithSafeRedirects(currentUrl, ctrl.signal);

        if (finalUrl.toLowerCase().includes("accounts.google.com")) {
          return NextResponse.json(
            {
              code: "PRIVATE_FILE",
              error:
                "هذا الملف خاص ويطلب تسجيل الدخول في Google. اجعل صلاحية المشاركة (أي شخص لديه الرابط ← عارض) ثم أعد المحاولة.",
            },
            { status: 403 }
          );
        }

        if (response.status === 401 || response.status === 403) {
          lastFailure = {
            status: 403,
            code: "PRIVATE_FILE",
            error:
              "هذا الملف خاص وغير مشارك للعامة. افتح Google Drive واضبط المشاركة على (أي شخص لديه الرابط ← عارض).",
          };
          break;
        }

        if (response.status === 404) {
          return NextResponse.json(
            {
              code: "NOT_FOUND",
              error: "لم يُعثر على الملف في Google Drive. تأكد من أن الرابط صحيح والملف موجود.",
            },
            { status: 404 }
          );
        }

        if (!response.ok) {
          lastFailure = {
            status: 502,
            code: "UPSTREAM_ERROR",
            error: `أعاد Google Drive حالة خطأ (${response.status}). تأكد من أن الملف عام ثم أعد المحاولة.`,
          };
          continue;
        }

        const bytes = await readBodyWithLimit(response, MAX_PDF_BYTES);
        if (!bytes) {
          return NextResponse.json(
            {
              code: "TOO_LARGE",
              error:
                "حجم ملف PDF يتجاوز الحد المسموح للاستيراد عبر الرابط (100 ميجابايت). حمّله على جهازك ثم استورده أوفلاين.",
            },
            { status: 413 }
          );
        }

        if (hasPdfMagicHeader(bytes)) {
          const rawName =
            extractFilenameFromDisposition(response.headers.get("content-disposition")) ||
            `Google-Drive-${parsed.fileId.slice(0, 8)}.pdf`;
          const finalName = rawName.toLowerCase().endsWith(".pdf")
            ? rawName
            : `${rawName}.pdf`;

          // Slice into a clean ArrayBuffer-backed view for NextResponse
          const body = bytes.slice();
          return new NextResponse(body, {
            status: 200,
            headers: {
              "Content-Type": "application/pdf",
              "Content-Length": String(body.byteLength),
              "X-Pdf-Filename": encodeURIComponent(finalName),
              "X-Drive-File-Id": parsed.fileId,
              "Cache-Control": "no-store",
            },
          });
        }

        // Not a PDF — inspect HTML to handle virus-scan warning or classify private/quota error
        const previewText = new TextDecoder("utf-8", { fatal: false }).decode(
          bytes.slice(0, Math.min(bytes.byteLength, 24_000))
        );
        if (attempt === 0) {
          const confirmUrl = extractVirusScanConfirmUrl(previewText, finalUrl);
          if (confirmUrl) {
            currentUrl = confirmUrl;
            continue;
          }
        }

        lastFailure = classifyHtmlFailure(previewText, finalUrl);
        if (lastFailure.code === "PRIVATE_FILE" || lastFailure.code === "QUOTA_EXCEEDED" || lastFailure.code === "NOT_FOUND") {
          return NextResponse.json(
            { code: lastFailure.code, error: lastFailure.error },
            { status: lastFailure.status }
          );
        }
        break;
      }
    }

    return NextResponse.json(
      { code: lastFailure.code, error: lastFailure.error },
      { status: lastFailure.status }
    );
  } catch (err) {
    const isAbort =
      (err as { name?: string })?.name === "AbortError" ||
      (err as Error)?.message === "AbortError";
    if (isAbort) {
      return NextResponse.json(
        {
          code: "TIMEOUT",
          error: "انتهت مهلة تحميل الملف من Google Drive. تحقق من سرعة الإنترنت أو حمّل الملف محلياً.",
        },
        { status: 504 }
      );
    }
    return NextResponse.json(
      {
        code: "UPSTREAM_ERROR",
        error: "تعذر الاتصال بخدمة Google Drive حالياً. يرجى المحاولة مرة أخرى أو استيراد الملف من الجهاز.",
      },
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}

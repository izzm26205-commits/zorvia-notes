import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_LANG_RE = /^[a-z]{2}(-[a-zA-Z]{2})?$/;

function normalizeLang(raw: string | null): string {
  const cleaned = (raw || "ar").trim();
  if (!ALLOWED_LANG_RE.test(cleaned)) return "ar";
  // Google Translate TTS accepts base codes like "ar", "en", "fr", "de" reliably
  const lower = cleaned.toLowerCase();
  if (lower.startsWith("ar")) return "ar";
  return lower.slice(0, 2);
}

async function fetchGoogleTtsAudio(text: string, lang: string): Promise<ArrayBuffer | null> {
  const clients = ["tw-ob", "gtx"];
  for (const client of clients) {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=${client}&tl=${encodeURIComponent(
      lang
    )}&ttsspeed=0.95&q=${encodeURIComponent(text)}`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, {
        method: "GET",
        signal: ctrl.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
          Accept: "audio/mpeg, audio/*;q=0.9, */*;q=0.8",
          "Accept-Language": lang === "ar" ? "ar-EG,ar;q=0.9,en;q=0.5" : "en-US,en;q=0.9",
        },
        cache: "no-store",
      });
      clearTimeout(timer);

      if (!res.ok) continue;
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (!contentType.includes("audio") && !contentType.includes("octet-stream")) continue;

      const buf = await res.arrayBuffer();
      if (buf.byteLength > 256) {
        return buf;
      }
    } catch {
      clearTimeout(timer);
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  const text = (req.nextUrl.searchParams.get("text") || "").replace(/\s+/g, " ").trim().slice(0, 200);
  const lang = normalizeLang(req.nextUrl.searchParams.get("lang"));

  if (!text) {
    return NextResponse.json({ error: "Missing text parameter" }, { status: 400 });
  }

  const audioBuffer = await fetchGoogleTtsAudio(text, lang);
  if (!audioBuffer) {
    return NextResponse.json({ error: "TTS service temporarily unavailable" }, { status: 502 });
  }

  return new NextResponse(audioBuffer, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(audioBuffer.byteLength),
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

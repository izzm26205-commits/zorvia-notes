import { NextResponse } from "next/server";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const tlRaw = (searchParams.get("tl") || "ar").toLowerCase().replace(/[^a-z-]/g, "");
    const tl = tlRaw.slice(0, 5) || "ar";
    const q = (searchParams.get("q") || "").trim().slice(0, 200);

    if (!q) {
      return NextResponse.json({ error: "Missing text" }, { status: 400 });
    }

    const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(q)}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6500);

    const upstream = await fetch(ttsUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        Referer: "https://translate.google.com/",
      },
      signal: ctrl.signal,
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      return NextResponse.json({ error: "TTS upstream error" }, { status: 502 });
    }

    const audioBuffer = await upstream.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "audio/mpeg",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "TTS unavailable" }, { status: 502 });
  }
}

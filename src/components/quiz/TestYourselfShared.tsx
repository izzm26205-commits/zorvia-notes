"use client";

import React, { useMemo, useState } from "react";
import { Image as ImageIcon, Maximize2 } from "lucide-react";
import type { GeneratedQuizQuestion } from "@/lib/ai/testYourselfGenerator";
import {
  generateSmartSvgDiagram,
  type QuestionVisualAsset,
} from "@/lib/ai/testYourselfVisuals";

export function formatCountdownClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

function svgToDataUri(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

export function QuestionVisualCard({
  visual,
  question,
  isAr,
  onZoom,
}: {
  visual: QuestionVisualAsset;
  question: GeneratedQuizQuestion;
  isAr: boolean;
  onZoom: (src: string, caption: string, credit: string) => void;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgFailed = Boolean(visual.imageUrl && failedUrl === visual.imageUrl);

  const fallbackSvgUri = useMemo(() => {
    const svg =
      visual.svgMarkup ??
      generateSmartSvgDiagram(
        {
          kind:
            visual.kind === "photo" || visual.kind === "map"
              ? "diagram"
              : visual.kind,
          title: visual.caption || question.conceptTag,
          labels: [question.conceptTag],
        },
        isAr
      );
    return svgToDataUri(svg);
  }, [visual.svgMarkup, visual.kind, visual.caption, question.conceptTag, isAr]);

  const activeSrc =
    visual.imageUrl && !imgFailed ? visual.imageUrl : fallbackSvgUri;

  return (
    <figure
      data-testid="exam-question-visual"
      className="rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-input)]/80 overflow-hidden flex flex-col"
    >
      <div className="relative bg-slate-950/90 aspect-[16/10] flex items-center justify-center overflow-hidden group">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={activeSrc}
          alt={visual.alt || visual.caption}
          onError={() => {
            if (visual.imageUrl) {
              setFailedUrl(visual.imageUrl);
            }
          }}
          className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
        />
        <button
          type="button"
          onClick={() => onZoom(activeSrc, visual.caption, visual.credit)}
          aria-label={isAr ? "تكبير الشكل التوضيحي" : "Zoom figure"}
          className="absolute bottom-2.5 end-2.5 h-8 px-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-white text-[11px] font-bold flex items-center gap-1.5 hover:bg-violet-600/90 transition cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>{isAr ? "تكبير" : "Zoom"}</span>
        </button>
      </div>
      <figcaption className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] flex items-start justify-between gap-2 text-[11px]">
        <div className="min-w-0">
          <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate">{visual.caption}</span>
          </div>
          <div className="text-[10px] text-[var(--text-muted)] mt-0.5 truncate">
            {imgFailed
              ? isAr
                ? "مخطط علمي مولّد ذكياً · Zorvia"
                : "Smart Educational Diagram · Zorvia"
              : visual.credit}
          </div>
        </div>
      </figcaption>
    </figure>
  );
}

"use client";

import React, { useEffect, useRef } from "react";
import { renderStrokesToCanvas } from "@/lib/brushes/strokeRenderer";
import type { StrokeRecord } from "@/lib/db/zorviaDb";

interface PageStrokeThumbnailProps {
  strokes: StrokeRecord[];
  logicalWidth: number;
  logicalHeight: number;
  isDarkPaper: boolean;
}

export function PageStrokeThumbnail({
  strokes,
  logicalWidth,
  logicalHeight,
  isDarkPaper,
}: PageStrokeThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const thumbW = 160;
    const thumbH = Math.round((logicalHeight / logicalWidth) * thumbW);
    canvas.width = thumbW;
    canvas.height = thumbH;
    const scale = thumbW / logicalWidth;

    renderStrokesToCanvas(
      ctx,
      strokes,
      logicalWidth,
      logicalHeight,
      scale,
      isDarkPaper
    );
  }, [strokes, logicalWidth, logicalHeight, isDarkPaper]);

  if (strokes.length === 0) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
    />
  );
}

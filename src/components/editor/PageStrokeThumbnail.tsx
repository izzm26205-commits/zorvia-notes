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

export const PageStrokeThumbnail = React.memo(function PageStrokeThumbnail({
  strokes,
  logicalWidth,
  logicalHeight,
  isDarkPaper,
}: PageStrokeThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (strokes.length === 0) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const thumbW = 140;
    const thumbH = Math.max(1, Math.round((logicalHeight / Math.max(1, logicalWidth)) * thumbW));
    canvas.width = thumbW;
    canvas.height = thumbH;
    const scale = thumbW / Math.max(1, logicalWidth);

    renderStrokesToCanvas(
      ctx,
      strokes,
      logicalWidth,
      logicalHeight,
      scale,
      isDarkPaper
    );

    return () => {
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [strokes, logicalWidth, logicalHeight, isDarkPaper]);

  if (strokes.length === 0) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
    />
  );
});

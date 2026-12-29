"use client";
import React from "react";
import type { BrushIconKind } from "@/lib/brushes/penCatalog";

interface RealisticPenIconProps {
  kind: BrushIconKind;
  color: string;
  size?: number;
  orientation?: "angled" | "upright";
  className?: string;
}

export function RealisticPenIcon({
  kind,
  color,
  size = 34,
  orientation = "upright",
  className = "",
}: RealisticPenIconProps) {
  const rot = orientation === "angled" ? "rotate(-35 16 16)" : "";
  const c = color || "#7C3AED";
  const uid = kind + "_" + c.replace(/[^a-zA-Z0-9]/g, "");
  const isPencil = kind === "pencil";
  const isMarker = kind === "marker" || kind === "highlighter";
  const isFountain = kind === "fountain" || kind === "calligraphy" || kind === "brush";
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className}>
      <defs>
        <linearGradient id={"body_" + uid} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="35%" stopColor="#475569" />
          <stop offset="70%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id={"ink_" + uid} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c} />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="100%" stopColor={c} />
        </linearGradient>
      </defs>
      <g transform={rot}>
        <path d="M13 4.5 C15.5 2.5, 20.5 6.5, 23 4.2" stroke={c} strokeWidth="2.1" strokeLinecap="round" fill="none" />
        {isPencil ? (
          <>
            <polygon points="18,7 13,15 23,15" fill="#f3d2b3" />
            <polygon points="18,7 16,10.5 20,10.5" fill={c} />
            <rect x="13" y="15" width="10" height="17" fill="#f59e0b" />
            <rect x="15.5" y="15" width="5" height="17" fill="#fbbf24" />
            <rect x="13" y="32" width="10" height="3" fill="#94a3b8" />
          </>
        ) : isMarker ? (
          <>
            <polygon points="15.5,7.5 20.5,6.5 21.5,12 14.5,12" fill={c} />
            <path d="M13 12 L23 12 L24.5 16 L11.5 16 Z" fill="#e2e8f0" />
            <rect x="11.5" y="16" width="13" height="18" rx="2" fill={"url(#ink_" + uid + ")"} />
            <rect x="11.5" y="21" width="13" height="3" fill="#ffffff" fillOpacity="0.28" />
          </>
        ) : isFountain ? (
          <>
            <path d="M18 6.5 L14 14 L22 14 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.6" />
            <line x1="18" y1="6.5" x2="18" y2="12" stroke="#475569" strokeWidth="0.8" />
            <circle cx="18" cy="11.5" r="0.9" fill={c} />
            <rect x="13.5" y="14" width="9" height="2" rx="0.8" fill={c} />
            <rect x="13" y="16" width="10" height="18" rx="3" fill={"url(#body_" + uid + ")"} />
            <rect x="13" y="20" width="10" height="2.4" fill={c} />
          </>
        ) : (
          <>
            <polygon points="18,6.5 14.2,14.5 21.8,14.5" fill="#cbd5e1" />
            <circle cx="18" cy="6.5" r="1.1" fill={c} />
            <rect x="13.2" y="14.5" width="9.6" height="2.5" rx="1" fill={c} />
            <rect x="13" y="17" width="10" height="17" rx="3" fill={"url(#body_" + uid + ")"} />
            <rect x="13" y="21.5" width="10" height="2.2" fill={c} />
          </>
        )}
      </g>
    </svg>
  );
}

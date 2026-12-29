"use client";
import React from "react";
import type { BrushIconKind } from "@/lib/brushes/penCatalog";

interface RealisticPenIconProps {
  kind: BrushIconKind;
  penId?: string;
  color: string;
  size?: number;
  orientation?: "angled" | "upright";
  className?: string;
}

export function RealisticPenIcon({
  kind,
  penId = "",
  color,
  size = 36,
  orientation = "upright",
  className = "",
}: RealisticPenIconProps) {
  const rot = orientation === "angled" ? "rotate(-32 18 18)" : "";
  const c = color || "#7C3AED";
  const uid = (penId || kind) + "_" + c.replace(/[^a-zA-Z0-9]/g, "");
  const idLow = (penId + "_" + kind).toLowerCase();
  const isReed = idLow.includes("reed") || idLow.includes("bamboo") || idLow.includes("thuluth") || idLow.includes("diwani");
  const isGlass = idLow.includes("glass");
  const isQuill = idLow.includes("quill");
  const isMech = idLow.includes("mech");
  const isStump = idLow.includes("stump") || idLow.includes("blend");
  const isPencil = kind === "pencil" && !isMech && !isStump;
  const isHighlighter = kind === "highlighter";
  const isMarker = kind === "marker";
  const isFountain = (kind === "fountain" || kind === "calligraphy" || kind === "kufic") && !isReed && !isGlass && !isQuill;
  const isFan = idLow.includes("fan");
  const isFlatBrush = idLow.includes("acrylic") || idLow.includes("angled");
  const isBrush = kind === "brush" || kind === "airbrush" || isFan || isFlatBrush;

  return (
    <svg width={size} height={size} viewBox="0 0 38 38" fill="none" className={className}>
      <defs>
        <linearGradient id={"barrel_" + uid} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity="0.72" />
          <stop offset="35%" stopColor={c} />
          <stop offset="68%" stopColor="#ffffff" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#090d16" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id={"metal_" + uid} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="45%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
        <linearGradient id={"bamboo_" + uid} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#92400e" />
          <stop offset="40%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
      </defs>
      <g transform={rot}>
        <path d="M13 4.2 C16 2.2, 22 6.2, 25 3.8" stroke={c} strokeWidth="2.2" strokeLinecap="round" fill="none" />
        {isReed ? (
          <>
            <polygon points="15,7 22,5.5 22.5,14 14.5,14" fill="#fde68a" stroke="#b45309" strokeWidth="0.6" />
            <line x1="18.5" y1="6.2" x2="18.5" y2="12.5" stroke={c} strokeWidth="1.2" />
            <rect x="14" y="14" width="9" height="21" rx="1.5" fill={"url(#bamboo_" + uid + ")"} />
            <rect x="14" y="23" width="9" height="2.2" fill={c} />
          </>
        ) : isGlass ? (
          <>
            <path d="M19 6 L15.5 14 L22.5 14 Z" fill={c} fillOpacity="0.85" stroke="#bae6fd" strokeWidth="0.8" />
            <rect x="15" y="14" width="8" height="21" rx="3.5" fill="#e0f2fe" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="0.9" />
            <rect x="16.5" y="16" width="5" height="15" rx="2" fill={c} fillOpacity="0.75" />
          </>
        ) : isQuill ? (
          <>
            <path d="M19 6 L16.2 13 L21.8 13 Z" fill={"url(#metal_" + uid + ")"} />
            <path d="M19 13 C12 17, 11 28, 19 35 C27 28, 26 17, 19 13 Z" fill={c} fillOpacity="0.88" />
            <line x1="19" y1="12" x2="19" y2="35" stroke="#fef3c7" strokeWidth="1.1" />
          </>
        ) : isMech ? (
          <>
            <line x1="19" y1="5.5" x2="19" y2="9" stroke={c} strokeWidth="1.3" />
            <polygon points="19,8.5 15.5,15 22.5,15" fill={"url(#metal_" + uid + ")"} />
            <rect x="15" y="15" width="8" height="20" rx="1.5" fill={"url(#metal_" + uid + ")"} />
            <rect x="15" y="20" width="8" height="3.5" fill={c} />
          </>
        ) : isStump ? (
          <>
            <polygon points="19,6 14.5,15 23.5,15" fill="#e2e8f0" />
            <polygon points="19,6 17.2,9.5 20.8,9.5" fill={c} />
            <rect x="14.5" y="15" width="9" height="20" rx="2" fill="#cbd5e1" />
            <rect x="14.5" y="22" width="9" height="2.2" fill={c} />
          </>
        ) : isPencil ? (
          <>
            <polygon points="19,6.5 14,15 24,15" fill="#fed7aa" />
            <polygon points="19,6.5 17,10 21,10" fill={c} />
            <rect x="14" y="15" width="10" height="17" fill={"url(#barrel_" + uid + ")"} />
            <rect x="14" y="32" width="10" height="3.5" rx="1" fill="#f472b6" />
          </>
        ) : isHighlighter ? (
          <>
            <polygon points="15.5,7 22.5,5.5 23,12.5 15,12.5" fill={c} />
            <rect x="13" y="12.5" width="12" height="22.5" rx="2.5" fill={"url(#barrel_" + uid + ")"} />
            <rect x="13" y="18" width="12" height="3" fill="#ffffff" fillOpacity="0.35" />
          </>
        ) : isMarker ? (
          <>
            <path d="M16 12 L16 8.5 C16 6.8, 22 6.8, 22 8.5 L22 12 Z" fill={c} />
            <rect x="12.5" y="12" width="13" height="23" rx="2.5" fill={"url(#barrel_" + uid + ")"} />
            <rect x="12.5" y="17" width="13" height="4" fill="#f8fafc" fillOpacity="0.88" />
          </>
        ) : isFountain ? (
          <>
            <path d="M19 6 L14.5 14.5 L23.5 14.5 Z" fill={"url(#metal_" + uid + ")"} stroke="#475569" strokeWidth="0.6" />
            <line x1="19" y1="6" x2="19" y2="12" stroke="#334155" strokeWidth="0.9" />
            <circle cx="19" cy="11.5" r="1.1" fill={c} />
            <rect x="14" y="14.5" width="10" height="20.5" rx="3" fill={"url(#barrel_" + uid + ")"} />
            <rect x="14" y="18.5" width="10" height="2.4" fill={"url(#metal_" + uid + ")"} />
          </>
        ) : isFan ? (
          <>
            <path d="M19 14 L11 7.5 C15 5.5, 23 5.5, 27 7.5 Z" fill={c} />
            <rect x="16" y="14" width="6" height="4" fill={"url(#metal_" + uid + ")"} />
            <rect x="16.5" y="18" width="5" height="17" rx="2" fill={"url(#barrel_" + uid + ")"} />
          </>
        ) : isFlatBrush ? (
          <>
            <polygon points="14.5,6.5 23.5,5.5 23.5,14 14.5,14" fill={c} />
            <rect x="14.5" y="14" width="9" height="4.5" fill={"url(#metal_" + uid + ")"} />
            <rect x="15.5" y="18.5" width="7" height="16.5" rx="2" fill={"url(#barrel_" + uid + ")"} />
          </>
        ) : isBrush ? (
          <>
            <path d="M19 5.5 C15.5 9.5, 14.5 12.5, 15.5 15 L22.5 15 C23.5 12.5, 22.5 9.5, 19 5.5 Z" fill={c} />
            <rect x="15.5" y="15" width="7" height="4" fill={"url(#metal_" + uid + ")"} />
            <rect x="16" y="19" width="6" height="16" rx="2.5" fill={"url(#barrel_" + uid + ")"} />
          </>
        ) : (
          <>
            <polygon points="19,6 15,14.5 23,14.5" fill={"url(#metal_" + uid + ")"} />
            <circle cx="19" cy="6" r="1.2" fill={c} />
            <rect x="14.5" y="14.5" width="9" height="20.5" rx="3" fill={"url(#barrel_" + uid + ")"} />
            <rect x="14.5" y="19" width="9" height="2.4" fill={"url(#metal_" + uid + ")"} />
            <rect x="23.5" y="17" width="1.6" height="9" rx="0.8" fill={"url(#metal_" + uid + ")"} />
          </>
        )}
      </g>
    </svg>
  );
}

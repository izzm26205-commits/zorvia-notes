"use client";

import React from "react";
import type { BrushIconKind } from "@/lib/brushes/penCatalog";

interface RealisticPenIconProps {
  kind: BrushIconKind;
  color: string;
  size?: number;
  orientation?: "angled" | "vertical";
  className?: string;
}

/**
 * Custom detailed SVG realistic pen illustrations.
 * Dynamically tints the nib tip, ink reservoir band, and active accent with `color`.
 */
export function RealisticPenIcon({
  kind,
  color,
  size = 28,
  orientation = "angled",
  className = "",
}: RealisticPenIconProps) {
  const rot = orientation === "angled" ? "rotate(-42 16 16)" : "";
  const safeColor = color || "#7C3AED";

  const renderGlyph = () => {
    switch (kind) {
      case "fountain":
        return (
          <g transform={rot}>
            {/* Barrel */}
            <rect x="12.5" y="12" width="7" height="17" rx="3" fill="#1E293B" />
            <rect x="13.5" y="13" width="2" height="14" rx="1" fill="white" fillOpacity="0.22" />
            {/* Gold accent band */}
            <rect x="12.2" y="12.2" width="7.6" height="2.4" rx="0.8" fill={safeColor} />
            <rect x="12.2" y="14.7" width="7.6" height="1.1" fill="#FBBF24" />
            {/* Split luxury nib */}
            <path
              d="M16 2.5 L20 11.8 L12 11.8 Z"
              fill="url(#znFountainGrad)"
              stroke="#475569"
              strokeWidth="0.6"
            />
            <line x1="16" y1="2.8" x2="16" y2="8.8" stroke="#0F172A" strokeWidth="0.7" />
            <circle cx="16" cy="9.1" r="1" fill={safeColor} />
            <circle cx="16" cy="3.4" r="1.1" fill={safeColor} />
          </g>
        );

      case "calligraphy":
      case "kufic":
        return (
          <g transform={rot}>
            {/* Bamboo / Reed shaft */}
            <rect x="12.5" y="11" width="7" height="18" rx="2.5" fill="#92400E" />
            <rect x="13.6" y="12" width="1.8" height="15" rx="0.9" fill="#FDE68A" fillOpacity="0.35" />
            {/* Color grip wrap */}
            <rect x="12.2" y="11.5" width="7.6" height="3.2" rx="1" fill={safeColor} />
            {/* Angled broad chisel/qalam reed tip */}
            <path
              d={
                kind === "kufic"
                  ? "M11.8 4.8 L20.2 4.8 L19.2 11.6 L12.8 11.6 Z"
                  : "M12.2 6.8 L20.2 2.4 L19.5 11.6 L12.6 11.6 Z"
              }
              fill="#F59E0B"
              stroke="#78350F"
              strokeWidth="0.6"
            />
            <path
              d={
                kind === "kufic"
                  ? "M11.8 4.8 L20.2 4.8 L19.9 6.6 L12.1 6.6 Z"
                  : "M12.2 6.8 L20.2 2.4 L20 4.5 L12.3 8.4 Z"
              }
              fill={safeColor}
            />
          </g>
        );

      case "brush":
      case "watercolor":
        return (
          <g transform={rot}>
            {/* Handle */}
            <path d="M13 13 L19 13 L17.6 29 L14.4 29 Z" fill={kind === "watercolor" ? "#334155" : "#292524"} />
            <rect x="13.8" y="14" width="1.4" height="13" rx="0.7" fill="white" fillOpacity="0.2" />
            {/* Metallic ferrule */}
            <rect x="12.4" y="10.2" width="7.2" height="3.8" rx="0.8" fill="#CBD5E1" />
            <rect x="12.4" y="12.2" width="7.2" height="1.1" fill="#64748B" />
            {/* Bristle tuft */}
            <path
              d="M16 1.8 C19.5 5.2 20 8.5 19.3 10.4 L12.7 10.4 C12 8.5 12.5 5.2 16 1.8 Z"
              fill={safeColor}
            />
            <path
              d="M16 2.6 C14.5 5.2 14.3 7.8 14.6 9.8"
              stroke="white"
              strokeOpacity="0.45"
              strokeWidth="0.9"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        );

      case "pencil":
        return (
          <g transform={rot}>
            {/* Eraser + ferrule */}
            <rect x="12.6" y="25.5" width="6.8" height="3.3" rx="1.2" fill="#FDA4AF" />
            <rect x="12.4" y="23.2" width="7.2" height="2.6" rx="0.4" fill="#CBD5E1" />
            {/* Hexagonal pencil body */}
            <rect x="12.4" y="10.5" width="7.2" height="12.9" fill="#FBBF24" />
            <rect x="14.7" y="10.5" width="2.6" height="12.9" fill="#F59E0B" />
            <rect x="12.4" y="10.5" width="1.6" height="12.9" fill="#FDE68A" />
            {/* Shaved wood cone */}
            <path d="M12.4 10.6 L19.6 10.6 L16 2.6 Z" fill="#FDE68A" />
            {/* Graphite tip tinted with active color */}
            <path d="M14.5 6.0 L17.5 6.0 L16 2.5 Z" fill={safeColor} />
          </g>
        );

      case "crayon":
        return (
          <g transform={rot}>
            {/* Wax body */}
            <rect x="11.6" y="7.5" width="8.8" height="21" rx="1.8" fill={safeColor} />
            {/* Paper wrapper */}
            <rect x="11.3" y="11" width="9.4" height="14" rx="0.8" fill="#FEF3C7" fillOpacity="0.92" />
            <rect x="11.3" y="14.5" width="9.4" height="2" fill="#1E293B" fillOpacity="0.65" />
            <ellipse cx="16" cy="20" rx="2.6" ry="1.8" fill={safeColor} />
            {/* Blunt crayon cone */}
            <path d="M11.6 7.8 L20.4 7.8 L18.2 3.2 L13.8 3.2 Z" fill={safeColor} />
            <path d="M13 7.5 L14.5 3.6" stroke="white" strokeOpacity="0.35" strokeWidth="1" strokeLinecap="round" />
          </g>
        );

      case "charcoal":
        return (
          <g transform={rot}>
            {/* Raw dusty stick */}
            <rect x="12.2" y="4.5" width="7.6" height="23.5" rx="1.4" fill="#1F2937" />
            <rect x="12.2" y="11" width="7.6" height="10" fill={safeColor} fillOpacity="0.28" />
            <path d="M12.2 4.8 L19.8 6.4 L19.8 4.4 L12.2 2.8 Z" fill={safeColor} />
            <line x1="14" y1="7" x2="14" y2="25" stroke="white" strokeOpacity="0.22" strokeWidth="1" strokeDasharray="2 2" />
          </g>
        );

      case "pastel":
        return (
          <g transform={rot}>
            <rect x="11.5" y="4.5" width="9" height="23.5" rx="1.5" fill={safeColor} />
            <rect x="11.3" y="12.5" width="9.4" height="11" fill="#F8FAFC" fillOpacity="0.88" />
            <rect x="11.3" y="17" width="9.4" height="2.4" fill={safeColor} />
            <rect x="12.6" y="5.5" width="2" height="6" rx="1" fill="white" fillOpacity="0.35" />
          </g>
        );

      case "chalk":
        return (
          <g transform={rot}>
            <rect x="12" y="4.2" width="8" height="23.5" rx="2" fill="#E2E8F0" />
            <rect x="12" y="4.2" width="8" height="7" rx="1.5" fill={safeColor} fillOpacity="0.85" />
            <rect x="13.2" y="5.5" width="1.6" height="20" rx="0.8" fill="white" fillOpacity="0.45" />
            <circle cx="10.2" cy="5.8" r="0.8" fill={safeColor} fillOpacity="0.7" />
            <circle cx="21.6" cy="7.2" r="0.7" fill={safeColor} fillOpacity="0.55" />
          </g>
        );

      case "highlighter":
        return (
          <g transform={rot}>
            {/* Wide marker body */}
            <rect x="10.8" y="10.2" width="10.4" height="18.2" rx="2.6" fill="#1E293B" />
            <rect x="10.8" y="14.5" width="10.4" height="9" fill={safeColor} fillOpacity="0.92" />
            <rect x="12.2" y="11.2" width="2" height="15.5" rx="1" fill="white" fillOpacity="0.28" />
            {/* Beveled chisel felt tip */}
            <path d="M12.4 10.4 L19.6 10.4 L19.6 3.5 L12.4 6.8 Z" fill={safeColor} />
            <path d="M12.4 6.8 L19.6 3.5 L19.6 5.2 L12.4 8.2 Z" fill="white" fillOpacity="0.35" />
          </g>
        );

      case "marker":
      case "double-marker":
        return (
          <g transform={rot}>
            <rect x="11.4" y="10.5" width="9.2" height="18" rx="2.4" fill="#334155" />
            <rect x="11.4" y="15.5" width="9.2" height="7" fill={safeColor} />
            {kind === "double-marker" && (
              <rect x="14.6" y="10.5" width="2.8" height="18" fill="white" fillOpacity="0.45" />
            )}
            <rect x="12.4" y="8.2" width="7.2" height="2.6" rx="0.7" fill="#CBD5E1" />
            <path d="M13 8.2 L19 8.2 L18.2 3.2 L13.8 3.2 Z" fill={safeColor} />
            {kind === "double-marker" && (
              <line x1="16" y1="3.4" x2="16" y2="8.2" stroke="white" strokeWidth="1.4" />
            )}
          </g>
        );

      case "airbrush":
        return (
          <g transform={rot}>
            {/* Body */}
            <rect x="13" y="11" width="6" height="17" rx="2" fill="#94A3B8" />
            {/* Paint cup */}
            <path d="M19 14 L23 14 L22.2 19.5 L19 19.5 Z" fill={safeColor} />
            {/* Nozzle cone */}
            <path d="M13.5 11.2 L18.5 11.2 L16.8 5.2 L15.2 5.2 Z" fill="#CBD5E1" />
            {/* Mist dots */}
            <circle cx="16" cy="2.6" r="1.2" fill={safeColor} fillOpacity="0.85" />
            <circle cx="13.2" cy="3.6" r="0.85" fill={safeColor} fillOpacity="0.55" />
            <circle cx="18.8" cy="3.6" r="0.85" fill={safeColor} fillOpacity="0.55" />
          </g>
        );

      case "neon":
      case "glitter":
      case "rainbow":
      case "stipple":
      case "foil":
        return (
          <g transform={rot}>
            <rect x="12.6" y="11.2" width="6.8" height="17.2" rx="3" fill="#0F172A" />
            <rect
              x="12.6"
              y="13.8"
              width="6.8"
              height="6"
              fill={kind === "rainbow" ? "url(#znRainbowGrad)" : safeColor}
            />
            <rect x="13.8" y="12" width="1.5" height="14.5" rx="0.75" fill="white" fillOpacity="0.28" />
            <path
              d="M16 2.8 L19.2 11.2 L12.8 11.2 Z"
              fill={kind === "rainbow" ? "url(#znRainbowGrad)" : kind === "foil" ? "#FDE68A" : safeColor}
            />
            {kind === "neon" && (
              <circle cx="16" cy="4.2" r="2.6" fill={safeColor} fillOpacity="0.55" />
            )}
            {(kind === "glitter" || kind === "foil") && (
              <>
                <circle cx="11.2" cy="5.5" r="1.1" fill="#FDE047" />
                <circle cx="21" cy="4.2" r="0.9" fill="white" />
              </>
            )}
            {kind === "stipple" && (
              <>
                <circle cx="13" cy="3.2" r="0.9" fill={safeColor} />
                <circle cx="19" cy="3.2" r="0.9" fill={safeColor} />
                <circle cx="16" cy="1.8" r="0.8" fill={safeColor} />
              </>
            )}
          </g>
        );

      case "pixel":
        return (
          <g transform={rot}>
            <rect x="12.5" y="11.5" width="7" height="16.5" rx="1" fill="#1E293B" />
            <rect x="12.5" y="14.5" width="7" height="4.5" fill={safeColor} />
            {/* Blocky pixel tip */}
            <rect x="13.2" y="7.5" width="5.6" height="4" fill="#94A3B8" />
            <rect x="14.2" y="3.5" width="3.6" height="4" fill={safeColor} />
            <rect x="15.2" y="1.8" width="1.6" height="1.8" fill={safeColor} />
          </g>
        );

      case "fineliner":
      case "drafting":
        return (
          <g transform={rot}>
            <rect x="13" y="11" width="6" height="17.5" rx="2.2" fill="#1E293B" />
            <rect x="13" y="11" width="6" height="3.2" rx="0.6" fill={safeColor} />
            {/* Stepped technical metal sleeve */}
            <rect x="14" y="7.5" width="4" height="3.8" fill="#CBD5E1" />
            <rect x="15.2" y="2.8" width="1.6" height="5" fill="#94A3B8" />
            <circle cx="16" cy="2.6" r="0.95" fill={safeColor} />
          </g>
        );

      case "dashed":
        return (
          <g transform={rot}>
            <rect x="12.8" y="10.5" width="6.4" height="18" rx="2.6" fill="#334155" />
            <rect x="12.8" y="13.2" width="6.4" height="8" fill={safeColor} />
            <path d="M13 10.5 L19 10.5 L16 3.5 Z" fill="#CBD5E1" />
            <circle cx="16" cy="3.5" r="1" fill={safeColor} />
            <line x1="16" y1="0.8" x2="16" y2="2.2" stroke={safeColor} strokeWidth="1.2" strokeDasharray="1.5 1.5" />
          </g>
        );

      case "gel":
      case "rollerball":
      case "ballpoint":
      default:
        return (
          <g transform={rot}>
            {/* Clip */}
            <rect x="19" y="14" width="1.5" height="9" rx="0.7" fill="#CBD5E1" />
            {/* Body */}
            <rect
              x="12.8"
              y="10.8"
              width="6.4"
              height="17.6"
              rx="2.8"
              fill={kind === "gel" ? "#E2E8F0" : "#1E293B"}
            />
            {/* Ink core for gel, color grip band for ballpoint/rollerball */}
            {kind === "gel" ? (
              <rect x="14.6" y="12" width="2.8" height="14.8" rx="1.2" fill={safeColor} />
            ) : (
              <rect x="12.6" y="11" width="6.8" height="5.2" rx="1" fill={safeColor} />
            )}
            <rect x="13.8" y="12" width="1.3" height="13.5" rx="0.65" fill="white" fillOpacity="0.28" />
            {/* Cone tip */}
            <path d="M13.2 10.8 L18.8 10.8 L16 3.2 Z" fill="#CBD5E1" />
            <circle cx="16" cy="3.4" r="1.25" fill={safeColor} />
          </g>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="znFountainGrad" x1="12" y1="3" x2="20" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="znRainbowGrad" x1="12" y1="3" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="28%" stopColor="#F59E0B" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="78%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
      </defs>
      {renderGlyph()}
    </svg>
  );
}

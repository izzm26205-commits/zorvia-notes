"use client";

import React, { useId, useMemo } from "react";
import { getTemplateById, isDarkPaperColor } from "@/lib/templates/paperCatalog";

export interface PaperBackgroundLayerProps {
  templateId: string;
  backgroundColor?: string;
  spacingMm?: number;
  lineOpacity?: number;
  mini?: boolean;
  className?: string;
  /** Optional SVG patternTransform for seamless 360° infinite pan/zoom tiling */
  patternTransform?: string;
}

/**
 * Infinite-DPI procedural SVG pattern & vector geometry engine for all 105 templates.
 * Renders razor-sharp at 400%+ zoom on both Landscape and Portrait pages with zero baked-in prose.
 */
export const PaperBackgroundLayer = React.memo(function PaperBackgroundLayer({
  templateId,
  backgroundColor,
  spacingMm,
  lineOpacity = 1,
  mini = false,
  className = "",
  patternTransform,
}: PaperBackgroundLayerProps) {
  const rawId = useId();
  const uid = useMemo(() => rawId.replace(/[^a-zA-Z0-9_-]/g, ""), [rawId]);

  const tpl = getTemplateById(templateId);
  const bg = backgroundColor || tpl.defaultBg || "#FFFFFF";
  const dark = isDarkPaperColor(bg);
  const isBlueprint = templateId === "arch-blueprint" && !backgroundColor;

  // Resolve line spacing in SVG user units (8mm ≈ 28px on standard A4 view)
  const effectiveMm = spacingMm ?? tpl.defaultSpacingMm ?? 8;
  const clampedMm = Math.max(4, Math.min(20, effectiveMm));
  const step = mini ? Math.max(6, clampedMm * 1.45) : clampedMm * 3.5;

  // Clamp line opacity multiplier
  const op = Math.max(0.08, Math.min(1, lineOpacity));

  // Harmonious adaptive stroke palettes for Light, Blueprint, and OLED Dark papers
  const colors = useMemo(() => {
    const a = (base: number) => Number((base * op).toFixed(3));
    if (isBlueprint) {
      return {
        line: `rgba(186, 230, 253, ${a(0.32)})`,
        strong: `rgba(224, 242, 254, ${a(0.6)})`,
        accent: `rgba(125, 211, 252, ${a(0.75)})`,
        dot: `rgba(186, 230, 253, ${a(0.45)})`,
        fillSoft: `rgba(125, 211, 252, ${a(0.08)})`,
        fillMed: `rgba(125, 211, 252, ${a(0.14)})`,
        margin: `rgba(251, 191, 36, ${a(0.55)})`,
        dash: `rgba(186, 230, 253, ${a(0.28)})`,
      };
    }
    if (dark) {
      return {
        line: `rgba(196, 181, 253, ${a(0.24)})`,
        strong: `rgba(196, 181, 253, ${a(0.44)})`,
        accent: `rgba(167, 139, 250, ${a(0.62)})`,
        dot: `rgba(216, 180, 254, ${a(0.36)})`,
        fillSoft: `rgba(167, 139, 250, ${a(0.07)})`,
        fillMed: `rgba(167, 139, 250, ${a(0.13)})`,
        margin: `rgba(244, 114, 182, ${a(0.44)})`,
        dash: `rgba(196, 181, 253, ${a(0.22)})`,
      };
    }
    return {
      line: `rgba(71, 85, 105, ${a(0.26)})`,
      strong: `rgba(51, 65, 85, ${a(0.44)})`,
      accent: `rgba(79, 70, 229, ${a(0.38)})`,
      dot: `rgba(71, 85, 105, ${a(0.38)})`,
      fillSoft: `rgba(99, 102, 241, ${a(0.045)})`,
      fillMed: `rgba(99, 102, 241, ${a(0.085)})`,
      margin: `rgba(239, 68, 68, ${a(0.42)})`,
      dash: `rgba(71, 85, 105, ${a(0.22)})`,
    };
  }, [dark, isBlueprint, op]);

  const sw = mini ? 0.9 : 1;
  const swStrong = mini ? 1.2 : 1.5;

  // Render authentic luxury procedural surface textures underneath lines
  const renderTextureOverlay = () => {
    switch (templateId) {
      case "eyecare-cream":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <radialGradient id={`${uid}-cream`} cx="50%" cy="50%" r="72%">
                <stop offset="0%" stopColor="rgba(255,252,244,0.35)" />
                <stop offset="100%" stopColor="rgba(217,196,158,0.18)" />
              </radialGradient>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${uid}-cream)`} />
          </svg>
        );

      case "vintage-aged":
      case "medieval-parchment":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <filter id={`${uid}-noise`}>
                <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" stitchTiles="stitch" />
                <feColorMatrix type="saturate" values="0" />
              </filter>
              <radialGradient id={`${uid}-vig`} cx="50%" cy="50%" r="68%">
                <stop offset="55%" stopColor="rgba(160,120,65,0)" />
                <stop offset="100%" stopColor="rgba(120,82,36,0.28)" />
              </radialGradient>
            </defs>
            <rect width="100%" height="100%" filter={`url(#${uid}-noise)`} opacity={templateId === "medieval-parchment" ? 0.14 : 0.11} />
            <rect width="100%" height="100%" fill={`url(#${uid}-vig)`} />
          </svg>
        );

      case "egyptian-papyrus":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <pattern id={`${uid}-papyrus`} width="28" height="28" patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
                <line x1="0" y1="4" x2="28" y2="4" stroke="rgba(120,82,28,0.18)" strokeWidth="2.4" />
                <line x1="0" y1="12" x2="28" y2="12" stroke="rgba(155,112,48,0.14)" strokeWidth="3.2" />
                <line x1="0" y1="22" x2="28" y2="22" stroke="rgba(110,74,24,0.16)" strokeWidth="1.8" />
                <line x1="6" y1="0" x2="6" y2="28" stroke="rgba(130,90,32,0.15)" strokeWidth="2.6" />
                <line x1="18" y1="0" x2="18" y2="28" stroke="rgba(160,118,52,0.13)" strokeWidth="3.0" />
                <line x1="25" y1="0" x2="25" y2="28" stroke="rgba(105,70,22,0.12)" strokeWidth="1.4" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${uid}-papyrus)`} />
          </svg>
        );

      case "kraft-brown":
      case "recycled-fiber":
      case "sketchbook-grain":
      case "watercolor-coldpress":
      case "watercolor-hotpress":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <filter id={`${uid}-grain`}>
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency={
                    templateId === "watercolor-coldpress"
                      ? "0.42"
                      : templateId === "watercolor-hotpress"
                        ? "1.1"
                        : "0.78"
                  }
                  numOctaves="3"
                  stitchTiles="stitch"
                />
                <feColorMatrix type="saturate" values="0.15" />
              </filter>
            </defs>
            <rect
              width="100%"
              height="100%"
              filter={`url(#${uid}-grain)`}
              opacity={
                templateId === "kraft-brown"
                  ? 0.2
                  : templateId === "watercolor-coldpress"
                    ? 0.16
                    : templateId === "recycled-fiber"
                      ? 0.14
                      : 0.08
              }
            />
          </svg>
        );

      case "woven-linen":
      case "oil-canvas":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <pattern id={`${uid}-linen`} width={templateId === "oil-canvas" ? 10 : 8} height={templateId === "oil-canvas" ? 10 : 8} patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
                <path
                  d={`M 0 0 H ${templateId === "oil-canvas" ? 10 : 8} M 0 4 H ${templateId === "oil-canvas" ? 10 : 8}`}
                  stroke={dark ? "rgba(255,255,255,0.06)" : "rgba(100,88,70,0.11)"}
                  strokeWidth="1.2"
                />
                <path
                  d={`M 0 0 V ${templateId === "oil-canvas" ? 10 : 8} M 4 0 V ${templateId === "oil-canvas" ? 10 : 8}`}
                  stroke={dark ? "rgba(255,255,255,0.05)" : "rgba(120,104,82,0.09)"}
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${uid}-linen)`} />
          </svg>
        );

      case "luxury-leather":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <pattern id={`${uid}-leather`} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
                <circle cx="3.5" cy="3.5" r="2.6" fill="rgba(255,255,255,0.035)" stroke="rgba(0,0,0,0.32)" strokeWidth="0.7" />
                <circle cx="10.5" cy="10.5" r="2.8" fill="rgba(255,255,255,0.03)" stroke="rgba(0,0,0,0.3)" strokeWidth="0.7" />
                <circle cx="10.5" cy="3.5" r="2.1" fill="rgba(255,255,255,0.02)" />
                <circle cx="3.5" cy="10.5" r="2.2" fill="rgba(255,255,255,0.02)" />
              </pattern>
              <radialGradient id={`${uid}-l-vig`} cx="50%" cy="45%" r="72%">
                <stop offset="0%" stopColor="rgba(255,235,215,0.08)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0.35)" />
              </radialGradient>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${uid}-leather)`} />
            <rect width="100%" height="100%" fill={`url(#${uid}-l-vig)`} />
          </svg>
        );

      case "pastel-marble":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice">
            <defs>
              <radialGradient id={`${uid}-m1`} cx="22%" cy="28%" r="48%">
                <stop offset="0%" stopColor="rgba(216,180,254,0.36)" />
                <stop offset="100%" stopColor="rgba(216,180,254,0)" />
              </radialGradient>
              <radialGradient id={`${uid}-m2`} cx="80%" cy="68%" r="52%">
                <stop offset="0%" stopColor="rgba(251,207,232,0.36)" />
                <stop offset="100%" stopColor="rgba(251,207,232,0)" />
              </radialGradient>
              <radialGradient id={`${uid}-m3`} cx="62%" cy="18%" r="40%">
                <stop offset="0%" stopColor="rgba(186,230,253,0.3)" />
                <stop offset="100%" stopColor="rgba(186,230,253,0)" />
              </radialGradient>
            </defs>
            <rect width="1000" height="700" fill={`url(#${uid}-m1)`} />
            <rect width="1000" height="700" fill={`url(#${uid}-m2)`} />
            <rect width="1000" height="700" fill={`url(#${uid}-m3)`} />
            <path d="M -20 520 Q 240 380 480 490 T 1040 340" fill="none" stroke="rgba(167,139,250,0.22)" strokeWidth="2.2" />
            <path d="M -20 220 Q 320 340 600 180 T 1040 240" fill="none" stroke="rgba(244,114,182,0.18)" strokeWidth="1.6" />
            <path d="M 100 720 Q 440 480 760 580 T 1060 440" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="1.2" />
          </svg>
        );

      default:
        return null;
    }
  };

  // Infinite-DPI SVG <pattern> helpers
  const renderRuledSvg = (lineStep: number, marginLeft?: string | number, marginRight?: string | number, doubleLine?: boolean, dashedMid?: boolean, threeLine?: boolean) => (
    <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
      <defs>
        <pattern id={`${uid}-r`} width="40" height={lineStep} patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
          <line x1="0" y1={lineStep - 0.5} x2="40" y2={lineStep - 0.5} stroke={colors.line} strokeWidth={sw} />
          {doubleLine && (
            <line x1="0" y1={lineStep * 0.62} x2="40" y2={lineStep * 0.62} stroke={colors.dash} strokeWidth={sw * 0.85} />
          )}
          {dashedMid && (
            <line x1="0" y1={lineStep * 0.5} x2="40" y2={lineStep * 0.5} stroke={colors.dash} strokeWidth={sw * 0.85} strokeDasharray="4 4" />
          )}
          {threeLine && (
            <>
              <line x1="0" y1={lineStep * 0.25} x2="40" y2={lineStep * 0.25} stroke={colors.strong} strokeWidth={sw * 0.8} />
              <line x1="0" y1={lineStep * 0.6} x2="40" y2={lineStep * 0.6} stroke={colors.dash} strokeWidth={sw * 0.75} strokeDasharray="3 3" />
            </>
          )}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${uid}-r)`} />
      {!patternTransform && marginLeft !== undefined && (
        <line x1={marginLeft} y1="0" x2={marginLeft} y2="100%" stroke={colors.margin} strokeWidth={swStrong} />
      )}
      {!patternTransform && marginRight !== undefined && (
        <line x1={marginRight} y1="0" x2={marginRight} y2="100%" stroke={colors.margin} strokeWidth={swStrong} />
      )}
    </svg>
  );

  const renderGridSvg = (cell: number, majorEvery = 0) => (
    <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
      <defs>
        <pattern
          id={`${uid}-g`}
          width={cell}
          height={cell}
          patternUnits="userSpaceOnUse"
          patternTransform={majorEvery > 0 ? undefined : patternTransform}
        >
          <path d={`M ${cell} 0 L 0 0 0 ${cell}`} fill="none" stroke={colors.line} strokeWidth={sw * 0.85} />
        </pattern>
        {majorEvery > 0 && (
          <pattern id={`${uid}-gm`} width={cell * majorEvery} height={cell * majorEvery} patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
            <rect width={cell * majorEvery} height={cell * majorEvery} fill={`url(#${uid}-g)`} />
            <path d={`M ${cell * majorEvery} 0 L 0 0 0 ${cell * majorEvery}`} fill="none" stroke={colors.strong} strokeWidth={swStrong} />
          </pattern>
        )}
      </defs>
      <rect width="100%" height="100%" fill={`url(#${uid}-${majorEvery > 0 ? "gm" : "g"})`} />
    </svg>
  );

  const renderDotGridSvg = (cell: number, framed = false) => {
    const r = mini ? 0.9 : 1.45;
    return (
      <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
        <defs>
          <pattern id={`${uid}-d`} width={cell} height={cell} patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
            <circle cx={cell * 0.5} cy={cell * 0.5} r={r} fill={colors.dot} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${uid}-d)`} />
        {framed && !patternTransform && (
          <rect x="4%" y="5%" width="92%" height="90%" rx="8" fill="none" stroke={colors.strong} strokeWidth={sw} />
        )}
      </svg>
    );
  };

  const renderStavesSvg = (linesPerStaff: number, count: number) => (
    <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
      {Array.from({ length: count }).map((_, sIdx) => {
        const blockH = 620 / count;
        const top = 56 + sIdx * blockH;
        const gap = linesPerStaff === 6 ? 8 : 9;
        return (
          <g key={sIdx}>
            {Array.from({ length: linesPerStaff }).map((__, lIdx) => (
              <line
                key={lIdx}
                x1="48"
                y1={top + lIdx * gap}
                x2="952"
                y2={top + lIdx * gap}
                stroke={colors.strong}
                strokeWidth={sw}
              />
            ))}
            <line x1="48" y1={top} x2="48" y2={top + (linesPerStaff - 1) * gap} stroke={colors.strong} strokeWidth={swStrong} />
            <line x1="952" y1={top} x2="952" y2={top + (linesPerStaff - 1) * gap} stroke={colors.strong} strokeWidth={swStrong} />
          </g>
        );
      })}
    </svg>
  );

  // Full 105-Template Procedural Switch
  const renderPattern = () => {
    switch (templateId) {
      // ========== 1. BASIC & SCHOOL (15) ==========
      case "blank":
      case "eyecare-cream":
      case "oled-dark-paper":
      case "pure-pitch-black":
      case "vintage-aged":
      case "egyptian-papyrus":
      case "kraft-brown":
      case "recycled-fiber":
      case "medieval-parchment":
      case "woven-linen":
      case "luxury-leather":
      case "pastel-marble":
      case "sketchbook-grain":
      case "watercolor-coldpress":
      case "watercolor-hotpress":
      case "oil-canvas":
        // Pure clean luxury textured surface; optional subtle bottom rule for OLED dark
        if (templateId === "oled-dark-paper") {
          return renderRuledSvg(step);
        }
        return null;

      case "college-ruled":
        return renderRuledSvg(Math.max(10, step * 0.78), mini ? "14%" : "64px");
      case "lined":
      case "freeform-diary":
        return renderRuledSvg(step);
      case "wide-ruled":
        return renderRuledSvg(step * 1.25, mini ? "14%" : "64px");
      case "margin-ruled":
        return renderRuledSvg(
          step,
          mini ? "14%" : "8%",
          mini ? "86%" : "92%"
        );
      case "double-ruled":
        return renderRuledSvg(step * 1.15, undefined, undefined, true);
      case "dictation-paper":
        return renderRuledSvg(step * 1.2, undefined, undefined, false, true);
      case "arabic-calligraphy":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <pattern id={`${uid}-cal`} width="60" height={step * 1.35} patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
                <line x1="0" y1={step * 0.25} x2="60" y2={step * 0.25} stroke={colors.dash} strokeWidth={sw * 0.8} strokeDasharray="3 3" />
                <line x1="0" y1={step * 0.65} x2="60" y2={step * 0.65} stroke={colors.accent} strokeWidth={swStrong} />
                <line x1="0" y1={step * 1.0} x2="60" y2={step * 1.0} stroke={colors.strong} strokeWidth={swStrong} />
                <line x1="0" y1={step * 1.3} x2="60" y2={step * 1.3} stroke={colors.dash} strokeWidth={sw * 0.75} />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${uid}-cal)`} />
          </svg>
        );
      case "primary-school":
        return renderRuledSvg(step * 1.45, undefined, undefined, false, false, true);
      case "small-grid":
        return renderGridSvg(Math.max(6, step * 0.55));
      case "grid":
        return renderGridSvg(step * 0.85);
      case "large-grid":
        return renderGridSvg(step * 1.3);
      case "dot-grid":
        return renderDotGridSvg(step * 0.88);
      case "bullet-journal":
        return renderDotGridSvg(step * 0.85, true);
      case "music-staff":
        return renderStavesSvg(5, mini ? 5 : 8);
      case "guitar-tab":
        return renderStavesSvg(6, mini ? 4 : 6);

      // ========== 2. STUDY & RESEARCH (15) ==========
      case "cornell":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="0" y="0" width="1000" height="92" fill={colors.fillSoft} />
            <line x1="0" y1="92" x2="1000" y2="92" stroke={colors.strong} strokeWidth={swStrong * 1.2} />
            <line x1="270" y1="92" x2="270" y2="590" stroke={colors.margin} strokeWidth={swStrong * 1.2} />
            <rect x="0" y="590" width="1000" height="130" fill={colors.fillSoft} />
            <line x1="0" y1="590" x2="1000" y2="590" stroke={colors.strong} strokeWidth={swStrong * 1.2} />
            {Array.from({ length: mini ? 10 : 18 }).map((_, i) => (
              <line key={i} x1="270" y1={120 + i * (mini ? 44 : 26)} x2="1000" y2={120 + i * (mini ? 44 : 26)} stroke={colors.line} strokeWidth={sw} />
            ))}
          </svg>
        );

      case "lecture-summary":
      case "book-summary":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="34" width="912" height="72" rx="10" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            <line x1="44" y1="130" x2="956" y2="130" stroke={colors.accent} strokeWidth={swStrong} />
            {Array.from({ length: mini ? 8 : 15 }).map((_, i) => (
              <line key={i} x1="44" y1={160 + i * (mini ? 46 : 26)} x2="956" y2={160 + i * (mini ? 46 : 26)} stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="44" y="562" width="912" height="122" rx="10" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
          </svg>
        );

      case "exam-revision":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="36" width="920" height="58" rx="8" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="40" y="114" width="446" height="568" rx="8" fill="none" stroke={colors.strong} strokeWidth={sw} />
            <rect x="514" y="114" width="446" height="568" rx="8" fill="none" stroke={colors.strong} strokeWidth={sw} />
            {Array.from({ length: mini ? 8 : 16 }).map((_, i) => {
              const y = 152 + i * (mini ? 64 : 33);
              return (
                <g key={i}>
                  <rect x="56" y={y - 11} width="12" height="12" rx="2" fill="none" stroke={colors.strong} strokeWidth={sw} />
                  <line x1="78" y1={y} x2="470" y2={y} stroke={colors.line} strokeWidth={sw} />
                  <line x1="532" y1={y} x2="942" y2={y} stroke={colors.line} strokeWidth={sw} />
                </g>
              );
            })}
          </svg>
        );

      case "vocab-flashlist":
      case "language-study":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="40" width="912" height="48" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="44" y="88" width="912" height="592" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            <line x1="360" y1="40" x2="360" y2="680" stroke={colors.accent} strokeWidth={swStrong} />
            {templateId === "language-study" && <line x1="680" y1="40" x2="680" y2="680" stroke={colors.strong} strokeWidth={sw} />}
            {Array.from({ length: mini ? 9 : 16 }).map((_, i) => (
              <line key={i} x1="44" y1={128 + i * (mini ? 60 : 35)} x2="956" y2={128 + i * (mini ? 60 : 35)} stroke={colors.line} strokeWidth={sw} />
            ))}
          </svg>
        );

      case "concept-map-grid":
      case "brainstorm-mindgrid":
        return (
          <>
            {renderDotGridSvg(step * 0.9)}
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid meet">
              {templateId === "brainstorm-mindgrid" ? (
                <>
                  <line x1="500" y1="350" x2="210" y2="155" stroke={colors.dash} strokeWidth={sw} strokeDasharray="6 6" />
                  <line x1="500" y1="350" x2="790" y2="155" stroke={colors.dash} strokeWidth={sw} strokeDasharray="6 6" />
                  <line x1="500" y1="350" x2="210" y2="545" stroke={colors.dash} strokeWidth={sw} strokeDasharray="6 6" />
                  <line x1="500" y1="350" x2="790" y2="545" stroke={colors.dash} strokeWidth={sw} strokeDasharray="6 6" />
                  <circle cx="500" cy="350" r="88" fill={colors.fillSoft} stroke={colors.accent} strokeWidth={swStrong * 1.2} />
                  <circle cx="210" cy="155" r="56" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
                  <circle cx="790" cy="155" r="56" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
                  <circle cx="210" cy="545" r="56" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
                  <circle cx="790" cy="545" r="56" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
                </>
              ) : (
                <rect x="370" y="290" width="260" height="120" rx="20" fill={colors.fillSoft} stroke={colors.accent} strokeWidth={swStrong} />
              )}
            </svg>
          </>
        );

      case "qa-sheet":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {Array.from({ length: mini ? 4 : 6 }).map((_, i) => {
              const y = 36 + i * (mini ? 164 : 110);
              const h = mini ? 132 : 88;
              return (
                <g key={i}>
                  <rect x="44" y={y} width="912" height={h} rx="10" fill={i % 2 === 0 ? colors.fillSoft : "none"} stroke={colors.strong} strokeWidth={sw} />
                  <line x1="120" y1={y} x2="120" y2={y + h} stroke={colors.accent} strokeWidth={sw} />
                </g>
              );
            })}
          </svg>
        );

      case "margin-notes":
        return (
          <>
            {renderRuledSvg(step)}
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
              <rect x="0" y="0" width="290" height="720" fill={colors.fillSoft} />
              <line x1="290" y1="0" x2="290" y2="720" stroke={colors.accent} strokeWidth={swStrong * 1.2} />
            </svg>
          </>
        );

      case "lab-report":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="34" width="920" height="62" rx="8" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="40" y="114" width="446" height="168" rx="8" fill="none" stroke={colors.strong} strokeWidth={sw} />
            <rect x="514" y="114" width="446" height="168" rx="8" fill="none" stroke={colors.strong} strokeWidth={sw} />
            <rect x="40" y="302" width="920" height="240" rx="8" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
            <rect x="40" y="562" width="920" height="122" rx="8" fill="none" stroke={colors.accent} strokeWidth={swStrong} />
          </svg>
        );

      case "scientific-research":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <line x1="120" y1="56" x2="880" y2="56" stroke={colors.strong} strokeWidth={swStrong * 1.4} />
            <rect x="96" y="84" width="808" height="90" rx="6" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
            <line x1="500" y1="196" x2="500" y2="610" stroke={colors.dash} strokeWidth={sw} />
            {Array.from({ length: mini ? 8 : 15 }).map((_, i) => {
              const y = 216 + i * (mini ? 46 : 26);
              return (
                <g key={i}>
                  <line x1="48" y1={y} x2="480" y2={y} stroke={colors.line} strokeWidth={sw} />
                  <line x1="520" y1={y} x2="952" y2={y} stroke={colors.line} strokeWidth={sw} />
                </g>
              );
            })}
            <line x1="48" y1="628" x2="952" y2="628" stroke={colors.strong} strokeWidth={swStrong} />
          </svg>
        );

      case "study-timetable":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="42" width="912" height="636" rx="8" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="44" y="42" width="912" height="58" fill={colors.fillMed} />
            {Array.from({ length: 6 }).map((_, c) => (
              <line key={`c${c}`} x1={164 + c * 132} y1="42" x2={164 + c * 132} y2="678" stroke={colors.line} strokeWidth={sw} />
            ))}
            {Array.from({ length: 9 }).map((_, r) => (
              <line key={`r${r}`} x1="44" y1={100 + r * 64} x2="956" y2={100 + r * 64} stroke={colors.line} strokeWidth={sw} />
            ))}
          </svg>
        );

      case "grade-tracker":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="44" width="912" height="50" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="44" y="94" width="912" height="520" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            {[360, 520, 680, 820].map((x) => (
              <line key={x} x1={x} y1="44" x2={x} y2="614" stroke={colors.strong} strokeWidth={sw} />
            ))}
            {Array.from({ length: mini ? 8 : 13 }).map((_, i) => (
              <line key={i} x1="44" y1={134 + i * (mini ? 60 : 37)} x2="956" y2={134 + i * (mini ? 60 : 37)} stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="680" y="630" width="276" height="48" rx="8" fill={colors.fillSoft} stroke={colors.accent} strokeWidth={swStrong} />
          </svg>
        );

      case "chapter-outline":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="34" width="912" height="54" rx="8" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            {Array.from({ length: mini ? 9 : 16 }).map((_, i) => {
              const indent = i % 4 === 0 ? 44 : i % 2 === 0 ? 84 : 124;
              const y = 122 + i * (mini ? 60 : 34);
              return (
                <g key={i}>
                  <circle cx={indent} cy={y - 4} r={i % 4 === 0 ? 5 : 3} fill={i % 4 === 0 ? colors.accent : colors.dot} />
                  <line x1={indent + 16} y1={y} x2="956" y2={y} stroke={i % 4 === 0 ? colors.strong : colors.line} strokeWidth={sw} />
                </g>
              );
            })}
          </svg>
        );

      // ========== 3. MATH, ENGINEERING & SCIENCE (15) ==========
      case "math-grid":
        return renderGridSvg(Math.max(8, step * 0.5), 4);

      case "isometric-grid": {
        const s = Math.max(12, step * 0.95);
        const h = Math.round(s * 1.732);
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <pattern id={`${uid}-iso`} width={s * 2} height={h} patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
                <path
                  d={`M 0 0 L ${s * 2} ${h} M ${s * 2} 0 L 0 ${h} M ${s} 0 L ${s} ${h} M 0 ${h / 2} L ${s * 2} ${h / 2}`}
                  fill="none"
                  stroke={colors.line}
                  strokeWidth={sw * 0.8}
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${uid}-iso)`} />
          </svg>
        );
      }

      case "coordinate-plane":
        return (
          <>
            {renderGridSvg(step * 0.85, 4)}
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
              <line x1="500" y1="0" x2="500" y2="720" stroke={colors.accent} strokeWidth={swStrong * 1.4} />
              <line x1="0" y1="360" x2="1000" y2="360" stroke={colors.accent} strokeWidth={swStrong * 1.4} />
              <polygon points="500,8 492,24 508,24" fill={colors.accent} />
              <polygon points="992,360 976,352 976,368" fill={colors.accent} />
            </svg>
          </>
        );

      case "hexagonal-chem": {
        const r = Math.max(10, step * 0.72);
        const w = Math.sqrt(3) * r;
        const h = r * 2;
        const p = `M ${w / 2} 0 L ${w} ${r / 2} L ${w} ${r * 1.5} L ${w / 2} ${h} L 0 ${r * 1.5} L 0 ${r / 2} Z`;
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <pattern id={`${uid}-hex`} width={w} height={r * 3} patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
                <path d={p} fill="none" stroke={colors.line} strokeWidth={sw * 0.9} />
                <path d={p} transform={`translate(${w / 2}, ${r * 1.5})`} fill="none" stroke={colors.line} strokeWidth={sw * 0.9} />
                <path d={p} transform={`translate(${-w / 2}, ${r * 1.5})`} fill="none" stroke={colors.line} strokeWidth={sw * 0.9} />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${uid}-hex)`} />
          </svg>
        );
      }

      case "statistics-sheet":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="42" width="420" height="636" rx="8" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            {[160, 270, 370].map((x) => (
              <line key={x} x1={x} y1="42" x2={x} y2="678" stroke={colors.line} strokeWidth={sw} />
            ))}
            {Array.from({ length: mini ? 8 : 16 }).map((_, i) => (
              <line key={i} x1="44" y1={82 + i * (mini ? 68 : 37)} x2="464" y2={82 + i * (mini ? 68 : 37)} stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="496" y="42" width="460" height="636" rx="8" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            <line x1="538" y1="620" x2="928" y2="620" stroke={colors.accent} strokeWidth={swStrong} />
            <line x1="538" y1="86" x2="538" y2="620" stroke={colors.accent} strokeWidth={swStrong} />
            {Array.from({ length: 10 }).map((_, i) => (
              <line key={`gh${i}`} x1="538" y1={120 + i * 50} x2="928" y2={120 + i * 50} stroke={colors.line} strokeWidth={sw * 0.7} />
            ))}
          </svg>
        );

      case "ui-wireframe-mobile":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet">
            {[60, 380, 700].map((x) => (
              <g key={x}>
                <rect x={x} y="60" width="240" height="500" rx="28" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong * 1.2} />
                <rect x={x + 86} y="76" width="68" height="10" rx="5" fill={colors.line} />
                <rect x={x + 18} y="106" width="204" height="390" rx="10" fill="none" stroke={colors.line} strokeWidth={sw} />
                <line x1={x + 86} y1="532" x2={x + 154} y2="532" stroke={colors.strong} strokeWidth={swStrong * 1.4} strokeLinecap="round" />
              </g>
            ))}
            <line x1="60" y1="604" x2="940" y2="604" stroke={colors.line} strokeWidth={sw} />
            <line x1="60" y1="646" x2="940" y2="646" stroke={colors.line} strokeWidth={sw} />
          </svg>
        );

      case "logarithmic-graph": {
        const logTicks = [0, 0.301, 0.477, 0.602, 0.699, 0.778, 0.845, 0.903, 0.954];
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {[0, 1, 2, 3].map((dec) =>
              logTicks.map((t, i) => {
                const y = 680 - ((dec + t) / 4) * 640;
                return (
                  <line key={`${dec}-${i}`} x1="40" y1={y} x2="960" y2={y} stroke={i === 0 ? colors.strong : colors.line} strokeWidth={i === 0 ? swStrong : sw * 0.75} />
                );
              })
            )}
            <line x1="40" y1="40" x2="960" y2="40" stroke={colors.strong} strokeWidth={swStrong} />
            {Array.from({ length: 19 }).map((_, i) => (
              <line key={`v${i}`} x1={40 + i * 51.1} y1="40" x2={40 + i * 51.1} y2="680" stroke={i % 3 === 0 ? colors.strong : colors.line} strokeWidth={sw * 0.8} />
            ))}
          </svg>
        );
      }

      case "polar-grid":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet">
            {Array.from({ length: 8 }).map((_, i) => (
              <circle key={`c${i}`} cx="500" cy="360" r={(i + 1) * 40} fill="none" stroke={i % 2 === 1 ? colors.strong : colors.line} strokeWidth={sw} />
            ))}
            {Array.from({ length: 24 }).map((_, i) => {
              const rad = (i * 15 * Math.PI) / 180;
              return (
                <line key={`r${i}`} x1="500" y1="360" x2={500 + Math.cos(rad) * 320} y2={360 + Math.sin(rad) * 320} stroke={i % 6 === 0 ? colors.accent : colors.line} strokeWidth={i % 6 === 0 ? swStrong : sw * 0.7} />
              );
            })}
          </svg>
        );

      case "arch-blueprint":
        return (
          <>
            {renderGridSvg(Math.max(8, step * 0.55), 5)}
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
              <rect x="26" y="26" width="948" height="668" fill="none" stroke={colors.strong} strokeWidth={swStrong * 1.4} />
              <rect x="34" y="34" width="932" height="652" fill="none" stroke={colors.line} strokeWidth={sw} />
              <rect x="716" y="576" width="250" height="110" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
              <line x1="716" y1="612" x2="966" y2="612" stroke={colors.strong} strokeWidth={sw} />
              <line x1="716" y1="648" x2="966" y2="648" stroke={colors.line} strokeWidth={sw} />
            </svg>
          </>
        );

      case "tech-drafting":
        return (
          <>
            {renderDotGridSvg(step * 0.8)}
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
              <rect x="28" y="28" width="944" height="664" fill="none" stroke={colors.strong} strokeWidth={swStrong * 1.3} />
              <rect x="720" y="612" width="252" height="80" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
              {Array.from({ length: 24 }).map((_, i) => (
                <line key={i} x1={60 + i * 36} y1="28" x2={60 + i * 36} y2={i % 4 === 0 ? 44 : 37} stroke={colors.strong} strokeWidth={sw} />
              ))}
            </svg>
          </>
        );

      case "perspective-1pt":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <line x1="0" y1="360" x2="1000" y2="360" stroke={colors.accent} strokeWidth={swStrong * 1.3} />
            <circle cx="500" cy="360" r="5" fill={colors.accent} />
            {Array.from({ length: 24 }).map((_, i) => {
              const rad = (i * 15 * Math.PI) / 180;
              return <line key={i} x1="500" y1="360" x2={500 + Math.cos(rad) * 800} y2={360 + Math.sin(rad) * 800} stroke={colors.line} strokeWidth={sw * 0.8} />;
            })}
          </svg>
        );

      case "perspective-2pt":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <line x1="0" y1="360" x2="1000" y2="360" stroke={colors.accent} strokeWidth={swStrong * 1.3} />
            <circle cx="48" cy="360" r="5" fill={colors.accent} />
            <circle cx="952" cy="360" r="5" fill={colors.accent} />
            {Array.from({ length: 13 }).map((_, i) => {
              const deg = -60 + i * 10;
              const rad = (deg * Math.PI) / 180;
              return (
                <g key={i}>
                  <line x1="48" y1="360" x2={48 + Math.cos(rad) * 1100} y2={360 + Math.sin(rad) * 1100} stroke={colors.line} strokeWidth={sw * 0.7} />
                  <line x1="952" y1="360" x2={952 - Math.cos(rad) * 1100} y2={360 + Math.sin(rad) * 1100} stroke={colors.line} strokeWidth={sw * 0.7} />
                </g>
              );
            })}
          </svg>
        );

      case "circuit-diagram":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <pattern id={`${uid}-cir`} width={step * 1.2} height={step * 1.2} patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
                <path d={`M ${step * 1.2} 0 L 0 0 0 ${step * 1.2}`} fill="none" stroke={colors.dash} strokeWidth={sw * 0.7} strokeDasharray="2 3" />
                <circle cx="0" cy="0" r={mini ? 1 : 1.7} fill={colors.accent} />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${uid}-cir)`} />
          </svg>
        );

      case "fashion-croquis":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet">
            {[260, 740].map((cx) => (
              <g key={cx} opacity="0.85">
                <line x1={cx} y1="60" x2={cx} y2="660" stroke={colors.dash} strokeWidth={sw} strokeDasharray="4 4" />
                <ellipse cx={cx} cy="108" rx="28" ry="38" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
                <path d={`M ${cx - 56} 185 Q ${cx} 165 ${cx + 56} 185 L ${cx + 32} 290 Q ${cx} 302 ${cx - 32} 290 Z`} fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
                <path d={`M ${cx - 32} 290 L ${cx - 54} 370 Q ${cx} 392 ${cx + 54} 370 L ${cx + 32} 290`} fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
                <line x1={cx - 28} y1="382" x2={cx - 22} y2="625" stroke={colors.strong} strokeWidth={sw} />
                <line x1={cx + 28} y1="382" x2={cx + 22} y2="625" stroke={colors.strong} strokeWidth={sw} />
                {[185, 290, 370, 505, 625].map((y) => (
                  <line key={y} x1={cx - 72} y1={y} x2={cx + 72} y2={y} stroke={colors.line} strokeWidth={sw * 0.75} />
                ))}
              </g>
            ))}
          </svg>
        );

      case "orthographic-proj":
        return (
          <>
            {renderGridSvg(step * 0.85)}
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
              <line x1="500" y1="24" x2="500" y2="696" stroke={colors.accent} strokeWidth={swStrong * 1.3} />
              <line x1="24" y1="360" x2="976" y2="360" stroke={colors.accent} strokeWidth={swStrong * 1.3} />
              <line x1="500" y1="360" x2="860" y2="720" stroke={colors.margin} strokeWidth={swStrong} strokeDasharray="6 6" />
              <rect x="24" y="24" width="952" height="672" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            </svg>
          </>
        );

      // ========== 4. PLANNERS & TIME MANAGEMENT (15) ==========
      case "daily-planner":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="34" width="920" height="72" rx="10" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="40" y="128" width="446" height="552" rx="10" fill="none" stroke={colors.strong} strokeWidth={sw} />
            {Array.from({ length: mini ? 8 : 16 }).map((_, i) => (
              <line key={i} x1="40" y1={164 + i * (mini ? 62 : 33)} x2="486" y2={164 + i * (mini ? 62 : 33)} stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="514" y="128" width="446" height="220" rx="10" fill={colors.fillSoft} stroke={colors.accent} strokeWidth={swStrong} />
            <rect x="514" y="370" width="446" height="310" rx="10" fill="none" stroke={colors.strong} strokeWidth={sw} />
          </svg>
        );

      case "weekly-horizontal":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {Array.from({ length: 7 }).map((_, i) => {
              const y = 32 + i * 94;
              return (
                <g key={i}>
                  <rect x="40" y={y} width="920" height="84" rx="8" fill={i % 2 === 0 ? colors.fillSoft : "none"} stroke={colors.strong} strokeWidth={sw} />
                  <line x1="168" y1={y} x2="168" y2={y + 84} stroke={colors.accent} strokeWidth={sw} />
                </g>
              );
            })}
          </svg>
        );

      case "weekly-vertical":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {Array.from({ length: 7 }).map((_, i) => {
              const x = 32 + i * 134;
              return (
                <g key={i}>
                  <rect x={x} y="42" width="124" height="636" rx="8" fill={i >= 5 ? colors.fillSoft : "none"} stroke={colors.strong} strokeWidth={sw} />
                  <line x1={x} y1="92" x2={x + 124} y2="92" stroke={colors.accent} strokeWidth={swStrong} />
                </g>
              );
            })}
          </svg>
        );

      case "monthly-calendar":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="36" y="34" width="928" height="64" rx="8" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="36" y="114" width="760" height="568" rx="8" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            {Array.from({ length: 6 }).map((_, c) => (
              <line key={`c${c}`} x1={36 + (c + 1) * (760 / 7)} y1="114" x2={36 + (c + 1) * (760 / 7)} y2="682" stroke={colors.line} strokeWidth={sw} />
            ))}
            {Array.from({ length: 4 }).map((_, r) => (
              <line key={`r${r}`} x1="36" y1={114 + (r + 1) * (568 / 5)} x2="796" y2={114 + (r + 1) * (568 / 5)} stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="814" y="114" width="150" height="568" rx="8" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
          </svg>
        );

      case "yearly-overview":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {Array.from({ length: 12 }).map((_, i) => {
              const col = i % 4;
              const row = Math.floor(i / 4);
              const x = 36 + col * 236;
              const y = 36 + row * 220;
              return (
                <g key={i}>
                  <rect x={x} y={y} width="220" height="202" rx="10" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
                  <line x1={x} y1={y + 38} x2={x + 220} y2={y + 38} stroke={colors.accent} strokeWidth={swStrong} />
                </g>
              );
            })}
          </svg>
        );

      case "hourly-timeblock":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <line x1="120" y1="36" x2="120" y2="684" stroke={colors.accent} strokeWidth={swStrong} />
            {Array.from({ length: mini ? 8 : 16 }).map((_, i) => {
              const y = 48 + i * (mini ? 78 : 40);
              return (
                <g key={i}>
                  <line x1="44" y1={y} x2="956" y2={y} stroke={colors.strong} strokeWidth={sw} />
                  <line x1="120" y1={y + (mini ? 39 : 20)} x2="956" y2={y + (mini ? 39 : 20)} stroke={colors.dash} strokeWidth={sw * 0.7} strokeDasharray="4 4" />
                </g>
              );
            })}
          </svg>
        );

      case "eisenhower-matrix":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="42" width="444" height="306" rx="14" fill={colors.fillMed} stroke={colors.accent} strokeWidth={swStrong * 1.2} />
            <rect x="512" y="42" width="444" height="306" rx="14" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="44" y="372" width="444" height="306" rx="14" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="512" y="372" width="444" height="306" rx="14" fill="none" stroke={colors.strong} strokeWidth={sw} />
          </svg>
        );

      case "checklist":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {Array.from({ length: mini ? 8 : 17 }).map((_, i) => {
              const y = 58 + i * (mini ? 80 : 39);
              return (
                <g key={i}>
                  <rect x="52" y={y - 16} width="20" height="20" rx="5" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
                  <line x1="88" y1={y + 4} x2="948" y2={y + 4} stroke={colors.line} strokeWidth={sw} />
                </g>
              );
            })}
          </svg>
        );

      case "habit-tracker":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="44" width="920" height="632" rx="10" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="40" y="44" width="920" height="52" fill={colors.fillMed} />
            <line x1="252" y1="44" x2="252" y2="676" stroke={colors.accent} strokeWidth={swStrong} />
            {Array.from({ length: mini ? 10 : 31 }).map((_, c) => {
              const cols = mini ? 10 : 31;
              const x = 252 + (c * 708) / cols;
              return <line key={`c${c}`} x1={x} y1="96" x2={x} y2="676" stroke={colors.line} strokeWidth={sw * 0.65} />;
            })}
            {Array.from({ length: mini ? 7 : 14 }).map((_, r) => {
              const rows = mini ? 7 : 14;
              const y = 96 + (r * 580) / rows;
              return <line key={`r${r}`} x1="40" y1={y} x2="960" y2={y} stroke={colors.line} strokeWidth={sw} />;
            })}
          </svg>
        );

      case "meeting-notes":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="34" width="912" height="84" rx="10" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            {Array.from({ length: mini ? 7 : 14 }).map((_, i) => (
              <line key={i} x1="44" y1={154 + i * (mini ? 50 : 28)} x2="956" y2={154 + i * (mini ? 50 : 28)} stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="44" y="556" width="912" height="128" rx="10" fill={colors.fillSoft} stroke={colors.accent} strokeWidth={swStrong} />
          </svg>
        );

      case "okr-goal-planner":
      case "feasibility-study":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {[0, 1, 2].map((i) => {
              const y = 42 + i * 218;
              return (
                <g key={i}>
                  <rect x="44" y={y} width="912" height="196" rx="12" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
                  <line x1="44" y1={y + 46} x2="956" y2={y + 46} stroke={colors.accent} strokeWidth={sw} />
                  <rect x="760" y={y + 16} width="174" height="14" rx="7" fill={colors.fillMed} stroke={colors.strong} strokeWidth={sw * 0.8} />
                </g>
              );
            })}
          </svg>
        );

      case "project-kanban":
      case "sales-pipeline":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {[0, 1, 2, 3].map((i) => {
              const x = 36 + i * 236;
              return (
                <g key={i}>
                  <rect x={x} y="42" width="220" height="636" rx="12" fill={i % 2 === 0 ? colors.fillSoft : "none"} stroke={colors.strong} strokeWidth={swStrong} />
                  <rect x={x} y="42" width="220" height="48" rx="12" fill={colors.fillMed} />
                  <line x1={x} y1="90" x2={x + 220} y2="90" stroke={colors.accent} strokeWidth={sw} />
                </g>
              );
            })}
          </svg>
        );

      case "meal-planner":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="36" y="40" width="668" height="640" rx="10" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            {[1, 2, 3].map((c) => (
              <line key={c} x1={36 + c * 167} y1="40" x2={36 + c * 167} y2="680" stroke={colors.line} strokeWidth={sw} />
            ))}
            {Array.from({ length: 6 }).map((_, r) => (
              <line key={r} x1="36" y1={131 + r * 91} x2="704" y2={131 + r * 91} stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="726" y="40" width="238" height="640" rx="10" fill={colors.fillSoft} stroke={colors.accent} strokeWidth={swStrong} />
          </svg>
        );

      case "budget-tracker":
      case "client-crm-log":
      case "invoice-quote":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="34" width="920" height="68" rx="8" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="40" y="122" width="920" height="480" rx="8" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            {[240, 560, 740].map((x) => (
              <line key={x} x1={x} y1="122" x2={x} y2="602" stroke={colors.line} strokeWidth={sw} />
            ))}
            {Array.from({ length: mini ? 7 : 12 }).map((_, i) => (
              <line key={i} x1="40" y1={162 + i * (mini ? 62 : 36)} x2="960" y2={162 + i * (mini ? 62 : 36)} stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="640" y="618" width="320" height="62" rx="10" fill={colors.fillSoft} stroke={colors.accent} strokeWidth={swStrong} />
          </svg>
        );

      case "travel-itinerary":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="34" width="446" height="128" rx="10" fill={colors.fillSoft} stroke={colors.accent} strokeWidth={swStrong} />
            <rect x="514" y="34" width="446" height="128" rx="10" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="40" y="184" width="600" height="496" rx="10" fill="none" stroke={colors.strong} strokeWidth={sw} />
            <rect x="664" y="184" width="296" height="496" rx="10" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
          </svg>
        );

      // ========== 5. JOURNALING & WELLNESS (12) ==========
      case "gratitude-journal":
      case "daily-reflection":
      case "weekly-review":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="36" width="444" height="308" rx="16" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
            <rect x="512" y="36" width="444" height="308" rx="16" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
            <rect x="44" y="370" width="912" height="314" rx="16" fill="none" stroke={colors.accent} strokeWidth={swStrong} />
          </svg>
        );

      case "mood-tracker":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet">
            {Array.from({ length: 31 }).map((_, i) => {
              const col = i % 7;
              const row = Math.floor(i / 7);
              const cx = 140 + col * 120;
              const cy = 112 + row * 122;
              return (
                <circle key={i} cx={cx} cy={cy} r="38" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
              );
            })}
          </svg>
        );

      case "sleep-log":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="112" y="48" width="844" height="624" rx="8" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            {Array.from({ length: 12 }).map((_, c) => (
              <line key={c} x1={112 + (c + 1) * (844 / 12)} y1="48" x2={112 + (c + 1) * (844 / 12)} y2="672" stroke={colors.line} strokeWidth={sw} />
            ))}
            {Array.from({ length: mini ? 7 : 15 }).map((_, r) => {
              const rows = mini ? 7 : 15;
              const y = 48 + (r * 624) / rows;
              return <line key={r} x1="44" y1={y} x2="956" y2={y} stroke={colors.line} strokeWidth={sw} />;
            })}
          </svg>
        );

      case "water-intake":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet">
            {Array.from({ length: mini ? 5 : 10 }).map((_, r) =>
              Array.from({ length: 8 }).map((__, c) => {
                const x = 148 + c * 96;
                const y = (mini ? 92 : 60) + r * (mini ? 120 : 62);
                return (
                  <path key={`${r}-${c}`} d={`M ${x} ${y} Q ${x - 16} ${y + 24} ${x} ${y + 34} Q ${x + 16} ${y + 24} ${x} ${y} Z`} fill={colors.fillSoft} stroke={colors.accent} strokeWidth={sw} />
                );
              })
            )}
          </svg>
        );

      case "fitness-log":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="34" width="920" height="58" rx="8" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            {[290, 440, 590, 740].map((x) => (
              <line key={x} x1={x} y1="112" x2={x} y2="682" stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="40" y="112" width="920" height="570" rx="8" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            {Array.from({ length: mini ? 7 : 13 }).map((_, i) => (
              <line key={i} x1="40" y1={154 + i * (mini ? 74 : 40)} x2="960" y2={154 + i * (mini ? 74 : 40)} stroke={colors.line} strokeWidth={sw} />
            ))}
          </svg>
        );

      case "dream-journal":
        return (
          <>
            {renderRuledSvg(step * 1.1)}
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet">
              <rect x="34" y="34" width="932" height="652" rx="22" fill="none" stroke={colors.accent} strokeWidth={sw} />
              <circle cx="910" cy="84" r="22" fill={colors.fillMed} stroke={colors.accent} strokeWidth={swStrong} />
            </svg>
          </>
        );

      case "reading-watchlist":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {Array.from({ length: mini ? 4 : 6 }).map((_, r) =>
              Array.from({ length: 2 }).map((__, c) => {
                const x = 44 + c * 468;
                const y = 40 + r * (mini ? 162 : 108);
                return (
                  <g key={`${r}-${c}`}>
                    <rect x={x} y={y} width="444" height={mini ? 136 : 90} rx="12" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
                    {[0, 1, 2, 3, 4].map((st) => (
                      <circle key={st} cx={x + 332 + st * 22} cy={y + (mini ? 104 : 66)} r="6" fill="none" stroke={colors.accent} strokeWidth={sw} />
                    ))}
                  </g>
                );
              })
            )}
          </svg>
        );

      case "recipe-card":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="36" width="920" height="86" rx="12" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="40" y="144" width="320" height="538" rx="12" fill={colors.fillSoft} stroke={colors.accent} strokeWidth={swStrong} />
            <rect x="384" y="144" width="576" height="538" rx="12" fill="none" stroke={colors.strong} strokeWidth={sw} />
            {Array.from({ length: mini ? 7 : 13 }).map((_, i) => (
              <line key={i} x1="406" y1={188 + i * (mini ? 68 : 37)} x2="938" y2={188 + i * (mini ? 68 : 37)} stroke={colors.line} strokeWidth={sw} />
            ))}
          </svg>
        );

      // ========== 6. ART, DESIGN & COMICS (12) ==========
      case "storyboard-6":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            {Array.from({ length: 6 }).map((_, i) => {
              const col = i % 3;
              const row = Math.floor(i / 3);
              const x = 40 + col * 316;
              const y = 44 + row * 336;
              return (
                <g key={i}>
                  <rect x={x} y={y} width="288" height="196" rx="6" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong * 1.1} />
                  <line x1={x} y1={y + 226} x2={x + 288} y2={y + 226} stroke={colors.line} strokeWidth={sw} />
                  <line x1={x} y1={y + 258} x2={x + 288} y2={y + 258} stroke={colors.line} strokeWidth={sw} />
                </g>
              );
            })}
          </svg>
        );

      case "comic-manga":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="36" width="590" height="218" fill="none" stroke={colors.strong} strokeWidth={swStrong * 1.5} />
            <rect x="650" y="36" width="310" height="218" fill="none" stroke={colors.strong} strokeWidth={swStrong * 1.5} />
            <polygon points="40,276 470,276 410,492 40,492" fill="none" stroke={colors.strong} strokeWidth={swStrong * 1.5} />
            <polygon points="490,276 960,276 960,492 430,492" fill="none" stroke={colors.strong} strokeWidth={swStrong * 1.5} />
            <rect x="40" y="514" width="920" height="170" fill="none" stroke={colors.strong} strokeWidth={swStrong * 1.5} />
          </svg>
        );

      case "lettering-practice":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <pattern id={`${uid}-let`} width="44" height={step * 1.4} patternUnits="userSpaceOnUse" patternTransform={patternTransform}>
                <line x1="0" y1={step * 0.25} x2="44" y2={step * 0.25} stroke={colors.dash} strokeWidth={sw * 0.75} strokeDasharray="3 3" />
                <line x1="0" y1={step * 0.85} x2="44" y2={step * 0.85} stroke={colors.accent} strokeWidth={swStrong} />
                <line x1="0" y1={step * 1.4} x2="44" y2={step * 1.4} stroke={colors.line} strokeWidth={sw} />
                <line x1="22" y1="0" x2="0" y2={step * 1.4} stroke={colors.dash} strokeWidth={sw * 0.65} />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${uid}-let)`} />
          </svg>
        );

      case "pixel-art-grid":
        return renderGridSvg(Math.max(5, step * 0.5));

      case "mandala-radial":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet">
            {[40, 85, 130, 175, 220, 265, 310].map((r, i) => (
              <circle key={r} cx="500" cy="360" r={r} fill="none" stroke={i % 2 === 0 ? colors.strong : colors.line} strokeWidth={sw} />
            ))}
            {Array.from({ length: 24 }).map((_, i) => {
              const rad = (i * 15 * Math.PI) / 180;
              return <line key={i} x1="500" y1="360" x2={500 + Math.cos(rad) * 320} y2={360 + Math.sin(rad) * 320} stroke={i % 3 === 0 ? colors.accent : colors.dash} strokeWidth={sw * 0.75} />;
            })}
          </svg>
        );

      case "logo-design-grid":
        return (
          <>
            {renderGridSvg(step * 0.7)}
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet">
              <circle cx="500" cy="360" r="240" fill="none" stroke={colors.accent} strokeWidth={swStrong} />
              <circle cx="500" cy="360" r="148" fill="none" stroke={colors.accent} strokeWidth={sw} />
              <circle cx="500" cy="360" r="92" fill="none" stroke={colors.strong} strokeWidth={sw} />
              <line x1="260" y1="120" x2="740" y2="600" stroke={colors.dash} strokeWidth={sw} />
              <line x1="740" y1="120" x2="260" y2="600" stroke={colors.dash} strokeWidth={sw} />
            </svg>
          </>
        );

      case "origami-fold":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet">
            <rect x="220" y="80" width="560" height="560" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong * 1.2} />
            <line x1="220" y1="80" x2="780" y2="640" stroke={colors.accent} strokeWidth={sw} strokeDasharray="8 6" />
            <line x1="780" y1="80" x2="220" y2="640" stroke={colors.accent} strokeWidth={sw} strokeDasharray="8 6" />
            <line x1="500" y1="80" x2="500" y2="640" stroke={colors.strong} strokeWidth={sw} strokeDasharray="5 5" />
            <line x1="220" y1="360" x2="780" y2="360" stroke={colors.strong} strokeWidth={sw} strokeDasharray="5 5" />
            <polygon points="500,80 780,360 500,640 220,360" fill="none" stroke={colors.dash} strokeWidth={sw} strokeDasharray="4 4" />
          </svg>
        );

      case "animation-keyframe":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <circle cx="380" cy="40" r="10" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="470" y="32" width="60" height="16" rx="8" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            <circle cx="620" cy="40" r="10" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="48" y="82" width="904" height="596" rx="8" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            <line x1="48" y1="380" x2="952" y2="380" stroke={colors.dash} strokeWidth={sw} strokeDasharray="6 6" />
            <line x1="500" y1="82" x2="500" y2="678" stroke={colors.dash} strokeWidth={sw} strokeDasharray="6 6" />
          </svg>
        );

      // ========== 7. BUSINESS & ENTREPRENEURSHIP (10) ==========
      case "swot-analysis":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="40" y="40" width="446" height="310" rx="14" fill={colors.fillMed} stroke={colors.accent} strokeWidth={swStrong} />
            <rect x="514" y="40" width="446" height="310" rx="14" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="40" y="370" width="446" height="310" rx="14" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="514" y="370" width="446" height="310" rx="14" fill="none" stroke={colors.margin} strokeWidth={swStrong} />
          </svg>
        );

      case "content-calendar":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="36" y="40" width="928" height="58" rx="8" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="36" y="114" width="928" height="568" rx="8" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            {Array.from({ length: 6 }).map((_, c) => (
              <line key={`c${c}`} x1={36 + (c + 1) * (928 / 7)} y1="114" x2={36 + (c + 1) * (928 / 7)} y2="682" stroke={colors.line} strokeWidth={sw} />
            ))}
            {Array.from({ length: 4 }).map((_, r) => (
              <line key={`r${r}`} x1="36" y1={114 + (r + 1) * (568 / 5)} x2="964" y2={114 + (r + 1) * (568 / 5)} stroke={colors.line} strokeWidth={sw} />
            ))}
          </svg>
        );

      case "startup-idea-canvas":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="36" y="36" width="300" height="310" rx="10" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="350" y="36" width="300" height="310" rx="10" fill={colors.fillMed} stroke={colors.accent} strokeWidth={swStrong} />
            <rect x="664" y="36" width="300" height="310" rx="10" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="36" y="364" width="454" height="320" rx="10" fill="none" stroke={colors.strong} strokeWidth={sw} />
            <rect x="510" y="364" width="454" height="320" rx="10" fill="none" stroke={colors.strong} strokeWidth={sw} />
          </svg>
        );

      case "business-model-canvas":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="32" y="36" width="936" height="648" rx="8" fill="none" stroke={colors.strong} strokeWidth={swStrong * 1.2} />
            {[219, 406, 594, 781].map((x) => (
              <line key={x} x1={x} y1="36" x2={x} y2="516" stroke={colors.strong} strokeWidth={swStrong} />
            ))}
            <line x1="219" y1="276" x2="406" y2="276" stroke={colors.line} strokeWidth={sw} />
            <line x1="594" y1="276" x2="781" y2="276" stroke={colors.line} strokeWidth={sw} />
            <line x1="32" y1="516" x2="968" y2="516" stroke={colors.accent} strokeWidth={swStrong} />
            <line x1="500" y1="516" x2="500" y2="684" stroke={colors.strong} strokeWidth={swStrong} />
          </svg>
        );

      case "board-minutes":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="44" y="36" width="912" height="80" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <line x1="44" y1="136" x2="956" y2="136" stroke={colors.accent} strokeWidth={swStrong * 1.2} />
            <line x1="240" y1="158" x2="240" y2="594" stroke={colors.line} strokeWidth={sw} />
            {Array.from({ length: mini ? 7 : 13 }).map((_, i) => (
              <line key={i} x1="44" y1={184 + i * (mini ? 56 : 31)} x2="956" y2={184 + i * (mini ? 56 : 31)} stroke={colors.line} strokeWidth={sw} />
            ))}
            <rect x="44" y="610" width="912" height="72" rx="8" fill={colors.fillSoft} stroke={colors.strong} strokeWidth={sw} />
          </svg>
        );

      case "product-roadmap":
        return (
          <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1000 720" preserveAspectRatio="none">
            <rect x="36" y="40" width="928" height="52" fill={colors.fillMed} stroke={colors.strong} strokeWidth={swStrong} />
            <rect x="36" y="92" width="928" height="588" fill="none" stroke={colors.strong} strokeWidth={swStrong} />
            {[220, 406, 592, 778].map((x) => (
              <line key={x} x1={x} y1="40" x2={x} y2="680" stroke={colors.accent} strokeWidth={sw} strokeDasharray="4 4" />
            ))}
            {Array.from({ length: 6 }).map((_, r) => (
              <line key={r} x1="36" y1={176 + r * 84} x2="964" y2={176 + r * 84} stroke={colors.line} strokeWidth={sw} />
            ))}
          </svg>
        );

      default:
        return renderRuledSvg(step);
    }
  };

  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 pointer-events-none overflow-hidden ${className}`}
      style={{ backgroundColor: bg }}
    >
      {renderTextureOverlay()}
      {renderPattern()}
    </div>
  );
});

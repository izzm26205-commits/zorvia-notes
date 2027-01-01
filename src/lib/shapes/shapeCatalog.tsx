"use client";

import React from "react";

export type ShapeCategory = "2d" | "3d" | "math";

export type ShapeKind =
  // 2D (26)
  | "line"
  | "arrow"
  | "doubleArrow"
  | "dashedLine"
  | "square"
  | "rectangle"
  | "roundedRect"
  | "rightTriangle"
  | "equilateralTriangle"
  | "isoscelesTriangle"
  | "circle"
  | "ellipse"
  | "rhombus"
  | "parallelogram"
  | "trapezoid"
  | "pentagon"
  | "hexagon"
  | "heptagon"
  | "octagon"
  | "star5"
  | "star6"
  | "heart"
  | "crescent"
  | "cloud"
  | "check"
  | "cross"
  // 3D (8)
  | "cube"
  | "cuboid"
  | "cylinder"
  | "cone"
  | "sphere"
  | "triangularPyramid"
  | "squarePyramid"
  | "triangularPrism"
  // Math axes & angles (4)
  | "xyAxes"
  | "xyzAxes"
  | "rightAngle"
  | "acuteAngle";

export interface ShapeDefinition {
  kind: ShapeKind;
  category: ShapeCategory;
  nameAr: string;
  nameEn: string;
  defaultWidth: number;
  defaultHeight: number;
  supportsFill: boolean;
  isFree: true;
}

export const SHAPE_CATEGORIES: {
  id: ShapeCategory;
  nameAr: string;
  nameEn: string;
}[] = [
  { id: "2d", nameAr: "أشكال 2D", nameEn: "2D Shapes" },
  { id: "3d", nameAr: "مجسمات 3D", nameEn: "3D Shapes" },
  { id: "math", nameAr: "محاور وزوايا", nameEn: "Axes & Angles" },
];

export const SHAPE_CATALOG: ShapeDefinition[] = [
  // ── 2D Shapes (26) ──
  {
    kind: "line",
    category: "2d",
    nameAr: "خط مستقيم",
    nameEn: "Line",
    defaultWidth: 160,
    defaultHeight: 48,
    supportsFill: false,
    isFree: true,
  },
  {
    kind: "arrow",
    category: "2d",
    nameAr: "سهم أحادي",
    nameEn: "Arrow",
    defaultWidth: 160,
    defaultHeight: 56,
    supportsFill: false,
    isFree: true,
  },
  {
    kind: "doubleArrow",
    category: "2d",
    nameAr: "سهم مزدوج",
    nameEn: "Double Arrow",
    defaultWidth: 170,
    defaultHeight: 56,
    supportsFill: false,
    isFree: true,
  },
  {
    kind: "dashedLine",
    category: "2d",
    nameAr: "خط متقطع",
    nameEn: "Dashed Line",
    defaultWidth: 160,
    defaultHeight: 48,
    supportsFill: false,
    isFree: true,
  },
  {
    kind: "square",
    category: "2d",
    nameAr: "مربع",
    nameEn: "Square",
    defaultWidth: 120,
    defaultHeight: 120,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "rectangle",
    category: "2d",
    nameAr: "مستطيل",
    nameEn: "Rectangle",
    defaultWidth: 160,
    defaultHeight: 100,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "roundedRect",
    category: "2d",
    nameAr: "مستطيل دائري",
    nameEn: "Rounded Rect",
    defaultWidth: 160,
    defaultHeight: 100,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "rightTriangle",
    category: "2d",
    nameAr: "مثلث قائم",
    nameEn: "Right Triangle",
    defaultWidth: 130,
    defaultHeight: 120,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "equilateralTriangle",
    category: "2d",
    nameAr: "مثلث متساوي الأضلاع",
    nameEn: "Equilateral Tri",
    defaultWidth: 132,
    defaultHeight: 116,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "isoscelesTriangle",
    category: "2d",
    nameAr: "مثلث متساوي الساقين",
    nameEn: "Isosceles Tri",
    defaultWidth: 110,
    defaultHeight: 136,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "circle",
    category: "2d",
    nameAr: "دائرة",
    nameEn: "Circle",
    defaultWidth: 120,
    defaultHeight: 120,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "ellipse",
    category: "2d",
    nameAr: "بيضاوي",
    nameEn: "Ellipse",
    defaultWidth: 160,
    defaultHeight: 100,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "rhombus",
    category: "2d",
    nameAr: "معين",
    nameEn: "Rhombus",
    defaultWidth: 128,
    defaultHeight: 128,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "parallelogram",
    category: "2d",
    nameAr: "متوازي أضلاع",
    nameEn: "Parallelogram",
    defaultWidth: 160,
    defaultHeight: 100,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "trapezoid",
    category: "2d",
    nameAr: "شبه منحرف",
    nameEn: "Trapezoid",
    defaultWidth: 160,
    defaultHeight: 100,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "pentagon",
    category: "2d",
    nameAr: "خماسي",
    nameEn: "Pentagon",
    defaultWidth: 128,
    defaultHeight: 122,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "hexagon",
    category: "2d",
    nameAr: "سداسي",
    nameEn: "Hexagon",
    defaultWidth: 132,
    defaultHeight: 118,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "heptagon",
    category: "2d",
    nameAr: "سباعي",
    nameEn: "Heptagon",
    defaultWidth: 128,
    defaultHeight: 126,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "octagon",
    category: "2d",
    nameAr: "ثماني",
    nameEn: "Octagon",
    defaultWidth: 126,
    defaultHeight: 126,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "star5",
    category: "2d",
    nameAr: "نجمة خماسية",
    nameEn: "5-Point Star",
    defaultWidth: 130,
    defaultHeight: 126,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "star6",
    category: "2d",
    nameAr: "نجمة سداسية",
    nameEn: "6-Point Star",
    defaultWidth: 130,
    defaultHeight: 130,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "heart",
    category: "2d",
    nameAr: "قلب",
    nameEn: "Heart",
    defaultWidth: 128,
    defaultHeight: 120,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "crescent",
    category: "2d",
    nameAr: "هلال",
    nameEn: "Crescent",
    defaultWidth: 120,
    defaultHeight: 120,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "cloud",
    category: "2d",
    nameAr: "سحابة",
    nameEn: "Cloud",
    defaultWidth: 164,
    defaultHeight: 112,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "check",
    category: "2d",
    nameAr: "علامة صح",
    nameEn: "Checkmark",
    defaultWidth: 100,
    defaultHeight: 100,
    supportsFill: false,
    isFree: true,
  },
  {
    kind: "cross",
    category: "2d",
    nameAr: "علامة خطأ",
    nameEn: "Cross / X",
    defaultWidth: 100,
    defaultHeight: 100,
    supportsFill: false,
    isFree: true,
  },

  // ── 3D Shapes (8) ──
  {
    kind: "cube",
    category: "3d",
    nameAr: "مكعب",
    nameEn: "Cube",
    defaultWidth: 136,
    defaultHeight: 136,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "cuboid",
    category: "3d",
    nameAr: "متوازي مستطيلات",
    nameEn: "Cuboid",
    defaultWidth: 176,
    defaultHeight: 120,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "cylinder",
    category: "3d",
    nameAr: "أسطوانة",
    nameEn: "Cylinder",
    defaultWidth: 118,
    defaultHeight: 150,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "cone",
    category: "3d",
    nameAr: "مخروط",
    nameEn: "Cone",
    defaultWidth: 126,
    defaultHeight: 150,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "sphere",
    category: "3d",
    nameAr: "كرة",
    nameEn: "Sphere",
    defaultWidth: 130,
    defaultHeight: 130,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "triangularPyramid",
    category: "3d",
    nameAr: "هرم ثلاثي",
    nameEn: "Triangular Pyramid",
    defaultWidth: 136,
    defaultHeight: 140,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "squarePyramid",
    category: "3d",
    nameAr: "هرم رباعي",
    nameEn: "Square Pyramid",
    defaultWidth: 140,
    defaultHeight: 140,
    supportsFill: true,
    isFree: true,
  },
  {
    kind: "triangularPrism",
    category: "3d",
    nameAr: "منشور ثلاثي",
    nameEn: "Triangular Prism",
    defaultWidth: 164,
    defaultHeight: 124,
    supportsFill: true,
    isFree: true,
  },

  // ── Math Axes & Angles (4) ──
  {
    kind: "xyAxes",
    category: "math",
    nameAr: "محاور (X-Y)",
    nameEn: "X-Y Axes",
    defaultWidth: 164,
    defaultHeight: 164,
    supportsFill: false,
    isFree: true,
  },
  {
    kind: "xyzAxes",
    category: "math",
    nameAr: "محاور (X-Y-Z)",
    nameEn: "X-Y-Z Axes",
    defaultWidth: 168,
    defaultHeight: 168,
    supportsFill: false,
    isFree: true,
  },
  {
    kind: "rightAngle",
    category: "math",
    nameAr: "زاوية قائمة (90°)",
    nameEn: "Right Angle",
    defaultWidth: 128,
    defaultHeight: 128,
    supportsFill: false,
    isFree: true,
  },
  {
    kind: "acuteAngle",
    category: "math",
    nameAr: "زاوية حادة / منفرجة",
    nameEn: "Acute/Obtuse Angle",
    defaultWidth: 144,
    defaultHeight: 120,
    supportsFill: false,
    isFree: true,
  },
];

export function getShapeDefinition(kind: ShapeKind): ShapeDefinition {
  return (
    SHAPE_CATALOG.find((s) => s.kind === kind) ?? SHAPE_CATALOG[0]
  );
}

function regularPolygonPoints(
  sides: number,
  cx = 50,
  cy = 50,
  r = 40,
  rotationDeg = -90
): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = ((rotationDeg + (360 / sides) * i) * Math.PI) / 180;
    pts.push(
      `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`
    );
  }
  return pts.join(" ");
}

function starPoints(
  spikes: number,
  outerR = 42,
  innerR = 18,
  cx = 50,
  cy = 50
): string {
  const pts: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = ((-90 + (180 / spikes) * i) * Math.PI) / 180;
    pts.push(
      `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`
    );
  }
  return pts.join(" ");
}

export interface RenderShapeOptions {
  stroke: string;
  strokeWidth: number;
  filled: boolean;
  fillOpacity?: number;
}

/**
 * Pure normalized SVG vector renderer inside a `0 0 100 100` viewBox.
 * Uses `vectorEffect="non-scaling-stroke"` so stroke thickness stays crisp at any scale.
 */
export function renderShapeSvgElements(
  kind: ShapeKind,
  opts: RenderShapeOptions
): React.ReactNode {
  const { stroke, strokeWidth, filled, fillOpacity = 0.22 } = opts;
  const fill = filled ? stroke : "none";
  const fOp = filled ? fillOpacity : undefined;
  const softFill = filled ? stroke : "none";
  const common = {
    stroke,
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    vectorEffect: "non-scaling-stroke" as const,
  };

  switch (kind) {
    // ── 2D ──
    case "line":
      return <line x1="8" y1="50" x2="92" y2="50" {...common} />;
    case "arrow":
      return (
        <>
          <line x1="8" y1="50" x2="88" y2="50" {...common} />
          <polyline points="72,30 92,50 72,70" fill="none" {...common} />
        </>
      );
    case "doubleArrow":
      return (
        <>
          <line x1="12" y1="50" x2="88" y2="50" {...common} />
          <polyline points="28,30 8,50 28,70" fill="none" {...common} />
          <polyline points="72,30 92,50 72,70" fill="none" {...common} />
        </>
      );
    case "dashedLine":
      return (
        <line
          x1="8"
          y1="50"
          x2="92"
          y2="50"
          strokeDasharray="8 6"
          {...common}
        />
      );
    case "square":
      return (
        <rect
          x="14"
          y="14"
          width="72"
          height="72"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "rectangle":
      return (
        <rect
          x="8"
          y="20"
          width="84"
          height="60"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "roundedRect":
      return (
        <rect
          x="8"
          y="20"
          width="84"
          height="60"
          rx="16"
          ry="16"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "rightTriangle":
      return (
        <>
          <polygon
            points="16,14 16,86 86,86"
            fill={fill}
            fillOpacity={fOp}
            {...common}
          />
          <polyline
            points="16,74 28,74 28,86"
            fill="none"
            strokeOpacity="0.65"
            {...common}
          />
        </>
      );
    case "equilateralTriangle":
      return (
        <polygon
          points="50,12 90,84 10,84"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "isoscelesTriangle":
      return (
        <polygon
          points="50,8 82,88 18,88"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "circle":
      return (
        <circle
          cx="50"
          cy="50"
          r="39"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "ellipse":
      return (
        <ellipse
          cx="50"
          cy="50"
          rx="42"
          ry="28"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "rhombus":
      return (
        <polygon
          points="50,10 88,50 50,90 12,50"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "parallelogram":
      return (
        <polygon
          points="24,22 92,22 76,78 8,78"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "trapezoid":
      return (
        <polygon
          points="26,22 74,22 92,78 8,78"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "pentagon":
      return (
        <polygon
          points={regularPolygonPoints(5, 50, 52, 40)}
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "hexagon":
      return (
        <polygon
          points={regularPolygonPoints(6, 50, 50, 41, 0)}
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "heptagon":
      return (
        <polygon
          points={regularPolygonPoints(7, 50, 52, 40)}
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "octagon":
      return (
        <polygon
          points={regularPolygonPoints(8, 50, 50, 40, -22.5)}
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "star5":
      return (
        <polygon
          points={starPoints(5, 42, 18, 50, 52)}
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "star6":
      return (
        <polygon
          points={starPoints(6, 42, 22, 50, 50)}
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "heart":
      return (
        <path
          d="M50 85 C50 85 12 60 12 34 C12 20 22 12 34 12 C42 12 48 17 50 23 C52 17 58 12 66 12 C78 12 88 20 88 34 C88 60 50 85 50 85 Z"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "crescent":
      return (
        <path
          d="M64 14 A36 36 0 1 0 82 74 A28 28 0 1 1 64 14 Z"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "cloud":
      return (
        <path
          d="M28 76 H74 A17 17 0 0 0 74 42 A22 22 0 0 0 34 36 A18 18 0 0 0 28 76 Z"
          fill={fill}
          fillOpacity={fOp}
          {...common}
        />
      );
    case "check":
      return <polyline points="16,54 39,77 84,24" fill="none" {...common} />;
    case "cross":
      return (
        <>
          <line x1="20" y1="20" x2="80" y2="80" {...common} />
          <line x1="80" y1="20" x2="20" y2="80" {...common} />
        </>
      );

    // ── 3D Shapes ──
    case "cube":
      return (
        <>
          {/* Back hidden edges */}
          <line
            x1="34"
            y1="14"
            x2="34"
            y2="62"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          <line
            x1="34"
            y1="62"
            x2="86"
            y2="62"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          <line
            x1="14"
            y1="82"
            x2="34"
            y2="62"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          {/* Front face */}
          <rect
            x="14"
            y="34"
            width="52"
            height="48"
            fill={softFill}
            fillOpacity={filled ? fillOpacity : undefined}
            {...common}
          />
          {/* Top face */}
          <polygon
            points="14,34 34,14 86,14 66,34"
            fill={softFill}
            fillOpacity={filled ? fillOpacity * 0.65 : undefined}
            {...common}
          />
          {/* Right face */}
          <polygon
            points="66,34 86,14 86,62 66,82"
            fill={softFill}
            fillOpacity={filled ? fillOpacity * 1.35 : undefined}
            {...common}
          />
        </>
      );
    case "cuboid":
      return (
        <>
          {/* Hidden edges */}
          <line
            x1="28"
            y1="20"
            x2="28"
            y2="60"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          <line
            x1="28"
            y1="60"
            x2="92"
            y2="60"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          <line
            x1="8"
            y1="80"
            x2="28"
            y2="60"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          {/* Front face */}
          <rect
            x="8"
            y="40"
            width="64"
            height="40"
            fill={softFill}
            fillOpacity={filled ? fillOpacity : undefined}
            {...common}
          />
          {/* Top face */}
          <polygon
            points="8,40 28,20 92,20 72,40"
            fill={softFill}
            fillOpacity={filled ? fillOpacity * 0.65 : undefined}
            {...common}
          />
          {/* Right face */}
          <polygon
            points="72,40 92,20 92,60 72,80"
            fill={softFill}
            fillOpacity={filled ? fillOpacity * 1.35 : undefined}
            {...common}
          />
        </>
      );
    case "cylinder":
      return (
        <>
          <path
            d="M18 22 V78 A32 12 0 0 0 82 78 V22"
            fill={softFill}
            fillOpacity={filled ? fillOpacity : undefined}
            {...common}
          />
          <ellipse
            cx="50"
            cy="22"
            rx="32"
            ry="12"
            fill={softFill}
            fillOpacity={filled ? fillOpacity * 0.65 : undefined}
            {...common}
          />
          <path
            d="M18 78 A32 12 0 0 1 82 78"
            fill="none"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
        </>
      );
    case "cone":
      return (
        <>
          <path
            d="M50 12 L16 78 A34 11 0 0 0 84 78 Z"
            fill={softFill}
            fillOpacity={filled ? fillOpacity : undefined}
            {...common}
          />
          <path
            d="M16 78 A34 11 0 0 1 84 78"
            fill="none"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
        </>
      );
    case "sphere":
      return (
        <>
          <circle
            cx="50"
            cy="50"
            r="38"
            fill={softFill}
            fillOpacity={filled ? fillOpacity : undefined}
            {...common}
          />
          <path
            d="M12 50 A38 14 0 0 0 88 50"
            fill="none"
            strokeOpacity="0.85"
            {...common}
          />
          <path
            d="M12 50 A38 14 0 0 1 88 50"
            fill="none"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          <ellipse
            cx="50"
            cy="50"
            rx="15"
            ry="38"
            fill="none"
            strokeOpacity="0.45"
            {...common}
          />
        </>
      );
    case "triangularPyramid":
      return (
        <>
          <polygon
            points="50,12 14,78 52,88"
            fill={softFill}
            fillOpacity={filled ? fillOpacity : undefined}
            {...common}
          />
          <polygon
            points="50,12 52,88 86,68"
            fill={softFill}
            fillOpacity={filled ? fillOpacity * 1.3 : undefined}
            {...common}
          />
          <line
            x1="14"
            y1="78"
            x2="86"
            y2="68"
            strokeDasharray="4 4"
            strokeOpacity="0.5"
            {...common}
          />
        </>
      );
    case "squarePyramid":
      return (
        <>
          <polygon
            points="50,12 12,78 56,88"
            fill={softFill}
            fillOpacity={filled ? fillOpacity : undefined}
            {...common}
          />
          <polygon
            points="50,12 56,88 88,68"
            fill={softFill}
            fillOpacity={filled ? fillOpacity * 1.3 : undefined}
            {...common}
          />
          <line
            x1="12"
            y1="78"
            x2="42"
            y2="58"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          <line
            x1="42"
            y1="58"
            x2="88"
            y2="68"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          <line
            x1="50"
            y1="12"
            x2="42"
            y2="58"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
        </>
      );
    case "triangularPrism":
      return (
        <>
          <line
            x1="40"
            y1="62"
            x2="90"
            y2="62"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          <line
            x1="10"
            y1="80"
            x2="40"
            y2="62"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          <line
            x1="34"
            y1="26"
            x2="40"
            y2="62"
            strokeDasharray="4 4"
            strokeOpacity="0.45"
            {...common}
          />
          {/* Front triangle */}
          <polygon
            points="10,80 34,26 60,80"
            fill={softFill}
            fillOpacity={filled ? fillOpacity : undefined}
            {...common}
          />
          {/* Side face */}
          <polygon
            points="34,26 66,18 90,62 60,80"
            fill={softFill}
            fillOpacity={filled ? fillOpacity * 1.25 : undefined}
            {...common}
          />
        </>
      );

    // ── Math Axes & Angles ──
    case "xyAxes":
      return (
        <>
          {/* X axis */}
          <line x1="8" y1="50" x2="92" y2="50" {...common} />
          <polyline points="82,42 92,50 82,58" fill="none" {...common} />
          {/* Y axis */}
          <line x1="50" y1="92" x2="50" y2="8" {...common} />
          <polyline points="42,18 50,8 58,18" fill="none" {...common} />
          {/* Tick marks */}
          {[22, 36, 64, 78].map((t) => (
            <React.Fragment key={t}>
              <line x1={t} y1="47" x2={t} y2="53" strokeOpacity="0.65" {...common} />
              <line x1="47" y1={t} x2="53" y2={t} strokeOpacity="0.65" {...common} />
            </React.Fragment>
          ))}
          <text
            x="90"
            y="38"
            fontSize="11"
            fontWeight="bold"
            fill={stroke}
            textAnchor="middle"
          >
            X
          </text>
          <text
            x="63"
            y="14"
            fontSize="11"
            fontWeight="bold"
            fill={stroke}
            textAnchor="middle"
          >
            Y
          </text>
        </>
      );
    case "xyzAxes":
      return (
        <>
          {/* Y (up) */}
          <line x1="50" y1="56" x2="50" y2="8" {...common} />
          <polyline points="43,18 50,8 57,18" fill="none" {...common} />
          {/* X (right) */}
          <line x1="50" y1="56" x2="92" y2="56" {...common} />
          <polyline points="82,49 92,56 82,63" fill="none" {...common} />
          {/* Z (diagonal down-left) */}
          <line x1="50" y1="56" x2="14" y2="86" {...common} />
          <polyline points="17,74 14,86 26,84" fill="none" {...common} />
          {/* Subtle negative dashed extensions */}
          <line
            x1="50"
            y1="56"
            x2="20"
            y2="56"
            strokeDasharray="3 4"
            strokeOpacity="0.35"
            {...common}
          />
          <line
            x1="50"
            y1="56"
            x2="50"
            y2="88"
            strokeDasharray="3 4"
            strokeOpacity="0.35"
            {...common}
          />
          <text x="59" y="14" fontSize="11" fontWeight="bold" fill={stroke}>
            Y
          </text>
          <text x="88" y="45" fontSize="11" fontWeight="bold" fill={stroke}>
            X
          </text>
          <text x="8" y="80" fontSize="11" fontWeight="bold" fill={stroke}>
            Z
          </text>
        </>
      );
    case "rightAngle":
      return (
        <>
          <polyline points="18,14 18,84 88,84" fill="none" {...common} />
          <polyline
            points="18,64 38,64 38,84"
            fill="none"
            strokeOpacity="0.75"
            {...common}
          />
          <text
            x="44"
            y="60"
            fontSize="11"
            fontWeight="bold"
            fill={stroke}
          >
            90°
          </text>
        </>
      );
    case "acuteAngle":
      return (
        <>
          <polyline points="82,22 14,80 90,80" fill="none" {...common} />
          <path
            d="M42 80 A28 28 0 0 0 36 62"
            fill="none"
            strokeOpacity="0.75"
            {...common}
          />
          <text
            x="46"
            y="68"
            fontSize="12"
            fontWeight="bold"
            fill={stroke}
          >
            θ
          </text>
        </>
      );
    default:
      return null;
  }
}

export function ShapeIconPreview({
  kind,
  size = 28,
  color = "currentColor",
  filled = false,
}: {
  kind: ShapeKind;
  size?: number;
  color?: string;
  filled?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {renderShapeSvgElements(kind, {
        stroke: color,
        strokeWidth: 1.85,
        filled,
        fillOpacity: 0.24,
      })}
    </svg>
  );
}

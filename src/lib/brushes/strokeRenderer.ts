import type { StrokePoint, StrokeRecord } from "@/lib/db/zorviaDb";
import {
  getBrushById,
  type BrushDefinition,
  type BrushPressureCurve,
  type BrushRenderStyle,
} from "@/lib/brushes/penCatalog";
import { hexToRgb, hexToRgba, isLightColor, rgbToHex } from "@/lib/brushes/colorUtils";

// Cached procedural grain texture pattern per color key
const grainPatternCache = new Map<string, CanvasPattern | null>();
const MAX_GRAIN_CACHE = 64;

function makeSeededRand(seedInput: number) {
  let seed = seedInput >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function adjustHexBrightness(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  if (factor >= 0) {
    return rgbToHex({
      r: r + (255 - r) * factor,
      g: g + (255 - g) * factor,
      b: b + (255 - b) * factor,
    });
  }
  const f = 1 + factor;
  return rgbToHex({ r: r * f, g: g * f, b: b * f });
}

function getGrainPattern(
  ctx: CanvasRenderingContext2D,
  hex: string,
  grainStrength: number,
  variant: "graphite" | "crayon" | "chalk" | "charcoal" | "pastel" = "graphite"
): CanvasPattern | null {
  const bucket = Math.round(grainStrength * 10);
  const key = `${variant}_${hex.toUpperCase()}_${bucket}`;
  if (grainPatternCache.has(key)) {
    return grainPatternCache.get(key) ?? null;
  }
  if (typeof document === "undefined") return null;

  const size = 96;
  const tile = document.createElement("canvas");
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;

  const { r, g, b } = hexToRgb(hex);
  const img = tctx.createImageData(size, size);
  const d = img.data;

  const rand = makeSeededRand(1337 ^ (r * 31 + g * 17 + b * 13) ^ hashString(variant));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n = rand();
      const ridge = Math.sin(x * 0.42 + y * 0.19) * 0.5 + 0.5;
      let alpha = 255;

      if (variant === "crayon") {
        // Chunky horizontal paper-tooth skips
        const tooth = (n * 0.72 + ridge * 0.28);
        alpha = tooth < 0.34 ? Math.round(tooth * 95) : Math.round(145 + tooth * 110);
      } else if (variant === "chalk") {
        // Powdery speckled dropouts
        alpha = n < 0.38 ? Math.round(n * 80) : Math.round(105 + n * 150);
      } else if (variant === "charcoal") {
        // Coarse dusty tooth
        const coarse = n * 0.8 + (Math.cos(y * 0.55) * 0.5 + 0.5) * 0.2;
        alpha = coarse < 0.28 ? Math.round(coarse * 110) : Math.round(90 + coarse * 165);
      } else if (variant === "pastel") {
        // Soft creamy grain with subtle ridges
        alpha = n < 0.18 ? Math.round(120 + n * 100) : Math.round(165 + n * 90);
      } else {
        const threshold = 0.22 + (1 - grainStrength) * 0.2;
        alpha =
          n < threshold
            ? Math.round(n * 180)
            : Math.round(115 + n * 140 * grainStrength);
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = Math.min(255, Math.max(0, alpha));
    }
  }
  tctx.putImageData(img, 0, 0);

  if (grainPatternCache.size >= MAX_GRAIN_CACHE) {
    const firstKey = grainPatternCache.keys().next().value;
    if (firstKey) grainPatternCache.delete(firstKey);
  }
  const pattern = ctx.createPattern(tile, "repeat");
  grainPatternCache.set(key, pattern);
  return pattern;
}

function applyPressureCurve(p: number, curve: BrushPressureCurve): number {
  const clamped = Math.max(0.05, Math.min(1, p));
  switch (curve) {
    case "flat":
      return 1;
    case "soft":
      return Math.pow(clamped, 0.72);
    case "firm":
      return Math.pow(clamped, 1.38);
    case "linear":
    default:
      return clamped;
  }
}

export function getTiltMagnitude(tiltX = 0, tiltY = 0): number {
  const mag = Math.hypot(tiltX, tiltY) / 90;
  return Math.max(0, Math.min(1, mag));
}

export function smoothNextPoint(
  prev: StrokePoint,
  raw: StrokePoint,
  stabilization: number
): StrokePoint {
  const s = Math.max(0, Math.min(0.92, stabilization * 0.78));
  const inv = 1 - s;
  return {
    x: prev.x * s + raw.x * inv,
    y: prev.y * s + raw.y * inv,
    pressure: prev.pressure * 0.35 + raw.pressure * 0.65,
    tiltX:
      prev.tiltX !== undefined && raw.tiltX !== undefined
        ? prev.tiltX * 0.4 + raw.tiltX * 0.6
        : raw.tiltX,
    tiltY:
      prev.tiltY !== undefined && raw.tiltY !== undefined
        ? prev.tiltY * 0.4 + raw.tiltY * 0.6
        : raw.tiltY,
    timestamp: raw.timestamp,
  };
}

/**
 * Computes centripetal Catmull-Rom (alpha = 0.5) interpolated points for crisp, fluid curves
 * with mathematically guaranteed zero loops, cusps, or overshoot spikes on uneven spacing.
 */
function interpolatePoints(
  points: StrokePoint[],
  maxSpacing = 3.2
): StrokePoint[] {
  if (points.length < 2) return points;
  const out: StrokePoint[] = [points[0]];

  const knotStep = (a: StrokePoint, b: StrokePoint): number => {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    return Math.sqrt(Math.max(d, 1e-4));
  };

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (dist < 1e-4) continue;

    // Reflect boundary control points cleanly instead of duplicating them
    const p0 =
      i > 0
        ? points[i - 1]
        : {
            ...p1,
            x: p1.x + (p1.x - p2.x),
            y: p1.y + (p1.y - p2.y),
          };
    const p3 =
      i + 2 < points.length
        ? points[i + 2]
        : {
            ...p2,
            x: p2.x + (p2.x - p1.x),
            y: p2.y + (p2.y - p1.y),
          };

    const t0 = 0;
    const t1 = t0 + knotStep(p0, p1);
    const t2 = t1 + knotStep(p1, p2);
    const t3 = t2 + knotStep(p2, p3);

    const d10 = t1 - t0 || 1e-4;
    const d21 = t2 - t1 || 1e-4;
    const d32 = t3 - t2 || 1e-4;
    const d20 = t2 - t0 || 1e-4;
    const d31 = t3 - t1 || 1e-4;

    const steps = Math.max(1, Math.min(18, Math.ceil(dist / maxSpacing)));

    for (let s = 1; s <= steps; s++) {
      const u = s / steps;
      const t = t1 + u * d21;

      const a1x = ((t1 - t) / d10) * p0.x + ((t - t0) / d10) * p1.x;
      const a1y = ((t1 - t) / d10) * p0.y + ((t - t0) / d10) * p1.y;
      const a2x = ((t2 - t) / d21) * p1.x + ((t - t1) / d21) * p2.x;
      const a2y = ((t2 - t) / d21) * p1.y + ((t - t1) / d21) * p2.y;
      const a3x = ((t3 - t) / d32) * p2.x + ((t - t2) / d32) * p3.x;
      const a3y = ((t3 - t) / d32) * p2.y + ((t - t2) / d32) * p3.y;

      const b1x = ((t2 - t) / d20) * a1x + ((t - t0) / d20) * a2x;
      const b1y = ((t2 - t) / d20) * a1y + ((t - t0) / d20) * a2y;
      const b2x = ((t3 - t) / d31) * a2x + ((t - t1) / d31) * a3x;
      const b2y = ((t3 - t) / d31) * a2y + ((t - t1) / d31) * a3y;

      const x = ((t2 - t) / d21) * b1x + ((t - t1) / d21) * b2x;
      const y = ((t2 - t) / d21) * b1y + ((t - t1) / d21) * b2y;

      out.push({
        x: Number.isFinite(x) ? x : p1.x + (p2.x - p1.x) * u,
        y: Number.isFinite(y) ? y : p1.y + (p2.y - p1.y) * u,
        pressure: p1.pressure + (p2.pressure - p1.pressure) * u,
        tiltX:
          p1.tiltX !== undefined && p2.tiltX !== undefined
            ? p1.tiltX + (p2.tiltX - p1.tiltX) * u
            : p2.tiltX,
        tiltY:
          p1.tiltY !== undefined && p2.tiltY !== undefined
            ? p1.tiltY + (p2.tiltY - p1.tiltY) * u
            : p2.tiltY,
        timestamp: p1.timestamp + (p2.timestamp - p1.timestamp) * u,
      });
    }
  }
  return out;
}

function buildQuadraticPath(
  ctx: CanvasRenderingContext2D,
  pts: StrokePoint[]
) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) {
    ctx.lineTo(pts[0].x + 0.01, pts[0].y + 0.01);
    return;
  }
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) * 0.5;
    const my = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

function resolveSegmentWidth(
  baseWidth: number,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  p: StrokePoint,
  speedPxPerMs: number
): number {
  const curve = stroke.pressureCurve ?? brush.pressureCurve;
  const sensitivity = stroke.pressureSensitivity ?? brush.pressureSensitivity;
  const curvedP = applyPressureCurve(p.pressure, curve);
  const pressureScale = 1 + (curvedP - 0.5) * 1.15 * sensitivity;
  const tilt = getTiltMagnitude(p.tiltX, p.tiltY);
  const tiltScale = 1 + tilt * 1.4 * brush.tiltSensitivity;
  const velocityDrop =
    brush.velocityTaper > 0
      ? Math.max(0.5, 1 - Math.min(1, speedPxPerMs / 2.2) * 0.45 * brush.velocityTaper)
      : 1;
  return Math.max(0.6, baseWidth * pressureScale * tiltScale * velocityDrop);
}

function getEffectiveComposite(
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
): GlobalCompositeOperation {
  const layer = stroke.layer ?? brush.layer;
  if (layer === "highlight") {
    return isDarkPaper ? "screen" : "multiply";
  }
  return stroke.blendMode ?? brush.blendMode;
}

function renderUniformPath(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.globalCompositeOperation = getEffectiveComposite(stroke, brush, isDarkPaper);
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const glowBlur = stroke.glowBlur ?? brush.glowBlur ?? 0;
  if (glowBlur > 0) {
    ctx.shadowColor = stroke.color;
    ctx.shadowBlur = glowBlur;
  }

  const dash = stroke.dashPattern ?? brush.dashPattern;
  if (brush.tipGeometry === "dashed" && dash && dash.length >= 2) {
    ctx.setLineDash(dash.map((mult) => Math.max(1.5, mult * stroke.width)));
  }

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, stroke.width * 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    buildQuadraticPath(ctx, pts);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Computes a smooth, organic half-width (radius) with velocity thinning and optional start/end tapers.
 */
export function computeSmoothInkRadius(
  baseWidth: number,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  pt: StrokePoint,
  smoothedSpeed: number,
  taperScale = 1
): number {
  const curve = stroke.pressureCurve ?? brush.pressureCurve;
  const sensitivity = stroke.pressureSensitivity ?? brush.pressureSensitivity;
  const curvedP = applyPressureCurve(pt.pressure, curve);
  const pressureScale = 1 + (curvedP - 0.5) * 1.12 * sensitivity;
  const tilt = getTiltMagnitude(pt.tiltX, pt.tiltY);
  const tiltScale = 1 + tilt * 1.35 * brush.tiltSensitivity;
  // Natural velocity thinning even for brushes with mild velocityTaper
  const effectiveTaper = Math.max(0.18, brush.velocityTaper);
  const speedNorm = Math.min(1, smoothedSpeed / 2.4);
  const velocityScale = Math.max(0.54, 1 - speedNorm * 0.42 * effectiveTaper);
  const kind = brush.iconKind;
  let profileScale = 1.0;
  if (kind === "fountain") {
    profileScale = 0.88 + 0.26 * Math.min(1, Math.max(0, (pressureScale - 0.7) / 0.6));
  } else if (kind === "pencil") {
    profileScale = 0.82 + 0.30 * Math.min(1, Math.max(0, (pressureScale - 0.65) / 0.7));
  } else if (kind === "brush") {
    profileScale = 0.80 + 0.38 * Math.min(1, Math.max(0, (pressureScale - 0.65) / 0.7));
  }
  return Math.max(0.35, baseWidth * 0.5 * pressureScale * tiltScale * velocityScale * taperScale * profileScale);
}

function buildRoundCapPoints(
  cx: number,
  cy: number,
  startAngle: number,
  endAngle: number,
  radius: number,
  steps = 7
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const a = startAngle + (endAngle - startAngle) * t;
    pts.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
  }
  return pts;
}

/**
 * Traces and fills a single seamless variable-width ribbon polygon along a quadratic Bezier segment
 * (fromPt -> ctrlPt -> toPt) with smooth radius interpolation from fromRadius to toRadius.
 */
const RIBBON_LEFT_POOL: Array<{ x: number; y: number }> = [];
const RIBBON_RIGHT_POOL: Array<{ x: number; y: number }> = [];

function fillTaperedQuadraticRibbon(
  ctx: CanvasRenderingContext2D,
  fromPt: StrokePoint,
  ctrlPt: StrokePoint,
  toPt: StrokePoint,
  fromRadius: number,
  toRadius: number
) {
  const approxLen =
    Math.hypot(ctrlPt.x - fromPt.x, ctrlPt.y - fromPt.y) +
    Math.hypot(toPt.x - ctrlPt.x, toPt.y - ctrlPt.y);

  if (approxLen < 0.25) {
    ctx.beginPath();
    ctx.arc(toPt.x, toPt.y, Math.max(0.35, toRadius), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const steps = Math.max(6, Math.min(36, Math.ceil(approxLen / 1.15)));
  const left = RIBBON_LEFT_POOL;
  const right = RIBBON_RIGHT_POOL;
  left.length = 0;
  right.length = 0;
  let startAngle = 0;
  let endAngle = 0;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const omt = 1 - t;
    const x = omt * omt * fromPt.x + 2 * omt * t * ctrlPt.x + t * t * toPt.x;
    const y = omt * omt * fromPt.y + 2 * omt * t * ctrlPt.y + t * t * toPt.y;

    // Analytical tangent of quadratic Bezier
    let tx = 2 * omt * (ctrlPt.x - fromPt.x) + 2 * t * (toPt.x - ctrlPt.x);
    let ty = 2 * omt * (ctrlPt.y - fromPt.y) + 2 * t * (toPt.y - ctrlPt.y);
    const tLen = Math.hypot(tx, ty);
    if (tLen < 1e-4) {
      tx = toPt.x - fromPt.x;
      ty = toPt.y - fromPt.y;
    }
    const nLen = Math.hypot(tx, ty) || 1;
    const nx = -ty / nLen;
    const ny = tx / nLen;

    // Smoothstep radius interpolation eliminates beading at segment joins
    const ease = t * t * (3 - 2 * t);
    const r = Math.max(0.35, fromRadius + (toRadius - fromRadius) * ease);

    left.push({ x: x + nx * r, y: y + ny * r });
    right.push({ x: x - nx * r, y: y - ny * r });

    if (i === 0) startAngle = Math.atan2(ny, nx);
    if (i === steps) endAngle = Math.atan2(ny, nx);
  }

  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i++) {
    ctx.lineTo(left[i].x, left[i].y);
  }
  // Smooth semicircular end cap (left -> right)
  const endCap = buildRoundCapPoints(toPt.x, toPt.y, endAngle, endAngle - Math.PI, toRadius, 6);
  for (let i = 0; i < endCap.length; i++) {
    ctx.lineTo(endCap[i].x, endCap[i].y);
  }
  for (let i = right.length - 1; i >= 0; i--) {
    ctx.lineTo(right[i].x, right[i].y);
  }
  // Smooth semicircular start cap (right -> left)
  const startCap = buildRoundCapPoints(
    fromPt.x,
    fromPt.y,
    startAngle - Math.PI,
    startAngle - Math.PI * 2,
    fromRadius,
    6
  );
  for (let i = 0; i < startCap.length; i++) {
    ctx.lineTo(startCap[i].x, startCap[i].y);
  }
  ctx.closePath();
  ctx.fill();
}

function renderVariableRound(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const rawPts = stroke.points;
  if (rawPts.length === 0) return;

  const sensitivity = stroke.pressureSensitivity ?? brush.pressureSensitivity;
  if (sensitivity < 0.14 && brush.velocityTaper < 0.08 && brush.tiltSensitivity < 0.08) {
    renderUniformPath(ctx, stroke, brush, isDarkPaper);
    return;
  }

  // Smooth Catmull-Rom dense samples eliminate all angular kinks on curves
  const pts = interpolatePoints(rawPts, Math.max(0.95, Math.min(2.2, stroke.width * 0.28)));
  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.globalCompositeOperation = getEffectiveComposite(stroke, brush, isDarkPaper);
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const glowBlur = stroke.glowBlur ?? brush.glowBlur ?? 0;
  if (glowBlur > 0) {
    ctx.shadowColor = stroke.color;
    ctx.shadowBlur = glowBlur;
  }

  if (pts.length === 1) {
    const r = computeSmoothInkRadius(stroke.width, stroke, brush, pts[0], 0, 1);
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Build smoothed radii along the entire curve with natural start & end velocity tapers
  const n = pts.length;
  const radii = new Array<number>(n);
  const startTaperSpan = Math.min(10, Math.max(3, Math.round(n * 0.12)));
  const endTaperSpan = Math.min(14, Math.max(4, Math.round(n * 0.16)));

  let emaSpeed = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const a = pts[i - 1];
      const b = pts[i];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const dt = Math.max(1, b.timestamp - a.timestamp);
      const instSpeed = dist / dt;
      emaSpeed = i === 1 ? instSpeed : emaSpeed * 0.72 + instSpeed * 0.28;
    }

    let taper = 1;
    if (i < startTaperSpan) {
      const u = i / startTaperSpan;
      taper = Math.min(taper, 0.74 + 0.26 * (1 - (1 - u) * (1 - u)));
    }
    const distFromEnd = n - 1 - i;
    if (distFromEnd < endTaperSpan) {
      const u = distFromEnd / endTaperSpan;
      // Faster exit flicks produce a sleeker, finer tail
      const minEnd = emaSpeed > 0.75 ? 0.36 : 0.62;
      taper = Math.min(taper, minEnd + (1 - minEnd) * Math.sqrt(u));
    }

    radii[i] = computeSmoothInkRadius(stroke.width, stroke, brush, pts[i], emaSpeed, taper);
  }

  // Construct ONE unified closed polygon outline (left edge forward, round end cap, right edge back, round start cap)
  const left: Array<{ x: number; y: number }> = [];
  const right: Array<{ x: number; y: number }> = [];
  let prevNx = 0;
  let prevNy = -1;
  let startAngle = 0;
  let endAngle = 0;

  for (let i = 0; i < n; i++) {
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(n - 1, i + 1)];
    const tx = pNext.x - pPrev.x;
    const ty = pNext.y - pPrev.y;
    const len = Math.hypot(tx, ty);
    let nx = prevNx;
    let ny = prevNy;
    if (len > 1e-4) {
      nx = -ty / len;
      ny = tx / len;
      prevNx = nx;
      prevNy = ny;
    }
    const r = radii[i];
    left.push({ x: pts[i].x + nx * r, y: pts[i].y + ny * r });
    right.push({ x: pts[i].x - nx * r, y: pts[i].y - ny * r });
    if (i === 0) startAngle = Math.atan2(ny, nx);
    if (i === n - 1) endAngle = Math.atan2(ny, nx);
  }

  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < n - 1; i++) {
    const mx = (left[i].x + left[i + 1].x) * 0.5;
    const my = (left[i].y + left[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(left[i].x, left[i].y, mx, my);
  }
  ctx.lineTo(left[n - 1].x, left[n - 1].y);

  const endCap = buildRoundCapPoints(
    pts[n - 1].x,
    pts[n - 1].y,
    endAngle,
    endAngle - Math.PI,
    radii[n - 1],
    7
  );
  for (let i = 0; i < endCap.length; i++) {
    ctx.lineTo(endCap[i].x, endCap[i].y);
  }

  ctx.lineTo(right[n - 1].x, right[n - 1].y);
  for (let i = n - 2; i >= 1; i--) {
    const mx = (right[i].x + right[i - 1].x) * 0.5;
    const my = (right[i].y + right[i - 1].y) * 0.5;
    ctx.quadraticCurveTo(right[i].x, right[i].y, mx, my);
  }
  ctx.lineTo(right[0].x, right[0].y);

  const startCap = buildRoundCapPoints(
    pts[0].x,
    pts[0].y,
    startAngle - Math.PI,
    startAngle - Math.PI * 2,
    radii[0],
    7
  );
  for (let i = 0; i < startCap.length; i++) {
    ctx.lineTo(startCap[i].x, startCap[i].y);
  }

  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function renderCalligraphyNib(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean,
  isChisel: boolean
) {
  const rawPts = stroke.points;
  if (rawPts.length === 0) return;

  const angleRad = ((stroke.nibAngleDeg ?? brush.nibAngleDeg ?? 45) * Math.PI) / 180;
  const ratio = stroke.nibRatio ?? brush.nibRatio ?? 0.22;
  const pts = interpolatePoints(rawPts, isChisel ? 2.8 : 2.2);

  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.globalCompositeOperation = getEffectiveComposite(stroke, brush, isDarkPaper);
  ctx.fillStyle = stroke.color;

  const glowBlur = stroke.glowBlur ?? brush.glowBlur ?? 0;
  if (glowBlur > 0) {
    ctx.shadowColor = stroke.color;
    ctx.shadowBlur = glowBlur;
  }

  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);

  const drawRibbonQuad = (
    p1: StrokePoint,
    p2: StrokePoint,
    halfLen1: number,
    halfLen2: number,
    halfThick: number
  ) => {
    const dx1 = cosA * halfLen1;
    const dy1 = -sinA * halfLen1;
    const dx2 = cosA * halfLen2;
    const dy2 = -sinA * halfLen2;

    ctx.beginPath();
    ctx.moveTo(p1.x - dx1, p1.y - dy1);
    ctx.lineTo(p1.x + dx1, p1.y + dy1);
    ctx.lineTo(p2.x + dx2, p2.y + dy2);
    ctx.lineTo(p2.x - dx2, p2.y - dy2);
    ctx.closePath();
    ctx.fill();

    if (!isChisel) {
      ctx.beginPath();
      ctx.ellipse(
        p2.x,
        p2.y,
        halfLen2,
        Math.max(0.5, halfThick),
        -angleRad,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  };

  if (pts.length === 1) {
    const halfLen = stroke.width * 0.52;
    ctx.beginPath();
    ctx.ellipse(
      pts[0].x,
      pts[0].y,
      halfLen,
      Math.max(0.6, halfLen * ratio),
      -angleRad,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
    return;
  }

  const startHalf = resolveSegmentWidth(stroke.width, stroke, brush, pts[0], 0) * 0.54;
  ctx.beginPath();
  ctx.ellipse(
    pts[0].x,
    pts[0].y,
    startHalf,
    Math.max(0.6, startHalf * ratio),
    -angleRad,
    0,
    Math.PI * 2
  );
  ctx.fill();

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const dt = Math.max(1, b.timestamp - a.timestamp);
    const speed = dist / dt;
    const h1 = resolveSegmentWidth(stroke.width, stroke, brush, a, speed) * 0.54;
    const h2 = resolveSegmentWidth(stroke.width, stroke, brush, b, speed) * 0.54;
    drawRibbonQuad(a, b, h1, h2, h2 * ratio);
  }

  ctx.restore();
}

function renderTexturedStroke(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean,
  variant: "graphite" | "crayon" | "chalk" | "charcoal" | "pastel" = "graphite"
) {
  const rawPts = stroke.points;
  if (rawPts.length === 0) return;
  const pts = interpolatePoints(rawPts, 3.0);
  const grain = stroke.grainStrength ?? brush.grainStrength ?? 0.65;
  const pattern = getGrainPattern(ctx, stroke.color, grain, variant);

  ctx.save();
  ctx.globalCompositeOperation = getEffectiveComposite(stroke, brush, isDarkPaper);
  ctx.strokeStyle = pattern ?? stroke.color;
  ctx.fillStyle = pattern ?? stroke.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (variant === "chalk" || variant === "charcoal") {
    // Soft dusty halo around the stroke
    ctx.save();
    ctx.globalAlpha = stroke.opacity * 0.14;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width * 1.38;
    buildQuadraticPath(ctx, rawPts);
    ctx.stroke();
    ctx.restore();
  }

  if (pts.length === 1) {
    const tilt = getTiltMagnitude(pts[0].tiltX, pts[0].tiltY);
    ctx.globalAlpha = stroke.opacity * Math.min(1, 0.5 + pts[0].pressure * 0.5);
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, stroke.width * (0.5 + tilt * 0.75), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const tilt = getTiltMagnitude(b.tiltX, b.tiltY);
    const pressure = applyPressureCurve(b.pressure, stroke.pressureCurve ?? brush.pressureCurve);
    const w = Math.max(
      0.8,
      stroke.width * (0.65 + pressure * 0.65) * (1 + tilt * 1.35 * brush.tiltSensitivity)
    );
    const segAlpha = Math.max(
      0.14,
      Math.min(1, stroke.opacity * (0.42 + pressure * 0.58) * (1 - tilt * 0.2))
    );
    ctx.globalAlpha = segAlpha;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  if (variant === "graphite" && grain < 0.78) {
    ctx.globalAlpha = stroke.opacity * 0.22;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(0.6, stroke.width * 0.55);
    buildQuadraticPath(ctx, rawPts);
    ctx.stroke();
  }

  ctx.restore();
}

function renderAirbrush(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const pts = interpolatePoints(stroke.points, Math.max(3, stroke.width * 0.35));
  if (pts.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = getEffectiveComposite(stroke, brush, isDarkPaper);
  for (const p of pts) {
    const radius = Math.max(
      3,
      resolveSegmentWidth(stroke.width, stroke, brush, p, 0) * 0.78
    );
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
    grad.addColorStop(0, hexToRgba(stroke.color, stroke.opacity * 0.38));
    grad.addColorStop(0.55, hexToRgba(stroke.color, stroke.opacity * 0.14));
    grad.addColorStop(1, hexToRgba(stroke.color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ==================================================
// SPECIALIZED PRO / VIP PROCEDURAL BRUSH RENDERERS
// ==================================================

/** Luxury Fountain Pen: expressive nib + darker pooled start/end ink nodes */
function renderFountainInk(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, false);
  const pts = stroke.points;
  if (pts.length < 2) return;
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = adjustHexBrightness(stroke.color, -0.25);
  ctx.globalAlpha = stroke.opacity * 0.28;
  const ends = [pts[0], pts[pts.length - 1]];
  for (const pt of ends) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1.2, stroke.width * 0.48), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Copperplate Flex Nib: hairline upstrokes, dramatic shaded downstrokes */
function renderCopperplate(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const rawPts = stroke.points;
  if (rawPts.length === 0) return;
  const pts = interpolatePoints(rawPts, 2.2);
  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.globalCompositeOperation = getEffectiveComposite(stroke, brush, isDarkPaper);
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(0.8, stroke.width * 0.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dy = b.y - a.y;
    // Downstrokes swell dramatically; upstrokes remain delicate hairlines
    const dirFactor = dy > 0 ? 1.35 : 0.32;
    const pFactor = 0.55 + applyPressureCurve(b.pressure, "soft") * 0.8;
    const w = Math.max(0.7, stroke.width * dirFactor * pFactor);
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Sumi-e Dry Brush: tapered organic bristle strands breaking apart with speed */
function renderSumiDryBrush(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const rawPts = stroke.points;
  if (rawPts.length === 0) return;
  const pts = interpolatePoints(rawPts, 2.8);
  const rand = makeSeededRand(hashString(stroke.id));
  const strandCount = 6;
  const offsets = Array.from({ length: strandCount }, (_, i) => ({
    ratio: (i / (strandCount - 1) - 0.5) * 0.9,
    gapChance: 0.12 + rand() * 0.25,
    thickness: 0.2 + rand() * 0.28,
  }));

  ctx.save();
  ctx.globalCompositeOperation = getEffectiveComposite(stroke, brush, isDarkPaper);
  ctx.strokeStyle = stroke.color;
  ctx.lineCap = "round";

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.max(0.01, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const dt = Math.max(1, b.timestamp - a.timestamp);
    const speed = Math.min(2.5, len / dt);
    const w = resolveSegmentWidth(stroke.width, stroke, brush, b, speed);
    const progress = i / Math.max(1, pts.length - 1);
    const taper = 0.55 + Math.sin(progress * Math.PI) * 0.6;

    for (const s of offsets) {
      if (speed > 0.65 && rand() < s.gapChance * (speed * 0.45)) continue;
      const off = s.ratio * w * taper;
      ctx.globalAlpha = stroke.opacity * Math.max(0.28, 0.95 - progress * 0.35);
      ctx.lineWidth = Math.max(0.8, w * s.thickness * taper);
      ctx.beginPath();
      ctx.moveTo(a.x + nx * off, a.y + ny * off);
      ctx.lineTo(b.x + nx * off, b.y + ny * off);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Double-Line Outline Marker: outer bold colored border + crisp light inner core */
function renderDoubleLine(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  isDarkPaper: boolean
) {
  const pts = stroke.points;
  if (pts.length === 0) return;
  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Outer colored outline
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  buildQuadraticPath(ctx, pts);
  ctx.stroke();

  // Inner luminous core
  ctx.strokeStyle = isDarkPaper ? "#181426" : "#FFFFFF";
  ctx.lineWidth = Math.max(1.2, stroke.width * 0.52);
  buildQuadraticPath(ctx, pts);
  ctx.stroke();

  ctx.restore();
}

/** Watercolor Wet-Edge: soft pigment bloom + slightly darker capillary dried edge */
function renderWatercolorWetEdge(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = isDarkPaper ? "screen" : "multiply";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Outer wet pigment capillary rim
  ctx.strokeStyle = adjustHexBrightness(stroke.color, isDarkPaper ? 0.18 : -0.24);
  ctx.globalAlpha = stroke.opacity * 0.65;
  ctx.lineWidth = stroke.width * 1.12;
  buildQuadraticPath(ctx, pts);
  ctx.stroke();

  // Soft translucent pigment interior
  renderAirbrush(ctx, { ...stroke, opacity: stroke.opacity * 0.85 }, brush, isDarkPaper);

  // Inner delicate wash pass
  ctx.strokeStyle = adjustHexBrightness(stroke.color, 0.15);
  ctx.globalAlpha = stroke.opacity * 0.3;
  ctx.lineWidth = Math.max(2, stroke.width * 0.72);
  buildQuadraticPath(ctx, pts);
  ctx.stroke();

  ctx.restore();
}

/** Impasto Oil Brush: thick sculpted base with offset highlight & shadow paint ridges */
function renderImpastoOil(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const pts = stroke.points;
  if (pts.length === 0) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Bottom shadow ridge
  ctx.save();
  ctx.translate(1.4, 1.8);
  ctx.strokeStyle = adjustHexBrightness(stroke.color, -0.35);
  ctx.globalAlpha = stroke.opacity * 0.55;
  ctx.lineWidth = stroke.width * 0.96;
  buildQuadraticPath(ctx, pts);
  ctx.stroke();
  ctx.restore();

  // Main textured oil body
  renderTexturedStroke(ctx, stroke, brush, isDarkPaper, "pastel");

  // Top specular paint ridge
  ctx.save();
  ctx.translate(-1.2, -1.4);
  ctx.strokeStyle = adjustHexBrightness(stroke.color, 0.38);
  ctx.globalAlpha = stroke.opacity * 0.42;
  ctx.lineWidth = Math.max(1.5, stroke.width * 0.28);
  buildQuadraticPath(ctx, pts);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/** Stipple Dot Shader: deterministic pointillism scatter */
function renderStipple(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition
) {
  const pts = interpolatePoints(stroke.points, Math.max(2.5, stroke.width * 0.3));
  if (pts.length === 0) return;
  const rand = makeSeededRand(hashString(stroke.id));

  ctx.save();
  ctx.fillStyle = stroke.color;

  for (const p of pts) {
    const spread = Math.max(3, resolveSegmentWidth(stroke.width, stroke, brush, p, 0) * 0.65);
    const count = Math.max(3, Math.round(spread * 0.7));
    for (let j = 0; j < count; j++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * spread;
      const dotR = Math.max(0.6, (0.45 + rand() * 0.9) * Math.min(2.6, stroke.width * 0.14));
      ctx.globalAlpha = stroke.opacity * (0.35 + rand() * 0.65);
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(ang) * dist, p.y + Math.sin(ang) * dist, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Rainbow Gradient Pen: flowing spectrum hue sweep along the stroke */
function renderRainbow(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition
) {
  const pts = interpolatePoints(stroke.points, Math.max(2, stroke.width * 0.4));
  if (pts.length === 0) return;

  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const glowBlur = stroke.glowBlur ?? brush.glowBlur ?? 6;
  if (glowBlur > 0) {
    ctx.shadowBlur = glowBlur;
  }

  let accDist = 0;
  if (pts.length === 1) {
    ctx.fillStyle = "hsl(280, 92%, 62%)";
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, stroke.width * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    accDist += Math.hypot(b.x - a.x, b.y - a.y);
    const hue = (accDist * 1.4) % 360;
    const col = `hsl(${hue.toFixed(0)}, 92%, 58%)`;
    ctx.strokeStyle = col;
    ctx.shadowColor = col;
    ctx.lineWidth = resolveSegmentWidth(stroke.width, stroke, brush, b, 0);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Glitter Pen: shimmering colored base + twinkling bright sparkle micro-flakes */
function renderGlitter(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition
) {
  const rawPts = stroke.points;
  if (rawPts.length === 0) return;
  const pts = interpolatePoints(rawPts, 4.0);
  const rand = makeSeededRand(hashString(stroke.id));

  ctx.save();
  // Shimmering base stroke
  renderVariableRound(ctx, stroke, brush, false);

  // Sparkling gold/white/tinted micro-flakes
  for (let i = 0; i < pts.length; i += 2) {
    const p = pts[i];
    const flakes = 2 + Math.floor(rand() * 2);
    for (let f = 0; f < flakes; f++) {
      const ang = rand() * Math.PI * 2;
      const dist = rand() * stroke.width * 0.55;
      const fx = p.x + Math.cos(ang) * dist;
      const fy = p.y + Math.sin(ang) * dist;
      const size = Math.max(1, 0.8 + rand() * 2.2);
      const isBright = rand() > 0.35;
      ctx.globalAlpha = 0.72 + rand() * 0.28;
      ctx.fillStyle = isBright
        ? "#FFFFFF"
        : rand() > 0.5
          ? "#FEF08A"
          : adjustHexBrightness(stroke.color, 0.55);
      ctx.beginPath();
      ctx.arc(fx, fy, size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Electric Neon Tube: multi-pass glowing outer aura + crisp white-hot core */
function renderNeonTube(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition
) {
  const pts = stroke.points;
  if (pts.length === 0) return;
  const glow = stroke.glowBlur ?? brush.glowBlur ?? 20;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Pass 1: wide ambient aura
  ctx.strokeStyle = stroke.color;
  ctx.globalAlpha = stroke.opacity * 0.35;
  ctx.lineWidth = stroke.width * 1.9;
  ctx.shadowColor = stroke.color;
  ctx.shadowBlur = glow * 1.3;
  buildQuadraticPath(ctx, pts);
  ctx.stroke();

  // Pass 2: rich saturated neon body
  ctx.globalAlpha = stroke.opacity * 0.92;
  ctx.lineWidth = stroke.width * 1.08;
  ctx.shadowBlur = glow * 0.65;
  buildQuadraticPath(ctx, pts);
  ctx.stroke();

  // Pass 3: crisp white-hot glass core
  ctx.strokeStyle = "#FFFFFF";
  ctx.globalAlpha = Math.min(1, stroke.opacity * 0.96);
  ctx.lineWidth = Math.max(1.2, stroke.width * 0.38);
  ctx.shadowBlur = 4;
  ctx.shadowColor = "#FFFFFF";
  buildQuadraticPath(ctx, pts);
  ctx.stroke();

  ctx.restore();
}

/** Pixel Grid Pen: crisp retro voxel-snapped squares */
function renderPixelGrid(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord
) {
  const pts = interpolatePoints(stroke.points, Math.max(1.5, stroke.width * 0.35));
  if (pts.length === 0) return;
  const grid = Math.max(3, Math.round(stroke.width * 0.72));
  const drawn = new Set<string>();

  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.fillStyle = stroke.color;

  for (const p of pts) {
    const gx = Math.floor(p.x / grid) * grid;
    const gy = Math.floor(p.y / grid) * grid;
    const key = `${gx},${gy}`;
    if (drawn.has(key)) continue;
    drawn.add(key);
    ctx.fillRect(gx, gy, grid - 0.5, grid - 0.5);
  }
  ctx.restore();
}

/** Metallic Foil Pen: specular brushed metallic gradient ribbon with bright edge gleam */
function renderMetallicFoil(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const grad = ctx.createLinearGradient(minX, minY, maxX + 12, maxY + 12);
  const dark = adjustHexBrightness(stroke.color, -0.35);
  const light = isLightColor(stroke.color)
    ? "#FFFFFF"
    : adjustHexBrightness(stroke.color, 0.58);
  grad.addColorStop(0, dark);
  grad.addColorStop(0.28, light);
  grad.addColorStop(0.5, stroke.color);
  grad.addColorStop(0.75, light);
  grad.addColorStop(1, dark);

  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = grad;
  ctx.fillStyle = grad;
  ctx.lineWidth = stroke.width;

  const glow = stroke.glowBlur ?? brush.glowBlur ?? 6;
  if (glow > 0) {
    ctx.shadowColor = light;
    ctx.shadowBlur = glow;
  }

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, stroke.width * 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    buildQuadraticPath(ctx, pts);
    ctx.stroke();

    // Brushed foil highlight line
    ctx.globalAlpha = stroke.opacity * 0.48;
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = Math.max(0.8, stroke.width * 0.16);
    ctx.translate(-0.8, -0.8);
    buildQuadraticPath(ctx, pts);
    ctx.stroke();
  }

  ctx.restore();
  void isDarkPaper;
}

export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  isDarkPaper = false
) {
  if (!stroke.points || stroke.points.length === 0) return;
  const brush = getBrushById(stroke.brushId);
  const style = (stroke.renderStyle ?? brush.renderStyle ?? "standard") as BrushRenderStyle;

  switch (style) {
    case "fountain-ink":
      renderFountainInk(ctx, stroke, brush, isDarkPaper);
      return;
    case "speedball":
      renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, false);
      return;
    case "kufic":
      renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, true);
      return;
    case "copperplate":
      renderCopperplate(ctx, stroke, brush, isDarkPaper);
      return;
    case "sumi-dry":
      renderSumiDryBrush(ctx, stroke, brush, isDarkPaper);
      return;
    case "double-line":
      renderDoubleLine(ctx, stroke, isDarkPaper);
      return;
    case "alcohol-marker":
      renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, true);
      return;
    case "crayon":
      renderTexturedStroke(ctx, stroke, brush, isDarkPaper, "crayon");
      return;
    case "charcoal":
      renderTexturedStroke(ctx, stroke, brush, isDarkPaper, "charcoal");
      return;
    case "pastel":
      renderTexturedStroke(ctx, stroke, brush, isDarkPaper, "pastel");
      return;
    case "chalk":
      renderTexturedStroke(ctx, stroke, brush, isDarkPaper, "chalk");
      return;
    case "watercolor":
      renderWatercolorWetEdge(ctx, stroke, brush, isDarkPaper);
      return;
    case "gouache":
      renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, true);
      return;
    case "impasto":
      renderImpastoOil(ctx, stroke, brush, isDarkPaper);
      return;
    case "stipple":
      renderStipple(ctx, stroke, brush);
      return;
    case "rainbow":
      renderRainbow(ctx, stroke, brush);
      return;
    case "glitter":
      renderGlitter(ctx, stroke, brush);
      return;
    case "neon-tube":
      renderNeonTube(ctx, stroke, brush);
      return;
    case "pixel":
      renderPixelGrid(ctx, stroke);
      return;
    case "metallic-foil":
      renderMetallicFoil(ctx, stroke, brush, isDarkPaper);
      return;
    case "airbrush":
      renderAirbrush(ctx, stroke, brush, isDarkPaper);
      return;
    case "calligraphy":
      renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, false);
      return;
    case "standard":
    default:
      break;
  }

  switch (brush.tipGeometry) {
    case "calligraphy":
      renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, false);
      return;
    case "chisel":
      renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, true);
      return;
    case "textured":
      renderTexturedStroke(ctx, stroke, brush, isDarkPaper, "graphite");
      return;
    case "airbrush":
      renderAirbrush(ctx, stroke, brush, isDarkPaper);
      return;
    case "dashed":
      renderUniformPath(ctx, stroke, brush, isDarkPaper);
      return;
    case "round":
    default:
      renderVariableRound(ctx, stroke, brush, isDarkPaper);
      return;
  }
}

/**
 * Draws the initial contact dot onto the unbuffered active live canvas at alpha = 1
 * (layer opacity & blend mode are applied via GPU-composited CSS on the live canvas).
 * Returns the initial ink radius so the first incremental segment welds seamlessly.
 */
export function renderLiveDot(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  pt: StrokePoint
): number {
  const brush = getBrushById(stroke.brushId);
  const style = (stroke.renderStyle ?? brush.renderStyle ?? "standard") as BrushRenderStyle;
  const isChisel =
    style === "kufic" ||
    style === "speedball" ||
    style === "alcohol-marker" ||
    style === "gouache" ||
    style === "calligraphy" ||
    brush.tipGeometry === "calligraphy" ||
    brush.tipGeometry === "chisel";

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = stroke.color;

  let radius = computeSmoothInkRadius(stroke.width, stroke, brush, pt, 0, 0.78);
  if (isChisel) {
    const angleRad = ((stroke.nibAngleDeg ?? brush.nibAngleDeg ?? 45) * Math.PI) / 180;
    const ratio = stroke.nibRatio ?? brush.nibRatio ?? 0.22;
    const w = resolveSegmentWidth(stroke.width, stroke, brush, pt, 0);
    radius = w * 0.5;
    const halfLen = w * 0.52;
    const halfThick = Math.max(0.8, w * ratio * 0.5);
    ctx.translate(pt.x, pt.y);
    ctx.rotate(-angleRad);
    ctx.fillRect(-halfLen, -halfThick, halfLen * 2, halfThick * 2);
  } else {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(0.35, radius), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return radius;
}

/**
 * O(1) incremental live segment renderer for pointermove.
 * Draws ONLY the newest tapered variable-width Bezier ribbon polygon directly onto
 * the dedicated active stroke canvas (no clearRect, no full-stroke re-interpolation,
 * zero double-alpha joints when paired with CSS opacity on the live canvas element).
 */
export function renderLiveSegment(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  fromPt: StrokePoint,
  ctrlPt: StrokePoint,
  toPt: StrokePoint,
  fromRadius?: number,
  toRadius?: number
): number {
  const brush = getBrushById(stroke.brushId);
  const style = (stroke.renderStyle ?? brush.renderStyle ?? "standard") as BrushRenderStyle;
  const isChisel =
    style === "kufic" ||
    style === "speedball" ||
    style === "alcohol-marker" ||
    style === "gouache" ||
    style === "calligraphy" ||
    brush.tipGeometry === "calligraphy" ||
    brush.tipGeometry === "chisel";

  const dist = Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y);
  const dt = Math.max(1, toPt.timestamp - fromPt.timestamp);
  const speed = dist / dt;
  const rStart =
    fromRadius ?? computeSmoothInkRadius(stroke.width, stroke, brush, fromPt, speed, 1);
  const rEnd =
    toRadius ?? computeSmoothInkRadius(stroke.width, stroke, brush, toPt, speed, 1);

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (isChisel) {
    const angleRad = ((stroke.nibAngleDeg ?? brush.nibAngleDeg ?? 45) * Math.PI) / 180;
    const ratio = stroke.nibRatio ?? brush.nibRatio ?? 0.22;
    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    const w1 = rStart * 2;
    const w2 = rEnd * 2;
    const halfLen1 = w1 * 0.52;
    const halfLen2 = w2 * 0.52;
    const halfThick = Math.max(0.8, Math.max(w1, w2) * ratio * 0.5);
    const dx1 = cosA * halfLen1;
    const dy1 = -sinA * halfLen1;
    const dx2 = cosA * halfLen2;
    const dy2 = -sinA * halfLen2;

    ctx.beginPath();
    ctx.moveTo(fromPt.x - dx1, fromPt.y - dy1);
    ctx.lineTo(fromPt.x + dx1, fromPt.y + dy1);
    ctx.lineTo(toPt.x + dx2, toPt.y + dy2);
    ctx.lineTo(toPt.x - dx2, toPt.y - dy2);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = Math.max(1.2, halfThick * 2);
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.moveTo(fromPt.x - dx1, fromPt.y - dy1);
    ctx.lineTo(fromPt.x + dx1, fromPt.y + dy1);
    ctx.moveTo(toPt.x - dx2, toPt.y - dy2);
    ctx.lineTo(toPt.x + dx2, toPt.y + dy2);
    ctx.stroke();
  } else {
    const dash = stroke.dashPattern ?? brush.dashPattern;
    const isDashed = brush.tipGeometry === "dashed" && dash && dash.length >= 2;
    const glowBlur = stroke.glowBlur ?? brush.glowBlur ?? 0;
    if (glowBlur > 0) {
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = Math.min(18, glowBlur);
    }

    if (isDashed) {
      ctx.setLineDash(dash.map((mult) => Math.max(1.5, mult * stroke.width)));
      ctx.lineWidth = Math.max(0.7, (rStart + rEnd));
      ctx.beginPath();
      ctx.moveTo(fromPt.x, fromPt.y);
      ctx.quadraticCurveTo(ctrlPt.x, ctrlPt.y, toPt.x, toPt.y);
      ctx.stroke();
    } else {
      fillTaperedQuadraticRibbon(ctx, fromPt, ctrlPt, toPt, rStart, rEnd);
    }
  }

  ctx.restore();
  return rEnd;
}

export interface WorldViewport {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface StrokeBBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const strokeBBoxCache = new WeakMap<StrokeRecord, StrokeBBox>();

export function getStrokeBBox(stroke: StrokeRecord): StrokeBBox {
  const cached = strokeBBoxCache.get(stroke);
  if (cached) return cached;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const pts = stroke.points;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = stroke.width * 1.5 + (stroke.glowBlur ?? 0) * 1.6 + 8;
  const box = {
    minX: minX - pad,
    minY: minY - pad,
    maxX: maxX + pad,
    maxY: maxY + pad,
  };
  if (pts.length > 0) {
    strokeBBoxCache.set(stroke, box);
  }
  return box;
}

export function renderStrokesToCanvas(
  ctx: CanvasRenderingContext2D,
  strokes: StrokeRecord[],
  width: number,
  height: number,
  dpr: number,
  isDarkPaper = false,
  camera?: { panX: number; panY: number; zoom: number }
) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, Math.round(width * dpr), Math.round(height * dpr));

  const panX = camera?.panX ?? 0;
  const panY = camera?.panY ?? 0;
  const zoom = camera?.zoom ?? 1;

  // True vector world-space scaling: razor-sharp ink at every zoom level!
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * panX, dpr * panY);

  const viewMinX = -panX / zoom;
  const viewMinY = -panY / zoom;
  const viewMaxX = (width - panX) / zoom;
  const viewMaxY = (height - panY) / zoom;

  for (let i = 0; i < strokes.length; i++) {
    const stroke = strokes[i];
    if (camera && stroke.points.length > 0) {
      const box = getStrokeBBox(stroke);
      if (
        box.maxX < viewMinX ||
        box.minX > viewMaxX ||
        box.maxY < viewMinY ||
        box.minY > viewMaxY
      ) {
        continue; // Viewport culled!
      }
    }
    renderStroke(ctx, stroke, isDarkPaper);
  }
  ctx.restore();
}

// ==================================================
// GEOMETRIC HIT TESTING & PRECISION STROKE SPLITTING
// ==================================================

function distToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

export function strokeBoundsContains(
  stroke: StrokeRecord,
  cx: number,
  cy: number,
  radius: number
): boolean {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const pts = stroke.points;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = radius + stroke.width * 0.65;
  return (
    cx >= minX - pad &&
    cx <= maxX + pad &&
    cy >= minY - pad &&
    cy <= maxY + pad
  );
}

export function doesCircleHitStroke(
  stroke: StrokeRecord,
  cx: number,
  cy: number,
  radius: number
): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (!strokeBoundsContains(stroke, cx, cy, radius)) return false;

  const hitR = radius + stroke.width * 0.5;
  const hitRSq = hitR * hitR;

  if (pts.length === 1) {
    const dx = cx - pts[0].x;
    const dy = cy - pts[0].y;
    return dx * dx + dy * dy <= hitRSq;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    if (
      distToSegmentSq(cx, cy, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <=
      hitRSq
    ) {
      return true;
    }
  }
  return false;
}

export function splitStrokeByEraserCircle(
  stroke: StrokeRecord,
  cx: number,
  cy: number,
  radius: number,
  makeId: () => string
): StrokeRecord[] | null {
  if (!doesCircleHitStroke(stroke, cx, cy, radius)) {
    return null;
  }

  const rawPts = stroke.points;
  if (rawPts.length <= 2) {
    return [];
  }

  const dense: StrokePoint[] = [rawPts[0]];
  const maxStep = Math.max(2.5, Math.min(8, radius * 0.4));
  for (let i = 0; i < rawPts.length - 1; i++) {
    const a = rawPts[i];
    const b = rawPts[i + 1];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist / maxStep));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      dense.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        pressure: a.pressure + (b.pressure - a.pressure) * t,
        tiltX:
          a.tiltX !== undefined && b.tiltX !== undefined
            ? a.tiltX + (b.tiltX - a.tiltX) * t
            : b.tiltX,
        tiltY:
          a.tiltY !== undefined && b.tiltY !== undefined
            ? a.tiltY + (b.tiltY - a.tiltY) * t
            : b.tiltY,
        timestamp: a.timestamp + (b.timestamp - a.timestamp) * t,
      });
    }
  }

  const effectiveR = Math.max(2, radius + stroke.width * 0.5);
  const rSq = effectiveR * effectiveR;

  const segments: StrokePoint[][] = [];
  let current: StrokePoint[] = [];
  let removedAny = false;

  for (let i = 0; i < dense.length; i++) {
    const p = dense[i];
    const dx = p.x - cx;
    const dy = p.y - cy;
    const inside = dx * dx + dy * dy <= rSq;
    if (!inside) {
      current.push(p);
    } else {
      removedAny = true;
      if (current.length > 0) {
        if (current.length >= 2) {
          segments.push(current);
        }
        current = [];
      }
    }
  }
  if (!removedAny) return null;
  if (current.length >= 2) {
    segments.push(current);
  }

  if (segments.length === 0) return [];
  return segments.map((pts, idx) => ({
    ...stroke,
    id: idx === 0 ? stroke.id : makeId(),
    points: pts,
  }));
}

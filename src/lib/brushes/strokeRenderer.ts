import type { StrokePoint, StrokeRecord } from "@/lib/db/zorviaDb";
import {
  getBrushById,
  type BrushDefinition,
  type BrushPressureCurve,
} from "@/lib/brushes/penCatalog";
import { hexToRgb, hexToRgba } from "@/lib/brushes/colorUtils";

// Cached procedural graphite grain texture pattern per color key
const grainPatternCache = new Map<string, CanvasPattern | null>();
const MAX_GRAIN_CACHE = 48;

function getGrainPattern(
  ctx: CanvasRenderingContext2D,
  hex: string,
  grainStrength: number
): CanvasPattern | null {
  const bucket = Math.round(grainStrength * 10);
  const key = `${hex.toUpperCase()}_${bucket}`;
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

  // Deterministic pseudo-random noise for stable graphite grain across repaints
  let seed = 1337 ^ (r * 31 + g * 17 + b * 13);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < d.length; i += 4) {
    const n = rand();
    // Create realistic paper-tooth dropouts
    const threshold = 0.22 + (1 - grainStrength) * 0.2;
    const alpha =
      n < threshold
        ? Math.round(n * 180)
        : Math.round(115 + n * 140 * grainStrength);
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = Math.min(255, alpha);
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
 * Computes Catmull-Rom interpolated points for crisp, fluid curves.
 */
function interpolatePoints(
  points: StrokePoint[],
  maxSpacing = 3.2
): StrokePoint[] {
  if (points.length < 2) return points;
  const out: StrokePoint[] = [points[0]];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const steps = Math.max(1, Math.min(18, Math.ceil(dist / maxSpacing)));

    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);

      out.push({
        x,
        y,
        pressure: p1.pressure + (p2.pressure - p1.pressure) * t,
        tiltX:
          p1.tiltX !== undefined && p2.tiltX !== undefined
            ? p1.tiltX + (p2.tiltX - p1.tiltX) * t
            : p2.tiltX,
        tiltY:
          p1.tiltY !== undefined && p2.tiltY !== undefined
            ? p1.tiltY + (p2.tiltY - p1.tiltY) * t
            : p2.tiltY,
        timestamp: p1.timestamp + (p2.timestamp - p1.timestamp) * t,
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
  brush: BrushDefinition,
  p: StrokePoint,
  speedPxPerMs: number
): number {
  const curvedP = applyPressureCurve(p.pressure, brush.pressureCurve);
  const pressureScale =
    1 + (curvedP - 0.5) * 1.15 * brush.pressureSensitivity;
  const tilt = getTiltMagnitude(p.tiltX, p.tiltY);
  const tiltScale = 1 + tilt * 1.4 * brush.tiltSensitivity;
  const velocityDrop =
    brush.velocityTaper > 0
      ? Math.max(0.55, 1 - Math.min(1, speedPxPerMs / 2.2) * 0.42 * brush.velocityTaper)
      : 1;
  return Math.max(0.6, baseWidth * pressureScale * tiltScale * velocityDrop);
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
  ctx.globalCompositeOperation =
    stroke.layer === "highlight"
      ? isDarkPaper
        ? "screen"
        : "multiply"
      : (stroke.blendMode ?? brush.blendMode);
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

function renderVariableRound(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const rawPts = stroke.points;
  if (rawPts.length === 0) return;

  // Constant-width shortcut for maximum FPS & uniform ink
  if (brush.pressureSensitivity < 0.14 && brush.velocityTaper < 0.08 && brush.tiltSensitivity < 0.08) {
    renderUniformPath(ctx, stroke, brush, isDarkPaper);
    return;
  }

  const pts = interpolatePoints(rawPts, Math.max(2, Math.min(5, stroke.width * 0.55)));
  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.globalCompositeOperation =
    stroke.layer === "highlight"
      ? isDarkPaper
        ? "screen"
        : "multiply"
      : (stroke.blendMode ?? brush.blendMode);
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
    const r = resolveSegmentWidth(stroke.width, brush, pts[0], 0) * 0.5;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const dt = Math.max(1, b.timestamp - a.timestamp);
    const speed = dist / dt;
    const w = resolveSegmentWidth(stroke.width, brush, b, speed);

    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders angled calligraphy qalam / chisel nib ribbons with crisp thick/thin contrast.
 */
function renderCalligraphyNib(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean,
  isChisel: boolean
) {
  const rawPts = stroke.points;
  if (rawPts.length === 0) return;

  const angleRad = (((stroke.nibAngleDeg ?? brush.nibAngleDeg ?? 45) * Math.PI) / 180);
  const ratio = stroke.nibRatio ?? brush.nibRatio ?? 0.22;
  const pts = interpolatePoints(rawPts, isChisel ? 2.8 : 2.2);

  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.globalCompositeOperation =
    stroke.layer === "highlight"
      ? isDarkPaper
        ? "screen"
        : "multiply"
      : (stroke.blendMode ?? brush.blendMode);
  ctx.fillStyle = stroke.color;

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

    if (isChisel) {
      // Flat rectangular chisel polygon bridged smoothly
      ctx.beginPath();
      ctx.moveTo(p1.x - dx1, p1.y - dy1);
      ctx.lineTo(p1.x + dx1, p1.y + dy1);
      ctx.lineTo(p2.x + dx2, p2.y + dy2);
      ctx.lineTo(p2.x - dx2, p2.y - dy2);
      ctx.closePath();
      ctx.fill();
    } else {
      // Calligraphic nib quad + subtle elliptical cap so turns never separate
      ctx.beginPath();
      ctx.moveTo(p1.x - dx1, p1.y - dy1);
      ctx.lineTo(p1.x + dx1, p1.y + dy1);
      ctx.lineTo(p2.x + dx2, p2.y + dy2);
      ctx.lineTo(p2.x - dx2, p2.y - dy2);
      ctx.closePath();
      ctx.fill();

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

  // Stamp start nib cap
  const startHalf =
    resolveSegmentWidth(stroke.width, brush, pts[0], 0) * 0.54;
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
    const h1 = resolveSegmentWidth(stroke.width, brush, a, speed) * 0.54;
    const h2 = resolveSegmentWidth(stroke.width, brush, b, speed) * 0.54;
    drawRibbonQuad(a, b, h1, h2, h2 * ratio);
  }

  ctx.restore();
}

/**
 * Renders textured graphite pencil strokes (HB / 4B) with tilt-sensitive shading & grain.
 */
function renderTexturedPencil(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  brush: BrushDefinition,
  isDarkPaper: boolean
) {
  const rawPts = stroke.points;
  if (rawPts.length === 0) return;
  const pts = interpolatePoints(rawPts, 3.0);
  const grain = stroke.grainStrength ?? brush.grainStrength ?? 0.65;
  const pattern = getGrainPattern(ctx, stroke.color, grain);

  ctx.save();
  ctx.globalCompositeOperation =
    stroke.layer === "highlight"
      ? isDarkPaper
        ? "screen"
        : "multiply"
      : "source-over";
  ctx.strokeStyle = pattern ?? stroke.color;
  ctx.fillStyle = pattern ?? stroke.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (pts.length === 1) {
    const tilt = getTiltMagnitude(pts[0].tiltX, pts[0].tiltY);
    ctx.globalAlpha = stroke.opacity * Math.min(1, 0.5 + pts[0].pressure * 0.5);
    ctx.beginPath();
    ctx.arc(
      pts[0].x,
      pts[0].y,
      stroke.width * (0.5 + tilt * 0.75),
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const tilt = getTiltMagnitude(b.tiltX, b.tiltY);
    const pressure = applyPressureCurve(b.pressure, brush.pressureCurve);
    const w = Math.max(
      0.8,
      stroke.width * (0.65 + pressure * 0.65) * (1 + tilt * 1.45 * brush.tiltSensitivity)
    );
    // Darker shading when pressing harder, softer wider grain when tilted
    const segAlpha = Math.max(
      0.12,
      Math.min(1, stroke.opacity * (0.38 + pressure * 0.62) * (1 - tilt * 0.25))
    );
    ctx.globalAlpha = segAlpha;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // Soft graphite core edge for crispness on HB
  if (grain < 0.78) {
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
  ctx.globalCompositeOperation =
    stroke.layer === "highlight"
      ? isDarkPaper
        ? "screen"
        : "multiply"
      : "source-over";
  for (const p of pts) {
    const radius = Math.max(
      3,
      resolveSegmentWidth(stroke.width, brush, p, 0) * 0.75
    );
    const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
    grad.addColorStop(0, hexToRgba(stroke.color, stroke.opacity * 0.35));
    grad.addColorStop(0.55, hexToRgba(stroke.color, stroke.opacity * 0.14));
    grad.addColorStop(1, hexToRgba(stroke.color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeRecord,
  isDarkPaper = false
) {
  if (!stroke.points || stroke.points.length === 0) return;
  const brush = getBrushById(stroke.brushId);

  switch (brush.tipGeometry) {
    case "calligraphy":
      renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, false);
      return;
    case "chisel":
      renderCalligraphyNib(ctx, stroke, brush, isDarkPaper, true);
      return;
    case "textured":
      renderTexturedPencil(ctx, stroke, brush, isDarkPaper);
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

export function renderStrokesToCanvas(
  ctx: CanvasRenderingContext2D,
  strokes: StrokeRecord[],
  width: number,
  height: number,
  dpr: number,
  isDarkPaper = false
) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, Math.round(width * dpr), Math.round(height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let i = 0; i < strokes.length; i++) {
    renderStroke(ctx, strokes[i], isDarkPaper);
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

/**
 * Splits a single vector stroke geometrically wherever the eraser circle intersects it.
 * Returns null if unchanged, [] if fully erased, or an array of remaining sub-strokes.
 */
export function splitStrokeByEraserCircle(
  stroke: StrokeRecord,
  cx: number,
  cy: number,
  radius: number,
  makeId: () => string
): StrokeRecord[] | null {
  if (!doesCircleHitStroke(stroke, cx, cy, radius)) {
    return null; // untouched
  }

  const rawPts = stroke.points;
  if (rawPts.length <= 2) {
    return [];
  }

  // Subdivide dense points slightly so precision erasing carves cleanly even along long fast lines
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

  const effectiveR = Math.max(2, radius + stroke.width * 0.2);
  const rSq = effectiveR * effectiveR;

  const segments: StrokePoint[][] = [];
  let current: StrokePoint[] = [];

  for (let i = 0; i < dense.length; i++) {
    const p = dense[i];
    const dx = p.x - cx;
    const dy = p.y - cy;
    const inside = dx * dx + dy * dy <= rSq;
    if (!inside) {
      current.push(p);
    } else if (current.length > 0) {
      if (current.length >= 2) {
        segments.push(current);
      }
      current = [];
    }
  }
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

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  FilePlus2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { evaluateExpression, formatCalcNumber } from "@/lib/calculator/mathEngine";
import { useTranslation } from "@/hooks/useTranslation";

interface GraphFunction {
  id: string;
  label: string;
  expr: string;
  color: string;
  visible: boolean;
}

interface GraphingPanelProps {
  isDarkTheme: boolean;
  onInsertGraph: (payload: {
    title: string;
    expression: string;
    resultText: string;
    imageDataUrl: string;
    width: number;
    height: number;
  }) => void;
}

const DEFAULT_FUNCS: GraphFunction[] = [
  { id: "y1", label: "Y₁", expr: "sin(x)", color: "#2563EB", visible: true },
  { id: "y2", label: "Y₂", expr: "0.15*x^2 - 2", color: "#DC2626", visible: true },
  { id: "y3", label: "Y₃", expr: "cos(x)", color: "#16A34A", visible: false },
  { id: "y4", label: "Y₄", expr: "x", color: "#9333EA", visible: false },
];

export function drawPlotToCanvas(
  canvas: HTMLCanvasElement,
  funcs: GraphFunction[],
  bounds: { xMin: number; xMax: number; yMin: number; yMax: number },
  dark: boolean,
  traceX: number | null = null,
  includeLegend = false
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  // Background
  ctx.fillStyle = dark ? "#0f172a" : "#ffffff";
  ctx.fillRect(0, 0, w, h);

  const toPxX = (x: number) => ((x - bounds.xMin) / (bounds.xMax - bounds.xMin)) * w;
  const toPxY = (y: number) => h - ((y - bounds.yMin) / (bounds.yMax - bounds.yMin)) * h;

  const spanX = bounds.xMax - bounds.xMin;
  const spanY = bounds.yMax - bounds.yMin;
  const niceStep = (span: number) => {
    const raw = span / 8;
    const pow = Math.pow(10, Math.floor(Math.log10(Math.max(1e-9, raw))));
    const norm = raw / pow;
    if (norm < 1.5) return pow;
    if (norm < 3.5) return 2 * pow;
    if (norm < 7.5) return 5 * pow;
    return 10 * pow;
  };
  const stepX = niceStep(spanX);
  const stepY = niceStep(spanY);

  // Gridlines
  ctx.lineWidth = 1;
  ctx.strokeStyle = dark ? "rgba(148,163,184,0.16)" : "rgba(100,116,139,0.18)";
  ctx.beginPath();
  for (let gx = Math.ceil(bounds.xMin / stepX) * stepX; gx <= bounds.xMax; gx += stepX) {
    const px = toPxX(gx);
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
  }
  for (let gy = Math.ceil(bounds.yMin / stepY) * stepY; gy <= bounds.yMax; gy += stepY) {
    const py = toPxY(gy);
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
  }
  ctx.stroke();

  // Axes
  const zeroX = toPxX(0);
  const zeroY = toPxY(0);
  ctx.strokeStyle = dark ? "rgba(226,232,240,0.62)" : "rgba(30,41,59,0.65)";
  ctx.lineWidth = Math.max(1.2, w / 360);
  ctx.beginPath();
  if (zeroX >= 0 && zeroX <= w) {
    ctx.moveTo(zeroX, 0);
    ctx.lineTo(zeroX, h);
  }
  if (zeroY >= 0 && zeroY <= h) {
    ctx.moveTo(0, zeroY);
    ctx.lineTo(w, zeroY);
  }
  ctx.stroke();

  // Tick labels
  const fontSize = Math.max(9, Math.round(w / 32));
  ctx.font = `600 ${fontSize}px ui-monospace, monospace`;
  ctx.fillStyle = dark ? "rgba(203,213,225,0.72)" : "rgba(51,65,85,0.72)";
  const labelY = Math.min(h - 4, Math.max(fontSize + 2, zeroY + fontSize + 2));
  for (let gx = Math.ceil(bounds.xMin / stepX) * stepX; gx <= bounds.xMax; gx += stepX) {
    if (Math.abs(gx) < stepX * 0.1) continue;
    const px = toPxX(gx);
    if (px < 12 || px > w - 16) continue;
    ctx.fillText(Number(gx.toPrecision(3)).toString(), px - 6, labelY);
  }
  const labelX = Math.min(w - 26, Math.max(4, zeroX + 4));
  for (let gy = Math.ceil(bounds.yMin / stepY) * stepY; gy <= bounds.yMax; gy += stepY) {
    if (Math.abs(gy) < stepY * 0.1) continue;
    const py = toPxY(gy);
    if (py < 12 || py > h - 10) continue;
    ctx.fillText(Number(gy.toPrecision(3)).toString(), labelX, py + 3);
  }

  // Curves (RAD mode for graphing standard)
  const samples = Math.min(600, Math.max(240, Math.round(w * 1.1)));
  for (const fn of funcs) {
    if (!fn.visible || !fn.expr.trim()) continue;
    ctx.save();
    ctx.strokeStyle = fn.color;
    ctx.lineWidth = Math.max(2, w / 160);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    let penDown = false;
    let prevPy = 0;

    for (let i = 0; i <= samples; i++) {
      const x = bounds.xMin + (i / samples) * spanX;
      let y = NaN;
      try {
        y = evaluateExpression(fn.expr, {
          angleMode: "RAD",
          variables: { x },
        });
      } catch {
        break;
      }
      if (!Number.isFinite(y) || Math.abs(y) > spanY * 12) {
        penDown = false;
        continue;
      }
      const px = toPxX(x);
      const py = toPxY(y);
      // Break curve across asymptotes
      if (penDown && Math.abs(py - prevPy) > h * 0.72) {
        penDown = false;
      }
      if (!penDown) {
        ctx.moveTo(px, py);
        penDown = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevPy = py;
    }
    ctx.stroke();
    ctx.restore();
  }

  // Hover Trace crosshair
  if (traceX !== null && traceX >= bounds.xMin && traceX <= bounds.xMax) {
    const px = toPxX(traceX);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = dark ? "rgba(250,204,21,0.65)" : "rgba(124,58,237,0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const fn of funcs) {
      if (!fn.visible || !fn.expr.trim()) continue;
      try {
        const y = evaluateExpression(fn.expr, { angleMode: "RAD", variables: { x: traceX } });
        if (Number.isFinite(y)) {
          const py = toPxY(y);
          if (py >= 0 && py <= h) {
            ctx.fillStyle = fn.color;
            ctx.beginPath();
            ctx.arc(px, py, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }
      } catch {
        // ignore invalid expr
      }
    }
    ctx.restore();
  }

  // Optional legend for stamped PNG export
  if (includeLegend) {
    const active = funcs.filter((f) => f.visible && f.expr.trim());
    if (active.length > 0) {
      const pad = 10;
      const lineH = Math.round(fontSize * 1.45);
      const boxH = active.length * lineH + pad;
      const boxW = Math.min(w * 0.6, 220);
      ctx.fillStyle = dark ? "rgba(15,23,42,0.86)" : "rgba(255,255,255,0.9)";
      ctx.strokeStyle = dark ? "rgba(148,163,184,0.35)" : "rgba(100,116,139,0.3)";
      ctx.lineWidth = 1;
      ctx.fillRect(8, 8, boxW, boxH);
      ctx.strokeRect(8, 8, boxW, boxH);

      active.forEach((f, idx) => {
        const ly = 8 + pad * 0.5 + (idx + 0.72) * lineH;
        ctx.fillStyle = f.color;
        ctx.fillRect(14, ly - fontSize * 0.55, 10, 4);
        ctx.fillStyle = dark ? "#f8fafc" : "#0f172a";
        ctx.fillText(`${f.label}: ${f.expr}`, 30, ly);
      });
    }
  }
}

export function GraphingPanel({ isDarkTheme, onInsertGraph }: GraphingPanelProps) {
  const { t } = useTranslation();
  const [funcs, setFuncs] = useState<GraphFunction[]>(DEFAULT_FUNCS);
  const [view, setView] = useState<"graph" | "table">("graph");
  const [bounds, setBounds] = useState({ xMin: -8, xMax: 8, yMin: -5, yMax: 5 });
  const [traceX, setTraceX] = useState<number | null>(null);
  const [tableStart, setTableStart] = useState(-3);
  const [tableStep, setTableStep] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    x: number;
    y: number;
    orig: typeof bounds;
  } | null>(null);

  const renderGraph = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawPlotToCanvas(canvas, funcs, bounds, isDarkTheme, traceX, false);
  }, [bounds, funcs, isDarkTheme, traceX]);

  useEffect(() => {
    if (view === "graph") renderGraph();
  }, [renderGraph, view]);

  const zoomBounds = (factor: number) => {
    setBounds((b) => {
      const cx = (b.xMin + b.xMax) * 0.5;
      const cy = (b.yMin + b.yMax) * 0.5;
      const hx = ((b.xMax - b.xMin) * 0.5) * factor;
      const hy = ((b.yMax - b.yMin) * 0.5) * factor;
      return { xMin: cx - hx, xMax: cx + hx, yMin: cy - hy, yMax: cy + hy };
    });
  };

  const resetBounds = () => {
    setBounds({ xMin: -8, xMax: 8, yMin: -5, yMax: 5 });
    setTraceX(null);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, orig: { ...bounds } };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (dragRef.current) {
      const dxPx = e.clientX - dragRef.current.x;
      const dyPx = e.clientY - dragRef.current.y;
      const o = dragRef.current.orig;
      const dx = -(dxPx / rect.width) * (o.xMax - o.xMin);
      const dy = (dyPx / rect.height) * (o.yMax - o.yMin);
      setBounds({
        xMin: o.xMin + dx,
        xMax: o.xMax + dx,
        yMin: o.yMin + dy,
        yMax: o.yMax + dy,
      });
    } else if (rect.width > 0) {
      const frac = (e.clientX - rect.left) / rect.width;
      setTraceX(bounds.xMin + frac * (bounds.xMax - bounds.xMin));
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const traceReadout = useMemo(() => {
    if (traceX === null) return null;
    const active = funcs.filter((f) => f.visible && f.expr.trim());
    return active.slice(0, 2).map((f) => {
      try {
        const y = evaluateExpression(f.expr, { angleMode: "RAD", variables: { x: traceX } });
        return `${f.label}=${formatCalcNumber(y)}`;
      } catch {
        return `${f.label}=ERR`;
      }
    });
  }, [funcs, traceX]);

  const tableRows = useMemo(() => {
    const active = funcs.filter((f) => f.visible && f.expr.trim());
    const rows: { x: number; vals: string[] }[] = [];
    const safeStep = Math.abs(tableStep) < 0.01 ? 1 : tableStep;
    for (let i = 0; i < 9; i++) {
      const x = tableStart + i * safeStep;
      const vals = active.map((f) => {
        try {
          return formatCalcNumber(
            evaluateExpression(f.expr, { angleMode: "RAD", variables: { x } })
          );
        } catch {
          return "ERR";
        }
      });
      rows.push({ x, vals });
    }
    return { active, rows };
  }, [funcs, tableStart, tableStep]);

  const handleStampGraph = () => {
    const off = document.createElement("canvas");
    off.width = 640;
    off.height = 420;
    drawPlotToCanvas(off, funcs, bounds, isDarkTheme, null, true);
    const dataUrl = off.toDataURL("image/png");
    const activeLabels = funcs
      .filter((f) => f.visible && f.expr.trim())
      .map((f) => `${f.label}=${f.expr}`)
      .join(", ");
    onInsertGraph({
      title: "TI-84 Plus CE Graph",
      expression: activeLabels || "f(x)",
      resultText: `x:[${bounds.xMin.toFixed(1)}, ${bounds.xMax.toFixed(1)}] y:[${bounds.yMin.toFixed(1)}, ${bounds.yMax.toFixed(1)}]`,
      imageDataUrl: dataUrl,
      width: 340,
      height: 224,
    });
  };

  return (
    <div className="space-y-2">
      {/* Sub-header: TI-84 Plus CE Style Switch + Zoom Controls */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
          <button
            type="button"
            onClick={() => setView("graph")}
            className={`px-2.5 h-6 rounded-md text-[10px] font-bold cursor-pointer ${
              view === "graph"
                ? "bg-blue-600 text-white"
                : "text-[var(--text-secondary)]"
            }`}
          >
            {t.editor.calculator.graphTab}
          </button>
          <button
            type="button"
            onClick={() => setView("table")}
            className={`px-2.5 h-6 rounded-md text-[10px] font-bold cursor-pointer ${
              view === "table"
                ? "bg-blue-600 text-white"
                : "text-[var(--text-secondary)]"
            }`}
          >
            {t.editor.calculator.tableTab}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => zoomBounds(0.75)}
            title="Zoom In"
            className="w-7 h-7 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-blue-400 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomBounds(1.35)}
            title="Zoom Out"
            className="w-7 h-7 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-blue-400 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetBounds}
            title={t.editor.calculator.resetView}
            className="w-7 h-7 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-blue-400 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Canvas or Value Table */}
      {view === "graph" ? (
        <div className="rounded-xl overflow-hidden border border-slate-500/40 relative shadow-inner">
          <canvas
            ref={canvasRef}
            width={340}
            height={200}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => {
              dragRef.current = null;
              setTraceX(null);
            }}
            className="w-full h-[184px] block cursor-grab active:cursor-grabbing touch-none"
          />
          {traceX !== null && traceReadout && (
            <div className="absolute top-1.5 start-1.5 px-2 py-0.5 rounded-md bg-black/70 text-[9.5px] font-mono text-white pointer-events-none">
              x={traceX.toFixed(2)} {traceReadout.join(" · ")}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[10px]">
            <label className="flex items-center gap-1 flex-1">
              <span className="font-mono text-[var(--text-muted)]">Start:</span>
              <input
                type="number"
                value={tableStart}
                onChange={(e) => setTableStart(Number(e.target.value) || 0)}
                className="zorvia-input h-6 w-full rounded px-1.5 font-mono text-[10px]"
              />
            </label>
            <label className="flex items-center gap-1 flex-1">
              <span className="font-mono text-[var(--text-muted)]">ΔX:</span>
              <input
                type="number"
                step="0.5"
                value={tableStep}
                onChange={(e) => setTableStep(Number(e.target.value) || 1)}
                className="zorvia-input h-6 w-full rounded px-1.5 font-mono text-[10px]"
              />
            </label>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] overflow-hidden max-h-[160px] overflow-y-auto bg-[var(--bg-input)]">
            <table className="w-full text-[10px] font-mono">
              <thead className="bg-blue-600/15 sticky top-0">
                <tr>
                  <th className="px-2 py-1 text-start font-bold">X</th>
                  {tableRows.active.map((f) => (
                    <th key={f.id} className="px-2 py-1 text-end font-bold" style={{ color: f.color }}>
                      {f.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableRows.rows.map((r, i) => (
                  <tr key={i} className="border-t border-[var(--border-subtle)]">
                    <td className="px-2 py-0.5 text-[var(--text-primary)]">{formatCalcNumber(r.x)}</td>
                    {r.vals.map((v, j) => (
                      <td key={j} className="px-2 py-0.5 text-end text-[var(--text-secondary)]">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Color-Coded Function Inputs Y1..Y4 */}
      <div className="space-y-1">
        {funcs.map((f) => (
          <div key={f.id} className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setFuncs((prev) =>
                  prev.map((item) =>
                    item.id === f.id ? { ...item, visible: !item.visible } : item
                  )
                )
              }
              className="w-6 h-6 rounded flex items-center justify-center shrink-0 cursor-pointer border border-[var(--border-subtle)]"
              style={{
                backgroundColor: f.visible ? `${f.color}22` : "transparent",
                color: f.color,
              }}
              aria-label={`Toggle ${f.label}`}
            >
              {f.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-45" />}
            </button>
            <span
              className="text-[10px] font-mono font-extrabold w-6 shrink-0"
              style={{ color: f.color }}
            >
              {f.label}=
            </span>
            <input
              type="text"
              dir="ltr"
              value={f.expr}
              onChange={(e) =>
                setFuncs((prev) =>
                  prev.map((item) =>
                    item.id === f.id ? { ...item, expr: e.target.value } : item
                  )
                )
              }
              placeholder="sin(x), x^2 - 1, ..."
              className="zorvia-input h-7 flex-1 rounded-lg px-2 text-[11px] font-mono"
            />
          </div>
        ))}
      </div>

      {/* Insert Graph Button */}
      <button
        type="button"
        data-testid="calc-insert-graph-btn"
        onClick={handleStampGraph}
        className="w-full min-h-[36px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md"
      >
        <FilePlus2 className="w-4 h-4" />
        {t.editor.calculator.insertGraphBtn}
      </button>
    </div>
  );
}

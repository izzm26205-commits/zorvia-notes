"use client";
import React, { useState, useRef, useEffect } from "react";
import {
  Sparkles,
  X,
  EyeOff,
  Trash2,
  Lock,
  Layers as LayersIcon,
  Link2,
} from "lucide-react";
import {
  createManagedObjectUrl,
  revokeBlobUrlsByScope,
  revokeManagedObjectUrl,
} from "@/lib/perf/memoryManager";

const PRO_TOOLS_IMAGE_SCOPE = "pro-tools-images";

export type ProToolId =
  | "none"
  | "laser"
  | "study_tape"
  | "ruler"
  | "shapes"
  | "protractor"
  | "compass"
  | "layers"
  | "lasso"
  | "ocr"
  | "stickers"
  | "tables"
  | "equations"
  | "links"
  | "images";

interface TapeItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  revealed: boolean;
}
interface ShapeItem {
  id: string;
  kind: "axes" | "circle" | "rect" | "triangle";
  x: number;
  y: number;
  size: number;
  color: string;
}
interface StickerItem {
  id: string;
  text: string;
  x: number;
  y: number;
}
interface ImageItem {
  id: string;
  url: string;
  x: number;
  y: number;
  w: number;
}
interface TableItem {
  id: string;
  x: number;
  y: number;
  rows: number;
  cols: number;
  cells: string[];
}
interface EqItem {
  id: string;
  text: string;
  x: number;
  y: number;
}
interface LinkItem {
  id: string;
  title: string;
  url: string;
  x: number;
  y: number;
}
interface Props {
  locale: "ar" | "en";
  isVip: boolean;
  onRequestUnlock?: (f: string) => void;
  onActivateTextTool?: () => void;
  externalLaserActive?: boolean;
  onExternalLaserChange?: (active: boolean) => void;
}

interface DragState {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  offsetX: number;
  offsetY: number;
  moved: boolean;
  kind: "ruler" | "protractor" | "image" | "sticker" | "table" | "eq" | "link";
  id?: string;
}

interface ResizeState {
  pointerId: number;
  id: string;
  startClientX: number;
  originW: number;
}

const TAPE_COLORS = ["#f59e0b", "#3b82f6", "#10b981", "#ec4899", "#8b5cf6"];
const LASER_COLORS = ["#ef4444", "#22c55e", "#3b82f6", "#eab308"];
const STICKERS = ["✅", "❌", "⭐", "⚠️", "📌", "💡", "⚛️", "📐", "🔥", "🎯"];
const MATH_SYMS = ["√", "∑", "∫", "π", "∞", "≠", "≤", "≥", "x²", "θ", "Δ", "→"];

export function ProToolsSuite({
  locale,
  isVip,
  onRequestUnlock,
  onActivateTextTool,
  externalLaserActive,
  onExternalLaserChange,
}: Props) {
  const isAr = locale === "ar";
  const [open, setOpen] = useState(false);
  const [tool, setTool] = useState<ProToolId>("none");
  const [lCol, setLCol] = useState("#ef4444");

  useEffect(() => {
    if (externalLaserActive === undefined) return;
    queueMicrotask(() => {
      setTool((prev) => {
        if (externalLaserActive) return "laser";
        return prev === "laser" ? "none" : prev;
      });
    });
  }, [externalLaserActive]);

  // True glowing laser pointer state (dot only, zero lines)
  const lRef = useRef<HTMLCanvasElement | null>(null);
  const laserPointRef = useRef<{ x: number; y: number } | null>(null);
  const laserDownRef = useRef(false);

  const [tapes, setTapes] = useState<TapeItem[]>([]);
  const [tCol, setTCol] = useState("#f59e0b");
  const [dTape, setDTape] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);

  const [ruler, setRuler] = useState({ x: 160, y: 240, angle: 0 });
  const [prot, setProt] = useState({ x: 220, y: 260, angle: 0 });
  const [radius, setRadius] = useState(90);
  const [circles, setCircles] = useState<
    { id: string; x: number; y: number; r: number }[]
  >([]);
  const [shapes, setShapes] = useState<ShapeItem[]>([]);
  const [stickers, setStickers] = useState<StickerItem[]>([]);
  const [images, setImages] = useState<ImageItem[]>([]);

  useEffect(() => {
    return () => {
      revokeBlobUrlsByScope(PRO_TOOLS_IMAGE_SCOPE);
    };
  }, []);
  const [tables, setTables] = useState<TableItem[]>([]);
  const [eqs, setEqs] = useState<EqItem[]>([]);
  const [eqInput, setEqInput] = useState("f(x) = ∫ x² dx");
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("https://");
  const [inkOpacity, setInkOpacity] = useState(100);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Unified smooth drag & resize refs (pointer capture + touchAction: "none")
  const dragRef = useRef<DragState | null>(null);
  const resizeRef = useRef<ResizeState | null>(null);

  // Clear laser dot immediately when exiting laser mode
  useEffect(() => {
    if (tool !== "laser") {
      laserDownRef.current = false;
      laserPointRef.current = null;
      return;
    }

    let raf = 0;
    const renderLoop = () => {
      const c = lRef.current;
      if (c) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = window.innerWidth;
        const h = window.innerHeight;
        if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
          c.width = Math.round(w * dpr);
          c.height = Math.round(h * dpr);
        }
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);

          const pt = laserPointRef.current;
          if (pt) {
            // Draw ONLY a glowing laser pointer dot — never draw connected lines
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
            ctx.fillStyle = lCol;
            ctx.shadowBlur = 22;
            ctx.shadowColor = lCol;
            ctx.fill();

            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.shadowBlur = 0;
            ctx.fill();
            ctx.restore();
          }
        }
      }
      raf = requestAnimationFrame(renderLoop);
    };

    raf = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(raf);
  }, [tool, lCol]);

  const startDrag = (
    e: React.PointerEvent<HTMLElement>,
    kind: DragState["kind"],
    originX: number,
    originY: number,
    id?: string
  ) => {
    if ((e.target as HTMLElement).closest("button, input, [data-resize-handle='true']")) {
      return;
    }
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      offsetX: e.clientX - originX,
      offsetY: e.clientY - originY,
      moved: false,
      kind,
      id,
    };
  };

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (!drag.moved && Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) >= 6) {
      drag.moved = true;
    }
    const nx = Math.round(e.clientX - drag.offsetX);
    const ny = Math.round(e.clientY - drag.offsetY);
    switch (drag.kind) {
      case "ruler":
        setRuler((p) => ({ ...p, x: nx, y: ny }));
        break;
      case "protractor":
        setProt((p) => ({ ...p, x: nx, y: ny }));
        break;
      case "image":
        if (drag.id) {
          setImages((p) =>
            p.map((im) => (im.id === drag.id ? { ...im, x: nx, y: ny } : im))
          );
        }
        break;
      case "sticker":
        if (drag.id) {
          setStickers((p) =>
            p.map((st) => (st.id === drag.id ? { ...st, x: nx, y: ny } : st))
          );
        }
        break;
      case "table":
        if (drag.id) {
          setTables((p) =>
            p.map((tb) => (tb.id === drag.id ? { ...tb, x: nx, y: ny } : tb))
          );
        }
        break;
      case "eq":
        if (drag.id) {
          setEqs((p) =>
            p.map((eq) => (eq.id === drag.id ? { ...eq, x: nx, y: ny } : eq))
          );
        }
        break;
      case "link":
        if (drag.id) {
          setLinks((p) =>
            p.map((lk) => (lk.id === drag.id ? { ...lk, x: nx, y: ny } : lk))
          );
        }
        break;
    }
  };

  const endDrag = (
    e: React.PointerEvent<HTMLElement>,
    onTap?: () => void
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if already released
    }
    const wasMoved = drag.moved;
    dragRef.current = null;
    if (!wasMoved && onTap && e.type === "pointerup") {
      onTap();
    }
  };

  const startImageResize = (
    e: React.PointerEvent<HTMLButtonElement>,
    im: ImageItem
  ) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
    resizeRef.current = {
      pointerId: e.pointerId,
      id: im.id,
      startClientX: e.clientX,
      originW: im.w,
    };
  };

  const moveImageResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rs = resizeRef.current;
    if (!rs || rs.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const maxW = Math.max(120, window.innerWidth - 24);
    const nextW = Math.max(
      80,
      Math.min(maxW, Math.round(rs.originW + (e.clientX - rs.startClientX)))
    );
    setImages((p) => p.map((im) => (im.id === rs.id ? { ...im, w: nextW } : im)));
  };

  const endImageResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rs = resizeRef.current;
    if (!rs || rs.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if already released
    }
    resizeRef.current = null;
  };

  const list = [
    { id: "laser" as const, ar: "مؤشر الليزر", en: "Laser", vip: false },
    { id: "study_tape" as const, ar: "شريط المذاكرة", en: "Study Tape", vip: false },
    { id: "ruler" as const, ar: "المسطرة", en: "Ruler", vip: false },
    { id: "shapes" as const, ar: "أشكال ذكية", en: "Shapes", vip: false },
    { id: "images" as const, ar: "إدراج صورة", en: "Insert Image", vip: false },
    { id: "layers" as const, ar: "الطبقات", en: "Layers", vip: false },
    { id: "lasso" as const, ar: "التحديد الحر", en: "Lasso", vip: false },
    { id: "protractor" as const, ar: "المنقلة", en: "Protractor", vip: true },
    { id: "compass" as const, ar: "الفرجار", en: "Compass", vip: true },
    { id: "stickers" as const, ar: "الملصقات", en: "Stickers", vip: true },
    { id: "tables" as const, ar: "الجداول", en: "Tables", vip: true },
    { id: "equations" as const, ar: "معادلات رياضية", en: "Equations", vip: true },
    { id: "ocr" as const, ar: "خط اليد لنص", en: "OCR", vip: true },
    { id: "links" as const, ar: "روابط وقصاصات", en: "Links", vip: true },
  ];

  const clearLaser = () => {
    laserDownRef.current = false;
    laserPointRef.current = null;
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const url = createManagedObjectUrl(f, PRO_TOOLS_IMAGE_SCOPE);
          setImages((p) => [
            ...p,
            { id: String(Date.now()), url, x: 180, y: 180, w: 240 },
          ]);
          e.target.value = "";
        }}
      />

      {/* True Glowing Laser Pointer Overlay (Dot Only, No Lines) */}
      {tool === "laser" && (
        <div
          data-testid="laser-pointer-overlay"
          style={{ touchAction: "none" }}
          className="fixed inset-0 z-[36] cursor-crosshair touch-none"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture?.(e.pointerId);
            } catch {
              // Ignore synthetic pointer capture errors
            }
            laserDownRef.current = true;
            laserPointRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!laserDownRef.current) return;
            e.stopPropagation();
            laserPointRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            try {
              e.currentTarget.releasePointerCapture?.(e.pointerId);
            } catch {
              // Ignore if already released
            }
            clearLaser();
          }}
          onPointerCancel={clearLaser}
          onPointerLeave={clearLaser}
        >
          <canvas ref={lRef} className="w-full h-full pointer-events-none" />
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 text-white shadow-xl">
            {LASER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setLCol(c)}
                className={
                  "w-5 h-5 rounded-full cursor-pointer " +
                  (lCol === c ? "ring-2 ring-white" : "")
                }
                style={{ backgroundColor: c }}
              />
            ))}
            <button
              type="button"
              onClick={() => {
                clearLaser();
                setTool("none");
                onExternalLaserChange?.(false);
              }}
              className="ms-2 px-2 py-0.5 text-xs rounded-full bg-white/20 cursor-pointer"
            >
              {isAr ? "إنهاء" : "Done"}
            </button>
          </div>
        </div>
      )}

      {/* Study Tape Items */}
      {tapes.map((tp) => (
        <div
          key={tp.id}
          onClick={() =>
            setTapes((p) =>
              p.map((x) =>
                x.id === tp.id ? { ...x, revealed: !x.revealed } : x
              )
            )
          }
          style={{
            touchAction: "none",
            left: tp.x,
            top: tp.y,
            width: tp.w,
            height: tp.h,
            backgroundColor: tp.revealed ? "transparent" : tp.color,
            borderColor: tp.color,
          }}
          className="fixed z-[34] rounded border-2 border-dashed cursor-pointer flex items-center justify-center group"
        >
          {!tp.revealed ? (
            <EyeOff className="w-3.5 h-3.5 text-white" />
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setTapes((p) => p.filter((x) => x.id !== tp.id));
              }}
              className="opacity-0 group-hover:opacity-100 p-1 rounded bg-rose-600 text-white cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      ))}

      {/* Draw Study Tape Overlay */}
      {tool === "study_tape" && (
        <div
          style={{ touchAction: "none" }}
          className="fixed inset-0 z-[35] cursor-crosshair touch-none"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture?.(e.pointerId);
            } catch {
              // Ignore
            }
            setDTape({
              x0: e.clientX,
              y0: e.clientY,
              x1: e.clientX,
              y1: e.clientY,
            });
          }}
          onPointerMove={(e) => {
            if (dTape) {
              e.stopPropagation();
              setDTape({ ...dTape, x1: e.clientX, y1: e.clientY });
            }
          }}
          onPointerUp={(e) => {
            try {
              e.currentTarget.releasePointerCapture?.(e.pointerId);
            } catch {
              // Ignore
            }
            if (dTape) {
              setTapes((p) => [
                ...p,
                {
                  id: String(Date.now()),
                  x: Math.min(dTape.x0, dTape.x1),
                  y: Math.min(dTape.y0, dTape.y1),
                  w: Math.max(60, Math.abs(dTape.x1 - dTape.x0)),
                  h: Math.max(26, Math.abs(dTape.y1 - dTape.y0)),
                  color: tCol,
                  revealed: false,
                },
              ]);
              setDTape(null);
            }
          }}
        >
          {dTape && (
            <div
              style={{
                touchAction: "none",
                left: Math.min(dTape.x0, dTape.x1),
                top: Math.min(dTape.y0, dTape.y1),
                width: Math.abs(dTape.x1 - dTape.x0),
                height: Math.max(24, Math.abs(dTape.y1 - dTape.y0)),
                backgroundColor: tCol,
              }}
              className="fixed rounded opacity-80 pointer-events-none"
            />
          )}
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 text-white">
            {TAPE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setTCol(c)}
                className={
                  "w-5 h-5 rounded-full cursor-pointer " +
                  (tCol === c ? "ring-2 ring-white" : "")
                }
                style={{ backgroundColor: c }}
              />
            ))}
            <button
              type="button"
              onClick={() => setTool("none")}
              className="ms-2 px-2 py-0.5 text-xs rounded-full bg-white/20 cursor-pointer"
            >
              {isAr ? "إنهاء" : "Done"}
            </button>
          </div>
        </div>
      )}

      {/* Draggable Ruler */}
      {tool === "ruler" && (
        <div
          style={{
            touchAction: "none",
            left: ruler.x,
            top: ruler.y,
            transform: `rotate(${ruler.angle}deg)`,
          }}
          onPointerDown={(e) => startDrag(e, "ruler", ruler.x, ruler.y)}
          onPointerMove={moveDrag}
          onPointerUp={(e) => endDrag(e)}
          onPointerCancel={(e) => endDrag(e)}
          className="fixed z-[38] w-96 h-12 rounded-lg bg-sky-500/25 backdrop-blur-md border-2 border-sky-500 shadow-xl cursor-move select-none touch-none flex items-center justify-between px-3"
        >
          <span className="text-xs font-bold">{ruler.angle}°</span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setRuler((p) => ({ ...p, angle: (p.angle - 15 + 360) % 360 }));
              }}
              className="px-2 py-0.5 text-xs rounded bg-sky-600 text-white cursor-pointer"
            >
              -15°
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setRuler((p) => ({ ...p, angle: (p.angle + 15) % 360 }));
              }}
              className="px-2 py-0.5 text-xs rounded bg-sky-600 text-white cursor-pointer"
            >
              +15°
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setTool("none");
              }}
              className="p-1 rounded bg-rose-600 text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Draggable Protractor */}
      {tool === "protractor" && (
        <div
          style={{
            touchAction: "none",
            left: prot.x,
            top: prot.y,
            transform: `rotate(${prot.angle}deg)`,
          }}
          onPointerDown={(e) => startDrag(e, "protractor", prot.x, prot.y)}
          onPointerMove={moveDrag}
          onPointerUp={(e) => endDrag(e)}
          onPointerCancel={(e) => endDrag(e)}
          className="fixed z-[38] w-64 h-36 rounded-t-full bg-emerald-500/25 backdrop-blur-md border-2 border-emerald-500 shadow-xl cursor-move select-none touch-none flex flex-col items-center justify-end pb-2"
        >
          <span className="text-xs font-bold mb-1">{prot.angle}°</span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setProt((p) => ({ ...p, angle: (p.angle - 10 + 360) % 360 }));
              }}
              className="px-2 py-0.5 text-xs rounded bg-emerald-600 text-white cursor-pointer"
            >
              -10°
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setProt((p) => ({ ...p, angle: (p.angle + 10) % 360 }));
              }}
              className="px-2 py-0.5 text-xs rounded bg-emerald-600 text-white cursor-pointer"
            >
              +10°
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setTool("none");
              }}
              className="p-1 rounded bg-rose-600 text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Compass Circles & Smart Shapes */}
      <svg className="fixed inset-0 w-full h-full pointer-events-none z-[32]">
        {circles.map((c) => (
          <circle
            key={c.id}
            cx={c.x}
            cy={c.y}
            r={c.r}
            fill="none"
            stroke="#8b5cf6"
            strokeWidth="2.5"
          />
        ))}
        {shapes.map((s) =>
          s.kind === "circle" ? (
            <circle
              key={s.id}
              cx={s.x}
              cy={s.y}
              r={55}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
            />
          ) : s.kind === "rect" ? (
            <rect
              key={s.id}
              x={s.x - 60}
              y={s.y - 40}
              width={120}
              height={80}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
            />
          ) : s.kind === "triangle" ? (
            <polygon
              key={s.id}
              points={`${s.x},${s.y - 50} ${s.x - 55},${s.y + 45} ${s.x + 55},${s.y + 45}`}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
            />
          ) : (
            <g key={s.id} stroke={s.color} strokeWidth="2">
              <line x1={s.x - 80} y1={s.y} x2={s.x + 80} y2={s.y} />
              <line x1={s.x} y1={s.y - 80} x2={s.x} y2={s.y + 80} />
            </g>
          )
        )}
      </svg>

      {/* Draggable Stickers */}
      {stickers.map((st) => (
        <div
          key={st.id}
          onPointerDown={(e) => startDrag(e, "sticker", st.x, st.y, st.id)}
          onPointerMove={moveDrag}
          onPointerUp={(e) =>
            endDrag(e, () =>
              setStickers((p) => p.filter((x) => x.id !== st.id))
            )
          }
          onPointerCancel={(e) => endDrag(e)}
          style={{ touchAction: "none", left: st.x, top: st.y }}
          className="fixed z-[33] text-3xl cursor-grab active:cursor-grabbing select-none touch-none"
        >
          {st.text}
        </div>
      ))}

      {/* Freely Draggable & Resizable Inserted Images */}
      {images.map((im) => (
        <div
          key={im.id}
          data-testid={`inserted-image-${im.id}`}
          onPointerDown={(e) => startDrag(e, "image", im.x, im.y, im.id)}
          onPointerMove={moveDrag}
          onPointerUp={(e) => endDrag(e)}
          onPointerCancel={(e) => endDrag(e)}
          style={{ touchAction: "none", left: im.x, top: im.y, width: im.w }}
          className="fixed z-[33] rounded-lg overflow-hidden border border-slate-400/60 shadow-xl cursor-grab active:cursor-grabbing select-none touch-none group bg-black/5"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={im.url}
            alt=""
            draggable={false}
            className="w-full h-auto pointer-events-none block"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              revokeManagedObjectUrl(im.url);
              setImages((p) => p.filter((x) => x.id !== im.id));
            }}
            aria-label="Delete image"
            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-rose-600/90 text-white shadow cursor-pointer opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          {/* Touch & Pen Resize Handle */}
          <button
            type="button"
            data-resize-handle="true"
            data-testid={`inserted-image-resize-${im.id}`}
            aria-label="Resize image"
            onPointerDown={(e) => startImageResize(e, im)}
            onPointerMove={moveImageResize}
            onPointerUp={endImageResize}
            onPointerCancel={endImageResize}
            style={{ touchAction: "none" }}
            className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-md bg-slate-900/60 text-white flex items-end justify-end p-1 cursor-nwse-resize touch-none"
          >
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 border-r-2 border-b-2 border-white rounded-br-[2px]"
            />
          </button>
        </div>
      ))}

      {/* Draggable Tables */}
      {tables.map((tb) => (
        <div
          key={tb.id}
          onPointerDown={(e) => startDrag(e, "table", tb.x, tb.y, tb.id)}
          onPointerMove={moveDrag}
          onPointerUp={(e) => endDrag(e)}
          onPointerCancel={(e) => endDrag(e)}
          style={{ touchAction: "none", left: tb.x, top: tb.y }}
          className="fixed z-[33] bg-[var(--bg-surface)]/95 border border-cyan-500/60 rounded-lg shadow-xl p-1.5 cursor-grab active:cursor-grabbing touch-none group"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setTables((p) => p.filter((x) => x.id !== tb.id));
            }}
            className="absolute -top-2.5 -right-2.5 p-1 rounded-full bg-rose-600 text-white cursor-pointer opacity-80 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <div className="grid grid-cols-3 gap-1">
            {tb.cells.map((val, idx) => (
              <input
                key={idx}
                value={val}
                onChange={(e) =>
                  setTables((p) =>
                    p.map((x) =>
                      x.id === tb.id
                        ? {
                            ...x,
                            cells: x.cells.map((c, ci) =>
                              ci === idx ? e.target.value : c
                            ),
                          }
                        : x
                    )
                  )
                }
                className="w-20 px-1.5 py-1 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-primary)]"
              />
            ))}
          </div>
        </div>
      ))}

      {/* Draggable Equations */}
      {eqs.map((eq) => (
        <div
          key={eq.id}
          onPointerDown={(e) => startDrag(e, "eq", eq.x, eq.y, eq.id)}
          onPointerMove={moveDrag}
          onPointerUp={(e) =>
            endDrag(e, () => setEqs((p) => p.filter((x) => x.id !== eq.id)))
          }
          onPointerCancel={(e) => endDrag(e)}
          style={{ touchAction: "none", left: eq.x, top: eq.y }}
          className="fixed z-[33] px-3 py-1.5 rounded-lg bg-orange-500/15 border border-orange-500/50 text-base font-serif font-bold text-[var(--text-primary)] cursor-grab active:cursor-grabbing select-none touch-none shadow-sm"
        >
          {eq.text}
        </div>
      ))}

      {/* Draggable Links */}
      {links.map((lk) => (
        <a
          key={lk.id}
          href={lk.url}
          target="_blank"
          rel="noreferrer"
          onPointerDown={(e) => startDrag(e, "link", lk.x, lk.y, lk.id)}
          onPointerMove={moveDrag}
          onPointerUp={(e) => endDrag(e)}
          onPointerCancel={(e) => endDrag(e)}
          style={{ touchAction: "none", left: lk.x, top: lk.y }}
          className="fixed z-[33] flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-lime-600 text-white text-xs font-bold shadow-lg cursor-grab active:cursor-grabbing select-none touch-none"
        >
          <Link2 className="w-3.5 h-3.5" />
          {lk.title}
        </a>
      ))}

      {/* Bottom Active Tool Control Bars */}
      {tool === "compass" && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 text-white">
          <span className="text-xs">{radius}px</span>
          <input
            type="range"
            min={30}
            max={240}
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
            className="w-24"
          />
          <button
            type="button"
            onClick={() =>
              setCircles((p) => [
                ...p,
                {
                  id: String(Date.now()),
                  x: window.innerWidth / 2,
                  y: window.innerHeight / 2,
                  r: radius,
                },
              ])
            }
            className="px-2.5 py-0.5 text-xs rounded-full bg-violet-600 cursor-pointer"
          >
            {isAr ? "رسم" : "Draw"}
          </button>
          <button type="button" onClick={() => setTool("none")} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {tool === "shapes" && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 text-white">
          {(["axes", "circle", "rect", "triangle"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() =>
                setShapes((p) => [
                  ...p,
                  {
                    id: String(Date.now()),
                    kind: k,
                    x: window.innerWidth / 2 + (p.length % 4) * 25,
                    y: window.innerHeight / 2 + (p.length % 4) * 25,
                    size: 100,
                    color: "#2563eb",
                  },
                ])
              }
              className="px-2 py-0.5 text-xs rounded bg-indigo-600 cursor-pointer"
            >
              {k}
            </button>
          ))}
          <button type="button" onClick={() => setTool("none")} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {tool === "stickers" && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 text-white">
          {STICKERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() =>
                setStickers((p) => [
                  ...p,
                  {
                    id: String(Date.now()),
                    text: s,
                    x: window.innerWidth / 2 + (p.length % 5) * 30,
                    y: window.innerHeight / 2,
                  },
                ])
              }
              className="text-lg cursor-pointer"
            >
              {s}
            </button>
          ))}
          <button type="button" onClick={() => setTool("none")} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {tool === "equations" && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex flex-col gap-1.5 p-2.5 rounded-2xl bg-slate-900/95 text-white shadow-2xl">
          <div className="flex gap-1 flex-wrap max-w-xs">
            {MATH_SYMS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => setEqInput((v) => v + sym)}
                className="px-2 py-0.5 text-xs rounded bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                {sym}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <input
              value={eqInput}
              onChange={(e) => setEqInput(e.target.value)}
              className="px-2 py-1 text-xs rounded bg-white/10 text-white border border-white/20"
            />
            <button
              type="button"
              onClick={() => {
                if (eqInput.trim())
                  setEqs((p) => [
                    ...p,
                    {
                      id: String(Date.now()),
                      text: eqInput,
                      x: window.innerWidth / 2 - 60,
                      y: window.innerHeight / 2,
                    },
                  ]);
              }}
              className="px-2.5 py-1 text-xs rounded bg-orange-600 font-bold cursor-pointer"
            >
              {isAr ? "إدراج" : "Insert"}
            </button>
            <button type="button" onClick={() => setTool("none")} className="p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {tool === "links" && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-1.5 p-2 rounded-2xl bg-slate-900/95 text-white">
          <input
            placeholder={isAr ? "العنوان" : "Title"}
            value={linkTitle}
            onChange={(e) => setLinkTitle(e.target.value)}
            className="w-24 px-2 py-1 text-xs rounded bg-white/10"
          />
          <input
            placeholder="https://..."
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            className="w-36 px-2 py-1 text-xs rounded bg-white/10"
          />
          <button
            type="button"
            onClick={() => {
              if (linkTitle.trim()) {
                setLinks((p) => [
                  ...p,
                  {
                    id: String(Date.now()),
                    title: linkTitle,
                    url: linkUrl,
                    x: window.innerWidth / 2,
                    y: window.innerHeight / 2,
                  },
                ]);
                setLinkTitle("");
              }
            }}
            className="px-2.5 py-1 text-xs rounded bg-lime-600 font-bold cursor-pointer"
          >
            {isAr ? "إضافة" : "Add"}
          </button>
          <button type="button" onClick={() => setTool("none")} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {tool === "layers" && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-3 px-3 py-1.5 rounded-full bg-slate-900/95 text-white">
          <LayersIcon className="w-4 h-4 text-teal-400" />
          <span className="text-xs">
            {isAr ? "شفافية الطبقات:" : "Layer Opacity:"} {inkOpacity}%
          </span>
          <input
            type="range"
            min={20}
            max={100}
            value={inkOpacity}
            onChange={(e) => setInkOpacity(Number(e.target.value))}
            className="w-24"
          />
          <button
            type="button"
            onClick={() => {
              setTapes([]);
              setShapes([]);
              setCircles([]);
              setStickers([]);
              setEqs([]);
            }}
            className="px-2 py-0.5 text-xs rounded bg-rose-600 cursor-pointer"
          >
            {isAr ? "مسح الكائنات" : "Clear Objects"}
          </button>
          <button type="button" onClick={() => setTool("none")} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pro Tools Menu Panel */}
      {open && (
        <div className="fixed bottom-20 right-4 z-[44] w-64 rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl p-2.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold">
              {isAr ? "الأدوات الاحترافية (15)" : "Pro Tools (15)"}
            </span>
            <button type="button" onClick={() => setOpen(false)} className="p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto">
            {list.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.vip && !isVip) {
                    onRequestUnlock?.(isAr ? t.ar : t.en);
                    return;
                  }
                  if (t.id === "images") {
                    fileRef.current?.click();
                    setOpen(false);
                    return;
                  }
                  if (t.id === "tables") {
                    setTables((p) => [
                      ...p,
                      {
                        id: String(Date.now()),
                        x: 180,
                        y: 200,
                        rows: 3,
                        cols: 3,
                        cells: Array(9).fill(""),
                      },
                    ]);
                    setOpen(false);
                    return;
                  }
                  if (t.id === "ocr" || t.id === "lasso") {
                    onActivateTextTool?.();
                    setOpen(false);
                    return;
                  }
                  setTool((p) => (p === t.id ? "none" : t.id));
                  setOpen(false);
                }}
                className={
                  "flex items-center justify-between px-2 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer " +
                  (tool === t.id
                    ? "bg-violet-600 text-white border-violet-500"
                    : "bg-[var(--bg-input)]/70 border-[var(--border-subtle)]")
                }
              >
                <span className="truncate">{isAr ? t.ar : t.en}</span>
                {t.vip && !isVip && (
                  <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pro Tools FAB */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={isAr ? "الأدوات الاحترافية" : "Pro Tools"}
        className={
          "fixed bottom-6 right-4 z-[43] w-11 h-11 rounded-full flex items-center justify-center shadow-lg border cursor-pointer " +
          (tool !== "none" || open
            ? "bg-violet-600 text-white border-violet-400"
            : "bg-[var(--bg-surface)]/95 text-violet-500 border-[var(--border-subtle)]")
        }
      >
        <Sparkles className="w-5 h-5" />
      </button>
    </>
  );
}

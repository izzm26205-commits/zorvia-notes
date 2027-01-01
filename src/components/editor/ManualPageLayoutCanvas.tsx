"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  A4_HEIGHT,
  A4_WIDTH,
  containsArabic,
  getPdfTheme,
  type ManualImageElement,
  type ManualPdfDocument,
  type ManualPdfPage,
  type ManualTextBlock,
} from "@/lib/pdf/pdfCreatorTypes";

export type SelectedCanvasElement =
  | { kind: "image"; id: string }
  | { kind: "text"; id: string }
  | null;

type ResizeCorner = "nw" | "ne" | "sw" | "se";

interface DragState {
  kind: "image" | "text";
  id: string;
  mode: "move" | "resize";
  corner?: ResizeCorner;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  lockAspect?: boolean;
  aspect?: number;
}

interface ManualPageLayoutCanvasProps {
  doc: ManualPdfDocument;
  page: ManualPdfPage;
  pageIndex: number;
  totalPages: number;
  selected: SelectedCanvasElement;
  showGuides: boolean;
  onSelect: (sel: SelectedCanvasElement) => void;
  onUpdateImage: (id: string, patch: Partial<ManualImageElement>) => void;
  onUpdateText: (id: string, patch: Partial<ManualTextBlock>) => void;
}

export function ManualPageLayoutCanvas({
  doc,
  page,
  pageIndex,
  totalPages,
  selected,
  showGuides,
  onSelect,
  onUpdateImage,
  onUpdateText,
}: ManualPageLayoutCanvasProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.55);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const isDraggingNow = dragState !== null;

  const theme = useMemo(() => getPdfTheme(doc.themeId), [doc.themeId]);

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 40) {
        setScale(Math.max(0.32, Math.min(0.92, w / A4_WIDTH)));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: PointerEvent) => {
      const st = dragState;
      const dx = (e.clientX - st.startClientX) / scale;
      const dy = (e.clientY - st.startClientY) / scale;

      if (st.mode === "move") {
        const nextX = Math.max(-st.origW + 24, Math.min(A4_WIDTH - 24, st.origX + dx));
        const nextY = Math.max(0, Math.min(A4_HEIGHT - 24, st.origY + dy));
        if (st.kind === "image") {
          onUpdateImage(st.id, { x: Math.round(nextX), y: Math.round(nextY) });
        } else {
          onUpdateText(st.id, { x: Math.round(nextX), y: Math.round(nextY) });
        }
        return;
      }

      const corner = st.corner ?? "se";
      let newX = st.origX;
      let newY = st.origY;
      let newW = st.origW;
      let newH = st.origH;

      if (st.kind === "text") {
        const minW = 100;
        if (corner === "se" || corner === "ne") {
          newW = Math.max(minW, Math.min(A4_WIDTH - st.origX - 12, st.origW + dx));
        } else {
          const clampedDx = Math.min(st.origW - minW, Math.max(-st.origX + 12, dx));
          newX = st.origX + clampedDx;
          newW = st.origW - clampedDx;
        }
        onUpdateText(st.id, { x: Math.round(newX), width: Math.round(newW) });
        return;
      }

      const minSize = 48;
      const aspect = st.aspect && st.aspect > 0 ? st.aspect : 1;

      if (corner === "se") {
        newW = Math.max(minSize, st.origW + dx);
        newH = st.lockAspect ? newW / aspect : Math.max(minSize, st.origH + dy);
      } else if (corner === "sw") {
        newW = Math.max(minSize, st.origW - dx);
        newX = st.origX + (st.origW - newW);
        newH = st.lockAspect ? newW / aspect : Math.max(minSize, st.origH + dy);
      } else if (corner === "ne") {
        newW = Math.max(minSize, st.origW + dx);
        newH = st.lockAspect ? newW / aspect : Math.max(minSize, st.origH - dy);
        newY = st.origY + (st.origH - newH);
      } else {
        newW = Math.max(minSize, st.origW - dx);
        newX = st.origX + (st.origW - newW);
        newH = st.lockAspect ? newW / aspect : Math.max(minSize, st.origH - dy);
        newY = st.origY + (st.origH - newH);
      }

      if (newW > A4_WIDTH * 1.15) {
        newW = A4_WIDTH * 1.15;
        if (st.lockAspect) newH = newW / aspect;
      }
      if (newH > A4_HEIGHT * 1.15) {
        newH = A4_HEIGHT * 1.15;
        if (st.lockAspect) newW = newH * aspect;
      }

      onUpdateImage(st.id, {
        x: Math.round(newX),
        y: Math.round(newY),
        width: Math.round(newW),
        height: Math.round(newH),
      });
    };

    const onEnd = () => {
      setDragState(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
    };
  }, [dragState, scale, onUpdateImage, onUpdateText]);

  const beginMove = (
    e: React.PointerEvent,
    kind: "image" | "text",
    id: string,
    x: number,
    y: number,
    width: number,
    height = 60
  ) => {
    e.stopPropagation();
    onSelect({ kind, id });
    setDragState({
      kind,
      id,
      mode: "move",
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: x,
      origY: y,
      origW: width,
      origH: height,
    });
  };

  const beginResize = (
    e: React.PointerEvent,
    kind: "image" | "text",
    id: string,
    corner: ResizeCorner,
    x: number,
    y: number,
    width: number,
    height: number,
    lockAspect?: boolean
  ) => {
    e.stopPropagation();
    onSelect({ kind, id });
    setDragState({
      kind,
      id,
      mode: "resize",
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: x,
      origY: y,
      origW: width,
      origH: height,
      lockAspect,
      aspect: width / Math.max(1, height),
    });
  };

  const layers = useMemo(() => {
    type Item =
      | { kind: "text"; z: number; data: ManualTextBlock }
      | { kind: "image"; z: number; data: ManualImageElement };
    const list: Item[] = [
      ...page.textBlocks.map((t) => ({ kind: "text" as const, z: t.zIndex, data: t })),
      ...page.images.map((im) => ({ kind: "image" as const, z: im.zIndex, data: im })),
    ];
    return list.sort((a, b) => a.z - b.z);
  }, [page.textBlocks, page.images]);

  const handleSize = Math.max(12, Math.round(11 / Math.max(0.4, scale)));
  const hitPad = Math.max(24, Math.round(22 / Math.max(0.4, scale)));

  const renderResizeHandles = (
    kind: "image" | "text",
    id: string,
    x: number,
    y: number,
    width: number,
    height: number,
    lockAspect?: boolean
  ) => {
    const corners: Array<{
      key: ResizeCorner;
      posStyle: React.CSSProperties;
      cursor: string;
    }> =
      kind === "text"
        ? [
            { key: "se", posStyle: { right: -hitPad / 2, bottom: "50%", transform: "translateY(50%)" }, cursor: "ew-resize" },
            { key: "sw", posStyle: { left: -hitPad / 2, bottom: "50%", transform: "translateY(50%)" }, cursor: "ew-resize" },
          ]
        : [
            { key: "nw", posStyle: { left: -hitPad / 2, top: -hitPad / 2 }, cursor: "nwse-resize" },
            { key: "ne", posStyle: { right: -hitPad / 2, top: -hitPad / 2 }, cursor: "nesw-resize" },
            { key: "sw", posStyle: { left: -hitPad / 2, bottom: -hitPad / 2 }, cursor: "nesw-resize" },
            { key: "se", posStyle: { right: -hitPad / 2, bottom: -hitPad / 2 }, cursor: "nwse-resize" },
          ];

    return corners.map((c) => (
      <div
        key={c.key}
        role="presentation"
        onPointerDown={(e) => beginResize(e, kind, id, c.key, x, y, width, height, lockAspect)}
        style={{
          position: "absolute",
          width: hitPad,
          height: hitPad,
          cursor: c.cursor,
          touchAction: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 5,
          ...c.posStyle,
        }}
      >
        <div
          style={{
            width: handleSize,
            height: handleSize,
            borderRadius: 999,
            backgroundColor: kind === "image" ? "#7C3AED" : "#0284C7",
            border: "2.5px solid #FFFFFF",
            boxShadow: "0 2px 8px rgba(0,0,0,0.35)",
          }}
        />
      </div>
    ));
  };

  return (
    <div ref={outerRef} className="w-full flex flex-col items-center">
      <div
        style={{
          width: A4_WIDTH * scale,
          height: A4_HEIGHT * scale,
          position: "relative",
        }}
        className="rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.45)] overflow-hidden ring-1 ring-white/15 bg-white shrink-0"
      >
        <div
          data-testid="manual-pdf-page-canvas"
          onPointerDown={() => onSelect(null)}
          style={{
            width: A4_WIDTH,
            height: A4_HEIGHT,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            backgroundColor: theme.pageBg,
            position: "relative",
            fontFamily: "var(--font-cairo), var(--font-tajawal), system-ui, sans-serif",
            userSelect: "none",
          }}
        >
          {/* Top Accent Strip (Matches final PDF) */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 6,
              background: `linear-gradient(90deg, ${theme.primary}, ${theme.accent})`,
              pointerEvents: "none",
            }}
          />

          {/* Subtle Outer Border (Matches final PDF) */}
          <div
            style={{
              position: "absolute",
              inset: 18,
              border: `0.75px solid ${theme.border}`,
              pointerEvents: "none",
            }}
          />

          {/* Optional Margins & Center Guide (EDITOR ONLY — never exported into PDF) */}
          {showGuides && (
            <div
              style={{
                position: "absolute",
                top: 56,
                bottom: 56,
                left: doc.marginPx,
                right: doc.marginPx,
                border: "1px dashed rgba(124, 58, 237, 0.28)",
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: "50%",
                  borderLeft: "1px dashed rgba(124, 58, 237, 0.14)",
                }}
              />
            </div>
          )}

          {/* Running Header Preview */}
          {doc.showHeader && doc.docTitle.trim() && (
            <div
              dir={doc.dir}
              style={{
                position: "absolute",
                top: 24,
                left: doc.marginPx,
                right: doc.marginPx,
                height: 22,
                borderBottom: `1px solid ${theme.border}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 11,
                fontWeight: 600,
                color: theme.mutedText,
                pointerEvents: "none",
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {doc.docTitle.trim().slice(0, 72)}
              </span>
              <span dir="ltr" style={{ fontSize: 10 }}>
                Zorvia Notes
              </span>
            </div>
          )}

          {/* Footer & Page Number Preview */}
          {doc.showPageNumbers && (
            <div
              dir={doc.dir}
              style={{
                position: "absolute",
                bottom: 18,
                left: doc.marginPx,
                right: doc.marginPx,
                height: 28,
                borderTop: `1px solid ${theme.border}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 11,
                fontWeight: 600,
                color: theme.mutedText,
                pointerEvents: "none",
              }}
            >
              <span>
                {doc.dir === "rtl"
                  ? `صفحة ${pageIndex + 1} من ${totalPages}`
                  : `Page ${pageIndex + 1} of ${totalPages}`}
              </span>
            </div>
          )}

          {/* Empty State Helper */}
          {layers.length === 0 && (
            <div
              dir="rtl"
              style={{
                position: "absolute",
                inset: 120,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                color: theme.mutedText,
                pointerEvents: "none",
                gap: 10,
              }}
            >
              <div style={{ fontSize: 40 }}>📄</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: theme.headingText }}>
                صفحة فارغة جاهزة للتصميم
              </div>
              <div style={{ fontSize: 14, maxWidth: 420, lineHeight: 1.7 }}>
                أضف عناوين وفقرات وقوائم، أو أرفق صوراً من جهازك، ثم اسحبها وحرّكها وغيّر حجمها
                بإصبعك أو القلم في أي مكان تريده داخل الصفحة.
              </div>
            </div>
          )}

          {/* Layered Text Blocks & Images at EXACT user coordinates */}
          {layers.map((item) => {
            if (item.kind === "image") {
              const im = item.data;
              const isSel = selected?.kind === "image" && selected.id === im.id;
              return (
                <div
                  key={im.id}
                  data-testid={`canvas-image-${im.id}`}
                  onPointerDown={(e) => beginMove(e, "image", im.id, im.x, im.y, im.width, im.height)}
                  style={{
                    position: "absolute",
                    left: im.x,
                    top: im.y,
                    width: im.width,
                    height: im.height,
                    zIndex: im.zIndex + 10,
                    cursor: isDraggingNow && isSel ? "grabbing" : "grab",
                    touchAction: "none",
                    outline: isSel ? "3px solid #7C3AED" : "1px solid transparent",
                    outlineOffset: 2,
                    borderRadius: im.borderRadius || 0,
                  }}
                >
                  <img
                    src={im.dataUrl}
                    alt={im.caption || im.name}
                    draggable={false}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "fill",
                      display: "block",
                      borderRadius: im.borderRadius || 0,
                      border: im.showBorder ? `1.5px solid ${theme.border}` : "none",
                      boxShadow: im.showShadow ? "0 6px 16px rgba(15, 23, 42, 0.16)" : "none",
                      pointerEvents: "none",
                    }}
                  />
                  {im.caption && im.caption.trim() && (
                    <div
                      dir={containsArabic(im.caption) ? "rtl" : doc.dir}
                      style={{
                        position: "absolute",
                        top: "100%",
                        left: 0,
                        right: 0,
                        paddingTop: 6,
                        textAlign: "center",
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: theme.mutedText,
                        pointerEvents: "none",
                      }}
                    >
                      {im.caption}
                    </div>
                  )}
                  {isSel && (
                    <>
                      <div
                        style={{
                          position: "absolute",
                          top: -26,
                          left: "50%",
                          transform: "translateX(-50%)",
                          backgroundColor: "#7C3AED",
                          color: "#FFFFFF",
                          fontSize: 11,
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: 999,
                          whiteSpace: "nowrap",
                          pointerEvents: "none",
                          boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
                        }}
                      >
                        {Math.round(im.width)} × {Math.round(im.height)}
                      </div>
                      {renderResizeHandles(
                        "image",
                        im.id,
                        im.x,
                        im.y,
                        im.width,
                        im.height,
                        im.lockAspect
                      )}
                    </>
                  )}
                </div>
              );
            }

            const blk = item.data;
            const isSel = selected?.kind === "text" && selected.id === blk.id;
            const blkDir = containsArabic(blk.content) ? "rtl" : doc.dir;
            const padX = blk.type === "callout" ? 18 : 6;
            const padY = blk.type === "callout" ? 14 : 4;
            const lineH = blk.fontSize * (blk.type === "heading" ? 1.4 : 1.65);

            const renderedText =
              blk.type === "bullet-list"
                ? blk.content
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((l) => `• ${l.replace(/^[-•*]\s+/, "")}`)
                    .join("\n")
                : blk.type === "numbered-list"
                  ? blk.content
                      .split("\n")
                      .map((l) => l.trim())
                      .filter(Boolean)
                      .map((l, i) => `${i + 1}. ${l.replace(/^\d+[.)\-]\s+/, "")}`)
                      .join("\n")
                  : blk.content;

            return (
              <div
                key={blk.id}
                data-testid={`canvas-text-${blk.id}`}
                dir={blkDir}
                onPointerDown={(e) => beginMove(e, "text", blk.id, blk.x, blk.y, blk.width, 60)}
                style={{
                  position: "absolute",
                  left: blk.x,
                  top: blk.y,
                  width: blk.width,
                  zIndex: blk.zIndex + 10,
                  padding: `${padY}px ${padX}px`,
                  fontSize: blk.fontSize,
                  fontWeight:
                    blk.type === "heading"
                      ? 800
                      : blk.type === "subheading"
                        ? 700
                        : blk.bold
                          ? 700
                          : 500,
                  lineHeight: `${lineH}px`,
                  textAlign: blk.align,
                  color:
                    blk.color ||
                    (blk.type === "heading" || blk.type === "subheading"
                      ? theme.headingText
                      : theme.bodyText),
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  cursor: isDraggingNow && isSel ? "grabbing" : "grab",
                  touchAction: "none",
                  backgroundColor: blk.type === "callout" ? theme.calloutBg : "transparent",
                  borderRadius: blk.type === "callout" ? 10 : 4,
                  border:
                    blk.type === "callout"
                      ? `1px solid ${theme.border}`
                      : isSel
                        ? "none"
                        : "1px dashed transparent",
                  borderRight:
                    blk.type === "callout" && blkDir === "rtl"
                      ? `5px solid ${theme.calloutBorder}`
                      : undefined,
                  borderLeft:
                    blk.type === "callout" && blkDir === "ltr"
                      ? `5px solid ${theme.calloutBorder}`
                      : undefined,
                  outline: isSel ? "2.5px solid #0284C7" : "none",
                  outlineOffset: 3,
                }}
              >
                {renderedText || " "}
                {blk.type === "heading" && (
                  <div
                    style={{
                      marginTop: 4,
                      height: 3,
                      width: Math.min(blk.width, 96),
                      backgroundColor: theme.primary,
                      marginLeft: blk.align === "right" ? "auto" : blk.align === "center" ? "auto" : 0,
                      marginRight: blk.align === "left" ? "auto" : blk.align === "center" ? "auto" : 0,
                    }}
                  />
                )}
                {isSel && renderResizeHandles("text", blk.id, blk.x, blk.y, blk.width, 60)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

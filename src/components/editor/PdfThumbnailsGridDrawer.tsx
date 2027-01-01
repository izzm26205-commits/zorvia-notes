"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Columns2,
  Columns3,
  FileText,
  Grid2x2,
  LayoutGrid,
  Search,
  X,
} from "lucide-react";
import type { PageRecord, StrokeRecord } from "@/lib/db/zorviaDb";
import { isDarkPaperColor } from "@/lib/templates/paperTemplates";
import { getPageDimensions } from "@/lib/templates/paperTemplates";
import { PaperTemplateSurface } from "@/components/shared/PaperTemplateSurface";
import { PageStrokeThumbnail } from "@/components/editor/PageStrokeThumbnail";
import { PdfPageThumbnailBg } from "@/components/editor/PdfPageRenderLayer";

export interface PdfThumbnailsGridDrawerProps {
  open: boolean;
  pages: PageRecord[];
  activePageId?: string | null;
  activePdfDocId?: string | null;
  strokesByPage: Record<string, StrokeRecord[]>;
  optimisticStrokes?: Record<string, StrokeRecord[]>;
  notebookTitle?: string;
  isRTL?: boolean;
  onJumpToPage: (pageId: string) => void;
  onClose: () => void;
}

type GridColumns = 2 | 3 | 4;
type FilterScope = "pdf" | "all";

function isPdfPage(page: PageRecord): boolean {
  return Boolean(
    page.pageType === "pdf" || page.pdfDocId || page.pdfBackgroundDataUrl
  );
}

/**
 * Samsung-Notes-inspired PDF Page Thumbnails Grid Drawer.
 * - Shows ALL pages of the open PDF in a clean responsive grid (2, 3, or 4 columns).
 * - Displays the real PDF source page number directly under every thumbnail.
 * - Uses lazy IntersectionObserver rendering (via PdfPageThumbnailBg) + content-visibility
 *   so 100+ page documents remain fast, lightweight, and silky smooth.
 * - Clicking any thumbnail immediately jumps to that page.
 */
export function PdfThumbnailsGridDrawer({
  open,
  pages,
  activePageId,
  activePdfDocId,
  strokesByPage,
  optimisticStrokes = {},
  notebookTitle,
  isRTL = true,
  onJumpToPage,
  onClose,
}: PdfThumbnailsGridDrawerProps) {
  const [columns, setColumns] = useState<GridColumns>(2);
  const [filterScope, setFilterScope] = useState<FilterScope>("pdf");
  const [pageQuery, setPageQuery] = useState("");
  const activeCardRef = useRef<HTMLButtonElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const pdfPages = useMemo(() => {
    const onlyPdf = pages.filter(isPdfPage);
    if (activePdfDocId) {
      const sameDoc = onlyPdf.filter((p) => p.pdfDocId === activePdfDocId);
      if (sameDoc.length > 0) return sameDoc;
    }
    return onlyPdf;
  }, [pages, activePdfDocId]);

  const hasNonPdfPages = pages.length > pdfPages.length;

  const basePages = useMemo(() => {
    if (filterScope === "all" || pdfPages.length === 0) return pages;
    return pdfPages;
  }, [filterScope, pages, pdfPages]);

  const filteredPages = useMemo(() => {
    const q = pageQuery.trim();
    if (!q) return basePages;
    return basePages.filter((p) => {
      const realNum = p.pdfSourcePageNumber ?? p.pageNumber;
      return (
        String(realNum).includes(q) ||
        String(p.pageNumber).includes(q)
      );
    });
  }, [basePages, pageQuery]);

  // Reset search & scroll active thumbnail into view whenever the drawer opens
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      activeCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [open, activePageId, filterScope]);

  // Close cleanly with Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const gridClass =
    columns === 4
      ? "grid-cols-2 sm:grid-cols-4"
      : columns === 3
        ? "grid-cols-2 sm:grid-cols-3"
        : "grid-cols-2";

  const drawerWidthClass =
    columns === 4
      ? "w-[min(94vw,640px)]"
      : columns === 3
        ? "w-[min(92vw,490px)]"
        : "w-[min(90vw,360px)]";

  return (
    <div
      data-testid="pdf-thumbnails-grid-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="مصغرات صفحات PDF"
      className="fixed inset-0 z-[72] flex"
      dir={isRTL ? "rtl" : "ltr"}
    >
      {/* Subtle Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Side Drawer Panel (anchored to logical start: right in RTL, left in LTR) */}
      <aside
        className={`relative z-10 h-full ${drawerWidthClass} zorvia-glass-sidebar bg-[var(--bg-surface)]/95 backdrop-blur-2xl border-e border-[var(--border-subtle)] shadow-[0_24px_80px_rgba(0,0,0,0.45)] flex flex-col transition-[width] duration-200`}
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] shrink-0 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-500 flex items-center justify-center shrink-0">
                <LayoutGrid className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                  مصغرات الصفحات
                </h2>
                <p className="text-[10.5px] font-semibold text-[var(--text-muted)] truncate">
                  {pdfPages.length} صفحة PDF
                  {notebookTitle ? ` · ${notebookTitle}` : ""}
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="pdf-thumbnails-close"
              onClick={onClose}
              aria-label="إغلاق مصغرات الصفحات"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search / Quick Jump + Grid Density Controls */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                inputMode="numeric"
                value={pageQuery}
                onChange={(e) => setPageQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filteredPages.length > 0) {
                    e.preventDefault();
                    onJumpToPage(filteredPages[0].id);
                    onClose();
                  }
                }}
                placeholder="بحث برقم الصفحة..."
                aria-label="بحث برقم الصفحة"
                data-testid="pdf-thumbnails-search"
                className="w-full h-8 ps-8 pe-7 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-amber-400 text-xs font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />
              {pageQuery && (
                <button
                  type="button"
                  onClick={() => setPageQuery("")}
                  aria-label="مسح البحث"
                  className="absolute end-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Columns Switcher (2 / 3 / 4) */}
            <div
              role="radiogroup"
              aria-label="عدد أعمدة الشبكة"
              className="inline-flex items-center h-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5 gap-0.5 shrink-0"
            >
              <button
                type="button"
                role="radio"
                aria-checked={columns === 2}
                title="عمودان"
                onClick={() => setColumns(2)}
                className={`w-7 h-full rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                  columns === 2
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={columns === 3}
                title="3 أعمدة"
                onClick={() => setColumns(3)}
                className={`w-7 h-full rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                  columns === 3
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={columns === 4}
                title="4 أعمدة"
                onClick={() => setColumns(4)}
                className={`hidden sm:flex w-7 h-full rounded-lg items-center justify-center cursor-pointer transition-colors ${
                  columns === 4
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Optional Filter Pill when notebook also contains extra side pages */}
          {hasNonPdfPages && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterScope("pdf")}
                className={`h-7 px-2.5 rounded-full text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                  filterScope === "pdf"
                    ? "bg-amber-500/20 border-amber-400 text-amber-600 dark:text-amber-200"
                    : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                صفحات PDF فقط ({pdfPages.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterScope("all")}
                className={`h-7 px-2.5 rounded-full text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                  filterScope === "all"
                    ? "bg-violet-500/20 border-violet-400 text-violet-600 dark:text-violet-200"
                    : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                جميع الصفحات ({pages.length})
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Organized Thumbnails Grid */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto overscroll-contain p-3.5"
        >
          {filteredPages.length === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center text-center gap-2 text-[var(--text-muted)]">
              <FileText className="w-7 h-7 opacity-40" />
              <p className="text-xs font-bold">
                لا توجد صفحة مطابقة للرقم &ldquo;{pageQuery}&rdquo;
              </p>
            </div>
          ) : (
            <div className={`grid ${gridClass} gap-3`}>
              {filteredPages.map((page) => {
                const isActive = page.id === activePageId;
                const pageIsPdf = isPdfPage(page);
                const realPdfPageNum = page.pdfSourcePageNumber ?? page.pageNumber;
                const thumbDims = {
                  width:
                    page.width ||
                    getPageDimensions(page.orientation ?? "portrait").width,
                  height:
                    page.height ||
                    getPageDimensions(page.orientation ?? "portrait").height,
                };
                const thumbStrokes =
                  optimisticStrokes[page.id] ?? strokesByPage[page.id] ?? [];
                const isPortrait = thumbDims.height >= thumbDims.width;

                return (
                  <button
                    key={page.id}
                    ref={isActive ? activeCardRef : undefined}
                    type="button"
                    data-testid={`pdf-thumbnail-item-${realPdfPageNum}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => {
                      onJumpToPage(page.id);
                      onClose();
                    }}
                    style={{
                      contentVisibility: "auto",
                      containIntrinsicSize: "190px",
                    }}
                    className={`group flex flex-col items-center gap-1.5 rounded-2xl p-2 border text-center cursor-pointer transition-all active:scale-[0.98] ${
                      isActive
                        ? "border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/45 shadow-lg"
                        : "border-[var(--border-subtle)] bg-[var(--bg-input)]/70 hover:border-amber-400/60 hover:bg-amber-500/5"
                    }`}
                  >
                    {/* Thumbnail Preview Frame */}
                    <div className="w-full relative rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-white shadow-sm">
                      <div
                        className={`w-full relative ${
                          isPortrait ? "aspect-[3/4]" : "aspect-[4/3]"
                        }`}
                      >
                        {pageIsPdf ? (
                          <div className="w-full h-full relative bg-white overflow-hidden">
                            <PdfPageThumbnailBg page={page} />
                            <PageStrokeThumbnail
                              strokes={thumbStrokes}
                              logicalWidth={thumbDims.width}
                              logicalHeight={thumbDims.height}
                              isDarkPaper={false}
                            />
                          </div>
                        ) : (
                          <PaperTemplateSurface
                            templateId={page.templateId}
                            backgroundColor={page.backgroundColor}
                            spacingMm={page.paperSpacingMm}
                            lineOpacity={page.paperLineOpacity}
                            mini
                            className="w-full h-full"
                          >
                            <PageStrokeThumbnail
                              strokes={thumbStrokes}
                              logicalWidth={thumbDims.width}
                              logicalHeight={thumbDims.height}
                              isDarkPaper={isDarkPaperColor(page.backgroundColor)}
                            />
                          </PaperTemplateSurface>
                        )}
                      </div>

                      {!pageIsPdf && (
                        <span className="absolute top-1 start-1 z-10 px-1.5 py-0.5 rounded-full text-[8px] font-black bg-violet-600/90 text-white shadow">
                          جانبية
                        </span>
                      )}

                      {page.isBookmarked && (
                        <span className="absolute top-1 end-1 z-10 w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center shadow">
                          <Bookmark className="w-2.5 h-2.5 fill-white" />
                        </span>
                      )}
                    </div>

                    {/* Real PDF Page Number Directly Below Thumbnail */}
                    <div
                      data-testid={`pdf-thumbnail-label-${realPdfPageNum}`}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-black tabular-nums leading-tight ${
                        isActive
                          ? "bg-amber-500 text-slate-950 shadow-sm"
                          : "text-[var(--text-primary)] group-hover:text-amber-500"
                      }`}
                    >
                      {pageIsPdf ? realPdfPageNum : `ص ${page.pageNumber}`}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eraser,
  FilePlus2,
  GripVertical,
  Highlighter,
  Lasso,
  LayoutGrid,
  LayoutTemplate,
  Mic,
  MousePointer2,
  PanelLeft,
  PenTool,
  Plus,
  Redo2,
  Shapes,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { PageTemplateModal } from "@/components/editor/PageTemplateModal";
import { PaperTemplateSurface } from "@/components/shared/PaperTemplateSurface";
import { ThemeAndLangControls } from "@/components/shared/ThemeAndLangControls";
import { useTranslation } from "@/hooks/useTranslation";
import { getCoverById } from "@/lib/covers/notebookCovers";
import {
  createPage,
  deletePage,
  duplicatePage,
  reorderPages,
  togglePageBookmark,
  touchNotebookOpened,
  updateNotebook,
  updatePage,
} from "@/lib/db/workspaceService";
import { getZorviaDb, type PageRecord } from "@/lib/db/zorviaDb";
import {
  getTemplateById,
  isDarkPaperColor,
} from "@/lib/templates/paperTemplates";
import { useAppStore } from "@/store/useAppStore";

interface NotebookEditorShellProps {
  notebookId: string;
}

export function NotebookEditorShell({ notebookId }: NotebookEditorShellProps) {
  const { t, locale, isRTL } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedPageId = searchParams.get("page");

  const setHydrated = useAppStore((s) => s.setHydrated);
  const showToast = useAppStore((s) => s.showToast);
  const statusToast = useAppStore((s) => s.statusToast);

  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [templateModal, setTemplateModal] = useState<{
    open: boolean;
    mode: "add" | "edit";
  }>({ open: false, mode: "add" });
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [bookmarkEditorOpen, setBookmarkEditorOpen] = useState(false);
  const [bookmarkDraft, setBookmarkDraft] = useState("");
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [selectedTool, setSelectedTool] = useState<string>("text");
  const [zoom, setZoom] = useState(100);
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [dragOverPageId, setDragOverPageId] = useState<string | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHydrated();
    touchNotebookOpened(notebookId).catch(() => {});
  }, [notebookId, setHydrated]);

  useEffect(() => {
    if (!statusToast) return;
    const timer = setTimeout(() => showToast(null), 2800);
    return () => clearTimeout(timer);
  }, [statusToast, showToast]);

  useEffect(() => {
    if (!addMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (
        addMenuRef.current &&
        !addMenuRef.current.contains(e.target as Node)
      ) {
        setAddMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [addMenuOpen]);

  const data = useLiveQuery(async () => {
    const db = getZorviaDb();
    const notebook = await db.notebooks.get(notebookId);
    if (!notebook) return { notebook: null, pages: [] as PageRecord[] };
    const pages = await db.pages
      .where("notebookId")
      .equals(notebookId)
      .sortBy("pageNumber");
    return { notebook, pages };
  }, [notebookId]);

  const notebook = data?.notebook ?? null;
  const pages = React.useMemo(() => data?.pages ?? [], [data?.pages]);

  const activePage = React.useMemo(() => {
    if (pages.length === 0) return null;
    if (activePageId) {
      const found = pages.find((p) => p.id === activePageId);
      if (found) return found;
    }
    if (requestedPageId) {
      const foundReq = pages.find((p) => p.id === requestedPageId);
      if (foundReq) return foundReq;
    }
    return pages[0];
  }, [pages, activePageId, requestedPageId]);

  const noteDraft = activePage
    ? (noteDrafts[activePage.id] ?? activePage.textContent ?? "")
    : "";

  // Flush debounced note saves on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleNoteChange = (value: string) => {
    if (!activePage) return;
    const targetPageId = activePage.id;
    setNoteDrafts((prev) => ({ ...prev, [targetPageId]: value }));
    setSaveState("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      await updatePage(targetPageId, { textContent: value });
      setSaveState("saved");
    }, 350);
  };

  const handleSaveTitle = async () => {
    setEditingTitle(false);
    if (!notebook) return;
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== notebook.title) {
      await updateNotebook(notebook.id, { title: trimmed });
    }
  };

  const handleAddSameTemplatePage = async () => {
    if (!notebook) return;
    setAddMenuOpen(false);
    const created = await createPage({
      notebookId: notebook.id,
      insertAfterPageNumber: activePage?.pageNumber,
    });
    setActivePageId(created.id);
    showToast(t.editor.pageAdded);
  };

  const handleDuplicatePage = async (pageId: string) => {
    const clone = await duplicatePage(pageId);
    if (clone) {
      setActivePageId(clone.id);
      showToast(t.editor.pageDuplicated);
    }
  };

  const handleDeletePage = async (pageId: string) => {
    if (pages.length <= 1) {
      showToast(t.editor.minOnePage);
      return;
    }
    const idx = pages.findIndex((p) => p.id === pageId);
    const deleted = await deletePage(pageId);
    if (deleted) {
      const next = pages[idx + 1] ?? pages[idx - 1];
      if (next && next.id !== pageId) setActivePageId(next.id);
      showToast(t.editor.pageDeleted);
    }
  };

  const handleToggleBookmark = async () => {
    if (!activePage) return;
    if (activePage.isBookmarked) {
      await togglePageBookmark(activePage.id);
      showToast(t.editor.bookmarkRemoved);
    } else {
      await togglePageBookmark(
        activePage.id,
        `${t.editor.pageLabel} ${activePage.pageNumber}`
      );
      setBookmarkDraft(`${t.editor.pageLabel} ${activePage.pageNumber}`);
      setBookmarkEditorOpen(true);
      showToast(t.editor.pageBookmarked);
    }
  };

  const handleSaveBookmarkLabel = async () => {
    if (!activePage) return;
    await updatePage(activePage.id, {
      isBookmarked: true,
      bookmarkLabel: bookmarkDraft.trim() || `${t.editor.pageLabel} ${activePage.pageNumber}`,
    });
    setBookmarkEditorOpen(false);
    showToast(t.editor.pageBookmarked);
  };

  const handleDropReorder = async (targetPageId: string) => {
    if (!notebook || !draggedPageId || draggedPageId === targetPageId) {
      setDraggedPageId(null);
      setDragOverPageId(null);
      return;
    }
    const ids = pages.map((p) => p.id);
    const fromIdx = ids.indexOf(draggedPageId);
    const toIdx = ids.indexOf(targetPageId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDraggedPageId(null);
    setDragOverPageId(null);
    await reorderPages(notebook.id, next);
    showToast(t.editor.pagesReordered);
  };

  const handleMovePageStep = async (pageId: string, delta: -1 | 1) => {
    if (!notebook) return;
    const ids = pages.map((p) => p.id);
    const idx = ids.indexOf(pageId);
    const target = idx + delta;
    if (idx === -1 || target < 0 || target >= ids.length) return;
    const next = [...ids];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    await reorderPages(notebook.id, next);
  };

  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const PrevIcon = isRTL ? ChevronRight : ChevronLeft;
  const NextIcon = isRTL ? ChevronLeft : ChevronRight;

  if (data === undefined) {
    return (
      <div className="zorvia-aura-bg min-h-screen flex items-center justify-center">
        <div className="zorvia-glass px-6 py-4 rounded-2xl text-sm font-semibold text-[var(--text-secondary)]">
          {t.brand.loading}
        </div>
      </div>
    );
  }

  if (!notebook) {
    return (
      <div className="zorvia-aura-bg min-h-screen flex items-center justify-center p-6">
        <div className="zorvia-glass rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <h1 className="text-xl font-extrabold text-[var(--text-primary)]">
            {t.editor.notFoundTitle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t.editor.notFoundDesc}
          </p>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="zorvia-btn-primary h-11 px-6 rounded-full text-sm font-bold cursor-pointer"
          >
            {t.editor.returnHomeBtn}
          </button>
        </div>
      </div>
    );
  }

  const cover = getCoverById(notebook.coverDesignId);
  const activeIdx = pages.findIndex((p) => p.id === activePage?.id);
  const darkPaper = isDarkPaperColor(activePage?.backgroundColor);
  const isLandscape = (activePage?.orientation ?? notebook.orientation) === "landscape";

  const canvasTools = [
    { id: "select", icon: MousePointer2, label: t.editor.canvasTools.select },
    { id: "pen", icon: PenTool, label: t.editor.canvasTools.pen },
    { id: "highlighter", icon: Highlighter, label: t.editor.canvasTools.highlighter },
    { id: "eraser", icon: Eraser, label: t.editor.canvasTools.eraser },
    { id: "lasso", icon: Lasso, label: t.editor.canvasTools.lasso },
    { id: "shapes", icon: Shapes, label: t.editor.canvasTools.shapes },
    { id: "text", icon: Type, label: t.editor.canvasTools.text },
    { id: "audio", icon: Mic, label: t.editor.canvasTools.audio },
  ];

  const renderThumbnailCard = (page: PageRecord, inOverview = false) => {
    const isActive = page.id === activePage?.id;
    const isDragTarget = dragOverPageId === page.id && draggedPageId !== page.id;
    const tpl = getTemplateById(page.templateId);
    const tplName = locale === "ar" ? tpl.nameAr : tpl.nameEn;

    return (
      <div
        key={page.id}
        draggable
        onDragStart={(e) => {
          setDraggedPageId(page.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setDragOverPageId(page.id);
        }}
        onDragLeave={() => setDragOverPageId(null)}
        onDrop={(e) => {
          e.preventDefault();
          handleDropReorder(page.id);
        }}
        onDragEnd={() => {
          setDraggedPageId(null);
          setDragOverPageId(null);
        }}
        className={`group rounded-2xl p-2 border transition-all relative ${
          isActive
            ? "border-violet-500 bg-violet-500/15 ring-2 ring-violet-500/30"
            : isDragTarget
              ? "border-sky-400 bg-sky-500/15 scale-[1.02]"
              : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-violet-400/45"
        } ${draggedPageId === page.id ? "opacity-50" : ""}`}
      >
        <button
          type="button"
          onClick={() => {
            setActivePageId(page.id);
            if (inOverview) setOverviewOpen(false);
          }}
          className="w-full block cursor-pointer"
        >
          <div className="relative rounded-xl overflow-hidden border border-[var(--border-subtle)] shadow-sm">
            <div
              className={`w-full ${
                page.orientation === "landscape" ? "aspect-[4/3]" : "aspect-[3/4]"
              }`}
            >
              <PaperTemplateSurface
                templateId={page.templateId}
                backgroundColor={page.backgroundColor}
                mini
                className="w-full h-full"
              >
                {page.textContent && (
                  <p
                    className={`relative z-10 p-2 text-[7px] leading-tight line-clamp-5 text-start ${
                      isDarkPaperColor(page.backgroundColor)
                        ? "text-slate-200/80"
                        : "text-slate-700/80"
                    }`}
                  >
                    {page.textContent}
                  </p>
                )}
              </PaperTemplateSurface>
            </div>

            {page.isBookmarked && (
              <span className="absolute top-1 end-1 w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center shadow">
                <Bookmark className="w-3 h-3 fill-white" />
              </span>
            )}
          </div>
        </button>

        {/* Footer metadata & actions */}
        <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
          <div className="flex items-center gap-1 min-w-0">
            <GripVertical className="w-3 h-3 text-[var(--text-muted)] cursor-grab shrink-0" />
            <span className="text-[11px] font-bold text-[var(--text-primary)]">
              {page.pageNumber}
            </span>
            {inOverview && (
              <span className="text-[10px] text-[var(--text-muted)] truncate">
                · {tplName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              title={t.editor.moveUp}
              disabled={page.pageNumber === 1}
              onClick={() => handleMovePageStep(page.id, -1)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              title={t.editor.moveDown}
              disabled={page.pageNumber === pages.length}
              onClick={() => handleMovePageStep(page.id, 1)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              title={t.editor.duplicatePage}
              onClick={() => handleDuplicatePage(page.id)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-violet-500 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              title={t.editor.deletePage}
              onClick={() => handleDeletePage(page.id)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="zorvia-aura-bg min-h-screen flex flex-col relative z-10">
      {/* Top Header Shell */}
      <header className="sticky top-0 z-30 h-14 px-3 sm:px-4 zorvia-glass-sidebar border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        {/* Start: Back + Title + Subject */}
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href="/"
            className="h-9 px-2.5 sm:px-3 rounded-full zorvia-glass flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/60 shrink-0"
          >
            <BackIcon className="w-4 h-4" />
            <span className="hidden sm:inline">{t.editor.backToLibrary}</span>
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={t.editor.pagesSidebar}
            title={t.editor.pagesSidebar}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
              sidebarOpen
                ? "bg-violet-500/20 border-violet-500/45 text-violet-600 dark:text-violet-300"
                : "zorvia-glass text-[var(--text-secondary)]"
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <span
            className="w-3 h-6 rounded-sm shrink-0 shadow-sm hidden sm:inline-block"
            style={{ background: cover.backgroundCss }}
          />

          {editingTitle ? (
            <input
              type="text"
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={handleSaveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveTitle();
                if (e.key === "Escape") setEditingTitle(false);
              }}
              className="zorvia-input h-8 rounded-lg px-2.5 text-xs sm:text-sm font-bold w-40 sm:w-56"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setTitleDraft(notebook.title);
                setEditingTitle(true);
              }}
              className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)] truncate hover:text-violet-500 transition-colors cursor-pointer text-start"
            >
              {notebook.title}
            </button>
          )}

          {notebook.subjectTag && (
            <span className="hidden md:inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/25 shrink-0">
              {notebook.subjectTag}
            </span>
          )}
        </div>

        {/* End: Actions + Theme/Lang */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setOverviewOpen(true)}
            title={t.editor.gridOverview}
            className="h-9 px-2.5 sm:px-3 rounded-full zorvia-glass flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/50 cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-violet-500" />
            <span className="hidden md:inline">{t.editor.gridOverview}</span>
          </button>

          <button
            type="button"
            onClick={() => setTemplateModal({ open: true, mode: "edit" })}
            title={t.editor.changeTemplate}
            className="h-9 px-2.5 sm:px-3 rounded-full zorvia-glass flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/50 cursor-pointer"
          >
            <LayoutTemplate className="w-3.5 h-3.5 text-sky-500" />
            <span className="hidden lg:inline">{t.editor.changeTemplate}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleBookmark}
            title={
              activePage?.isBookmarked
                ? t.editor.bookmarked
                : t.editor.bookmarkPage
            }
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
              activePage?.isBookmarked
                ? "bg-amber-500/20 border-amber-400/55 text-amber-500"
                : "zorvia-glass text-[var(--text-secondary)] hover:text-amber-500"
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${
                activePage?.isBookmarked ? "fill-amber-400" : ""
              }`}
            />
          </button>

          {/* Add Page dropdown */}
          <div className="relative" ref={addMenuRef}>
            <button
              type="button"
              onClick={() => setAddMenuOpen((v) => !v)}
              className="zorvia-btn-primary h-9 px-3 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t.editor.addPage}</span>
            </button>
            {addMenuOpen && (
              <div className="absolute end-0 top-full mt-1.5 w-52 zorvia-dropdown rounded-2xl p-1.5 z-50 space-y-1">
                <button
                  type="button"
                  onClick={handleAddSameTemplatePage}
                  className="w-full px-3 h-9 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-violet-500" />
                  <span>{t.editor.addPageSame}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setTemplateModal({ open: true, mode: "add" });
                  }}
                  className="w-full px-3 h-9 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-sky-500" />
                  <span>{t.editor.addPageCustom}</span>
                </button>
              </div>
            )}
          </div>

          <div className="hidden xl:flex">
            <ThemeAndLangControls compact />
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Collapsible Page Thumbnail Sidebar */}
        {sidebarOpen && (
          <aside className="w-48 sm:w-52 shrink-0 zorvia-glass-sidebar border-e border-[var(--border-subtle)] flex flex-col max-h-[calc(100vh-3.5rem)] sticky top-14">
            <div className="p-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {t.editor.pagesSidebar} ({pages.length})
                </div>
                <div className="text-[10px] text-[var(--text-muted)] truncate">
                  {t.editor.dragHint}
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddSameTemplatePage}
                title={t.editor.addPage}
                className="w-7 h-7 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
              {pages.map((pg) => renderThumbnailCard(pg, false))}
            </div>
          </aside>
        )}

        {/* Editor Canvas Viewport Shell */}
        <main className="flex-1 min-w-0 flex flex-col items-center p-3 sm:p-5 pb-28 overflow-auto">
          {/* Floating Canvas & Pen Toolbar Shell (Ready for Phase 3) */}
          <div className="sticky top-0 z-20 mb-4 max-w-full">
            <div className="zorvia-glass rounded-full px-2 py-1.5 flex items-center gap-1 shadow-xl overflow-x-auto max-w-[94vw]">
              {canvasTools.map((tool) => {
                const Icon = tool.icon;
                const active = selectedTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={
                      tool.id === "text"
                        ? tool.label
                        : `${tool.label} · ${t.editor.canvasShellBadge}`
                    }
                    onClick={() => {
                      setSelectedTool(tool.id);
                      if (tool.id !== "text") {
                        showToast(`${tool.label} — ${t.editor.canvasShellBadge}`);
                      }
                    }}
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                      active
                        ? "zorvia-btn-primary"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}

              <div className="w-px h-5 bg-[var(--border-subtle)] mx-1 shrink-0" />

              <button
                type="button"
                title={t.editor.canvasTools.undo}
                onClick={() => showToast(t.editor.canvasShellBadge)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                title={t.editor.canvasTools.redo}
                onClick={() => showToast(t.editor.canvasShellBadge)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <Redo2 className="w-4 h-4" />
              </button>

              <div className="w-px h-5 bg-[var(--border-subtle)] mx-1 shrink-0" />

              <span className="hidden md:inline-flex items-center gap-1 px-2.5 text-[10px] font-bold text-violet-600 dark:text-violet-300 whitespace-nowrap">
                <Sparkles className="w-3 h-3" />
                {saveState === "saving"
                  ? t.editor.savingLabel
                  : t.editor.savedLabel}
              </span>
            </div>
          </div>

          {/* Bookmark Label Inline Popover */}
          {bookmarkEditorOpen && activePage?.isBookmarked && (
            <div className="mb-3 zorvia-glass rounded-2xl px-3.5 py-2.5 flex items-center gap-2 border border-amber-400/45 shadow-lg max-w-md w-full">
              <Bookmark className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
              <input
                type="text"
                autoFocus
                value={bookmarkDraft}
                onChange={(e) => setBookmarkDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveBookmarkLabel();
                  if (e.key === "Escape") setBookmarkEditorOpen(false);
                }}
                placeholder={t.editor.bookmarkLabelPrompt}
                className="flex-1 bg-transparent outline-none text-xs font-medium text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={handleSaveBookmarkLabel}
                className="w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setBookmarkEditorOpen(false)}
                className="w-7 h-7 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Paper Sheet Viewport */}
          {activePage && (
            <div
              className="w-full flex justify-center transition-transform origin-top"
              style={{ transform: `scale(${zoom / 100})` }}
            >
              <div
                className={`relative rounded-2xl shadow-[0_24px_64px_-20px_rgba(0,0,0,0.65)] border border-[var(--border-glass)] overflow-hidden w-full ${
                  isLandscape
                    ? "max-w-[960px] aspect-[1123/794]"
                    : "max-w-[740px] aspect-[794/1123]"
                }`}
              >
                <PaperTemplateSurface
                  templateId={activePage.templateId}
                  backgroundColor={activePage.backgroundColor}
                  className="w-full h-full flex flex-col"
                >
                  {/* Bookmark ribbon on corner */}
                  {activePage.isBookmarked && (
                    <button
                      type="button"
                      onClick={() => {
                        setBookmarkDraft(
                          activePage.bookmarkLabel ??
                            `${t.editor.pageLabel} ${activePage.pageNumber}`
                        );
                        setBookmarkEditorOpen(true);
                      }}
                      title={activePage.bookmarkLabel || t.editor.bookmarked}
                      className="absolute top-0 end-6 z-20 px-2.5 pt-2 pb-3 rounded-b-xl bg-amber-500 text-white shadow-lg flex items-center gap-1 text-[10px] font-bold cursor-pointer"
                    >
                      <Bookmark className="w-3 h-3 fill-white" />
                      {activePage.bookmarkLabel && (
                        <span className="max-w-[120px] truncate">
                          {activePage.bookmarkLabel}
                        </span>
                      )}
                    </button>
                  )}

                  {/* Quick Searchable Text Notes Layer (coexists cleanly with future Phase 3 freehand Canvas overlay) */}
                  <div className="relative z-10 flex-1 flex flex-col p-6 sm:p-10">
                    <div
                      className={`mb-3 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider ${
                        darkPaper ? "text-violet-300/65" : "text-slate-500/75"
                      }`}
                    >
                      <span>{t.editor.notesLayerLabel}</span>
                      <span>
                        {t.editor.pageLabel} {activePage.pageNumber} ·{" "}
                        {locale === "ar"
                          ? getTemplateById(activePage.templateId).nameAr
                          : getTemplateById(activePage.templateId).nameEn}
                      </span>
                    </div>

                    <textarea
                      value={noteDraft}
                      onChange={(e) => handleNoteChange(e.target.value)}
                      placeholder={t.editor.notesLayerPlaceholder}
                      className={`flex-1 w-full bg-transparent border-none outline-none resize-none text-sm sm:text-base leading-relaxed font-medium ${
                        darkPaper
                          ? "text-slate-100 placeholder:text-slate-400/50"
                          : "text-slate-800 placeholder:text-slate-400/70"
                      }`}
                    />
                  </div>
                </PaperTemplateSurface>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Bottom Floating Page Navigation & Zoom Bar */}
      <div className="fixed bottom-4 start-1/2 -translate-x-1/2 z-30 zorvia-glass rounded-full px-3 py-1.5 flex items-center gap-2 shadow-2xl">
        <button
          type="button"
          disabled={activeIdx <= 0}
          onClick={() => activeIdx > 0 && setActivePageId(pages[activeIdx - 1].id)}
          aria-label="Previous page"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-violet-500/15 disabled:opacity-30 cursor-pointer"
        >
          <PrevIcon className="w-4 h-4" />
        </button>

        <span className="text-xs font-bold text-[var(--text-primary)] px-1 whitespace-nowrap">
          {t.editor.pageLabel} {activePage?.pageNumber ?? 1} {t.editor.pageOf}{" "}
          {pages.length}
        </span>

        <button
          type="button"
          disabled={activeIdx < 0 || activeIdx >= pages.length - 1}
          onClick={() =>
            activeIdx < pages.length - 1 &&
            setActivePageId(pages[activeIdx + 1].id)
          }
          aria-label="Next page"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-primary)] hover:bg-violet-500/15 disabled:opacity-30 cursor-pointer"
        >
          <NextIcon className="w-4 h-4" />
        </button>

        <div className="w-px h-4 bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(70, z - 15))}
          className="px-2 h-7 rounded-full text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
        >
          −
        </button>
        <span className="text-[11px] font-semibold text-[var(--text-muted)] w-10 text-center">
          {zoom}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(130, z + 15))}
          className="px-2 h-7 rounded-full text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
        >
          +
        </button>
      </div>

      {/* Full Page Grid Overview Modal */}
      {overviewOpen && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setOverviewOpen(false)}
          />
          <div className="relative z-10 w-full max-w-5xl max-h-[88vh] zorvia-glass rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
                  {t.editor.gridOverview} · {notebook.title}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {pages.length}{" "}
                  {pages.length === 1
                    ? t.workspace.pageSingle
                    : t.workspace.pagesCount}{" "}
                  · {t.editor.dragHint}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOverviewOpen(false);
                    setTemplateModal({ open: true, mode: "add" });
                  }}
                  className="zorvia-btn-primary h-9 px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.editor.addPage}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOverviewOpen(false)}
                  aria-label={t.common.close}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {pages.map((pg) => renderThumbnailCard(pg, true))}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Page Template Modal */}
      <PageTemplateModal
        open={templateModal.open}
        mode={templateModal.mode}
        initialTemplateId={activePage?.templateId ?? notebook.templateId}
        initialColor={activePage?.backgroundColor ?? notebook.paperColor ?? "#FFFFFF"}
        initialOrientation={activePage?.orientation ?? notebook.orientation ?? "portrait"}
        onClose={() => setTemplateModal((s) => ({ ...s, open: false }))}
        onSubmit={async (payload) => {
          if (templateModal.mode === "add") {
            const created = await createPage({
              notebookId: notebook.id,
              templateId: payload.templateId,
              backgroundColor: payload.backgroundColor,
              orientation: payload.orientation,
              insertAfterPageNumber: activePage?.pageNumber,
            });
            setActivePageId(created.id);
            showToast(t.editor.pageAdded);
          } else if (activePage) {
            await updatePage(activePage.id, payload);
            showToast(t.editor.templateApplied);
          }
        }}
      />

      {/* Toast */}
      {statusToast && (
        <div
          role="status"
          className="fixed bottom-16 start-1/2 -translate-x-1/2 z-50 zorvia-glass px-4 py-2 rounded-full text-xs font-semibold text-[var(--text-primary)] border border-violet-400/50 shadow-xl whitespace-nowrap"
        >
          {statusToast}
        </div>
      )}
    </div>
  );
}

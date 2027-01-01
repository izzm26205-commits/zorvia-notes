"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Clock,
  Copy,
  FileText,
  FolderInput,
  MoreVertical,
  Pencil,
  Pin,
  RotateCcw,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import { NotebookCoverArt } from "@/components/shared/NotebookCoverArt";
import { useTranslation } from "@/hooks/useTranslation";
import { getTrashDaysRemaining } from "@/lib/db/workspaceService";
import type { NotebookRecord } from "@/lib/db/zorviaDb";
import { getTemplateById } from "@/lib/templates/paperTemplates";

interface NotebookCardProps {
  notebook: NotebookRecord;
  folderName?: string | null;
  viewMode: "grid" | "list";
  onToggleFavorite: (nb: NotebookRecord) => void;
  onShare?: (nb: NotebookRecord) => void;
  onDuplicate: (nb: NotebookRecord) => void;
  onEdit: (nb: NotebookRecord) => void;
  onMoveTo: (nb: NotebookRecord) => void;
  onTrash: (nb: NotebookRecord) => void;
  onRestore: (nb: NotebookRecord) => void;
  onDeleteForever: (nb: NotebookRecord) => void;
}

export function NotebookCard({
  notebook,
  folderName,
  viewMode,
  onToggleFavorite,
  onShare,
  onDuplicate,
  onEdit,
  onMoveTo,
  onTrash,
  onRestore,
  onDeleteForever,
}: NotebookCardProps) {
  const { t, locale } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

  const template = getTemplateById(notebook.templateId);
  const templateName = locale === "ar" ? template.nameAr : template.nameEn;
  const pageCountLabel = `${notebook.pageCount || 1} ${
    (notebook.pageCount || 1) === 1
      ? t.workspace.pageSingle
      : t.workspace.pagesCount
  }`;

  const updatedLabel = new Date(
    notebook.lastOpenedAt ?? notebook.updatedAt
  ).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-US", {
    month: "short",
    day: "numeric",
  });

  const daysLeft = notebook.isTrashed
    ? getTrashDaysRemaining(notebook.trashedAt)
    : null;

  const menuContent = (
    <div className="absolute end-0 top-full mt-1.5 w-48 zorvia-dropdown rounded-2xl p-1.5 z-40 space-y-0.5">
      {notebook.isTrashed ? (
        <>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onRestore(notebook);
            }}
            className="w-full px-3 h-9 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/12 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.workspace.actions.restore}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onDeleteForever(notebook);
            }}
            className="w-full px-3 h-9 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/12 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.workspace.actions.deleteForever}</span>
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onToggleFavorite(notebook);
            }}
            className="w-full px-3 h-9 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
          >
            <Star
              className={`w-3.5 h-3.5 ${
                notebook.isFavorite
                  ? "fill-amber-400 text-amber-400"
                  : "text-[var(--text-muted)]"
              }`}
            />
            <span>
              {notebook.isFavorite
                ? t.workspace.actions.unfavorite
                : t.workspace.actions.favorite}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onEdit(notebook);
            }}
            className="w-full px-3 h-9 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>{t.workspace.actions.edit}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onDuplicate(notebook);
            }}
            className="w-full px-3 h-9 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>{t.workspace.actions.duplicate}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onMoveTo(notebook);
            }}
            className="w-full px-3 h-9 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
          >
            <FolderInput className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>{t.workspace.actions.moveTo}</span>
          </button>
          {onShare && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onShare(notebook);
              }}
              className="w-full px-3 h-9 rounded-xl flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-sky-500" />
              <span>{locale === "ar" ? "مشاركة" : "Share"}</span>
            </button>
          )}
          <div className="my-1 h-px bg-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onTrash(notebook);
            }}
            className="w-full px-3 h-9 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/12 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.workspace.actions.moveToTrash}</span>
          </button>
        </>
      )}
    </div>
  );

  if (viewMode === "list") {
    return (
      <div className="zorvia-glass rounded-2xl p-3 flex items-center gap-3.5 hover:border-violet-400/50 transition-all relative">
        <Link
          href={notebook.isTrashed ? "#" : `/notebook/${notebook.id}`}
          onClick={(e) => {
            if (notebook.isTrashed) {
              e.preventDefault();
              onRestore(notebook);
            }
          }}
          className="w-11 shrink-0"
        >
          <NotebookCoverArt
            coverDesignId={notebook.coverDesignId}
            compact
            orientation={notebook.orientation}
          />
        </Link>

        <Link
          href={notebook.isTrashed ? "#" : `/notebook/${notebook.id}`}
          onClick={(e) => {
            if (notebook.isTrashed) {
              e.preventDefault();
            }
          }}
          className="flex-1 min-w-0"
        >
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
              {notebook.title}
            </h3>
            {notebook.subjectTag && (
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/25 truncate max-w-[140px]">
                {notebook.subjectTag}
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <FileText className="w-3 h-3" />
              {pageCountLabel}
            </span>
            <span>{templateName}</span>
            {folderName && <span>· {folderName}</span>}
            {daysLeft !== null ? (
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                <Clock className="w-3 h-3" />
                {daysLeft} {t.workspace.trash.daysLeft}
              </span>
            ) : (
              <span>{updatedLabel}</span>
            )}
          </div>
        </Link>

        <div className="flex items-center gap-1 shrink-0">
          {!notebook.isTrashed && (
            <button
              type="button"
              onClick={() => onToggleFavorite(notebook)}
              aria-label={
                notebook.isFavorite
                  ? t.workspace.actions.unfavorite
                  : t.workspace.actions.favorite
              }
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-violet-500/10 cursor-pointer"
            >
              <Star
                className={`w-4 h-4 ${
                  notebook.isFavorite
                    ? "fill-amber-400 text-amber-400"
                    : "text-[var(--text-muted)]"
                }`}
              />
            </button>
          )}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Notebook options"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/10 cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {menuOpen && menuContent}
          </div>
        </div>
      </div>
    );
  }

  // Grid View
  return (
    <div className="group zorvia-glass rounded-3xl p-3.5 flex flex-col gap-3 hover:-translate-y-0.5 hover:border-violet-400/55 transition-all relative shadow-sm hover:shadow-[0_14px_34px_-12px_rgba(124,58,237,0.35)]">
      <div className="relative rounded-2xl bg-[var(--bg-input)]/70 border border-[var(--border-subtle)] px-2 pt-3 pb-2 overflow-hidden">
        <Link
          href={notebook.isTrashed ? "#" : `/notebook/${notebook.id}`}
          onClick={(e) => {
            if (notebook.isTrashed) {
              e.preventDefault();
            }
          }}
          className="block"
        >
          <div className="flex items-center justify-center min-h-[158px] sm:min-h-[178px] py-1">
            <NotebookCoverArt
              coverDesignId={notebook.coverDesignId}
              title={notebook.title}
              subjectTag={notebook.subjectTag}
              orientation={notebook.orientation}
              className={
                notebook.orientation === "landscape"
                  ? "w-full max-w-[190px]"
                  : "w-full max-w-[132px]"
              }
            />
          </div>
        </Link>

        {/* Pin / Favorite Toggle — always reachable on tablet & phone */}
        {!notebook.isTrashed && (
          <button
            type="button"
            onClick={() => onToggleFavorite(notebook)}
            aria-label={
              notebook.isFavorite
                ? t.workspace.actions.unfavorite
                : t.workspace.actions.favorite
            }
            title={
              notebook.isFavorite
                ? locale === "ar"
                  ? "إزالة التثبيت"
                  : "Unpin"
                : locale === "ar"
                  ? "تثبيت في المفضلة"
                  : "Pin to favorites"
            }
            className={`absolute top-2 end-2 w-8 h-8 rounded-full backdrop-blur-md border flex items-center justify-center transition-all cursor-pointer ${
              notebook.isFavorite
                ? "bg-amber-500/20 border-amber-400/50 text-amber-400 shadow-sm"
                : "bg-[var(--bg-surface)]/85 border-[var(--border-subtle)] text-[var(--text-muted)] opacity-80 sm:opacity-70 group-hover:opacity-100 focus:opacity-100 hover:text-amber-400 hover:border-amber-400/40"
            }`}
          >
            {notebook.isFavorite ? (
              <Pin className="w-3.5 h-3.5 fill-amber-400" />
            ) : (
              <Star className="w-3.5 h-3.5" />
            )}
          </button>
        )}

        {/* Subject Badge on top-start */}
        {!notebook.isTrashed && notebook.subjectTag && (
          <span className="absolute top-2 start-2 px-2 py-0.5 rounded-full bg-violet-600/85 text-white text-[10px] font-bold max-w-[68%] truncate backdrop-blur-md shadow-sm">
            {notebook.subjectTag}
          </span>
        )}

        {/* Trash Countdown Badge */}
        {daysLeft !== null && (
          <span className="absolute top-2 start-2 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-600 dark:text-amber-300 text-[10px] font-bold flex items-center gap-1 backdrop-blur-md">
            <Clock className="w-3 h-3" />
            {daysLeft} {t.workspace.trash.daysLeft}
          </span>
        )}
      </div>

      {/* Metadata footer */}
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <Link
            href={notebook.isTrashed ? "#" : `/notebook/${notebook.id}`}
            onClick={(e) => {
              if (notebook.isTrashed) e.preventDefault();
            }}
            className="min-w-0 flex-1"
          >
            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
              {notebook.title}
            </h3>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate">
              <span>{pageCountLabel}</span>
              <span>·</span>
              <span className="truncate">{templateName}</span>
            </div>
          </Link>

          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Notebook options"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/12 cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {menuOpen && menuContent}
          </div>
        </div>

        {/* Date + folder + real quick action pills */}
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-1.5 min-w-0 text-[10px] text-[var(--text-muted)]">
            <Clock className="w-3 h-3 shrink-0" />
            <span className="shrink-0">{updatedLabel}</span>
            {folderName && (
              <span className="truncate px-1.5 py-0.5 rounded-md bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                {folderName}
              </span>
            )}
          </div>

          {!notebook.isTrashed && (
            <div className="flex items-center gap-0.5 shrink-0">
              {onShare && (
                <button
                  type="button"
                  onClick={() => onShare(notebook)}
                  title={locale === "ar" ? "مشاركة الدفتر" : "Share notebook"}
                  aria-label={locale === "ar" ? "مشاركة الدفتر" : "Share notebook"}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-sky-500 hover:bg-sky-500/12 transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onTrash(notebook)}
                title={t.workspace.actions.moveToTrash}
                aria-label={t.workspace.actions.moveToTrash}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/12 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

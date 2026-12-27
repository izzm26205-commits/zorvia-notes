"use client";

import React from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
} from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { FolderRecord, NotebookRecord } from "@/lib/db/zorviaDb";
import { useAppStore } from "@/store/useAppStore";

interface FolderTreeProps {
  folders: FolderRecord[];
  notebooks: NotebookRecord[];
  onCreateSubfolder: (parentId: string | null) => void;
  onEditFolder: (folder: FolderRecord) => void;
  onDeleteFolder: (folder: FolderRecord) => void;
}

export function FolderTree({
  folders,
  notebooks,
  onCreateSubfolder,
  onEditFolder,
  onDeleteFolder,
}: FolderTreeProps) {
  const { t, isRTL } = useTranslation();
  const activeSection = useAppStore((s) => s.activeSection);
  const activeFolderId = useAppStore((s) => s.activeFolderId);
  const expandedFolderIds = useAppStore((s) => s.expandedFolderIds);
  const setActiveFolderId = useAppStore((s) => s.setActiveFolderId);
  const toggleFolderExpanded = useAppStore((s) => s.toggleFolderExpanded);

  const ClosedChevron = isRTL ? ChevronLeft : ChevronRight;

  // Count non-trashed notebooks directly inside each folder
  const countMap = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const nb of notebooks) {
      if (nb.isTrashed || !nb.folderId) continue;
      map.set(nb.folderId, (map.get(nb.folderId) ?? 0) + 1);
    }
    return map;
  }, [notebooks]);

  const renderNodes = (parentId: string | null, depth: number): React.ReactNode => {
    const children = folders
      .filter((f) => f.parentId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name));

    if (children.length === 0) return null;

    return children.map((folder) => {
      const hasChildren = folders.some((f) => f.parentId === folder.id);
      const isExpanded = expandedFolderIds.includes(folder.id);
      const isActive =
        activeSection === "folders" && activeFolderId === folder.id;
      const directCount = countMap.get(folder.id) ?? 0;

      return (
        <div key={folder.id}>
          <div
            style={{ paddingInlineStart: `${Math.min(depth * 12, 48) + 4}px` }}
            className={`group flex items-center gap-1 h-9 pe-1.5 rounded-xl text-xs font-medium transition-all ${
              isActive
                ? "bg-violet-500/20 text-[var(--text-primary)] font-semibold border border-violet-500/35"
                : "text-[var(--text-secondary)] hover:bg-violet-500/10 hover:text-[var(--text-primary)] border border-transparent"
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (hasChildren) toggleFolderExpanded(folder.id);
              }}
              aria-label={isExpanded ? "Collapse folder" : "Expand folder"}
              className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-opacity ${
                hasChildren
                  ? "opacity-75 hover:opacity-100 hover:bg-violet-500/15 cursor-pointer"
                  : "opacity-0 pointer-events-none"
              }`}
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ClosedChevron className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveFolderId(folder.id)}
              className="flex-1 flex items-center gap-2 min-w-0 text-start cursor-pointer py-1"
            >
              {isActive || (hasChildren && isExpanded) ? (
                <FolderOpen
                  className="w-4 h-4 shrink-0"
                  style={{ color: folder.color }}
                />
              ) : (
                <Folder
                  className="w-4 h-4 shrink-0"
                  style={{ color: folder.color }}
                />
              )}
              <span className="truncate">{folder.name}</span>
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              {directCount > 0 && (
                <span className="group-hover:hidden min-w-5 h-4 px-1 rounded-full text-[10px] bg-[var(--bg-input)] text-[var(--text-muted)] flex items-center justify-center">
                  {directCount}
                </span>
              )}
              <div className="hidden group-hover:flex items-center gap-0.5">
                <button
                  type="button"
                  title={t.workspace.newSubfolder}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCreateSubfolder(folder.id);
                  }}
                  className="w-5 h-5 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-violet-500 hover:bg-violet-500/15 cursor-pointer"
                >
                  <FolderPlus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title={t.workspace.renameFolder}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditFolder(folder);
                  }}
                  className="w-5 h-5 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/15 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title={t.workspace.deleteFolder}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteFolder(folder);
                  }}
                  className="w-5 h-5 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          {hasChildren && isExpanded && (
            <div className="mt-0.5">{renderNodes(folder.id, depth + 1)}</div>
          )}
        </div>
      );
    });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between px-2.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {t.workspace.folderTreeTitle}
        </span>
        <button
          type="button"
          onClick={() => onCreateSubfolder(null)}
          title={t.workspace.newFolder}
          aria-label={t.workspace.newFolder}
          className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-violet-500 hover:bg-violet-500/15 cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5" />
        </button>
      </div>

      {folders.length === 0 ? (
        <button
          type="button"
          onClick={() => onCreateSubfolder(null)}
          className="w-full px-3 py-2 rounded-xl border border-dashed border-[var(--border-glass)] text-[11px] text-[var(--text-muted)] hover:text-violet-500 hover:border-violet-400/50 transition-colors cursor-pointer text-start"
        >
          + {t.workspace.createFirstFolder}
        </button>
      ) : (
        <div className="space-y-0.5 max-h-56 overflow-y-auto pe-0.5">
          {renderNodes(null, 0)}
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { Check, Folder, FolderInput, Home, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { wouldCreateFolderCycle } from "@/lib/db/workspaceService";
import type { FolderRecord } from "@/lib/db/zorviaDb";

interface MoveToModalProps {
  open: boolean;
  itemTitle: string;
  folders: FolderRecord[];
  currentFolderId: string | null;
  movingFolderId?: string | null;
  onClose: () => void;
  onMove: (targetFolderId: string | null) => Promise<void>;
}

export function MoveToModal(props: MoveToModalProps) {
  if (!props.open) return null;
  const resetKey = `${props.itemTitle}-${props.currentFolderId ?? "root"}-${props.movingFolderId ?? "nb"}`;
  return <MoveToModalInner key={resetKey} {...props} />;
}

function MoveToModalInner({
  itemTitle,
  folders,
  currentFolderId,
  movingFolderId = null,
  onClose,
  onMove,
}: MoveToModalProps) {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string | null>(currentFolderId);
  const [saving, setSaving] = useState(false);

  const renderTree = (parentId: string | null, depth: number): React.ReactNode => {
    const children = folders
      .filter((f) => f.parentId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name));

    return children.map((folder) => {
      const disabled = movingFolderId
        ? wouldCreateFolderCycle(movingFolderId, folder.id, folders)
        : false;
      const selected = selectedId === folder.id;

      return (
        <React.Fragment key={folder.id}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setSelectedId(folder.id)}
            style={{ paddingInlineStart: `${12 + depth * 18}px` }}
            className={`w-full h-10 pe-3 rounded-xl flex items-center justify-between text-xs sm:text-sm transition-all ${
              disabled
                ? "opacity-40 cursor-not-allowed"
                : selected
                  ? "bg-violet-500/20 text-[var(--text-primary)] font-semibold border border-violet-500/40 cursor-pointer"
                  : "text-[var(--text-secondary)] hover:bg-violet-500/10 hover:text-[var(--text-primary)] cursor-pointer border border-transparent"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Folder
                className="w-4 h-4 shrink-0"
                style={{ color: folder.color }}
              />
              <span className="truncate">{folder.name}</span>
            </span>
            {selected && <Check className="w-4 h-4 text-violet-500 shrink-0" />}
          </button>
          {renderTree(folder.id, depth + 1)}
        </React.Fragment>
      );
    });
  };

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await onMove(selectedId);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md zorvia-glass rounded-3xl p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-500 shrink-0">
              <FolderInput className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--text-primary)] truncate">
                {t.workspace.moveModal.title}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {itemTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          {t.workspace.moveModal.subtitle}
        </p>

        <div className="max-h-64 overflow-y-auto space-y-1 p-2 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className={`w-full h-10 px-3 rounded-xl flex items-center justify-between text-xs sm:text-sm transition-all cursor-pointer ${
              selectedId === null
                ? "bg-violet-500/20 text-[var(--text-primary)] font-semibold border border-violet-500/40"
                : "text-[var(--text-secondary)] hover:bg-violet-500/10 hover:text-[var(--text-primary)] border border-transparent"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Home className="w-4 h-4 text-violet-500 shrink-0" />
              <span>{t.workspace.rootLocation}</span>
            </span>
            {selectedId === null && (
              <Check className="w-4 h-4 text-violet-500 shrink-0" />
            )}
          </button>
          {renderTree(null, 1)}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[var(--border-glass)] bg-[var(--bg-input)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleConfirm}
            className="zorvia-btn-primary h-10 px-5 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {t.workspace.moveModal.moveBtn}
          </button>
        </div>
      </div>
    </div>
  );
}

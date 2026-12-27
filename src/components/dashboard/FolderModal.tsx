"use client";

import React, { useState } from "react";
import { Check, FolderPlus, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { FOLDER_COLOR_PRESETS } from "@/lib/covers/notebookCovers";
import {
  wouldCreateFolderCycle,
  getFolderBreadcrumbs,
} from "@/lib/db/workspaceService";
import type { FolderRecord } from "@/lib/db/zorviaDb";

interface FolderModalProps {
  open: boolean;
  folders: FolderRecord[];
  editingFolder?: FolderRecord | null;
  defaultParentId?: string | null;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    color: string;
    parentId: string | null;
  }) => Promise<void>;
}

export function FolderModal(props: FolderModalProps) {
  if (!props.open) return null;
  const resetKey = props.editingFolder?.id ?? `new-${props.defaultParentId ?? "root"}`;
  return <FolderModalInner key={resetKey} {...props} />;
}

function FolderModalInner({
  folders,
  editingFolder = null,
  defaultParentId = null,
  onClose,
  onSubmit,
}: FolderModalProps) {
  const { t, locale } = useTranslation();
  const [name, setName] = useState(editingFolder?.name ?? "");
  const [color, setColor] = useState(
    editingFolder?.color ?? FOLDER_COLOR_PRESETS[0].hex
  );
  const [parentId, setParentId] = useState<string | null>(
    editingFolder ? editingFolder.parentId : defaultParentId ?? null
  );
  const [saving, setSaving] = useState(false);

  const eligibleParents = folders.filter((f) => {
    if (!editingFolder) return true;
    return !wouldCreateFolderCycle(editingFolder.id, f.id, folders);
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSubmit({ name: name.trim(), color, parentId });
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
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-md zorvia-glass rounded-3xl p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-lg"
              style={{ backgroundColor: color }}
            >
              <FolderPlus className="w-5 h-5" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
              {editingFolder ? t.workspace.editFolder : t.workspace.newFolder}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              {t.workspace.folderNameLabel}
            </label>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.workspace.folderNamePlaceholder}
              className="zorvia-input w-full h-11 rounded-xl px-3.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              {t.workspace.parentFolderLabel}
            </label>
            <select
              value={parentId ?? ""}
              onChange={(e) => setParentId(e.target.value || null)}
              className="zorvia-input w-full h-11 rounded-xl px-3 text-sm cursor-pointer"
            >
              <option value="">{t.workspace.rootLocation}</option>
              {eligibleParents.map((f) => {
                const path = getFolderBreadcrumbs(f.id, folders)
                  .map((c) => c.name)
                  .join(" / ");
                return (
                  <option key={f.id} value={f.id}>
                    {path}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              {t.workspace.folderColorLabel}
            </label>
            <div className="flex flex-wrap gap-2.5">
              {FOLDER_COLOR_PRESETS.map((preset) => {
                const selected = color.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={locale === "ar" ? preset.nameAr : preset.nameEn}
                    onClick={() => setColor(preset.hex)}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                      selected
                        ? "scale-110 ring-2 ring-offset-2 ring-violet-400 ring-offset-[var(--bg-surface)]"
                        : "hover:scale-105 opacity-90 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && <Check className="w-4 h-4 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[var(--border-glass)] bg-[var(--bg-input)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            disabled={!name.trim() || saving}
            className="zorvia-btn-primary h-10 px-5 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {editingFolder ? t.workspace.saveChangesBtn : t.common.confirm}
          </button>
        </div>
      </form>
    </div>
  );
}

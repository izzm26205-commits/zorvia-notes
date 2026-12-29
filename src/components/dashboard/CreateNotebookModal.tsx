"use client";

import React, { useState } from "react";
import {
  BookOpen,
  Check,
  Crown,
  FileText,
  Lock,
  RectangleHorizontal,
  RectangleVertical,
  Search,
  Tag,
  X,
} from "lucide-react";
import { NotebookCoverArt } from "@/components/shared/NotebookCoverArt";
import { PaperTemplateSurface } from "@/components/shared/PaperTemplateSurface";
import { useTranslation } from "@/hooks/useTranslation";
import {
  NOTEBOOK_COVERS,
  SUBJECT_TAG_PRESETS,
  type CoverCategory,
} from "@/lib/covers/notebookCovers";
import { getFolderBreadcrumbs } from "@/lib/db/workspaceService";
import type {
  FolderRecord,
  NotebookRecord,
  PageOrientation,
} from "@/lib/db/zorviaDb";
import {
  canAccessPaperTemplate,
  PAPER_CATEGORIES,
  PAPER_COLORS,
  PAPER_STATS,
  searchPaperTemplates,
  type PaperTemplateCategory,
} from "@/lib/templates/paperCatalog";
import { useAppStore } from "@/store/useAppStore";

interface CreateNotebookModalProps {
  open: boolean;
  folders: FolderRecord[];
  defaultFolderId?: string | null;
  editingNotebook?: NotebookRecord | null;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    subjectTag: string;
    folderId: string | null;
    coverDesignId: string;
    templateId: string;
    paperColor: string;
    orientation: PageOrientation;
  }) => Promise<void>;
}

export function CreateNotebookModal(props: CreateNotebookModalProps) {
  if (!props.open) return null;
  const resetKey = props.editingNotebook?.id ?? `new-${props.defaultFolderId ?? "root"}`;
  return <CreateNotebookModalInner key={resetKey} {...props} />;
}

function CreateNotebookModalInner({
  folders,
  defaultFolderId = null,
  editingNotebook = null,
  onClose,
  onSubmit,
}: CreateNotebookModalProps) {
  const { t, locale } = useTranslation();
  const userProfile = useAppStore((s) => s.userProfile);
  const showToast = useAppStore((s) => s.showToast);
  const userPlan = userProfile?.plan_type ?? "FREE";
  const [title, setTitle] = useState(editingNotebook?.title ?? "");
  const [subjectTag, setSubjectTag] = useState(editingNotebook?.subjectTag ?? "");
  const [folderId, setFolderId] = useState<string | null>(
    editingNotebook ? editingNotebook.folderId : defaultFolderId ?? null
  );
  const [coverDesignId, setCoverDesignId] = useState(
    editingNotebook?.coverDesignId ?? "cosmic-violet"
  );
  const [coverCategory, setCoverCategory] = useState<"all" | CoverCategory>(
    "all"
  );
  const [templateId, setTemplateId] = useState(
    editingNotebook?.templateId ?? "lined"
  );
  const [templateCategory, setTemplateCategory] = useState<
    "all" | PaperTemplateCategory
  >("all");
  const [templateQuery, setTemplateQuery] = useState("");
  const [paperColor, setPaperColor] = useState(
    editingNotebook?.paperColor ?? "#FFFFFF"
  );
  const [orientation, setOrientation] = useState<PageOrientation>(
    editingNotebook?.orientation ?? "landscape"
  );
  const [saving, setSaving] = useState(false);

  const filteredCovers =
    coverCategory === "all"
      ? NOTEBOOK_COVERS
      : NOTEBOOK_COVERS.filter((c) => c.category === coverCategory);

  const filteredTemplates = searchPaperTemplates(templateQuery, templateCategory);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim() || t.workspace.untitled,
        subjectTag: subjectTag.trim(),
        folderId,
        coverDesignId,
        templateId,
        paperColor,
        orientation,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-4xl max-h-[92vh] zorvia-glass rounded-[28px] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-violet-500/15 border border-violet-500/35 flex items-center justify-center text-violet-600 dark:text-violet-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
                {editingNotebook
                  ? t.workspace.editNotebook
                  : t.workspace.newNotebook}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {t.workspace.coverDesignLabel} · {t.workspace.defaultTemplateLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Live Preview Column */}
            <div className="lg:col-span-4 flex flex-col items-center gap-4">
              <div className="w-full max-w-[200px] sm:max-w-[220px] pt-1">
                <NotebookCoverArt
                  coverDesignId={coverDesignId}
                  title={title || t.workspace.notebookTitlePlaceholder}
                  subjectTag={subjectTag}
                  orientation={orientation}
                />
              </div>

              {/* Paper + Orientation Live Preview Card */}
              <div className="w-full rounded-2xl p-3 bg-[var(--bg-input)] border border-[var(--border-subtle)] space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{t.workspace.defaultTemplateLabel}</span>
                  <span className="uppercase text-[10px] text-violet-600 dark:text-violet-400">
                    {orientation === "portrait"
                      ? t.workspace.portrait
                      : t.workspace.landscape}
                  </span>
                </div>
                <div className="flex justify-center">
                  <div
                    className={`rounded-lg overflow-hidden border border-[var(--border-glass)] shadow-md transition-all ${
                      orientation === "landscape"
                        ? "w-44 aspect-[4/3]"
                        : "w-28 aspect-[3/4]"
                    }`}
                  >
                    <PaperTemplateSurface
                      templateId={templateId}
                      backgroundColor={paperColor}
                      mini
                      className="w-full h-full"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Controls Column */}
            <div className="lg:col-span-8 space-y-5">
              {/* Title & Subject */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.workspace.notebookTitleLabel}
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t.workspace.notebookTitlePlaceholder}
                    className="zorvia-input w-full h-11 rounded-xl px-3.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-violet-500" />
                    <span>{t.workspace.subjectTagLabel}</span>
                  </label>
                  <input
                    type="text"
                    value={subjectTag}
                    onChange={(e) => setSubjectTag(e.target.value)}
                    placeholder={t.workspace.subjectTagPlaceholder}
                    className="zorvia-input w-full h-11 rounded-xl px-3.5 text-sm"
                  />
                </div>
              </div>

              {/* Subject Tag Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                {SUBJECT_TAG_PRESETS.slice(0, 7).map((preset) => {
                  const label = locale === "ar" ? preset.ar : preset.en;
                  const active = subjectTag === label;
                  return (
                    <button
                      key={preset.en}
                      type="button"
                      onClick={() => setSubjectTag(active ? "" : label)}
                      className={`h-7 px-2.5 rounded-full text-[11px] font-medium border transition-all cursor-pointer ${
                        active
                          ? "bg-violet-500/20 border-violet-500/50 text-violet-700 dark:text-violet-300 font-semibold"
                          : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Folder & Orientation Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.workspace.destinationFolderLabel}
                  </label>
                  <select
                    value={folderId ?? ""}
                    onChange={(e) => setFolderId(e.target.value || null)}
                    className="zorvia-input w-full h-11 rounded-xl px-3 text-sm cursor-pointer"
                  >
                    <option value="">{t.workspace.rootLocation}</option>
                    {folders.map((f) => {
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

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.workspace.orientationLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setOrientation("portrait")}
                      className={`h-11 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        orientation === "portrait"
                          ? "bg-violet-500/20 border-violet-500/60 text-violet-700 dark:text-violet-300"
                          : "bg-[var(--bg-input)] border-[var(--border-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <RectangleVertical className="w-4 h-4" />
                      <span>{t.workspace.portrait}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrientation("landscape")}
                      className={`h-11 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        orientation === "landscape"
                          ? "bg-violet-500/20 border-violet-500/60 text-violet-700 dark:text-violet-300"
                          : "bg-[var(--bg-input)] border-[var(--border-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <RectangleHorizontal className="w-4 h-4" />
                      <span>{t.workspace.landscape}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Cover Design Gallery (12 covers) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.workspace.coverDesignLabel}
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        "all",
                        "minimalist",
                        "gradient",
                        "leather",
                        "academic",
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCoverCategory(cat)}
                        className={`px-2.5 h-6 rounded-full text-[10px] font-semibold transition-all cursor-pointer ${
                          coverCategory === cat
                            ? "bg-violet-600 text-white"
                            : "bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {t.workspace.coverCategories[cat]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                  {filteredCovers.map((cover) => {
                    const selected = coverDesignId === cover.id;
                    return (
                      <button
                        key={cover.id}
                        type="button"
                        title={locale === "ar" ? cover.nameAr : cover.nameEn}
                        onClick={() => setCoverDesignId(cover.id)}
                        className={`group flex flex-col items-center gap-1 p-1 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? "border-violet-500 bg-violet-500/15 ring-2 ring-violet-500/35"
                            : "border-transparent hover:border-[var(--border-glass)] hover:bg-[var(--bg-input)]"
                        }`}
                      >
                        <div className="relative w-full">
                          <NotebookCoverArt
                            coverDesignId={cover.id}
                            compact
                            orientation="portrait"
                            className="w-full"
                          />
                          {selected && (
                            <span className="absolute top-1 end-1 w-4 h-4 rounded-full bg-violet-600 text-white flex items-center justify-center shadow">
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <span className="text-[9px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-primary)] truncate max-w-full">
                          {locale === "ar" ? cover.nameAr : cover.nameEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Paper Tone & Default Template Selector */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-violet-500" />
                    <span>{t.workspace.defaultTemplateLabel}</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-[var(--text-muted)] me-1">
                      {t.workspace.paperColorLabel}:
                    </span>
                    <button type="button" title={locale === "ar" ? "أبيض" : "White"} onClick={() => setPaperColor("#FFFFFF")} className={`w-6 h-6 rounded-full border flex items-center justify-center transition-transform cursor-pointer ${paperColor.toUpperCase() === "#FFFFFF" ? "scale-110 ring-2 ring-violet-500 border-violet-500" : "border-slate-400/50 hover:scale-105"}`} style={{ backgroundColor: "#FFFFFF" }}>{paperColor.toUpperCase() === "#FFFFFF" && <Check className="w-3 h-3 text-slate-900" />}</button>
                    <button type="button" title={locale === "ar" ? "أسود" : "Black"} onClick={() => setPaperColor("#0B0D12")} className={`w-6 h-6 rounded-full border flex items-center justify-center transition-transform cursor-pointer ${paperColor.toUpperCase() === "#0B0D12" ? "scale-110 ring-2 ring-violet-500 border-violet-500" : "border-slate-400/50 hover:scale-105"}`} style={{ backgroundColor: "#0B0D12" }}>{paperColor.toUpperCase() === "#0B0D12" && <Check className="w-3 h-3 text-white" />}</button>
                    <label title={locale === "ar" ? "تحديد لون مخصص" : "Custom Paper Color"} className="relative w-6 h-6 rounded-full border border-slate-400/60 flex items-center justify-center cursor-pointer hover:scale-105 transition-transform shadow-sm" style={{ background: "conic-gradient(from 0deg, #ff3b30, #ff9500, #ffcc00, #34c759, #00c7be, #007aff, #5856d6, #ff2d55, #ff3b30)" }}>
                      <input type="color" value={paperColor} onChange={(e) => setPaperColor(e.target.value)} className="opacity-0 absolute inset-0 w-full h-full cursor-pointer" />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={templateQuery}
                      onChange={(e) => setTemplateQuery(e.target.value)}
                      placeholder={t.editor.paper.searchPlaceholder}
                      className="zorvia-input w-full h-8 rounded-lg ps-8 pe-3 text-[11px]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setTemplateCategory("all")}
                      className={`px-2 h-6 rounded-full text-[9px] font-bold cursor-pointer ${
                        templateCategory === "all"
                          ? "bg-violet-600 text-white"
                          : "bg-[var(--bg-input)] text-[var(--text-muted)]"
                      }`}
                    >
                      {t.editor.templateCategories.all} ({PAPER_STATS.total})
                    </button>
                    {PAPER_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setTemplateCategory(cat.id)}
                        className={`px-2 h-6 rounded-full text-[9px] font-semibold cursor-pointer ${
                          templateCategory === cat.id
                            ? "bg-violet-600 text-white"
                            : "bg-[var(--bg-input)] text-[var(--text-muted)]"
                        }`}
                      >
                        {locale === "ar" ? cat.nameAr : cat.nameEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-56 overflow-y-auto pe-1">
                  {filteredTemplates.map((tpl) => {
                    const selected = templateId === tpl.id;
                    const unlocked = canAccessPaperTemplate(tpl, userPlan);
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          if (!unlocked) {
                            showToast(
                              `${locale === "ar" ? tpl.nameAr : tpl.nameEn} — ${t.editor.paper.vipLockedToast}`
                            );
                            return;
                          }
                          setTemplateId(tpl.id);
                          if (tpl.defaultBg) setPaperColor(tpl.defaultBg);
                        }}
                        className={`relative flex flex-col gap-1.5 p-1.5 rounded-xl border text-start transition-all cursor-pointer ${
                          selected
                            ? "border-violet-500 bg-violet-500/15 ring-1 ring-violet-500/40"
                            : !unlocked
                              ? "border-[var(--border-subtle)] bg-[var(--bg-input)]/75 hover:border-amber-400/50"
                              : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-violet-400/40"
                        }`}
                      >
                        <div className="relative w-full aspect-[4/3] rounded-lg overflow-hidden border border-[var(--border-subtle)]">
                          <PaperTemplateSurface
                            templateId={tpl.id}
                            backgroundColor={tpl.defaultBg ?? paperColor}
                            mini
                            className="w-full h-full"
                          />
                          {tpl.isVip && (
                            <span
                              className={`absolute top-1 end-1 px-1 py-0.5 rounded-full text-[8px] font-extrabold flex items-center gap-0.5 ${
                                unlocked
                                  ? "bg-amber-400 text-slate-950"
                                  : "bg-slate-900/80 text-amber-300"
                              }`}
                            >
                              {unlocked ? (
                                <Crown className="w-2 h-2" />
                              ) : (
                                <Lock className="w-2 h-2" />
                              )}
                              VIP
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-semibold text-[var(--text-primary)] truncate px-0.5">
                          {locale === "ar" ? tpl.nameAr : tpl.nameEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2.5 shrink-0 bg-[var(--bg-surface)]">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[var(--border-glass)] bg-[var(--bg-input)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {t.common.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="zorvia-btn-primary h-10 px-6 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {editingNotebook
              ? t.workspace.saveChangesBtn
              : t.workspace.createNotebookBtn}
          </button>
        </div>
      </form>
    </div>
  );
}

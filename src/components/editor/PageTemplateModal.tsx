"use client";

import React, { useState } from "react";
import {
  Check,
  FilePlus2,
  RectangleHorizontal,
  RectangleVertical,
  X,
} from "lucide-react";
import { PaperTemplateSurface } from "@/components/shared/PaperTemplateSurface";
import { useTranslation } from "@/hooks/useTranslation";
import type { PageOrientation } from "@/lib/db/zorviaDb";
import {
  PAPER_COLORS,
  PAPER_TEMPLATES,
  type PaperTemplateCategory,
} from "@/lib/templates/paperTemplates";

interface PageTemplateModalProps {
  open: boolean;
  mode: "add" | "edit";
  initialTemplateId: string;
  initialColor: string;
  initialOrientation: PageOrientation;
  onClose: () => void;
  onSubmit: (data: {
    templateId: string;
    backgroundColor: string;
    orientation: PageOrientation;
  }) => Promise<void>;
}

export function PageTemplateModal(props: PageTemplateModalProps) {
  if (!props.open) return null;
  const resetKey = `${props.mode}-${props.initialTemplateId}-${props.initialColor}-${props.initialOrientation}`;
  return <PageTemplateModalInner key={resetKey} {...props} />;
}

function PageTemplateModalInner({
  mode,
  initialTemplateId,
  initialColor,
  initialOrientation,
  onClose,
  onSubmit,
}: PageTemplateModalProps) {
  const { t, locale } = useTranslation();
  const [templateId, setTemplateId] = useState(initialTemplateId);
  const [color, setColor] = useState(initialColor);
  const [orientation, setOrientation] =
    useState<PageOrientation>(initialOrientation);
  const [category, setCategory] = useState<"all" | PaperTemplateCategory>(
    "all"
  );
  const [saving, setSaving] = useState(false);

  const filtered =
    category === "all"
      ? PAPER_TEMPLATES
      : PAPER_TEMPLATES.filter((tpl) => tpl.category === category);

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await onSubmit({ templateId, backgroundColor: color, orientation });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-2xl max-h-[88vh] zorvia-glass rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-500">
              <FilePlus2 className="w-4 h-4" />
            </div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              {mode === "add"
                ? t.editor.pageModalTitleAdd
                : t.editor.pageModalTitleEdit}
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Orientation & Paper Tone */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOrientation("portrait")}
                className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  orientation === "portrait"
                    ? "bg-violet-500/20 border-violet-500/60 text-violet-700 dark:text-violet-300"
                    : "bg-[var(--bg-input)] border-[var(--border-glass)] text-[var(--text-secondary)]"
                }`}
              >
                <RectangleVertical className="w-3.5 h-3.5" />
                {t.workspace.portrait}
              </button>
              <button
                type="button"
                onClick={() => setOrientation("landscape")}
                className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  orientation === "landscape"
                    ? "bg-violet-500/20 border-violet-500/60 text-violet-700 dark:text-violet-300"
                    : "bg-[var(--bg-input)] border-[var(--border-glass)] text-[var(--text-secondary)]"
                }`}
              >
                <RectangleHorizontal className="w-3.5 h-3.5" />
                {t.workspace.landscape}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {PAPER_COLORS.map((c) => {
                const active = color.toLowerCase() === c.hex.toLowerCase();
                return (
                  <button
                    key={c.id}
                    type="button"
                    title={locale === "ar" ? c.nameAr : c.nameEn}
                    onClick={() => setColor(c.hex)}
                    className={`w-7 h-7 rounded-full border flex items-center justify-center transition-transform cursor-pointer ${
                      active
                        ? "scale-110 ring-2 ring-violet-500 border-violet-500"
                        : "border-slate-400/50 hover:scale-105"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {active && (
                      <Check
                        className={`w-3.5 h-3.5 ${
                          c.isDark ? "text-white" : "text-slate-900"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {(["all", "essentials", "grids", "study", "planners"] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`h-7 px-3 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                    category === cat
                      ? "bg-violet-600 text-white"
                      : "bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {t.editor.templateCategories[cat]}
                </button>
              )
            )}
          </div>

          {/* Template Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {filtered.map((tpl) => {
              const selected = templateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplateId(tpl.id)}
                  className={`flex flex-col gap-2 p-2 rounded-2xl border text-start transition-all cursor-pointer ${
                    selected
                      ? "border-violet-500 bg-violet-500/15 ring-2 ring-violet-500/35"
                      : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-violet-400/40"
                  }`}
                >
                  <div
                    className={`w-full rounded-xl overflow-hidden border border-[var(--border-subtle)] shadow-sm ${
                      orientation === "landscape"
                        ? "aspect-[4/3]"
                        : "aspect-[3/4]"
                    }`}
                  >
                    <PaperTemplateSurface
                      templateId={tpl.id}
                      backgroundColor={color}
                      mini
                      className="w-full h-full"
                    />
                  </div>
                  <div className="px-0.5">
                    <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {locale === "ar" ? tpl.nameAr : tpl.nameEn}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] line-clamp-1">
                      {locale === "ar" ? tpl.descAr : tpl.descEn}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2.5 bg-[var(--bg-surface)]">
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
            {mode === "add"
              ? t.editor.addPageWithTemplate
              : t.editor.applyTemplate}
          </button>
        </div>
      </div>
    </div>
  );
}

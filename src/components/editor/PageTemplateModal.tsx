"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Crown,
  FilePlus2,
  Lock,
  RectangleHorizontal,
  RectangleVertical,
  Search,
  X,
} from "lucide-react";
import { PaperTemplateSurface } from "@/components/shared/PaperTemplateSurface";
import { useTranslation } from "@/hooks/useTranslation";
import type { PageOrientation, PlanType } from "@/lib/db/zorviaDb";
import {
  canAccessPaperTemplate,
  getTemplateById,
  normalizePlanType,
  PAPER_CATEGORIES,
  PAPER_COLORS,
  PAPER_STATS,
  searchPaperTemplates,
  SPACING_PRESETS,
  type PaperTemplateCategory,
  type PaperTemplateDef,
} from "@/lib/templates/paperCatalog";

interface PageTemplateModalProps {
  open: boolean;
  mode: "add" | "edit";
  initialTemplateId: string;
  initialColor: string;
  initialOrientation: PageOrientation;
  initialSpacingMm?: number;
  initialLineOpacity?: number;
  userPlan?: PlanType | string | null;
  pageCount?: number;
  onQuickSimulatePlan?: (plan: PlanType) => Promise<void>;
  onLockedTemplateClick?: (tpl: PaperTemplateDef) => void;
  onClose: () => void;
  onSubmit: (
    data: {
      templateId: string;
      backgroundColor: string;
      orientation: PageOrientation;
      paperSpacingMm: number;
      paperLineOpacity: number;
    },
    scope: "current" | "all"
  ) => Promise<void>;
}

export function PageTemplateModal(props: PageTemplateModalProps) {
  if (!props.open) return null;
  const resetKey = `${props.mode}-${props.initialTemplateId}-${props.initialColor}-${props.initialOrientation}-${props.initialSpacingMm ?? 8}-${props.initialLineOpacity ?? 1}`;
  return <PageTemplateModalInner key={resetKey} {...props} />;
}

function PageTemplateModalInner({
  mode,
  initialTemplateId,
  initialColor,
  initialOrientation,
  initialSpacingMm = 8,
  initialLineOpacity = 1,
  userPlan = "FREE",
  pageCount = 1,
  onQuickSimulatePlan,
  onLockedTemplateClick,
  onClose,
  onSubmit,
}: PageTemplateModalProps) {
  const { t, locale } = useTranslation();
  const [templateId, setTemplateId] = useState(initialTemplateId);
  const [color, setColor] = useState(initialColor);
  const [orientation, setOrientation] =
    useState<PageOrientation>(initialOrientation);
  const [spacingMm, setSpacingMm] = useState(initialSpacingMm);
  const [lineOpacity, setLineOpacity] = useState(initialLineOpacity);
  const [category, setCategory] = useState<"all" | PaperTemplateCategory>("all");
  const [tierFilter, setTierFilter] = useState<"all" | "free" | "vip">("all");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);

  const normalizedPlan = normalizePlanType(userPlan);
  const allUnlocked =
    normalizedPlan === "VIP" || normalizedPlan === "VIP_UNLIMITED";

  const filtered = useMemo(
    () => searchPaperTemplates(query, category, tierFilter),
    [query, category, tierFilter]
  );

  const handleSelectTemplate = (tpl: PaperTemplateDef) => {
    const unlocked = canAccessPaperTemplate(tpl, normalizedPlan);
    if (!unlocked) {
      onLockedTemplateClick?.(tpl);
      return;
    }
    setTemplateId(tpl.id);
    if (tpl.defaultBg) {
      setColor(tpl.defaultBg);
    }
    if (tpl.defaultSpacingMm) {
      setSpacingMm(tpl.defaultSpacingMm);
    }
  };

  const handleConfirm = async (scope: "current" | "all") => {
    const selectedTpl = getTemplateById(templateId);
    if (!canAccessPaperTemplate(selectedTpl, normalizedPlan)) {
      onLockedTemplateClick?.(selectedTpl);
      return;
    }
    setSaving(true);
    try {
      await onSubmit(
        {
          templateId,
          backgroundColor: color,
          orientation,
          paperSpacingMm: spacingMm,
          paperLineOpacity: lineOpacity,
        },
        scope
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="page-template-modal"
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-5xl max-h-[90vh] zorvia-glass rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-500">
              <FilePlus2 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                  {mode === "add"
                    ? t.editor.pageModalTitleAdd
                    : t.editor.pageModalTitleEdit}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-500/15 text-violet-600 dark:text-violet-300 border border-violet-500/30">
                  {PAPER_STATS.total} · {PAPER_STATS.free}{" "}
                  {t.editor.paper.freeLabel} / {PAPER_STATS.vip} VIP
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Inline QA Plan Simulator */}
            {onQuickSimulatePlan && (
              <div className="hidden md:flex items-center gap-1 p-0.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                {(["FREE", "VIP", "VIP_UNLIMITED"] as const).map((plan) => (
                  <button
                    key={plan}
                    type="button"
                    data-testid={`paper-plan-sim-${plan}`}
                    onClick={() => onQuickSimulatePlan(plan)}
                    className={`px-2.5 h-6 rounded-full text-[9px] font-extrabold transition-all cursor-pointer ${
                      normalizedPlan === plan
                        ? plan === "FREE"
                          ? "bg-slate-600 text-white"
                          : "bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {plan === "VIP_UNLIMITED" ? "VIP∞" : plan}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-violet-500/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sticky Filter Controls */}
        <div className="px-5 py-3 border-b border-[var(--border-subtle)] space-y-3 shrink-0 bg-[var(--bg-surface)]/70">
          {/* Search + Orientation + Color Swatches */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="paper-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.editor.paper.searchPlaceholder}
                className="zorvia-input w-full h-9 rounded-full ps-9 pe-8 text-xs"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOrientation("landscape")}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                  orientation === "landscape"
                    ? "bg-violet-500/20 border-violet-500/60 text-violet-700 dark:text-violet-300"
                    : "bg-[var(--bg-input)] border-[var(--border-glass)] text-[var(--text-secondary)]"
                }`}
              >
                <RectangleHorizontal className="w-3.5 h-3.5" />
                {t.workspace.landscape}
              </button>
              <button
                type="button"
                onClick={() => setOrientation("portrait")}
                className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                  orientation === "portrait"
                    ? "bg-violet-500/20 border-violet-500/60 text-violet-700 dark:text-violet-300"
                    : "bg-[var(--bg-input)] border-[var(--border-glass)] text-[var(--text-secondary)]"
                }`}
              >
                <RectangleVertical className="w-3.5 h-3.5" />
                {t.workspace.portrait}
              </button>
            </div>

            <div className="flex items-center gap-1">
              {PAPER_COLORS.slice(0, 8).map((c) => {
                const active = color.toLowerCase() === c.hex.toLowerCase();
                return (
                  <button
                    key={c.id}
                    type="button"
                    title={locale === "ar" ? c.nameAr : c.nameEn}
                    onClick={() => setColor(c.hex)}
                    className={`w-6 h-6 rounded-full border flex items-center justify-center transition-transform cursor-pointer ${
                      active
                        ? "scale-110 ring-2 ring-violet-500 border-violet-500"
                        : "border-slate-400/50 hover:scale-105"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {active && (
                      <Check
                        className={`w-3 h-3 ${
                          c.isDark ? "text-white" : "text-slate-900"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 8 Category Pills + Tier Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategory("all")}
                className={`h-7 px-2.5 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                  category === "all"
                    ? "bg-violet-600 text-white"
                    : "bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.editor.templateCategories.all} ({PAPER_STATS.total})
              </button>
              {PAPER_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`paper-cat-${cat.id}`}
                  onClick={() => setCategory(cat.id)}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-semibold cursor-pointer transition-all ${
                    category === cat.id
                      ? "bg-violet-600 text-white"
                      : "bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {locale === "ar" ? cat.nameAr : cat.nameEn} ({cat.totalCount})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)]">
              {(
                [
                  { id: "all", label: t.editor.templateCategories.all },
                  { id: "free", label: `${t.editor.paper.freeLabel} (42)` },
                  { id: "vip", label: `VIP (63)` },
                ] as const
              ).map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  data-testid={`paper-tier-${tf.id}`}
                  onClick={() => setTierFilter(tf.id)}
                  className={`h-6 px-2.5 rounded-full text-[10px] font-bold cursor-pointer transition-all ${
                    tierFilter === tf.id
                      ? tf.id === "vip"
                        ? "bg-amber-500 text-slate-950"
                        : "bg-violet-600 text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>

          {/* Spacing & Opacity Compact Row */}
          <div className="flex flex-wrap items-center gap-4 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-[var(--text-secondary)]">
                {t.editor.paper.spacingLabel}:
              </span>
              {SPACING_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSpacingMm(p.mm)}
                  className={`h-6 px-2 rounded-md border text-[10px] font-bold cursor-pointer ${
                    spacingMm === p.mm
                      ? "bg-violet-600 text-white border-violet-500"
                      : "bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)]"
                  }`}
                >
                  {locale === "ar" ? p.labelAr : p.labelEn}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 min-w-[160px]">
              <span className="font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                {t.editor.paper.opacityLabel}:
              </span>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={Math.round(lineOpacity * 100)}
                onChange={(e) => setLineOpacity(parseInt(e.target.value, 10) / 100)}
                className="w-24 accent-sky-500 cursor-pointer"
              />
              <span className="font-mono text-[10px] font-bold text-[var(--text-primary)]">
                {Math.round(lineOpacity * 100)}%
              </span>
            </div>

            <span className="ms-auto text-[10px] font-semibold text-[var(--text-muted)]">
              {filtered.length} / {PAPER_STATS.total}
            </span>
          </div>
        </div>

        {/* Scrollable Template Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              {t.editor.paper.noResults}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {filtered.map((tpl) => {
                const selected = templateId === tpl.id;
                const unlocked = canAccessPaperTemplate(tpl, normalizedPlan);
                const previewBg = tpl.defaultBg ?? color;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    data-testid={`paper-tpl-${tpl.id}`}
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`group relative flex flex-col gap-1.5 p-2 rounded-2xl border text-start transition-all cursor-pointer ${
                      selected
                        ? "border-violet-500 bg-violet-500/15 ring-2 ring-violet-500/35"
                        : !unlocked
                          ? "border-[var(--border-subtle)] bg-[var(--bg-input)]/75 hover:border-amber-400/60"
                          : "border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-violet-400/45"
                    }`}
                  >
                    <div
                      className={`relative w-full rounded-xl overflow-hidden border border-[var(--border-subtle)] shadow-sm ${
                        orientation === "landscape"
                          ? "aspect-[4/3]"
                          : "aspect-[3/4]"
                      }`}
                    >
                      <PaperTemplateSurface
                        templateId={tpl.id}
                        backgroundColor={previewBg}
                        spacingMm={spacingMm}
                        lineOpacity={lineOpacity}
                        mini
                        className="w-full h-full"
                      />

                      {/* Subtle VIP Crown Badge */}
                      {tpl.isVip && (
                        <span
                          className={`absolute top-1.5 end-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold flex items-center gap-0.5 shadow ${
                            unlocked
                              ? "bg-amber-400/95 text-slate-950"
                              : "bg-slate-900/80 text-amber-300 border border-amber-400/45"
                          }`}
                        >
                          {allUnlocked ? (
                            <Crown className="w-2.5 h-2.5" />
                          ) : (
                            <Lock className="w-2.5 h-2.5" />
                          )}
                          VIP
                        </span>
                      )}

                      {selected && unlocked && (
                        <span className="absolute top-1.5 start-1.5 w-5 h-5 rounded-full bg-violet-600 text-white flex items-center justify-center shadow">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="px-0.5 min-w-0">
                      <div className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                        {locale === "ar" ? tpl.nameAr : tpl.nameEn}
                      </div>
                      <div className="text-[9px] text-[var(--text-muted)] line-clamp-1">
                        {locale === "ar" ? tpl.descAr : tpl.descEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5 bg-[var(--bg-surface)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[var(--border-glass)] bg-[var(--bg-input)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
          >
            {t.common.cancel}
          </button>

          <div className="flex items-center gap-2">
            {mode === "edit" && pageCount > 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleConfirm("all")}
                className="h-10 px-4 rounded-xl border border-violet-500/45 bg-violet-500/12 hover:bg-violet-500/20 text-violet-700 dark:text-violet-200 text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {t.editor.paper.applyAllPages} ({pageCount})
              </button>
            )}
            <button
              type="button"
              data-testid="paper-modal-confirm"
              disabled={saving}
              onClick={() => handleConfirm("current")}
              className="zorvia-btn-primary h-10 px-5 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {mode === "add"
                ? t.editor.addPageWithTemplate
                : t.editor.applyTemplate}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

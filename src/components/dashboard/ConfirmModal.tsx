"use client";

import React from "react";
import { AlertTriangle, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  secondaryLabel?: string;
  destructive?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onSecondary?: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  secondaryLabel,
  destructive = true,
  onClose,
  onConfirm,
  onSecondary,
}: ConfirmModalProps) {
  const { t } = useTranslation();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md zorvia-glass rounded-3xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                destructive
                  ? "bg-rose-500/15 text-rose-500 border border-rose-500/30"
                  : "bg-violet-500/15 text-violet-500 border border-violet-500/30"
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {title}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                {description}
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

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[var(--border-glass)] bg-[var(--bg-input)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {t.common.cancel}
          </button>

          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="h-10 px-4 rounded-xl border border-violet-500/35 bg-violet-500/12 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 cursor-pointer"
            >
              {secondaryLabel}
            </button>
          )}

          <button
            type="button"
            onClick={onConfirm}
            className={`h-10 px-4 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              destructive
                ? "bg-rose-600 hover:bg-rose-500 text-white shadow-[0_8px_20px_-6px_rgba(225,29,72,0.55)]"
                : "zorvia-btn-primary"
            }`}
          >
            {confirmLabel ?? t.common.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}

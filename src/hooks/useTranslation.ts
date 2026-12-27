"use client";

import { translations } from "@/lib/i18n/translations";
import { useAppStore } from "@/store/useAppStore";

export function useTranslation() {
  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const toggleLocale = useAppStore((s) => s.toggleLocale);

  return {
    t: translations[locale],
    locale,
    dir: locale === "ar" ? ("rtl" as const) : ("ltr" as const),
    isRTL: locale === "ar",
    setLocale,
    toggleLocale,
  };
}

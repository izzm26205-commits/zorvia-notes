"use client";

import React from "react";
import { Moon, Sun, Languages } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { useTranslation } from "@/hooks/useTranslation";

interface ThemeAndLangControlsProps {
  compact?: boolean;
  className?: string;
}

export function ThemeAndLangControls({
  compact = false,
  className = "",
}: ThemeAndLangControlsProps) {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const { locale, toggleLocale } = useTranslation();

  return (
    <div className={`flex items-center gap-1.5 sm:gap-2 shrink-0 max-w-full ${className}`}>
      {/* Bilingual RTL/LTR Switcher */}
      <button
        type="button"
        onClick={toggleLocale}
        aria-label="Switch language"
        className="zorvia-glass h-8 sm:h-9 px-2.5 sm:px-3 rounded-full flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/60 transition-all cursor-pointer shrink-0 whitespace-nowrap"
      >
        <Languages className="w-3.5 h-3.5 text-violet-400 shrink-0" />
        <span>{locale === "en" ? "العربية" : "EN"}</span>
      </button>

      {/* Sun/Moon Capsule Toggle matching the Zorvia UI reference */}
      <div
        role="group"
        aria-label="Theme switcher"
        className="zorvia-glass h-8 sm:h-9 p-0.5 sm:p-1 rounded-full flex items-center gap-0.5 sm:gap-1 shrink-0"
      >
        <button
          type="button"
          onClick={() => setTheme("light")}
          aria-label="Crisp Light Mode"
          title="Light Mode"
          className={`h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            compact ? "w-7" : "w-8"
          } ${
            theme === "light"
              ? "bg-gradient-to-br from-violet-500 to-purple-700 text-white shadow-[0_0_14px_rgba(124,58,237,0.6)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Sun className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setTheme("dark")}
          aria-label="OLED Dark Mode"
          title="OLED Dark Mode"
          className={`h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            compact ? "w-7" : "w-8"
          } ${
            theme === "dark"
              ? "bg-gradient-to-br from-violet-500 to-purple-700 text-white shadow-[0_0_14px_rgba(124,58,237,0.6)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Moon className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

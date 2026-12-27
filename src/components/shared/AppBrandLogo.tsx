"use client";

import React from "react";
import { useTranslation } from "@/hooks/useTranslation";

interface AppBrandLogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  showWordmark?: boolean;
  showTagline?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: "w-10 h-10 rounded-xl",
  md: "w-14 h-14 rounded-2xl",
  lg: "w-24 h-24 rounded-3xl",
  xl: "w-28 h-28 rounded-[28px]",
};

export function AppBrandLogo({
  size = "md",
  showWordmark = false,
  showTagline = false,
  className = "",
}: AppBrandLogoProps) {
  const { t, isRTL } = useTranslation();

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div className="relative flex items-center justify-center">
        {/* Ambient cosmic violet glow behind icon */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-violet-600/35 blur-2xl scale-125 pointer-events-none"
        />
        <div
          className={`relative overflow-hidden border border-violet-400/30 shadow-[0_0_30px_rgba(124,58,237,0.45)] bg-[#03010a] ${SIZE_MAP[size]}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/zorvia-icon.png"
            alt="Zorvia Notes Official App Icon"
            className="w-full h-full object-cover select-none"
            draggable={false}
          />
        </div>
      </div>

      {showWordmark && (
        <div className="mt-4 text-center">
          <div
            className={`font-extrabold tracking-[0.22em] text-xl sm:text-2xl flex items-center justify-center gap-2 ${
              isRTL ? "tracking-normal" : ""
            }`}
          >
            <span className="text-[var(--text-primary)]">{t.brand.first}</span>
            <span className="text-violet-400">{t.brand.second}</span>
          </div>
          {showTagline && (
            <div className="mt-1.5 flex items-center justify-center gap-2.5 text-xs text-[var(--text-secondary)]">
              <span className="h-px w-6 bg-violet-500/40" />
              <span>{t.brand.tagline}</span>
              <span className="h-px w-6 bg-violet-500/40" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import React from "react";
import { AppBrandLogo } from "@/components/shared/AppBrandLogo";
import { useTranslation } from "@/hooks/useTranslation";

export function SplashScreen() {
  const { t } = useTranslation();

  return (
    <main className="zorvia-aura-bg min-h-screen w-full flex flex-col items-center justify-center px-6 relative z-10">
      <div className="relative flex flex-col items-center">
        <div className="relative">
          <div className="absolute -inset-6 rounded-full border border-violet-500/30 animate-pulse-ring pointer-events-none" />
          <div className="animate-float-slow">
            <AppBrandLogo size="xl" showWordmark showTagline />
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center gap-3">
          <div className="w-40 h-1.5 rounded-full bg-violet-950/60 overflow-hidden border border-violet-500/20">
            <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-violet-500 via-purple-400 to-indigo-500 animate-pulse" />
          </div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {t.brand.loading}
          </p>
        </div>
      </div>
    </main>
  );
}

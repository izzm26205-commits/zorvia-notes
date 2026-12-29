"use client";

import React, { useEffect } from "react";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { SplashScreen } from "@/components/splash/SplashScreen";
import { useAppStore } from "@/store/useAppStore";

export default function ZorviaAppEntry() {
  const hydrated = useAppStore((s) => s.hydrated);
  const appStage = useAppStore((s) => s.appStage);
  const setHydrated = useAppStore((s) => s.setHydrated);
  const initializeSession = useAppStore((s) => s.initializeSession);

  useEffect(() => {
    setHydrated();
    const timer = setTimeout(() => {
      initializeSession();
    }, 0);
    return () => clearTimeout(timer);
  }, [setHydrated, initializeSession]);

  if (appStage === "onboarding") return <OnboardingFlow />;
  if (appStage === "auth") return <AuthScreen />;
  return <DashboardShell />;

  if (appStage === "onboarding") {
    return <OnboardingFlow />;
  }

  if (appStage === "auth") {
    return <AuthScreen />;
  }

  return <DashboardShell />;
}

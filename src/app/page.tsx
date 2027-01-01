"use client";

import React, { useEffect } from "react";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { SplashScreen } from "@/components/splash/SplashScreen";
import { consumeOAuthCallbackFragment } from "@/lib/auth/authService";
import { useAppStore } from "@/store/useAppStore";

export default function ZorviaAppEntry() {
  const hydrated = useAppStore((s) => s.hydrated);
  const appStage = useAppStore((s) => s.appStage);
  const setHydrated = useAppStore((s) => s.setHydrated);
  const initializeSession = useAppStore((s) => s.initializeSession);
  const signInWithGoogle = useAppStore((s) => s.signInWithGoogle);
  const linkGoogleDrive = useAppStore((s) => s.linkGoogleDrive);
  const showToast = useAppStore((s) => s.showToast);

  useEffect(() => {
    let cancelled = false;
    setHydrated();

    const handleOAuthHash = async (rawHash?: string) => {
      const res = await consumeOAuthCallbackFragment(rawHash);
      if (cancelled) return res;
      if (res.status === "success") {
        if (res.mode === "link") {
          await linkGoogleDrive(res.account);
          showToast("Google Drive linked");
        } else {
          await signInWithGoogle(res.account);
        }
      } else if (res.status === "error") {
        showToast(res.message);
      }
      return res;
    };

    const win = window as unknown as {
      __zorviaHandleNativeOAuth?: (hashFragment: string) => void;
    };
    win.__zorviaHandleNativeOAuth = (hashFragment: string) => {
      void handleOAuthHash(hashFragment);
    };

    const timer = setTimeout(async () => {
      const oauthRes = await handleOAuthHash();
      if (cancelled) return;
      if (oauthRes.status === "bounced_to_android") return;
      if (oauthRes.status === "success") return;
      await initializeSession();
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (win.__zorviaHandleNativeOAuth) {
        delete win.__zorviaHandleNativeOAuth;
      }
    };
  }, [setHydrated, initializeSession, signInWithGoogle, linkGoogleDrive, showToast]);

  if (!hydrated || appStage === "splash") {
    return <SplashScreen />;
  }

  if (appStage === "onboarding") {
    return <OnboardingFlow />;
  }

  if (appStage === "auth") {
    return <AuthScreen />;
  }

  return <DashboardShell />;
}

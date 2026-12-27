"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/useAppStore";

export function ServiceWorkerRegister() {
  const setDeferredInstallPrompt = useAppStore(
    (s) => s.setDeferredInstallPrompt
  );
  const setIsPwaInstalled = useAppStore((s) => s.setIsPwaInstalled);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (
      window.matchMedia &&
      window.matchMedia("(display-mode: standalone)").matches
    ) {
      setIsPwaInstalled(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as never);
    };

    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsPwaInstalled(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // Service worker registration skipped in restricted preview contexts
        });
    }

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, [setDeferredInstallPrompt, setIsPwaInstalled]);

  return null;
}

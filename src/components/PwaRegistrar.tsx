"use client";

import { useEffect } from "react";

export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Keep saved Dark Mode consistent across all static routes (including /castles/ guides)
    try {
      const savedTheme = window.localStorage.getItem("meijo_theme");
      if (savedTheme === "dark") {
        document.documentElement.classList.add("dark");
      }
    } catch {}

    if (!("serviceWorker" in navigator)) return;
    // Skip SW registration during Next.js local dev HMR to avoid stale dev bundles
    if (process.env.NODE_ENV !== "production") return;

    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    const swUrl = `${basePath}/sw.js`;
    const scope = `${basePath}/`;

    // Ignore initial first-visit claim; reload automatically on subsequent version upgrades
    let hasActiveController = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    let regRef: ServiceWorkerRegistration | null = null;

    const onControllerChange = () => {
      if (!hasActiveController) {
        hasActiveController = true;
        return;
      }
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    const checkForUpdate = () => {
      regRef?.update().catch(() => {});
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkForUpdate();
      }
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", checkForUpdate);

    navigator.serviceWorker
      .register(swUrl, { scope, updateViaCache: "none" })
      .then((reg) => {
        regRef = reg;
        reg.update().catch(() => {});
      })
      .catch(() => {});

    return () => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange
      );
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", checkForUpdate);
    };
  }, []);

  return null;
}

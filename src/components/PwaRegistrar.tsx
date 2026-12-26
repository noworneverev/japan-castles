"use client";

import React, { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";

const UPDATE_LABELS: Record<
  string,
  { msg: string; btn: string }
> = {
  "zh-TW": { msg: "發現新版名城手帖", btn: "立即更新" },
  "zh-CN": { msg: "发现新版名城手帖", btn: "立即更新" },
  ja: { msg: "新しいバージョンがあります", btn: "更新する" },
  ko: { msg: "새 버전이 준비되었습니다", btn: "업데이트" },
  en: { msg: "Update ready", btn: "Refresh" },
};

export function PwaRegistrar() {
  const [updateWaiting, setUpdateWaiting] = useState(false);
  const [label, setLabel] = useState(UPDATE_LABELS["zh-TW"]);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const userApprovedReloadRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Keep saved Dark Mode & theme-color consistent across all static routes (including /castles/ guides)
    try {
      const savedTheme = window.localStorage.getItem("meijo_theme");
      if (savedTheme === "dark") {
        document.documentElement.classList.add("dark");
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", "#151411");
      }
    } catch {}

    if (!("serviceWorker" in navigator)) return;
    // Skip SW registration during Next.js local dev HMR to avoid stale dev bundles
    if (process.env.NODE_ENV !== "production") return;

    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    const swUrl = `${basePath}/sw.js`;
    const scope = `${basePath}/`;

    let reloaded = false;
    let regRef: ServiceWorkerRegistration | null = null;

    const exposeWaiting = (worker: ServiceWorker | null) => {
      if (!worker || !navigator.serviceWorker.controller) return;
      waitingWorkerRef.current = worker;
      try {
        const savedLoc = window.localStorage.getItem("meijo_locale");
        if (savedLoc && savedLoc in UPDATE_LABELS) {
          setLabel(UPDATE_LABELS[savedLoc]);
        }
      } catch {}
      setUpdateWaiting(true);
    };

    const onControllerChange = () => {
      // Only reload when the user explicitly clicked Refresh (prevents wiping unsaved CheckInModal drafts!)
      if (!userApprovedReloadRef.current || reloaded) return;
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
        if (reg.waiting) {
          exposeWaiting(reg.waiting);
        }
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              exposeWaiting(reg.waiting || installing);
            }
          });
        });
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

  const handleApplyUpdate = () => {
    const waiting = waitingWorkerRef.current;
    userApprovedReloadRef.current = true;
    setUpdateWaiting(false);
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
    } else {
      window.location.reload();
    }
  };

  if (!updateWaiting) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(74px+env(safe-area-inset-bottom,0px))] right-4 z-[70] lg:bottom-5 lg:right-5"
    >
      <div className="washi-surface border-washi-strong flex items-center gap-2.5 rounded-full border py-1.5 pl-3.5 pr-2 shadow-lg">
        <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--tokiwa)]" />
        <span className="text-ink text-xs font-medium">{label.msg}</span>
        <button
          type="button"
          onClick={handleApplyUpdate}
          className="bg-shuniku hover:bg-[var(--shuniku-dark)] inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold text-[#FBF9F3] transition"
        >
          <RefreshCw className="h-3 w-3" />
          {label.btn}
        </button>
        <button
          type="button"
          onClick={() => setUpdateWaiting(false)}
          aria-label="Dismiss update"
          className="text-ink-soft hover:text-ink inline-flex h-6 w-6 items-center justify-center rounded-full transition"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

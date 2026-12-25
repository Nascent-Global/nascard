"use client";

import { useEffect, useState } from "react";
import { db, ensureDefaultProfile } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useAppStore((s) => s.theme);
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const activeProfileId = useAppStore((s) => s.activeProfileId);
  const setActiveProfileId = useAppStore((s) => s.setActiveProfileId);
  const [hydrated, setHydrated] = useState(false);

  // Sync light / dark / system class on <html>
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const shouldDark = theme === "dark" || (theme === "system" && prefersDark);
      root.classList.toggle("dark", shouldDark);
    };
    apply();

    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme]);

  // Sync zoom level via root font-size scaling
  useEffect(() => {
    document.documentElement.style.fontSize = `${Math.round(zoomLevel * 100)}%`;
  }, [zoomLevel]);

  // Bootstrap default profile in IndexedDB and validate persisted activeProfileId
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const defaultProfile = await ensureDefaultProfile();
        const storedId = useAppStore.getState().activeProfileId;
        if (storedId) {
          const exists = await db.profiles.get(storedId);
          if (!exists && !cancelled) {
            setActiveProfileId(defaultProfile.id);
          }
        } else if (!cancelled) {
          setActiveProfileId(defaultProfile.id);
        }
      } catch (err) {
        console.error("Failed to initialize IndexedDB:", err);
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeProfileId, setActiveProfileId]);

  // Register offline service worker (PWA) in production web browsers only (skip inside Tauri WebView)
  useEffect(() => {
    if (
      process.env.NODE_ENV === "production" &&
      typeof window !== "undefined" &&
      !("__TAURI_INTERNALS__" in window) &&
      !("__TAURI__" in window) &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  if (!hydrated) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading Nascard…
      </div>
    );
  }

  return <>{children}</>;
}

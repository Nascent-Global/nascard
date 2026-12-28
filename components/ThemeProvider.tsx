"use client";

import { useEffect, useState } from "react";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider as MuiThemeProvider, useColorScheme } from "@mui/material/styles";
import { SplashScreen } from "./skeletons";
import { theme } from "@/lib/theme/theme";
import { db, ensureDefaultProfile } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";

/** The app store owns the theme preference; this passes it on to MUI. */
function ColorSchemeSync() {
  const preference = useAppStore((s) => s.theme);
  const { setMode } = useColorScheme();

  useEffect(() => {
    // Read the store directly: during hydration `preference` still holds the default,
    // and applying that would flash the wrong scheme
    setMode(useAppStore.getState().theme);
  }, [preference, setMode]);

  return null;
}

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const activeProfileId = useAppStore((s) => s.activeProfileId);
  const setActiveProfileId = useAppStore((s) => s.setActiveProfileId);
  const [hydrated, setHydrated] = useState(false);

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

  return (
    <MuiThemeProvider theme={theme} defaultMode="system" disableTransitionOnChange>
      <CssBaseline />
      <ColorSchemeSync />
      {hydrated ? (
        children
      ) : (
        <SplashScreen />
      )}
    </MuiThemeProvider>
  );
}

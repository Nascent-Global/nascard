"use client";

import { useEffect } from "react";
import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider as MuiThemeProvider, useColorScheme } from "@mui/material/styles";
import { preloadProfileRows } from "./logic/useProfileRows";
import { theme } from "@/lib/theme/theme";
import { db, ensureDefaultProfile } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";

/**
 * Asks the browser not to clear the user's cards when the device runs low on space.
 * Some browsers show a prompt for this, so wait until there is something to protect.
 */
async function keepDataFromEviction() {
  try {
    if (!navigator.storage?.persist || (await navigator.storage.persisted())) return;
    if ((await db.cards.count()) > 0) await navigator.storage.persist();
  } catch {
    // Not available here, for example in a private window
  }
}

// The cards of a large library take a while to read, so start before the interface does
if (typeof window !== "undefined") {
  const { activeProfileId } = useAppStore.getState();
  if (activeProfileId) preloadProfileRows(activeProfileId);
}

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
      }
      void keepDataFromEviction();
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
      {children}
    </MuiThemeProvider>
  );
}

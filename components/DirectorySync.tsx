"use client";

import { useEffect } from "react";
import Dexie from "dexie";
import { canUseDirectories } from "@/lib/library/client";
import { syncAllDirectories } from "@/lib/library/sync";
import { useIsSettled } from "./logic/useIsSettled";

const QUIET_MS = 10_000;
/** During a long session there may never be ten quiet seconds */
const MAX_WAIT_MS = 60_000;
const DECK_TABLES = /\/(decks|cards|reviews|media|deletions|directories)\//;

/** Keeps the deck files in the directories up to date, in both directions. */
export default function DirectorySync() {
  const isSettled = useIsSettled();
  useEffect(() => {
    // The first sync reads every folder, which would hold back the start of the app
    if (!isSettled || !canUseDirectories()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let changedSince: number | null = null;

    const sync = (skipLarge = false) => {
      clearTimeout(timer);
      changedSince = null;
      void syncAllDirectories({ skipLarge });
    };
    const onChange = (parts: object) => {
      if (!Object.keys(parts).some((part) => DECK_TABLES.test(part))) return;
      changedSince ??= Date.now();
      clearTimeout(timer);
      const wait = Math.min(QUIET_MS, changedSince + MAX_WAIT_MS - Date.now());
      timer = setTimeout(() => sync(true), Math.max(0, wait));
    };
    const onFocus = () => sync();
    const onLeave = () => {
      if (changedSince !== null) sync();
    };
    // Android does not always report a lost focus
    const onVisibility = () => {
      if (document.visibilityState === "hidden") onLeave();
    };

    sync();
    Dexie.on("storagemutated", onChange);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      Dexie.on.storagemutated.unsubscribe(onChange);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isSettled]);

  return null;
}

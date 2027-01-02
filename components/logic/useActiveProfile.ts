"use client";

import { useSyncExternalStore } from "react";
import { db } from "@/lib/db/database";
import { LiveRows } from "@/lib/db/liveRows";
import type { Deck, Profile } from "@/lib/db/types";
import { useAppStore } from "@/store/appStore";
import { useProfileRows } from "./useProfileRows";

/** One shared list: a new one on every render would re-run effects that depend on it, endlessly */
const NO_DECKS: Deck[] = [];

/** Shared and kept, so that a page knows its profile the first time it renders */
const profiles = new LiveRows<{ profiles: Profile }>(
  {
    profiles: {
      table: db.profiles,
      load: () => db.profiles.toArray(),
      keep: () => true,
      sort: (a, b) => a.createdAt - b.createdAt,
    },
  },
  Infinity
);

const nothing = () => undefined;

export function useActiveProfile(): Profile | null {
  const activeProfileId = useAppStore((s) => s.activeProfileId);
  const all = useSyncExternalStore(profiles.subscribe, profiles.get, nothing)?.profiles;
  return all?.find((p) => p.id === activeProfileId) ?? all?.[0] ?? null;
}

/** By title */
export function useProfileDecks(profileId: string | null | undefined): Deck[] {
  return useProfileRows(profileId ?? undefined)?.decks ?? NO_DECKS;
}

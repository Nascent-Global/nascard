"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/database";
import type { Deck } from "@/lib/db/types";
import { useAppStore } from "@/store/appStore";

/** One shared list: a new one on every render would re-run effects that depend on it, endlessly */
const NO_DECKS: Deck[] = [];

export function useActiveProfile() {
  const activeProfileId = useAppStore((s) => s.activeProfileId);

  const profile = useLiveQuery(async () => {
    if (activeProfileId) {
      const found = await db.profiles.get(activeProfileId);
      if (found) return found;
    }
    return db.profiles.orderBy("createdAt").first();
  }, [activeProfileId]);

  return profile ?? null;
}

export function useProfileDecks(profileId: string | null | undefined) {
  return (
    useLiveQuery(async () => {
      if (!profileId) return [];
      return db.decks.where("profileId").equals(profileId).sortBy("title");
    }, [profileId]) ?? NO_DECKS
  );
}

import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/database";
import type { Deck, DeckCounts, StudyDirectory } from "@/lib/db/types";
import { flattenDeckTree } from "@/lib/srs/deckTree";
import { useActiveProfile } from "./useActiveProfile";
import { useDeckOverview } from "./useDeckOverview";

/** One directory. Undefined while loading, null when it does not exist. */
export function useDirectory(id: string | null): StudyDirectory | null | undefined {
  return useLiveQuery(async () => (id ? ((await db.directories.get(id)) ?? null) : null), [id]);
}

export interface LinkedDeck {
  deck: Deck;
  counts: DeckCounts;
  waiting: number;
}

/** Decks by id, with today's counts including subdecks. Undefined while loading. */
export function useLinkedDecks(): Map<string, LinkedDeck> | undefined {
  const overview = useDeckOverview(useActiveProfile());
  return useMemo(() => {
    if (!overview) return undefined;
    const decks = new Map<string, LinkedDeck>();
    for (const { deck, rolledCounts: counts } of flattenDeckTree(overview.tree, new Set())) {
      if (!deck) continue;
      const waiting = counts.newCount + counts.learnCount + counts.dueCount;
      decks.set(deck.id, { deck, counts, waiting });
    }
    return decks;
  }, [overview]);
}

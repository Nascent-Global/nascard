"use client";

import { useMemo, useSyncExternalStore } from "react";
import { db, getReviewsSince } from "@/lib/db/database";
import { LiveRows, type Snapshot } from "@/lib/db/liveRows";
import { readWholeTable, rowsWhere } from "@/lib/db/read";
import type { Card, Deck, ReviewLog } from "@/lib/db/types";
import { DAY_MS } from "@/lib/srs/sm2";

const MINUTE_MS = 60_000;

type ProfileRows = { decks: Deck; cards: Card; recentReviews: ReviewLog };
type HistoryRows = { reviews: ReviewLog };

const profiles = new Map<string, LiveRows<ProfileRows>>();
const histories = new Map<string, LiveRows<HistoryRows>>();

function getOrCreate<T>(map: Map<string, T>, key: string, create: () => T): T {
  const known = map.get(key);
  if (known) return known;
  const created = create();
  map.set(key, created);
  return created;
}

const profileRows = (profileId: string) =>
  getOrCreate(profiles, profileId, () => {
    const isOwn = (row: { profileId: string }) => row.profileId === profileId;
    // Always reaches back to the start of the study day, whatever hour it starts
    const recent = () => Date.now() - 2 * DAY_MS;
    return new LiveRows<ProfileRows>(
      {
        decks: {
          table: db.decks,
          load: () => db.decks.where("profileId").equals(profileId).toArray(),
          keep: isOwn,
          sort: (a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0),
        },
        cards: { table: db.cards, load: () => readWholeTable(db.cards), keep: isOwn },
        recentReviews: {
          table: db.reviews,
          load: () => getReviewsSince(profileId, recent()),
          keep: (review) => isOwn(review) && review.reviewedAt >= recent(),
        },
      },
      MINUTE_MS
    );
  });

const history = (profileId: string, deckIds: string[] | null) =>
  getOrCreate(histories, [profileId, ...(deckIds ?? [])].join(), () => {
    const inScope = deckIds && new Set(deckIds);
    return new LiveRows<HistoryRows>(
      {
        reviews: {
          table: db.reviews,
          load: () =>
            deckIds ? rowsWhere(db.reviews, "deckId", deckIds) : readWholeTable(db.reviews),
          keep: (r) => r.profileId === profileId && (!inScope || inScope.has(r.deckId)),
        },
      },
      5 * MINUTE_MS
    );
  });

const never = () => () => {};
const nothing = () => undefined;

/**
 * Decks by title, cards, and the reviews of about the last two days. All components share one
 * copy. Undefined while loading.
 */
export function useProfileRows(profileId: string | undefined): Snapshot<ProfileRows> | undefined {
  const rows = profileId ? profileRows(profileId) : undefined;
  return useSyncExternalStore(rows?.subscribe ?? never, rows?.get ?? nothing, nothing);
}

/** Reads the rows early, while the page that shows them is still starting. */
export function preloadProfileRows(profileId: string) {
  profileRows(profileId).preload();
}

/** Every review of a profile, or of some of its decks. Undefined while loading. */
export function useReviewHistory(
  profileId: string | undefined,
  deckIds: string[] | null
): ReviewLog[] | undefined {
  const scope = deckIds?.join();
  const rows = useMemo(() => {
    if (!profileId) return undefined;
    return history(profileId, scope === undefined ? null : scope.split(","));
  }, [profileId, scope]);
  return useSyncExternalStore(rows?.subscribe ?? never, rows?.get ?? nothing, nothing)?.reviews;
}

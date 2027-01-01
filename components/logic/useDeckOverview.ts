"use client";

import type { Card, Deck, DeckCounts, Profile, ReviewLog } from "@/lib/db/types";
import { buildDeckTree, findNextStudyDeck, isDeckOrDescendantTitle } from "@/lib/srs/deckTree";
import { computeDeckCounts, getStudyDayStart } from "@/lib/srs/sm2";
import { useProfileRows } from "./useProfileRows";

function groupByDeck<T extends { deckId: string }>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.deckId);
    if (group) group.push(row);
    else groups.set(row.deckId, [row]);
  }
  return groups;
}

export function hasWork(counts: DeckCounts): boolean {
  return counts.newCount + counts.learnCount + counts.dueCount > 0;
}

type Rows = NonNullable<ReturnType<typeof useProfileRows>>;

function computeOverview(rows: Rows, profile: Profile, dayStart: number) {
  const { decks } = rows;
  const reviewsToday = rows.recentReviews.filter((r) => r.reviewedAt >= dayStart);
  const cardsByDeck = groupByDeck<Card>(rows.cards);
  const reviewsByDeck = groupByDeck<ReviewLog>(reviewsToday);
  const items = decks.map((deck) => ({
    deck,
    counts: computeDeckCounts(
      cardsByDeck.get(deck.id) ?? [],
      reviewsByDeck.get(deck.id) ?? [],
      profile,
      deck
    ),
  }));

  /** Counts the way a study session does: a deck with its subdecks shares one daily limit */
  const canStudy = (root: Deck) => {
    const scope = decks.filter((d) => isDeckOrDescendantTitle(d.title, root.title));
    return hasWork(
      computeDeckCounts(
        scope.flatMap((d) => cardsByDeck.get(d.id) ?? []),
        scope.flatMap((d) => reviewsByDeck.get(d.id) ?? []),
        profile,
        root
      )
    );
  };

  const today = { newCount: 0, learnCount: 0, dueCount: 0 };
  for (const { counts } of items) {
    today.newCount += counts.newCount;
    today.learnCount += counts.learnCount;
    today.dueCount += counts.dueCount;
  }
  const tree = buildDeckTree(items);
  return {
    items,
    tree,
    today,
    reviewedToday: reviewsToday.length,
    nextDeck: findNextStudyDeck(tree, canStudy),
  };
}

/** The sidebar and the page show the same counts, so they are only computed once */
let latest: { rows: Rows; key: string; overview: ReturnType<typeof computeOverview> } | undefined;

/** Decks with today's counts, as a tree. Undefined while loading. */
export function useDeckOverview(profile: Profile | null) {
  const rows = useProfileRows(profile?.id);
  if (!profile || !rows) return undefined;

  const now = Date.now();
  const dayStart = getStudyDayStart(now, profile.dayRolloverHour);
  // Cards also become due without any change, so the counts are at most a minute old
  const key = [
    Math.floor(now / 60_000),
    dayStart,
    profile.dailyNewLimit,
    profile.dailyReviewLimit,
    profile.burySiblings,
  ].join();
  if (latest?.rows !== rows || latest.key !== key) {
    latest = { rows, key, overview: computeOverview(rows, profile, dayStart) };
  }
  return latest.overview;
}

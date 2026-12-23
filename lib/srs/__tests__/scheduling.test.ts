import { describe, expect, it } from "vitest";
import {
  applyIntervalFuzz,
  computeDeckCounts,
  computeStatistics,
  createInitialCardFields,
  DAY_MS,
  getBuriedCardIds,
  getStudyDayStart,
  pickNextCard,
  scheduleCardWithOptions,
} from "../sm2";
import type { Card, ReviewLog } from "@/lib/db/types";

function makeCard(overrides: Partial<Card> = {}): Card {
  const now = 1_700_000_000_000;
  return {
    id: overrides.id ?? "c1",
    profileId: "p1",
    deckId: "d1",
    question: "Q",
    answer: "A",
    tags: [],
    isStarred: false,
    suspended: false,
    ...createInitialCardFields(now),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeReview(overrides: Partial<ReviewLog> = {}): ReviewLog {
  return {
    id: crypto.randomUUID(),
    profileId: "p1",
    deckId: "d1",
    cardId: "c1",
    rating: 3,
    stateBefore: "review",
    stateAfter: "review",
    intervalBefore: 5,
    intervalAfter: 10,
    easeAfter: 2.5,
    elapsedMs: 2500,
    reviewedAt: 1_700_000_000_000,
    ...overrides,
  };
}

describe("interval fuzz, leech detection, and sibling burying", () => {
  const now = 1_700_000_000_000;

  it("keeps short intervals un-fuzzed and spreads larger intervals within bounds", () => {
    expect(applyIntervalFuzz(1, () => 0)).toBe(1);
    expect(applyIntervalFuzz(2, () => 1)).toBe(2);
    expect(applyIntervalFuzz(20, () => 0)).toBeLessThan(20);
    expect(applyIntervalFuzz(20, () => 1)).toBeGreaterThan(20);
  });

  it("flags and optionally auto-suspends leeches at threshold", () => {
    const nearLeech = makeCard({ state: "review", interval: 10, lapses: 7 });
    const tagged = scheduleCardWithOptions(nearLeech, 1, {
      leechThreshold: 8,
      leechAction: "tag",
    }, now);
    expect(tagged.leechDetected).toBe(true);
    expect(tagged.leechSuspended).toBe(false);
    expect(tagged.nextCard.tags).toContain("leech");
    expect(tagged.nextCard.suspended).toBe(false);

    const suspended = scheduleCardWithOptions(nearLeech, 1, {
      leechThreshold: 8,
      leechAction: "suspend",
    }, now);
    expect(suspended.leechDetected).toBe(true);
    expect(suspended.leechSuspended).toBe(true);
    expect(suspended.nextCard.suspended).toBe(true);
  });

  it("buries unreviewed sibling cards sharing noteGroupId", () => {
    const sib1 = makeCard({ id: "s1", noteGroupId: "grp1", state: "learning", due: now + 600_000 });
    const sib2 = makeCard({ id: "s2", noteGroupId: "grp1", state: "new" });
    const other = makeCard({ id: "o1", noteGroupId: "grp2", state: "new" });
    const reviewsToday = [makeReview({ cardId: "s1", stateBefore: "new" })];

    const buried = getBuriedCardIds([sib1, sib2, other], reviewsToday);
    expect(buried.has("s2")).toBe(true);
    expect(buried.has("s1")).toBe(false);
    expect(buried.has("o1")).toBe(false);

    const profile = { dailyNewLimit: 20, dailyReviewLimit: 200, burySiblings: true };
    expect(pickNextCard([sib1, sib2, other], reviewsToday, profile, undefined, now)?.id).toBe("o1");
    expect(computeDeckCounts([sib1, sib2, other], reviewsToday, profile, undefined, now).newCount).toBe(1);
  });

  it("computes extended stats: avgAnswerMs, buttonDistribution, heatmap112d, byDeck", () => {
    const today = getStudyDayStart(now, 4);
    const reviews = [
      makeReview({ deckId: "d1", rating: 1, elapsedMs: 2000, reviewedAt: today + 1000 }),
      makeReview({ deckId: "d1", rating: 3, elapsedMs: 4000, reviewedAt: today + 2000 }),
      makeReview({ deckId: "d2", rating: 4, elapsedMs: 6000, reviewedAt: today - DAY_MS + 1000 }),
    ];
    const cards = [
      makeCard({ id: "a", deckId: "d1" }),
      makeCard({ id: "b", deckId: "d2" }),
    ];
    const decks = [
      { id: "d1", title: "Deck 1" },
      { id: "d2", title: "Deck 2" },
    ];

    const stats = computeStatistics(reviews, cards, 4, now, decks);
    expect(stats.avgAnswerMs).toBe(4000);
    expect(stats.buttonDistribution).toEqual({ 1: 1, 2: 0, 3: 1, 4: 1 });
    expect(stats.heatmap112d).toHaveLength(112);
    expect(stats.byDeck[0]).toEqual({
      deckId: "d1",
      title: "Deck 1",
      totalCards: 1,
      reviewCount: 2,
      retentionRate: 50,
    });
  });
});

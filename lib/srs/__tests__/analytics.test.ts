import { describe, expect, it } from "vitest";
import { computeAnkiAnalytics } from "../analytics";
import { createInitialCardFields, DAY_MS, getStudyDayStart } from "../sm2";
import type { Card, ReviewLog } from "@/lib/db/types";

function makeCard(id: string, overrides: Partial<Card> = {}): Card {
  const now = new Date(2026, 11, 25, 12, 0).getTime();
  return {
    id,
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
  const now = new Date(2026, 11, 25, 12, 0).getTime();
  return {
    id: crypto.randomUUID(),
    profileId: "p1",
    deckId: "d1",
    cardId: "c1",
    rating: 3,
    stateBefore: "review",
    stateAfter: "review",
    intervalBefore: 5,
    intervalAfter: 12,
    easeAfter: 2.5,
    elapsedMs: 3000,
    reviewedAt: now,
    ...overrides,
  };
}

describe("computeAnkiAnalytics", () => {
  const now = new Date(2026, 11, 25, 12, 0).getTime();
  const todayStart = getStudyDayStart(now, 4);

  it("computes stacked review history, review time, and cards added", () => {
    const cards = [
      makeCard("c1", { state: "review", interval: 5, easeFactor: 2.5, createdAt: todayStart + 1000 }),
      makeCard("c2", { state: "review", interval: 30, easeFactor: 2.6, stability: 40, difficulty: 4, createdAt: todayStart - DAY_MS + 1000 }),
      makeCard("c3", { state: "new", createdAt: todayStart - 2 * DAY_MS + 1000 }),
    ];

    const reviews = [
      makeReview({ stateBefore: "new", rating: 3, elapsedMs: 60_000, reviewedAt: todayStart + 2000 }),
      makeReview({ stateBefore: "learning", rating: 3, elapsedMs: 30_000, reviewedAt: todayStart + 3000 }),
      makeReview({ stateBefore: "review", intervalBefore: 10, rating: 3, elapsedMs: 30_000, reviewedAt: todayStart + 4000 }),
      makeReview({ stateBefore: "review", intervalBefore: 30, rating: 1, elapsedMs: 120_000, reviewedAt: todayStart + 5000 }),
    ];

    const res = computeAnkiAnalytics(reviews, cards, "14d", 4, now);
    expect(res.totalReviewsInRange).toBe(4);
    expect(res.totalTimeMs).toBe(240_000);
    expect(res.stackedHistory).toHaveLength(14);

    const todayBucket = res.stackedHistory[13];
    expect(todayBucket.new).toBe(1);
    expect(todayBucket.learning).toBe(1);
    expect(todayBucket.young).toBe(1);
    expect(todayBucket.mature).toBe(1);
    expect(todayBucket.total).toBe(4);

    // 240s = 4.0 minutes today
    expect(res.reviewTimeSeries[13].value).toBe(4);
    expect(res.cardsAddedSeries[13].value).toBe(1);
  });

  it("computes true retention separately for young and mature review cards", () => {
    const reviews = [
      // Excluded (learning/new)
      makeReview({ stateBefore: "new", rating: 1 }),
      makeReview({ stateBefore: "learning", rating: 1 }),
      // Young (1 passed, 1 failed = 50%)
      makeReview({ stateBefore: "review", intervalBefore: 5, rating: 3 }),
      makeReview({ stateBefore: "review", intervalBefore: 10, rating: 1 }),
      // Mature (2 passed = 100%)
      makeReview({ stateBefore: "review", intervalBefore: 21, rating: 3 }),
      makeReview({ stateBefore: "review", intervalBefore: 60, rating: 4 }),
    ];

    const res = computeAnkiAnalytics(reviews, [], "30d", 4, now);
    expect(res.trueRetention.young).toEqual({ passed: 1, total: 2, rate: 50 });
    expect(res.trueRetention.mature).toEqual({ passed: 2, total: 2, rate: 100 });
    expect(res.trueRetention.overall).toEqual({ passed: 3, total: 4, rate: 75 });
  });

  it("buckets hourly breakdown and interval/ease/FSRS histograms", () => {
    const at9am = new Date(2026, 11, 25, 9, 15).getTime();
    const cards = [
      makeCard("a", { state: "review", interval: 2, easeFactor: 2.2, stability: 2.5, difficulty: 7 }),
      makeCard("b", { state: "review", interval: 45, easeFactor: 2.6, stability: 45, difficulty: 3 }),
      makeCard("c", { state: "review", interval: 400, easeFactor: 3.1, suspended: true }),
    ];
    const reviews = [
      makeReview({ reviewedAt: at9am, rating: 3 }),
      makeReview({ reviewedAt: at9am + 1000, rating: 1 }),
    ];

    const res = computeAnkiAnalytics(reviews, cards, "14d", 4, now);
    expect(res.hourlyBreakdown[9]).toEqual({ hour: 9, count: 2, passed: 1, passRate: 50 });
    // Suspended card 'c' excluded from histograms
    expect(res.intervalDistribution.reduce((s, b) => s + b.count, 0)).toBe(2);
    expect(res.easeDistribution.reduce((s, b) => s + b.count, 0)).toBe(2);
    expect(res.difficultyDistribution[6].count).toBe(1); // D=7
    expect(res.difficultyDistribution[2].count).toBe(1); // D=3
    expect(res.stabilityDistribution.reduce((s, b) => s + b.count, 0)).toBe(2);
  });
});

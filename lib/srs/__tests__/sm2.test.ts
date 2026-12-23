import { describe, expect, it } from "vitest";
import {
  DAY_MS,
  MINUTE_MS,
  computeDeckCounts,
  computeStatistics,
  createInitialCardFields,
  formatIntervalMs,
  getStudyDayStart,
  pickNextCard,
  previewIntervals,
  scheduleCard,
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
    stateBefore: "new",
    stateAfter: "learning",
    intervalBefore: 0,
    intervalAfter: 0,
    easeAfter: 2.5,
    elapsedMs: 1200,
    reviewedAt: 1_700_000_000_000,
    ...overrides,
  };
}

describe("scheduleCard (SM-2)", () => {
  const now = 1_700_000_000_000;

  it("advances a new card through learning steps to graduation on Good", () => {
    const newCard = makeCard({ due: now });
    const step1 = scheduleCard(newCard, 3, now);
    expect(step1.nextCard.state).toBe("learning");
    expect(step1.nextCard.stepIndex).toBe(1);
    expect(step1.dueDeltaMs).toBe(10 * MINUTE_MS);

    const step2 = scheduleCard(step1.nextCard, 3, now + 10 * MINUTE_MS);
    expect(step2.nextCard.state).toBe("review");
    expect(step2.nextCard.interval).toBe(1);
    expect(step2.dueDeltaMs).toBe(DAY_MS);
  });

  it("graduates immediately on Easy with 4-day interval", () => {
    const res = scheduleCard(makeCard(), 4, now);
    expect(res.nextCard.state).toBe("review");
    expect(res.nextCard.interval).toBe(4);
    expect(res.dueDeltaMs).toBe(4 * DAY_MS);
  });

  it("restarts learning step on Again and uses 6m on Hard step 0", () => {
    const again = scheduleCard(makeCard(), 1, now);
    expect(again.nextCard.state).toBe("learning");
    expect(again.nextCard.stepIndex).toBe(0);
    expect(again.dueDeltaMs).toBe(1 * MINUTE_MS);

    const hard = scheduleCard(makeCard(), 2, now);
    expect(hard.nextCard.state).toBe("learning");
    expect(hard.dueDeltaMs).toBe(6 * MINUTE_MS);
  });

  it("grows review interval by ease factor and enforces min ease 1.3", () => {
    const reviewCard = makeCard({ state: "review", interval: 10, easeFactor: 2.5 });
    const good = scheduleCard(reviewCard, 3, now);
    expect(good.nextCard.interval).toBe(25);
    expect(good.nextCard.easeFactor).toBe(2.5);

    const easy = scheduleCard(reviewCard, 4, now);
    expect(easy.nextCard.easeFactor).toBe(2.65);
    expect(easy.nextCard.interval).toBeGreaterThan(25);

    const lowEaseCard = makeCard({ state: "review", interval: 10, easeFactor: 1.35 });
    const hard = scheduleCard(lowEaseCard, 2, now);
    expect(hard.nextCard.easeFactor).toBe(1.3);
    expect(hard.nextCard.interval).toBe(12);
  });

  it("moves lapsed review card to relearning and recovers to halved interval", () => {
    const reviewCard = makeCard({ state: "review", interval: 20, easeFactor: 2.5 });
    const lapse = scheduleCard(reviewCard, 1, now);
    expect(lapse.nextCard.state).toBe("relearning");
    expect(lapse.nextCard.lapses).toBe(1);
    expect(lapse.nextCard.interval).toBe(10);
    expect(lapse.nextCard.easeFactor).toBe(2.3);
    expect(lapse.dueDeltaMs).toBe(10 * MINUTE_MS);

    const recovered = scheduleCard(lapse.nextCard, 3, now + 10 * MINUTE_MS);
    expect(recovered.nextCard.state).toBe("review");
    expect(recovered.nextCard.interval).toBe(10);
  });

  it("formats preview intervals cleanly", () => {
    const fsrsPreviews = previewIntervals(makeCard(), now);
    expect(fsrsPreviews).toEqual({
      1: "1m",
      2: "6m",
      3: "10m",
      4: "14d",
    });
    const sm2Previews = previewIntervals(makeCard(), now, { scheduler: "sm2" });
    expect(sm2Previews).toEqual({
      1: "1m",
      2: "6m",
      3: "10m",
      4: "4d",
    });
    expect(formatIntervalMs(30_000)).toBe("<1m");
    expect(formatIntervalMs(45 * DAY_MS)).toBe("1.5mo");
    expect(formatIntervalMs(400 * DAY_MS)).toBe("1.1y");
  });
});

describe("counts & queue prioritization", () => {
  const now = new Date(2026, 11, 22, 12, 0, 0).getTime();

  it("respects daily new/review caps and ignores suspended cards", () => {
    const cards = [
      makeCard({ id: "n1", state: "new" }),
      makeCard({ id: "n2", state: "new" }),
      makeCard({ id: "n3", state: "new", suspended: true }),
      makeCard({ id: "l1", state: "learning", due: now - 1000 }),
      makeCard({ id: "r1", state: "review", due: now - 1000, interval: 5 }),
      makeCard({ id: "r2", state: "review", due: now - 1000, interval: 5 }),
    ];
    const reviews = [
      makeReview({ cardId: "oldNew", stateBefore: "new" }),
      makeReview({ cardId: "oldRev", stateBefore: "review" }),
    ];
    const counts = computeDeckCounts(
      cards,
      reviews,
      { dailyNewLimit: 2, dailyReviewLimit: 2 },
      undefined,
      now
    );
    expect(counts).toEqual({
      newCount: 1,
      learnCount: 1,
      dueCount: 1,
      totalCount: 6,
      suspendedCount: 1,
    });
  });

  it("prioritizes due learning -> due review -> new -> upcoming learning", () => {
    const n1 = makeCard({ id: "n1", state: "new", createdAt: 1 });
    const r1 = makeCard({ id: "r1", state: "review", due: now - 500, interval: 2 });
    const l1 = makeCard({ id: "l1", state: "learning", due: now - 100 });
    const lSoon = makeCard({ id: "lSoon", state: "learning", due: now + 5 * MINUTE_MS });
    const profile = { dailyNewLimit: 20, dailyReviewLimit: 200 };

    expect(pickNextCard([n1, r1, l1, lSoon], [], profile, undefined, now)?.id).toBe("l1");
    expect(pickNextCard([n1, r1, lSoon], [], profile, undefined, now)?.id).toBe("r1");
    expect(pickNextCard([n1, lSoon], [], profile, undefined, now)?.id).toBe("n1");
    expect(pickNextCard([lSoon], [], profile, undefined, now)?.id).toBe("lSoon");
  });
});

describe("statistics & study day rollover", () => {
  it("treats hours before rollover as the previous study day", () => {
    const earlyMorning = new Date(2026, 11, 22, 2, 30).getTime();
    const dayStart = getStudyDayStart(earlyMorning, 4);
    const d = new Date(dayStart);
    expect(d.getDate()).toBe(21);
    expect(d.getHours()).toBe(4);
  });

  it("computes streaks, retention, maturity, and 14-day buckets", () => {
    const now = new Date(2026, 11, 22, 12, 0).getTime();
    const today = getStudyDayStart(now, 4);
    const reviews: ReviewLog[] = [
      makeReview({ reviewedAt: today + 1000, rating: 3 }),
      makeReview({ reviewedAt: today - DAY_MS + 1000, rating: 4 }),
      makeReview({ reviewedAt: today - 2 * DAY_MS + 1000, rating: 1 }),
      makeReview({ reviewedAt: today - 5 * DAY_MS + 1000, rating: 3 }),
    ];
    const cards: Card[] = [
      makeCard({ id: "1", state: "new" }),
      makeCard({ id: "2", state: "learning", due: today + 2000 }),
      makeCard({ id: "3", state: "review", interval: 5, due: today + 2 * DAY_MS }),
      makeCard({ id: "4", state: "review", interval: 30, due: today - DAY_MS }),
      makeCard({ id: "5", state: "new", suspended: true }),
    ];

    const stats = computeStatistics(reviews, cards, 4, now);
    expect(stats.reviewedToday).toBe(1);
    expect(stats.currentStreak).toBe(3);
    expect(stats.longestStreak).toBe(3);
    expect(stats.retentionRate).toBe(75);
    expect(stats.maturity).toEqual({
      new: 1,
      learning: 1,
      young: 1,
      mature: 1,
      suspended: 1,
    });
    expect(stats.history14d).toHaveLength(14);
    expect(stats.forecast14d).toHaveLength(14);
    // Card 2 (today) + Card 4 (overdue) = 2 due today
    expect(stats.forecast14d[0].count).toBe(2);
    expect(stats.forecast14d[2].count).toBe(1);
  });
});

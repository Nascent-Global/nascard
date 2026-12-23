import { describe, expect, it } from "vitest";
import {
  fsrsNextInterval,
  fsrsRetrievability,
  scheduleCardFsrs,
} from "../fsrs";
import { createInitialCardFields, DAY_MS } from "../sm2";
import type { Card } from "@/lib/db/types";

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

describe("FSRS v4.5 scheduler", () => {
  const now = 1_700_000_000_000;

  it("computes power-law forgetting curve retrievability", () => {
    expect(fsrsRetrievability(0, 10)).toBeCloseTo(1, 5);
    expect(fsrsRetrievability(10, 10)).toBeCloseTo(0.9, 2);
    expect(fsrsRetrievability(20, 10)).toBeLessThan(0.9);
  });

  it("computes shorter intervals when desired retention is higher", () => {
    const lowR = fsrsNextInterval(10, 0.85);
    const medR = fsrsNextInterval(10, 0.9);
    const highR = fsrsNextInterval(10, 0.95);
    expect(highR).toBeLessThan(medR);
    expect(medR).toBeLessThan(lowR);
  });

  it("initializes stability & difficulty on new card and graduates on Easy", () => {
    const easy = scheduleCardFsrs(makeCard(), 4, now, 0.9);
    expect(easy.nextCard.state).toBe("review");
    expect(easy.nextCard.stability).toBeGreaterThan(5);
    expect(easy.nextCard.difficulty).toBeGreaterThanOrEqual(1);
    expect(easy.nextCard.difficulty).toBeLessThanOrEqual(10);
    expect(easy.nextCard.interval).toBeGreaterThanOrEqual(1);
  });

  it("increases stability on recall and decreases stability on lapse", () => {
    const rev = makeCard({
      state: "review",
      stability: 10,
      difficulty: 5,
      interval: 10,
      lastReviewedAt: now - 10 * DAY_MS,
    });
    const recalled = scheduleCardFsrs(rev, 3, now, 0.9);
    expect(recalled.nextCard.state).toBe("review");
    expect(recalled.nextCard.stability!).toBeGreaterThan(10);
    expect(recalled.isLapse).toBe(false);

    const lapsed = scheduleCardFsrs(rev, 1, now, 0.9);
    expect(lapsed.nextCard.state).toBe("relearning");
    expect(lapsed.nextCard.stability!).toBeLessThan(10);
    expect(lapsed.isLapse).toBe(true);
    expect(lapsed.nextCard.lapses).toBe(1);
  });
});

import { describe, expect, it } from "vitest";
import { countReviewsByDay } from "../chartData";

describe("countReviewsByDay", () => {
  const now = new Date(2025, 5, 15, 12).getTime();
  const at = (day: number, hour: number) => ({ reviewedAt: new Date(2025, 5, day, hour).getTime() });

  it("uses study days, so late nights belong to the day before", () => {
    const counts = countReviewsByDay([at(15, 9), at(15, 2), at(13, 10)], 3, 4, now);
    expect(counts.map((b) => b.count)).toEqual([1, 1, 1]);
  });

  it("ignores reviews outside the period", () => {
    const counts = countReviewsByDay([at(1, 9), at(16, 9)], 3, 4, now);
    expect(counts.map((b) => b.count)).toEqual([0, 0, 0]);
  });
});

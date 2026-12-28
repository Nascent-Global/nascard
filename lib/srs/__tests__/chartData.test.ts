import { describe, expect, it } from "vitest";
import { activityLevel, buildHeatmapWeeks, describeBucketSpan, formatBucketDate } from "../chartData";

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 4).getTime();

describe("chart data", () => {
  it("builds full Sunday-first weeks and keeps the real counts", () => {
    // Wednesday to the next Monday
    const buckets = [9, 10, 11, 12, 13, 14].map((d, i) => ({
      label: "",
      dayStart: at(2026, 12, d),
      count: i === 0 ? 40 : i === 5 ? 1 : 0,
    }));
    const { weeks, countOn, activeDays } = buildHeatmapWeeks(buckets);
    expect(weeks).toHaveLength(2);
    expect(weeks.every((w) => w.bins.length === 7 && w.bins[0].date.getDay() === 0)).toBe(true);
    expect(weeks[0].bins[3].count).toBe(4);
    expect(weeks[1].bins[1].count).toBe(1);
    expect(countOn(new Date(2026, 11, 9))).toBe(40);
    expect(countOn(new Date(2026, 11, 8))).toBeUndefined();
    expect(activeDays).toBe(2);
  });

  it("scales activity to the busiest day", () => {
    expect([0, 1, 25, 26, 75, 100].map((n) => activityLevel(n, 100))).toEqual([0, 1, 1, 2, 3, 4]);
  });

  it("names the bucket size", () => {
    const every = (days: number) => [0, 1].map((i) => ({ dayStart: at(2026, 6, 1 + i * days) }));
    expect(describeBucketSpan(every(1))).toBe("per day");
    expect(describeBucketSpan(every(7))).toBe("per week");
    expect(describeBucketSpan(every(3))).toBe("per 3 days");
  });

  it("adds the year when dates could repeat", () => {
    const long = [{ dayStart: at(2024, 1, 5) }, { dayStart: at(2026, 1, 5) }];
    expect(formatBucketDate(long[0].dayStart, long)).toBe("Jan 5, 2024");
    expect(formatBucketDate(long[0].dayStart, long.slice(0, 1))).toBe("Jan 5");
  });

  it("gives every bucket its own date when a clock change shifts the start", () => {
    // Autumn: 24 hours after midnight on Nov 1 is 23:00 on the same date
    const midnight = new Date(2026, 10, 1).getTime();
    const buckets = [{ dayStart: midnight }, { dayStart: new Date(2026, 10, 1, 23).getTime() }];
    const labels = buckets.map((b) => formatBucketDate(b.dayStart, buckets, midnight));
    expect(labels).toEqual(["Nov 1", "Nov 2"]);
  });

  it("keeps the date when the study day starts at 23:00", () => {
    const late = [{ dayStart: new Date(2026, 5, 9, 23).getTime() }];
    expect(formatBucketDate(late[0].dayStart, late)).toBe("Jun 9");
  });
});

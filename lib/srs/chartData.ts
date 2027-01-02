import type { ReviewLog } from "@/lib/db/types";
import { getStudyDayStart, studyDayLookup, type DayBucket } from "./sm2";

const DAY_MS = 24 * 60 * 60 * 1000;

type Dated = { dayStart: number };

/**
 * The calendar day of a bucket. Buckets are 24 hours apart, so across a clock change their start
 * drifts by an hour and can land on the wrong date. Counting whole days from the bucket nearest
 * to now, whose start is exact, gives every bucket its own date.
 */
function calendarDate(dayStart: number, buckets: Dated[], now: number): Date {
  const anchor = buckets.reduce(
    (best, b) => (Math.abs(b.dayStart - now) < Math.abs(best - now) ? b.dayStart : best),
    buckets[0]?.dayStart ?? dayStart
  );
  const day = new Date(anchor);
  return new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate() + Math.round((dayStart - anchor) / DAY_MS)
  );
}

/** "per day", "per week" or "per 3 days", from the distance between buckets */
export function describeBucketSpan(buckets: Dated[]): string {
  const days =
    buckets.length > 1 ? Math.round((buckets[1].dayStart - buckets[0].dayStart) / DAY_MS) : 1;
  if (days <= 1) return "per day";
  return days === 7 ? "per week" : `per ${days} days`;
}

/** Axis label. Charts need unique labels, so the year is added once the dates could repeat. */
export function formatBucketDate(dayStart: number, buckets: Dated[], now = Date.now()): string {
  const span = (buckets.at(-1)?.dayStart ?? dayStart) - (buckets[0]?.dayStart ?? dayStart);
  return calendarDate(dayStart, buckets, now).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: span >= 365 * DAY_MS ? "numeric" : undefined,
  });
}

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/** 0 for no reviews, then 1 to 4 in equal steps up to the busiest day */
export function activityLevel(count: number, max: number): number {
  return count <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((count / max) * 4)));
}

/** Turns daily counts into calendar weeks that start on Sunday, padded to full weeks. */
export function buildHeatmapWeeks(buckets: DayBucket[], now = Date.now()) {
  const counts = new Map(buckets.map((b) => [dayKey(calendarDate(b.dayStart, buckets, now)), b.count]));
  const countOn = (date: Date): number | undefined => counts.get(dayKey(date));
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const activeDays = buckets.filter((b) => b.count > 0).length;
  const total = buckets.reduce((sum, b) => sum + b.count, 0);

  const first = calendarDate(buckets[0]?.dayStart ?? now, buckets, now);
  const last = calendarDate(buckets.at(-1)?.dayStart ?? now, buckets, now);
  const weeks: Array<{ bin: number; bins: Array<{ bin: number; date: Date; count: number }> }> = [];
  // Calendar arithmetic instead of adding milliseconds, so clock changes cannot skip a day
  let sunday = new Date(first.getFullYear(), first.getMonth(), first.getDate() - first.getDay());
  while (sunday <= last) {
    const [y, m, d] = [sunday.getFullYear(), sunday.getMonth(), sunday.getDate()];
    weeks.push({
      bin: weeks.length,
      bins: Array.from({ length: 7 }, (_, day) => {
        const date = new Date(y, m, d + day);
        return { bin: day, date, count: activityLevel(countOn(date) ?? 0, max) };
      }),
    });
    sunday = new Date(y, m, d + 7);
  }

  return {
    weeks,
    countOn,
    activeDays,
    summary: `${total} reviews on ${activeDays} of the last ${buckets.length} days. Busiest day: ${total > 0 ? max : 0} reviews.`,
  };
}

/** Reviews on each of the last `days` study days, oldest first */
export function countReviewsByDay(
  reviews: Array<Pick<ReviewLog, "reviewedAt">>,
  days: number,
  rolloverHour: number,
  now = Date.now()
): DayBucket[] {
  const today = getStudyDayStart(now, rolloverHour);
  const buckets = Array.from({ length: days }, (_, i) => {
    const dayStart = today - (days - 1 - i) * DAY_MS;
    return { label: "", dayStart, count: 0 };
  });
  const dayStartOf = studyDayLookup(rolloverHour);
  for (const { reviewedAt } of reviews) {
    // Rounding absorbs the hour that a clock change adds or removes
    const age = Math.round((today - dayStartOf(reviewedAt)) / DAY_MS);
    const bucket = buckets[days - 1 - age];
    if (bucket) bucket.count++;
  }
  return buckets;
}

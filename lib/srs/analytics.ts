import type { Card, Rating, ReviewLog } from "@/lib/db/types";
import { DAY_MS, getStudyDayStart, MATURE_INTERVAL_DAYS, studyDayLookup } from "./sm2";

export type StatsRange = "14d" | "30d" | "90d" | "365d" | "all";

export interface StackedHistoryBucket {
  label: string;
  dayStart: number;
  new: number;
  learning: number;
  young: number;
  mature: number;
  relearning: number;
  total: number;
}

export interface TimeSeriesBucket {
  label: string;
  dayStart: number;
  value: number;
}

export interface HistogramBucket {
  label: string;
  count: number;
}

export interface HourlyBucket {
  hour: number;
  count: number;
  passed: number;
  passRate: number | null;
}

export interface TrueRetentionStats {
  passed: number;
  total: number;
  rate: number | null;
}

export interface AnkiAnalytics {
  range: StatsRange;
  daysCount: number;
  totalReviewsInRange: number;
  totalTimeMs: number;
  avgReviewsPerDay: number;
  buttonDistribution: Record<Rating, number>;
  stackedHistory: StackedHistoryBucket[];
  reviewTimeSeries: TimeSeriesBucket[];
  cardsAddedSeries: TimeSeriesBucket[];
  trueRetention: {
    young: TrueRetentionStats;
    mature: TrueRetentionStats;
    overall: TrueRetentionStats;
  };
  hourlyBreakdown: HourlyBucket[];
  intervalDistribution: HistogramBucket[];
  easeDistribution: HistogramBucket[];
  difficultyDistribution: HistogramBucket[];
  stabilityDistribution: HistogramBucket[];
}

function formatShortDay(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function calcRate(passed: number, total: number): number | null {
  return total > 0 ? Math.round((passed / total) * 100) : null;
}

function resolveRangeDays(
  range: StatsRange,
  reviews: ReviewLog[],
  cards: Card[],
  todayStart: number,
  rolloverHour: number
): number {
  if (range === "14d") return 14;
  if (range === "30d") return 30;
  if (range === "90d") return 90;
  if (range === "365d") return 365;

  // "all": start from earliest review or card creation (minimum 14 days)
  let earliest = todayStart;
  for (const r of reviews) {
    if (r.reviewedAt < earliest) earliest = r.reviewedAt;
  }
  for (const c of cards) {
    if (c.createdAt < earliest) earliest = c.createdAt;
  }
  const earliestDay = getStudyDayStart(earliest, rolloverHour);
  const diffDays = Math.round((todayStart - earliestDay) / DAY_MS) + 1;
  return Math.max(14, diffDays);
}

/**
 * Pure Anki-parity analytics engine supporting variable time ranges (14d / 30d / 90d / 365d / all).
 * Generates stacked review history, review time, cards added, true retention (young vs mature),
 * hourly performance breakdown, and interval / ease / FSRS difficulty & stability histograms.
 */
export function computeAnkiAnalytics(
  reviews: ReviewLog[],
  cards: Card[],
  range: StatsRange = "30d",
  rolloverHour = 4,
  now = Date.now()
): AnkiAnalytics {
  const todayStart = getStudyDayStart(now, rolloverHour);
  const dayStartOf = studyDayLookup(rolloverHour);
  const daysCount = resolveRangeDays(range, reviews, cards, todayStart, rolloverHour);
  const rangeStart = todayStart - (daysCount - 1) * DAY_MS;

  // Group into daily buckets when <= 60 days, or weekly/multi-day buckets for longer ranges
  const bucketSpanDays =
    daysCount <= 60 ? 1 : daysCount <= 120 ? 3 : daysCount <= 400 ? 7 : Math.ceil(daysCount / 52);

  const numBuckets = Math.ceil(daysCount / bucketSpanDays);
  const bucketIndexForDay = (dayStart: number): number => {
    const offset = Math.round((dayStart - rangeStart) / DAY_MS);
    if (offset < 0 || offset >= daysCount) return -1;
    return Math.min(numBuckets - 1, Math.floor(offset / bucketSpanDays));
  };

  const stackedHistory: StackedHistoryBucket[] = [];
  const reviewTimeSeries: TimeSeriesBucket[] = [];
  const cardsAddedSeries: TimeSeriesBucket[] = [];

  for (let i = 0; i < numBuckets; i++) {
    const start = rangeStart + i * bucketSpanDays * DAY_MS;
    const label = formatShortDay(start);
    stackedHistory.push({
      label,
      dayStart: start,
      new: 0,
      learning: 0,
      young: 0,
      mature: 0,
      relearning: 0,
      total: 0,
    });
    reviewTimeSeries.push({ label, dayStart: start, value: 0 });
    cardsAddedSeries.push({ label, dayStart: start, value: 0 });
  }

  // Cards added series
  for (const c of cards) {
    const dStart = dayStartOf(c.createdAt);
    const idx = bucketIndexForDay(dStart);
    if (idx >= 0) cardsAddedSeries[idx].value++;
  }

  // Hourly breakdown (0..23)
  const hourlyBreakdown: HourlyBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    count: 0,
    passed: 0,
    passRate: null,
  }));

  const buttonDistribution: Record<Rating, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let totalReviewsInRange = 0;
  let totalTimeMs = 0;
  let youngPassed = 0;
  let youngTotal = 0;
  let maturePassed = 0;
  let matureTotal = 0;

  for (const r of reviews) {
    if (r.reviewedAt < rangeStart) continue;
    const dStart = dayStartOf(r.reviewedAt);
    const idx = bucketIndexForDay(dStart);
    const cappedMs = r.elapsedMs > 0 ? Math.min(r.elapsedMs, 120_000) : 0;

    totalReviewsInRange++;
    totalTimeMs += cappedMs;
    buttonDistribution[r.rating] = (buttonDistribution[r.rating] ?? 0) + 1;

    // Stacked history by card state before review
    if (idx >= 0) {
      const b = stackedHistory[idx];
      if (r.stateBefore === "new") b.new++;
      else if (r.stateBefore === "learning") b.learning++;
      else if (r.stateBefore === "relearning") b.relearning++;
      else if (r.intervalBefore >= MATURE_INTERVAL_DAYS) b.mature++;
      else b.young++;
      b.total++;

      reviewTimeSeries[idx].value += cappedMs / 60_000;
    }

    // True retention (review state only, excluding learning/relearning)
    if (r.stateBefore === "review") {
      const passed = r.rating >= 2;
      if (r.intervalBefore >= MATURE_INTERVAL_DAYS) {
        matureTotal++;
        if (passed) maturePassed++;
      } else {
        youngTotal++;
        if (passed) youngPassed++;
      }
    }

    // Hourly performance
    const hour = new Date(r.reviewedAt).getHours();
    const hb = hourlyBreakdown[hour];
    hb.count++;
    if (r.rating >= 2) hb.passed++;
  }

  for (const hb of hourlyBreakdown) {
    hb.passRate = calcRate(hb.passed, hb.count);
  }
  for (const t of reviewTimeSeries) {
    t.value = Number(t.value.toFixed(1));
  }

  // Histograms across current active cards
  const intervalLabels = [
    "<1d",
    "1–3d",
    "4–7d",
    "8–14d",
    "15–30d",
    "1–3mo",
    "3–6mo",
    "6mo–1y",
    "1y+",
  ];
  const intervalDistribution: HistogramBucket[] = intervalLabels.map((label) => ({
    label,
    count: 0,
  }));

  const easeLabels = ["130–169%", "170–209%", "210–249%", "250–269%", "270–299%", "300%+"];
  const easeDistribution: HistogramBucket[] = easeLabels.map((label) => ({
    label,
    count: 0,
  }));

  const difficultyDistribution: HistogramBucket[] = Array.from({ length: 10 }, (_, i) => ({
    label: String(i + 1),
    count: 0,
  }));

  const stabilityLabels = ["<1d", "1–3d", "4–7d", "8–21d", "22–60d", "61–180d", "180d+"];
  const stabilityDistribution: HistogramBucket[] = stabilityLabels.map((label) => ({
    label,
    count: 0,
  }));

  for (const c of cards) {
    if (c.suspended) continue;

    if (c.state !== "new") {
      const ivl = c.interval;
      if (ivl < 1) intervalDistribution[0].count++;
      else if (ivl <= 3) intervalDistribution[1].count++;
      else if (ivl <= 7) intervalDistribution[2].count++;
      else if (ivl <= 14) intervalDistribution[3].count++;
      else if (ivl <= 30) intervalDistribution[4].count++;
      else if (ivl <= 90) intervalDistribution[5].count++;
      else if (ivl <= 180) intervalDistribution[6].count++;
      else if (ivl <= 365) intervalDistribution[7].count++;
      else intervalDistribution[8].count++;

      // SM-2 Ease
      const e = Math.round((c.easeFactor || 2.5) * 100);
      if (e < 170) easeDistribution[0].count++;
      else if (e < 210) easeDistribution[1].count++;
      else if (e < 250) easeDistribution[2].count++;
      else if (e < 270) easeDistribution[3].count++;
      else if (e < 300) easeDistribution[4].count++;
      else easeDistribution[5].count++;
    }

    if (c.difficulty !== undefined) {
      const dIdx = Math.min(9, Math.max(0, Math.round(c.difficulty) - 1));
      difficultyDistribution[dIdx].count++;
    }

    if (c.stability !== undefined) {
      const s = c.stability;
      if (s < 1) stabilityDistribution[0].count++;
      else if (s <= 3) stabilityDistribution[1].count++;
      else if (s <= 7) stabilityDistribution[2].count++;
      else if (s <= 21) stabilityDistribution[3].count++;
      else if (s <= 60) stabilityDistribution[4].count++;
      else if (s <= 180) stabilityDistribution[5].count++;
      else stabilityDistribution[6].count++;
    }
  }

  const overallPassed = youngPassed + maturePassed;
  const overallTotal = youngTotal + matureTotal;

  return {
    range,
    daysCount,
    totalReviewsInRange,
    totalTimeMs,
    avgReviewsPerDay: Number((totalReviewsInRange / daysCount).toFixed(1)),
    buttonDistribution,
    stackedHistory,
    reviewTimeSeries,
    cardsAddedSeries,
    trueRetention: {
      young: {
        passed: youngPassed,
        total: youngTotal,
        rate: calcRate(youngPassed, youngTotal),
      },
      mature: {
        passed: maturePassed,
        total: matureTotal,
        rate: calcRate(maturePassed, matureTotal),
      },
      overall: {
        passed: overallPassed,
        total: overallTotal,
        rate: calcRate(overallPassed, overallTotal),
      },
    },
    hourlyBreakdown,
    intervalDistribution,
    easeDistribution,
    difficultyDistribution,
    stabilityDistribution,
  };
}

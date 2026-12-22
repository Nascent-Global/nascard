import type {
  Card,
  CardState,
  Deck,
  DeckCounts,
  Profile,
  Rating,
  ReviewLog,
} from "@/lib/db/types";

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export const LEARNING_STEPS_MIN = [1, 10] as const;
export const RELEARNING_STEPS_MIN = [10] as const;
export const GRADUATING_INTERVAL_DAYS = 1;
export const EASY_INTERVAL_DAYS = 4;
export const INITIAL_EASE = 2.5;
export const MIN_EASE = 1.3;
export const HARD_MULTIPLIER = 1.2;
export const EASY_BONUS = 1.3;
export const LAPSE_INTERVAL_MULTIPLIER = 0.5;
export const MATURE_INTERVAL_DAYS = 21;

export function createInitialCardFields(now = Date.now()) {
  return {
    state: "new" as CardState,
    due: now,
    interval: 0,
    easeFactor: INITIAL_EASE,
    reps: 0,
    lapses: 0,
    stepIndex: 0,
    lastReviewedAt: undefined as number | undefined,
  };
}

/**
 * Returns epoch ms for the start of the Anki-style study day (default 4:00 AM local).
 */
export function getStudyDayStart(now = Date.now(), rolloverHour = 4): number {
  const date = new Date(now);
  if (date.getHours() < rolloverHour) {
    date.setDate(date.getDate() - 1);
  }
  date.setHours(rolloverHour, 0, 0, 0);
  return date.getTime();
}

export function formatIntervalMs(ms: number): string {
  if (ms < MINUTE_MS) return "<1m";
  const minutes = Math.round(ms / MINUTE_MS);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(ms / HOUR_MS);
  if (hours < 24) return `${hours}h`;
  return formatIntervalDays(ms / DAY_MS);
}

export function formatIntervalDays(days: number): string {
  if (days <= 0) return "0d";
  if (days < 1) return formatIntervalMs(days * DAY_MS);
  if (days < 30) return `${Math.round(days)}d`;
  if (days < 365) {
    const months = days / 30;
    return `${months < 10 ? months.toFixed(1).replace(/\.0$/, "") : Math.round(months)}mo`;
  }
  const years = days / 365;
  return `${years < 10 ? years.toFixed(1).replace(/\.0$/, "") : Math.round(years)}y`;
}

export function formatDueRelative(card: Card, now = Date.now()): string {
  if (card.suspended) return "Suspended";
  if (card.state === "new") return "New";
  const diff = card.due - now;
  if (diff <= 0) return "Due now";
  if (diff < HOUR_MS) return `in ${Math.max(1, Math.round(diff / MINUTE_MS))}m`;
  if (diff < DAY_MS) return `in ${Math.max(1, Math.round(diff / HOUR_MS))}h`;
  return `in ${formatIntervalDays(diff / DAY_MS)}`;
}

export interface ScheduleResult {
  nextCard: Card;
  stateBefore: CardState;
  stateAfter: CardState;
  intervalBefore: number;
  intervalAfter: number;
  easeAfter: number;
  dueDeltaMs: number;
}

function clampEase(ease: number): number {
  return Math.max(MIN_EASE, Number(ease.toFixed(2)));
}

/**
 * Pure Anki-inspired SM-2 scheduler.
 * Supports learning steps (1m, 10m), relearning step (10m), graduating/easy intervals,
 * ease floor of 1.3, and lapse recovery intervals.
 */
export function scheduleCard(
  card: Card,
  rating: Rating,
  now = Date.now()
): ScheduleResult {
  const stateBefore = card.state;
  const intervalBefore = card.interval;

  let state: CardState = card.state;
  let interval = card.interval;
  let easeFactor = card.easeFactor || INITIAL_EASE;
  let stepIndex = card.stepIndex;
  let lapses = card.lapses;
  const reps = card.reps + 1;
  let dueDeltaMs = MINUTE_MS;

  if (card.state === "new" || card.state === "learning") {
    const safeStep = Math.min(Math.max(stepIndex, 0), LEARNING_STEPS_MIN.length - 1);

    if (rating === 1) {
      // Again: restart learning steps
      state = "learning";
      stepIndex = 0;
      dueDeltaMs = LEARNING_STEPS_MIN[0] * MINUTE_MS;
    } else if (rating === 2) {
      // Hard: repeat current step (avg of first two steps when at step 0)
      state = "learning";
      stepIndex = safeStep;
      const hardMin =
        safeStep === 0
          ? Math.round((LEARNING_STEPS_MIN[0] + LEARNING_STEPS_MIN[1]) / 2)
          : Math.round(LEARNING_STEPS_MIN[safeStep] * 1.5);
      dueDeltaMs = hardMin * MINUTE_MS;
    } else if (rating === 3) {
      // Good: advance step or graduate
      if (safeStep + 1 < LEARNING_STEPS_MIN.length) {
        state = "learning";
        stepIndex = safeStep + 1;
        dueDeltaMs = LEARNING_STEPS_MIN[stepIndex] * MINUTE_MS;
      } else {
        state = "review";
        stepIndex = 0;
        interval = GRADUATING_INTERVAL_DAYS;
        dueDeltaMs = interval * DAY_MS;
      }
    } else {
      // Easy: graduate immediately with easy interval
      state = "review";
      stepIndex = 0;
      interval = EASY_INTERVAL_DAYS;
      dueDeltaMs = interval * DAY_MS;
    }
  } else if (card.state === "review") {
    const currentInterval = Math.max(1, card.interval);

    if (rating === 1) {
      // Lapse: move to relearning, drop ease, cut interval
      lapses += 1;
      easeFactor = clampEase(easeFactor - 0.2);
      state = "relearning";
      stepIndex = 0;
      interval = Math.max(1, Math.round(currentInterval * LAPSE_INTERVAL_MULTIPLIER));
      dueDeltaMs = RELEARNING_STEPS_MIN[0] * MINUTE_MS;
    } else if (rating === 2) {
      easeFactor = clampEase(easeFactor - 0.15);
      state = "review";
      interval = Math.max(currentInterval + 1, Math.round(currentInterval * HARD_MULTIPLIER));
      dueDeltaMs = interval * DAY_MS;
    } else if (rating === 3) {
      state = "review";
      interval = Math.max(currentInterval + 1, Math.round(currentInterval * easeFactor));
      dueDeltaMs = interval * DAY_MS;
    } else {
      easeFactor = clampEase(easeFactor + 0.15);
      state = "review";
      interval = Math.max(
        currentInterval + 2,
        Math.round(currentInterval * easeFactor * EASY_BONUS)
      );
      dueDeltaMs = interval * DAY_MS;
    }
  } else {
    // Relearning
    const resumeInterval = Math.max(1, card.interval);
    if (rating === 1) {
      state = "relearning";
      stepIndex = 0;
      dueDeltaMs = RELEARNING_STEPS_MIN[0] * MINUTE_MS;
    } else if (rating === 2) {
      state = "relearning";
      stepIndex = 0;
      dueDeltaMs = Math.round(RELEARNING_STEPS_MIN[0] * 1.5) * MINUTE_MS;
    } else if (rating === 3) {
      state = "review";
      stepIndex = 0;
      interval = resumeInterval;
      dueDeltaMs = interval * DAY_MS;
    } else {
      state = "review";
      stepIndex = 0;
      interval = Math.max(resumeInterval + 1, EASY_INTERVAL_DAYS);
      dueDeltaMs = interval * DAY_MS;
    }
  }

  const nextCard: Card = {
    ...card,
    state,
    interval,
    easeFactor,
    reps,
    lapses,
    stepIndex,
    due: now + dueDeltaMs,
    lastReviewedAt: now,
    updatedAt: now,
  };

  return {
    nextCard,
    stateBefore,
    stateAfter: state,
    intervalBefore,
    intervalAfter: interval,
    easeAfter: easeFactor,
    dueDeltaMs,
  };
}

export function previewIntervals(card: Card, now = Date.now()): Record<Rating, string> {
  return {
    1: formatIntervalMs(scheduleCard(card, 1, now).dueDeltaMs),
    2: formatIntervalMs(scheduleCard(card, 2, now).dueDeltaMs),
    3: formatIntervalMs(scheduleCard(card, 3, now).dueDeltaMs),
    4: formatIntervalMs(scheduleCard(card, 4, now).dueDeltaMs),
  };
}

/**
 * Counts unique new cards introduced today and unique review cards reviewed today.
 */
export function getTodayReviewUsage(reviewsToday: ReviewLog[]) {
  const newSeen = new Set<string>();
  const reviewSeen = new Set<string>();
  for (const r of reviewsToday) {
    if (r.stateBefore === "new") newSeen.add(r.cardId);
    if (r.stateBefore === "review") reviewSeen.add(r.cardId);
  }
  return {
    newUsed: newSeen.size,
    reviewUsed: reviewSeen.size,
  };
}

export function computeDeckCounts(
  cards: Card[],
  reviewsToday: ReviewLog[],
  profile: Pick<Profile, "dailyNewLimit" | "dailyReviewLimit">,
  deck?: Pick<Deck, "dailyNewLimit" | "dailyReviewLimit">,
  now = Date.now()
): DeckCounts {
  const newLimit = deck?.dailyNewLimit ?? profile.dailyNewLimit;
  const reviewLimit = deck?.dailyReviewLimit ?? profile.dailyReviewLimit;
  const { newUsed, reviewUsed } = getTodayReviewUsage(reviewsToday);

  let rawNew = 0;
  let learnCount = 0;
  let rawDue = 0;
  let suspendedCount = 0;

  for (const card of cards) {
    if (card.suspended) {
      suspendedCount++;
      continue;
    }
    if (card.state === "new") {
      rawNew++;
    } else if (card.state === "learning" || card.state === "relearning") {
      learnCount++;
    } else if (card.state === "review" && card.due <= now) {
      rawDue++;
    }
  }

  return {
    newCount: Math.max(0, Math.min(rawNew, newLimit - newUsed)),
    learnCount,
    dueCount: Math.max(0, Math.min(rawDue, reviewLimit - reviewUsed)),
    totalCount: cards.length,
    suspendedCount,
  };
}

/**
 * Picks the next card to study using Anki priority:
 * 1. Due learning / relearning cards (earliest due first)
 * 2. Due review cards (up to daily review limit)
 * 3. New cards (up to daily new limit)
 * 4. Soonest waiting learning/relearning card (if within learn-ahead window, default 20m)
 */
export function pickNextCard(
  cards: Card[],
  reviewsToday: ReviewLog[],
  profile: Pick<Profile, "dailyNewLimit" | "dailyReviewLimit">,
  deck?: Pick<Deck, "dailyNewLimit" | "dailyReviewLimit">,
  now = Date.now(),
  learnAheadMs = 20 * MINUTE_MS
): Card | null {
  const active = cards.filter((c) => !c.suspended);
  const newLimit = deck?.dailyNewLimit ?? profile.dailyNewLimit;
  const reviewLimit = deck?.dailyReviewLimit ?? profile.dailyReviewLimit;
  const { newUsed, reviewUsed } = getTodayReviewUsage(reviewsToday);

  const dueLearning = active
    .filter((c) => (c.state === "learning" || c.state === "relearning") && c.due <= now)
    .sort((a, b) => a.due - b.due);
  if (dueLearning.length > 0) return dueLearning[0];

  if (reviewUsed < reviewLimit) {
    const dueReviews = active
      .filter((c) => c.state === "review" && c.due <= now)
      .sort((a, b) => a.due - b.due);
    if (dueReviews.length > 0) return dueReviews[0];
  }

  if (newUsed < newLimit) {
    const newCards = active
      .filter((c) => c.state === "new")
      .sort((a, b) => a.createdAt - b.createdAt);
    if (newCards.length > 0) return newCards[0];
  }

  // Learn ahead: show upcoming learning cards so the user isn't stuck waiting a minute
  const upcomingLearning = active
    .filter(
      (c) =>
        (c.state === "learning" || c.state === "relearning") &&
        c.due > now &&
        c.due <= now + learnAheadMs
    )
    .sort((a, b) => a.due - b.due);
  if (upcomingLearning.length > 0) return upcomingLearning[0];

  return null;
}

export interface DayBucket {
  label: string;
  dayStart: number;
  count: number;
}

export interface StudyStatistics {
  reviewedToday: number;
  currentStreak: number;
  longestStreak: number;
  retentionRate: number | null;
  totalReviews30d: number;
  totalCards: number;
  maturity: {
    new: number;
    learning: number;
    young: number;
    mature: number;
    suspended: number;
  };
  history14d: DayBucket[];
  forecast14d: DayBucket[];
}

function formatShortDay(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function computeStatistics(
  reviews: ReviewLog[],
  cards: Card[],
  rolloverHour = 4,
  now = Date.now()
): StudyStatistics {
  const todayStart = getStudyDayStart(now, rolloverHour);

  // Bucket reviews by study day start
  const countsByDay = new Map<number, number>();
  let reviewedToday = 0;
  let passed30d = 0;
  let total30d = 0;
  const thirtyDaysAgo = todayStart - 29 * DAY_MS;

  for (const r of reviews) {
    const dayStart = getStudyDayStart(r.reviewedAt, rolloverHour);
    countsByDay.set(dayStart, (countsByDay.get(dayStart) ?? 0) + 1);
    if (dayStart === todayStart) reviewedToday++;
    if (r.reviewedAt >= thirtyDaysAgo) {
      total30d++;
      if (r.rating >= 2) passed30d++;
    }
  }

  // Current streak (includes today if reviewed today, or yesterday if not yet reviewed today)
  let currentStreak = 0;
  let cursor = countsByDay.has(todayStart) ? todayStart : todayStart - DAY_MS;
  while (countsByDay.has(cursor)) {
    currentStreak++;
    cursor -= DAY_MS;
  }

  // Longest streak
  const sortedDays = Array.from(countsByDay.keys()).sort((a, b) => a - b);
  let longestStreak = 0;
  let running = 0;
  let prevDay: number | null = null;
  for (const d of sortedDays) {
    if (prevDay !== null && Math.round((d - prevDay) / DAY_MS) === 1) {
      running++;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prevDay = d;
  }

  // Card maturity breakdown
  const maturity = { new: 0, learning: 0, young: 0, mature: 0, suspended: 0 };
  for (const c of cards) {
    if (c.suspended) {
      maturity.suspended++;
    } else if (c.state === "new") {
      maturity.new++;
    } else if (c.state === "learning" || c.state === "relearning") {
      maturity.learning++;
    } else if (c.interval >= MATURE_INTERVAL_DAYS) {
      maturity.mature++;
    } else {
      maturity.young++;
    }
  }

  // Last 14 days history
  const history14d: DayBucket[] = [];
  for (let i = 13; i >= 0; i--) {
    const dayStart = todayStart - i * DAY_MS;
    history14d.push({
      label: formatShortDay(dayStart),
      dayStart,
      count: countsByDay.get(dayStart) ?? 0,
    });
  }

  // Next 14 days due forecast (overdue grouped into day 0 "Today")
  const forecast14d: DayBucket[] = [];
  for (let i = 0; i < 14; i++) {
    const dayStart = todayStart + i * DAY_MS;
    forecast14d.push({
      label: i === 0 ? "Today" : formatShortDay(dayStart),
      dayStart,
      count: 0,
    });
  }

  for (const c of cards) {
    if (c.suspended || c.state === "new") continue;
    const dueDayStart = getStudyDayStart(c.due, rolloverHour);
    const offset = Math.round((dueDayStart - todayStart) / DAY_MS);
    if (offset <= 0) {
      forecast14d[0].count++;
    } else if (offset < 14) {
      forecast14d[offset].count++;
    }
  }

  return {
    reviewedToday,
    currentStreak,
    longestStreak,
    retentionRate: total30d > 0 ? Math.round((passed30d / total30d) * 100) : null,
    totalReviews30d: total30d,
    totalCards: cards.length,
    maturity,
    history14d,
    forecast14d,
  };
}

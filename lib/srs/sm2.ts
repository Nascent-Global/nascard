import type {
  Card,
  CardState,
  Deck,
  DeckCounts,
  LeechAction,
  Profile,
  Rating,
  ReviewLog,
  SchedulerAlgorithm,
} from "@/lib/db/types";
import { scheduleCardFsrs } from "./fsrs";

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
export const DEFAULT_LEECH_THRESHOLD = 8;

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

/**
 * `getStudyDayStart` for many times at once. Working with local time is slow, so it is only done
 * once for each UTC day: what remains is which side of the rollover a time is on.
 */
export function studyDayLookup(rolloverHour = 4): (time: number) => number {
  const days = new Map<number, { before: number; start: number } | null>();
  return (time) => {
    const index = Math.floor(time / DAY_MS);
    let day = days.get(index);
    if (day === undefined) {
      const before = getStudyDayStart(index * DAY_MS, rolloverHour);
      const start = getStudyDayStart((index + 1) * DAY_MS - 1, rolloverHour);
      // A clock change can put two rollovers into one UTC day
      const isSimple = start === before || getStudyDayStart(start - 1, rolloverHour) === before;
      day = isSimple ? { before, start } : null;
      days.set(index, day);
    }
    if (!day) return getStudyDayStart(time, rolloverHour);
    return time < day.start ? day.before : day.start;
  };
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

/**
 * Applies Anki-style randomized interval fuzz (±5%–15% depending on interval size)
 * to prevent cards learned on the same day from bunching up on future due dates.
 */
export function applyIntervalFuzz(days: number, rng: () => number = Math.random): number {
  if (days < 3) return days;
  let range = 1;
  if (days < 7) {
    range = 1;
  } else if (days < 30) {
    range = Math.max(2, Math.round(days * 0.12));
  } else {
    range = Math.max(4, Math.round(days * 0.05));
  }
  const delta = Math.round((rng() * 2 - 1) * range);
  return Math.max(2, days + delta);
}

export interface ScheduleResult {
  nextCard: Card;
  stateBefore: CardState;
  stateAfter: CardState;
  intervalBefore: number;
  intervalAfter: number;
  easeAfter: number;
  dueDeltaMs: number;
  isLapse: boolean;
  leechDetected: boolean;
  leechSuspended: boolean;
}

export interface ScheduleOptions {
  scheduler?: SchedulerAlgorithm;
  desiredRetention?: number;
  enableFuzz?: boolean;
  leechThreshold?: number;
  leechAction?: LeechAction;
  rng?: () => number;
}

function clampEase(ease: number): number {
  return Math.max(MIN_EASE, Number(ease.toFixed(2)));
}

/**
 * Pure Anki-inspired SM-2 scheduler.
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
  let isLapse = false;

  if (card.state === "new" || card.state === "learning") {
    const safeStep = Math.min(Math.max(stepIndex, 0), LEARNING_STEPS_MIN.length - 1);

    if (rating === 1) {
      state = "learning";
      stepIndex = 0;
      dueDeltaMs = LEARNING_STEPS_MIN[0] * MINUTE_MS;
    } else if (rating === 2) {
      state = "learning";
      stepIndex = safeStep;
      const hardMin =
        safeStep === 0
          ? Math.round((LEARNING_STEPS_MIN[0] + LEARNING_STEPS_MIN[1]) / 2)
          : Math.round(LEARNING_STEPS_MIN[safeStep] * 1.5);
      dueDeltaMs = hardMin * MINUTE_MS;
    } else if (rating === 3) {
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
      state = "review";
      stepIndex = 0;
      interval = EASY_INTERVAL_DAYS;
      dueDeltaMs = interval * DAY_MS;
    }
  } else if (card.state === "review") {
    const currentInterval = Math.max(1, card.interval);

    if (rating === 1) {
      isLapse = true;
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
    isLapse,
    leechDetected: false,
    leechSuspended: false,
  };
}

/**
 * Schedules a card using either SM-2 or FSRS v4.5, optionally applying interval fuzz
 * and leech detection/auto-suspend.
 */
export function scheduleCardWithOptions(
  card: Card,
  rating: Rating,
  options: ScheduleOptions = {},
  now = Date.now()
): ScheduleResult {
  const scheduler = options.scheduler ?? "fsrs";
  const base: ScheduleResult =
    scheduler === "fsrs"
      ? {
          ...scheduleCardFsrs(card, rating, now, options.desiredRetention ?? 0.9),
          leechDetected: false,
          leechSuspended: false,
        }
      : scheduleCard(card, rating, now);

  let nextCard = base.nextCard;
  let intervalAfter = base.intervalAfter;
  let dueDeltaMs = base.dueDeltaMs;

  // Apply interval fuzz on graduated review intervals >= 3 days
  if (options.enableFuzz && nextCard.state === "review" && nextCard.interval >= 3) {
    const fuzzed = applyIntervalFuzz(nextCard.interval, options.rng);
    intervalAfter = fuzzed;
    dueDeltaMs = fuzzed * DAY_MS;
    nextCard = {
      ...nextCard,
      interval: fuzzed,
      due: now + dueDeltaMs,
    };
  }

  // Leech detection when a review card lapses and crosses the threshold
  const threshold = options.leechThreshold ?? DEFAULT_LEECH_THRESHOLD;
  let leechDetected = false;
  let leechSuspended = false;

  if (base.isLapse && nextCard.lapses >= threshold && nextCard.lapses % threshold === 0) {
    leechDetected = true;
    const tags = nextCard.tags.some((t) => t.toLowerCase() === "leech")
      ? nextCard.tags
      : [...nextCard.tags, "leech"];
    const shouldSuspend = (options.leechAction ?? "tag") === "suspend";
    leechSuspended = shouldSuspend;
    nextCard = {
      ...nextCard,
      tags,
      suspended: shouldSuspend ? true : nextCard.suspended,
    };
  }

  return {
    ...base,
    nextCard,
    intervalAfter,
    dueDeltaMs,
    leechDetected,
    leechSuspended,
  };
}

export function previewIntervals(
  card: Card,
  now = Date.now(),
  options: Pick<ScheduleOptions, "scheduler" | "desiredRetention"> = {}
): Record<Rating, string> {
  const opts: ScheduleOptions = { ...options, enableFuzz: false };
  return {
    1: formatIntervalMs(scheduleCardWithOptions(card, 1, opts, now).dueDeltaMs),
    2: formatIntervalMs(scheduleCardWithOptions(card, 2, opts, now).dueDeltaMs),
    3: formatIntervalMs(scheduleCardWithOptions(card, 3, opts, now).dueDeltaMs),
    4: formatIntervalMs(scheduleCardWithOptions(card, 4, opts, now).dueDeltaMs),
  };
}

/**
 * Returns a Set of card IDs that are buried today because a sibling card
 * sharing the same `noteGroupId` (reverse pair or cloze sibling) was already reviewed today.
 */
export function getBuriedCardIds(cards: Card[], reviewsToday: ReviewLog[]): Set<string> {
  const buried = new Set<string>();
  if (reviewsToday.length === 0) return buried;

  const reviewedIds = new Set(reviewsToday.map((r) => r.cardId));
  const reviewedGroups = new Set<string>();
  for (const c of cards) {
    if (c.noteGroupId && reviewedIds.has(c.id)) {
      reviewedGroups.add(c.noteGroupId);
    }
  }
  if (reviewedGroups.size === 0) return buried;

  for (const c of cards) {
    if (c.noteGroupId && reviewedGroups.has(c.noteGroupId) && !reviewedIds.has(c.id)) {
      buried.add(c.id);
    }
  }
  return buried;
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
  profile: Pick<Profile, "dailyNewLimit" | "dailyReviewLimit" | "burySiblings">,
  deck?: Pick<Deck, "dailyNewLimit" | "dailyReviewLimit">,
  now = Date.now()
): DeckCounts {
  const newLimit = deck?.dailyNewLimit ?? profile.dailyNewLimit;
  const reviewLimit = deck?.dailyReviewLimit ?? profile.dailyReviewLimit;
  const { newUsed, reviewUsed } = getTodayReviewUsage(reviewsToday);
  const buriedIds =
    profile.burySiblings === false ? new Set<string>() : getBuriedCardIds(cards, reviewsToday);

  let rawNew = 0;
  let learnCount = 0;
  let rawDue = 0;
  let suspendedCount = 0;

  for (const card of cards) {
    if (card.suspended) {
      suspendedCount++;
      continue;
    }
    if (buriedIds.has(card.id)) continue;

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

export function pickNextCard(
  cards: Card[],
  reviewsToday: ReviewLog[],
  profile: Pick<Profile, "dailyNewLimit" | "dailyReviewLimit" | "burySiblings">,
  deck?: Pick<Deck, "dailyNewLimit" | "dailyReviewLimit">,
  now = Date.now(),
  learnAheadMs = 20 * MINUTE_MS
): Card | null {
  const buriedIds =
    profile.burySiblings === false ? new Set<string>() : getBuriedCardIds(cards, reviewsToday);
  const active = cards.filter((c) => !c.suspended && !buriedIds.has(c.id));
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

export interface DeckStatRow {
  deckId: string;
  title: string;
  totalCards: number;
  reviewCount: number;
  retentionRate: number | null;
}

export interface StudyStatistics {
  reviewedToday: number;
  currentStreak: number;
  longestStreak: number;
  retentionRate: number | null;
  totalReviews30d: number;
  totalCards: number;
  avgAnswerMs: number | null;
  buttonDistribution: Record<Rating, number>;
  maturity: {
    new: number;
    learning: number;
    young: number;
    mature: number;
    suspended: number;
  };
  history14d: DayBucket[];
  forecast14d: DayBucket[];
  heatmap112d: DayBucket[];
  byDeck: DeckStatRow[];
}

function formatShortDay(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function computeStatistics(
  reviews: ReviewLog[],
  cards: Card[],
  rolloverHour = 4,
  now = Date.now(),
  decks: Array<Pick<Deck, "id" | "title">> = []
): StudyStatistics {
  const todayStart = getStudyDayStart(now, rolloverHour);
  const dayStartOf = studyDayLookup(rolloverHour);

  const countsByDay = new Map<number, number>();
  let reviewedToday = 0;
  let passed30d = 0;
  let total30d = 0;
  let elapsedSum = 0;
  let elapsedCount = 0;
  const buttonDistribution: Record<Rating, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const thirtyDaysAgo = todayStart - 29 * DAY_MS;

  const deckReviews = new Map<string, { total: number; passed: number }>();

  for (const r of reviews) {
    const dayStart = dayStartOf(r.reviewedAt);
    countsByDay.set(dayStart, (countsByDay.get(dayStart) ?? 0) + 1);
    buttonDistribution[r.rating] = (buttonDistribution[r.rating] ?? 0) + 1;
    if (r.elapsedMs > 0) {
      // Cap outliers at 120s so an idle tab doesn't skew average answer time
      elapsedSum += Math.min(r.elapsedMs, 120_000);
      elapsedCount++;
    }
    if (dayStart === todayStart) reviewedToday++;
    if (r.reviewedAt >= thirtyDaysAgo) {
      total30d++;
      if (r.rating >= 2) passed30d++;
    }

    const dr = deckReviews.get(r.deckId) ?? { total: 0, passed: 0 };
    dr.total++;
    if (r.rating >= 2) dr.passed++;
    deckReviews.set(r.deckId, dr);
  }

  // Current streak
  let currentStreak = 0;
  // Half a day back is always the day before, also when a clock change makes it 23 or 25 hours
  const dayBefore = (dayStart: number) => getStudyDayStart(dayStart - DAY_MS / 2, rolloverHour);
  let cursor = countsByDay.has(todayStart) ? todayStart : dayBefore(todayStart);
  while (countsByDay.has(cursor)) {
    currentStreak++;
    cursor = dayBefore(cursor);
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

  // Maturity breakdown
  const maturity = { new: 0, learning: 0, young: 0, mature: 0, suspended: 0 };
  const deckCardCounts = new Map<string, number>();
  for (const c of cards) {
    deckCardCounts.set(c.deckId, (deckCardCounts.get(c.deckId) ?? 0) + 1);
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

  // 16-week (112 days) heatmap calendar
  const heatmap112d: DayBucket[] = [];
  for (let i = 111; i >= 0; i--) {
    const dayStart = todayStart - i * DAY_MS;
    heatmap112d.push({
      label: new Date(dayStart).toISOString().slice(0, 10),
      dayStart,
      count: countsByDay.get(dayStart) ?? 0,
    });
  }

  // Next 14 days due forecast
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
    const dueDayStart = dayStartOf(c.due);
    const offset = Math.round((dueDayStart - todayStart) / DAY_MS);
    if (offset <= 0) {
      forecast14d[0].count++;
    } else if (offset < 14) {
      forecast14d[offset].count++;
    }
  }

  // Per-deck breakdown
  const byDeck: DeckStatRow[] = decks
    .map((d) => {
      const dr = deckReviews.get(d.id);
      return {
        deckId: d.id,
        title: d.title,
        totalCards: deckCardCounts.get(d.id) ?? 0,
        reviewCount: dr?.total ?? 0,
        retentionRate:
          dr && dr.total > 0 ? Math.round((dr.passed / dr.total) * 100) : null,
      };
    })
    .sort((a, b) => b.reviewCount - a.reviewCount || a.title.localeCompare(b.title));

  return {
    reviewedToday,
    currentStreak,
    longestStreak,
    retentionRate: total30d > 0 ? Math.round((passed30d / total30d) * 100) : null,
    totalReviews30d: total30d,
    totalCards: cards.length,
    avgAnswerMs: elapsedCount > 0 ? Math.round(elapsedSum / elapsedCount) : null,
    buttonDistribution,
    maturity,
    history14d,
    forecast14d,
    heatmap112d,
    byDeck,
  };
}

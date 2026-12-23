import type { Card, CardState, Rating } from "@/lib/db/types";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/**
 * Default FSRS v4.5 parameters (from open-spaced-repetition/fsrs4anki).
 */
export const FSRS_DEFAULT_WEIGHTS = [
  0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367,
  1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755,
] as const;

const FSRS_FACTOR = 19 / 81;
const FSRS_DECAY = -0.5;
const MAX_INTERVAL_DAYS = 36500;
const LEARNING_STEPS_MIN = [1, 10] as const;
const RELEARNING_STEPS_MIN = [10] as const;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Forgetting curve: probability of recall after `elapsedDays` with stability `S`.
 */
export function fsrsRetrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + FSRS_FACTOR * (Math.max(0, elapsedDays) / stability), FSRS_DECAY);
}

/**
 * Computes next review interval (in days) for desired retention `R` (e.g. 0.90).
 */
export function fsrsNextInterval(stability: number, desiredRetention = 0.9): number {
  const r = clamp(desiredRetention, 0.7, 0.99);
  const raw = (stability / FSRS_FACTOR) * (Math.pow(r, 1 / FSRS_DECAY) - 1);
  return clamp(Math.round(raw), 1, MAX_INTERVAL_DAYS);
}

function initialStability(rating: Rating, w = FSRS_DEFAULT_WEIGHTS): number {
  return Math.max(0.1, w[rating - 1]);
}

function initialDifficulty(rating: Rating, w = FSRS_DEFAULT_WEIGHTS): number {
  return clamp(w[4] - w[5] * (rating - 3), 1, 10);
}

function nextDifficulty(d: number, rating: Rating, w = FSRS_DEFAULT_WEIGHTS): number {
  const delta = -w[6] * (rating - 3);
  const nextD = d + delta;
  // Mean reversion toward initial difficulty of Easy (rating 4)
  const reverted = w[7] * initialDifficulty(4, w) + (1 - w[7]) * nextD;
  return clamp(reverted, 1, 10);
}

function nextRecallStability(
  d: number,
  s: number,
  r: number,
  rating: Rating,
  w = FSRS_DEFAULT_WEIGHTS
): number {
  const hardPenalty = rating === 2 ? w[15] : 1;
  const easyBonus = rating === 4 ? w[16] : 1;
  const factor =
    Math.exp(w[8]) *
    (11 - d) *
    Math.pow(s, -w[9]) *
    (Math.exp((1 - r) * w[10]) - 1) *
    hardPenalty *
    easyBonus;
  return Math.max(0.1, s * (1 + factor));
}

function nextForgetStability(
  d: number,
  s: number,
  r: number,
  w = FSRS_DEFAULT_WEIGHTS
): number {
  const sAfter =
    w[11] *
    Math.pow(d, -w[12]) *
    (Math.pow(s + 1, w[13]) - 1) *
    Math.exp((1 - r) * w[14]);
  return clamp(sAfter, 0.1, s);
}

export interface FsrsScheduleOutput {
  nextCard: Card;
  stateBefore: CardState;
  stateAfter: CardState;
  intervalBefore: number;
  intervalAfter: number;
  easeAfter: number;
  dueDeltaMs: number;
  isLapse: boolean;
}

/**
 * Schedules a single card using FSRS v4.5.
 * New/learning cards use short learning steps for Again/Hard/Good (graduating on step 2 or Easy),
 * while review cards update stability & difficulty directly from the forgetting curve.
 */
export function scheduleCardFsrs(
  card: Card,
  rating: Rating,
  now = Date.now(),
  desiredRetention = 0.9
): FsrsScheduleOutput {
  const stateBefore = card.state;
  const intervalBefore = card.interval;

  let state: CardState = card.state;
  let interval = card.interval;
  let stability = card.stability ?? Math.max(0.5, card.interval || 1);
  let difficulty = card.difficulty ?? 5;
  let stepIndex = card.stepIndex;
  let lapses = card.lapses;
  const reps = card.reps + 1;
  let dueDeltaMs = MINUTE_MS;
  let isLapse = false;

  if (card.state === "new") {
    stability = initialStability(rating);
    difficulty = initialDifficulty(rating);

    if (rating === 1) {
      state = "learning";
      stepIndex = 0;
      dueDeltaMs = LEARNING_STEPS_MIN[0] * MINUTE_MS;
    } else if (rating === 2) {
      state = "learning";
      stepIndex = 0;
      dueDeltaMs = 6 * MINUTE_MS;
    } else if (rating === 3) {
      state = "learning";
      stepIndex = 1;
      dueDeltaMs = LEARNING_STEPS_MIN[1] * MINUTE_MS;
    } else {
      state = "review";
      stepIndex = 0;
      interval = fsrsNextInterval(stability, desiredRetention);
      dueDeltaMs = interval * DAY_MS;
    }
  } else if (card.state === "learning") {
    const safeStep = Math.min(Math.max(stepIndex, 0), LEARNING_STEPS_MIN.length - 1);
    difficulty = nextDifficulty(difficulty, rating);

    if (rating === 1) {
      state = "learning";
      stepIndex = 0;
      stability = Math.max(0.1, stability * 0.8);
      dueDeltaMs = LEARNING_STEPS_MIN[0] * MINUTE_MS;
    } else if (rating === 2) {
      state = "learning";
      stepIndex = safeStep;
      dueDeltaMs = Math.round(LEARNING_STEPS_MIN[safeStep] * 1.5) * MINUTE_MS;
    } else if (rating === 3) {
      if (safeStep + 1 < LEARNING_STEPS_MIN.length) {
        state = "learning";
        stepIndex = safeStep + 1;
        dueDeltaMs = LEARNING_STEPS_MIN[stepIndex] * MINUTE_MS;
      } else {
        state = "review";
        stepIndex = 0;
        interval = fsrsNextInterval(stability, desiredRetention);
        dueDeltaMs = interval * DAY_MS;
      }
    } else {
      state = "review";
      stepIndex = 0;
      stability = Math.max(stability, initialStability(4));
      interval = Math.max(2, fsrsNextInterval(stability, desiredRetention));
      dueDeltaMs = interval * DAY_MS;
    }
  } else if (card.state === "review") {
    const elapsedDays = card.lastReviewedAt
      ? Math.max(0, (now - card.lastReviewedAt) / DAY_MS)
      : Math.max(1, card.interval);
    const retrievability = fsrsRetrievability(elapsedDays, stability);
    difficulty = nextDifficulty(difficulty, rating);

    if (rating === 1) {
      isLapse = true;
      lapses += 1;
      stability = nextForgetStability(difficulty, stability, retrievability);
      state = "relearning";
      stepIndex = 0;
      interval = Math.max(1, Math.min(fsrsNextInterval(stability, desiredRetention), card.interval));
      dueDeltaMs = RELEARNING_STEPS_MIN[0] * MINUTE_MS;
    } else {
      stability = nextRecallStability(difficulty, stability, retrievability, rating);
      state = "review";
      stepIndex = 0;
      const computed = fsrsNextInterval(stability, desiredRetention);
      interval =
        rating === 4
          ? Math.max(card.interval + 2, computed)
          : Math.max(card.interval + 1, computed);
      dueDeltaMs = interval * DAY_MS;
    }
  } else {
    // Relearning
    difficulty = nextDifficulty(difficulty, rating);
    if (rating === 1) {
      state = "relearning";
      stepIndex = 0;
      stability = Math.max(0.1, stability * 0.8);
      dueDeltaMs = RELEARNING_STEPS_MIN[0] * MINUTE_MS;
    } else if (rating === 2) {
      state = "relearning";
      stepIndex = 0;
      dueDeltaMs = 15 * MINUTE_MS;
    } else if (rating === 3) {
      state = "review";
      stepIndex = 0;
      interval = Math.max(1, fsrsNextInterval(stability, desiredRetention));
      dueDeltaMs = interval * DAY_MS;
    } else {
      state = "review";
      stepIndex = 0;
      stability = Math.max(stability, card.interval || 1);
      interval = Math.max(2, fsrsNextInterval(stability, desiredRetention) + 1);
      dueDeltaMs = interval * DAY_MS;
    }
  }

  const nextCard: Card = {
    ...card,
    state,
    interval,
    stability: round2(stability),
    difficulty: round2(difficulty),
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
    easeAfter: card.easeFactor,
    dueDeltaMs,
    isLapse,
  };
}

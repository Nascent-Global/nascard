import type { Card } from "@/lib/db/types";
import { cleanTextForSpeech } from "@/lib/media/tts";

export interface QuizOption {
  text: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  card: Card;
  prompt: string;
  options: QuizOption[];
  correctIndex: number;
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates up to `limit` 4-option multiple-choice quiz questions from a card pool.
 * Uses other cards' answers as distractors (deduplicated by normalized text).
 */
export function buildQuizQuestions(
  cards: Card[],
  limit = 15,
  rng: () => number = Math.random
): QuizQuestion[] {
  const eligible = cards.filter(
    (c) =>
      !c.suspended &&
      c.cardType !== "occlusion" &&
      c.cardType !== "cloze" &&
      c.question.trim().length > 0 &&
      c.answer.trim().length > 0
  );

  if (eligible.length === 0) return [];

  const answerPool = eligible.map((c) => ({
    cardId: c.id,
    text: c.answer.trim(),
    norm: cleanTextForSpeech(c.answer).toLowerCase(),
  }));

  const selected = shuffle(eligible, rng).slice(0, Math.max(1, limit));

  return selected.map((card) => {
    const correctText = card.answer.trim();
    const correctNorm = cleanTextForSpeech(correctText).toLowerCase();
    const seen = new Set<string>([correctNorm]);
    const distractors: string[] = [];

    for (const candidate of shuffle(answerPool, rng)) {
      if (candidate.cardId === card.id) continue;
      if (!candidate.norm || seen.has(candidate.norm)) continue;
      seen.add(candidate.norm);
      distractors.push(candidate.text);
      if (distractors.length >= 3) break;
    }

    const options = shuffle(
      [
        { text: correctText, isCorrect: true },
        ...distractors.map((text) => ({ text, isCorrect: false })),
      ],
      rng
    );

    return {
      card,
      prompt: card.question,
      options,
      correctIndex: options.findIndex((o) => o.isCorrect),
    };
  });
}

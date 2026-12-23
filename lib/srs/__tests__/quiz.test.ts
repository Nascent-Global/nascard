import { describe, expect, it } from "vitest";
import { buildQuizQuestions } from "../quiz";
import { createInitialCardFields } from "../sm2";
import type { Card } from "@/lib/db/types";

function makeCard(id: string, question: string, answer: string, overrides: Partial<Card> = {}): Card {
  const now = 1_700_000_000_000;
  return {
    id,
    profileId: "p1",
    deckId: "d1",
    question,
    answer,
    tags: [],
    isStarred: false,
    suspended: false,
    ...createInitialCardFields(now),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("buildQuizQuestions", () => {
  it("builds 4-option questions with unique distractors and accurate correctIndex", () => {
    const cards = [
      makeCard("1", "Capital of Nepal?", "Kathmandu"),
      makeCard("2", "Capital of Japan?", "Tokyo"),
      makeCard("3", "Capital of France?", "Paris"),
      makeCard("4", "Capital of Egypt?", "Cairo"),
      makeCard("5", "Cloze {{c1::skip}}", "Skip", { cardType: "cloze" }),
      makeCard("6", "Suspended?", "Skip", { suspended: true }),
    ];

    const questions = buildQuizQuestions(cards, 10, () => 0.42);
    expect(questions).toHaveLength(4);

    for (const q of questions) {
      expect(q.options).toHaveLength(4);
      const texts = new Set(q.options.map((o) => o.text));
      expect(texts.size).toBe(4);
      expect(q.options[q.correctIndex].isCorrect).toBe(true);
      expect(q.options[q.correctIndex].text).toBe(q.card.answer);
    }
  });

  it("handles small decks with fewer than 4 cards gracefully", () => {
    const cards = [
      makeCard("1", "Q1", "A1"),
      makeCard("2", "Q2", "A2"),
    ];
    const questions = buildQuizQuestions(cards, 5);
    expect(questions).toHaveLength(2);
    expect(questions[0].options).toHaveLength(2);
  });
});

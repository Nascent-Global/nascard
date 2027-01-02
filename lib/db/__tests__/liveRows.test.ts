import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCard, createDeck, db, deleteCards, getStreak, resetAllData, updateCard } from "../database";
import { changedIds } from "../changes";
import { LiveRows } from "../liveRows";
import { readWholeTable, rowsWhere } from "../read";
import type { Card, Deck, ReviewLog } from "../types";
import { DAY_MS, getStudyDayStart } from "@/lib/srs/sm2";

const text = { question: "Q", answer: "A" };
let deckId: string;
let live: LiveRows<{ decks: Deck; cards: Card }>;
const loadCards = vi.fn(() => readWholeTable(db.cards));

const questions = () => live.get()?.cards.map((c) => c.question).sort();

beforeEach(async () => {
  await resetAllData();
  await db.reviews.clear();
  deckId = (await createDeck({ profileId: "p", title: "Deck" })).id;
  loadCards.mockClear();
  live = new LiveRows<{ decks: Deck; cards: Card }>(
    {
      decks: { table: db.decks, load: () => db.decks.toArray(), keep: () => true },
      cards: { table: db.cards, load: loadCards, keep: (c) => c.profileId === "p" },
    },
    0
  );
});
afterEach(() => live.stop());

describe("LiveRows", () => {
  it("reads everything once, and then only what changed", async () => {
    const card = await createCard({ profileId: "p", deckId, ...text });
    const listener = vi.fn();
    live.subscribe(listener);
    expect(live.get()).toBeUndefined();
    await vi.waitFor(() => expect(questions()).toEqual(["Q"]));

    const { decks } = live.get()!;
    await updateCard(card.id, { question: "Changed" });
    await vi.waitFor(() => expect(questions()).toEqual(["Changed"]));
    expect(live.get()!.decks).toBe(decks);

    await createCard({ profileId: "p", deckId, ...text, question: "New" });
    await createCard({ profileId: "other", deckId, ...text, question: "Not mine" });
    await vi.waitFor(() => expect(questions()).toEqual(["Changed", "New"]));
    await deleteCards([card.id]);
    await vi.waitFor(() => expect(questions()).toEqual(["New"]));
    expect(loadCards).toHaveBeenCalledTimes(1);
  });

  it("does not miss a change during the first read", async () => {
    const card = await createCard({ profileId: "p", deckId, ...text });
    loadCards.mockImplementationOnce(async () => {
      const rows = await readWholeTable(db.cards);
      await updateCard(card.id, { question: "Meanwhile" });
      return rows;
    });
    live.subscribe(() => {});
    await vi.waitFor(() => expect(questions()).toEqual(["Meanwhile"]));
  });

  it("follows changes to many rows, and clearing a table", async () => {
    const card = await createCard({ profileId: "p", deckId, ...text });
    live.subscribe(() => {});
    await vi.waitFor(() => expect(live.get()).toBeDefined());
    await db.cards.bulkAdd(Array.from({ length: 200 }, (_, i) => ({ ...card, id: `c${i}` })));
    await vi.waitFor(() => expect(live.get()!.cards).toHaveLength(201));
    await db.cards.clear();
    await vi.waitFor(() => expect(live.get()!.cards).toHaveLength(0));
  });

  it("forgets the rows after the last use, and starts again", async () => {
    await createCard({ profileId: "p", deckId, ...text });
    const leave = live.subscribe(() => {});
    await vi.waitFor(() => expect(live.get()).toBeDefined());
    leave();
    await vi.waitFor(() => expect(live.get()).toBeUndefined());
    await createCard({ profileId: "p", deckId, ...text, question: "Later" });
    live.subscribe(() => {});
    await vi.waitFor(() => expect(questions()).toEqual(["Later", "Q"]));
  });

  it("keeps rows for good, and up to date, when they were read early", async () => {
    await createCard({ profileId: "p", deckId, ...text });
    live = new LiveRows<{ decks: Deck; cards: Card }>(
      {
        decks: { table: db.decks, load: () => db.decks.toArray(), keep: () => true },
        cards: { table: db.cards, load: loadCards, keep: () => true },
      },
      Infinity
    );
    live.preload();
    await vi.waitFor(() => expect(questions()).toEqual(["Q"]));
    await new Promise((resolve) => setTimeout(resolve, 20));
    await createCard({ profileId: "p", deckId, ...text, question: "Later" });
    await vi.waitFor(() => expect(questions()).toEqual(["Later", "Q"]));
    expect(loadCards).toHaveBeenCalledTimes(1);
  });
});

describe("reading", () => {
  it("does not know which rows changed after an event without ids", () => {
    const part = `idb://${db.name}/cards/`;
    expect(changedIds({ [part]: { d: 1, from: "a", to: "a", l: { from: "0", to: "0" } } }, "cards"))
      .toEqual(["a", "0"]);
    expect(changedIds({ [part]: { d: 1, from: "a", to: "z" } }, "cards")).toBe("all");
    expect(changedIds({ [part]: { d: 0 } }, "cards")).toBeNull();
    expect(changedIds({ "": { from: -Infinity, to: [[]] } }, "cards")).toBe("all");
    expect(changedIds({ [part]: { d: 1, from: "a", to: "a" } }, "decks")).toBeNull();
  });

  it("finds the same rows as Dexie", async () => {
    const card = await createCard({ profileId: "p", deckId, ...text });
    // More than two parts, and one that is exactly full
    const id = (i: number) => String(i).padStart(5, "0");
    await db.cards.bulkAdd(
      Array.from({ length: 9999 }, (_, i) => ({ ...card, id: id(i), deckId: `d${i % 3}` }))
    );
    expect(await readWholeTable(db.cards)).toHaveLength(10_000);
    expect(await rowsWhere(db.cards, "deckId", ["d1", "d2", "d1", "none"])).toHaveLength(6666);
  });
});

describe("getStreak", () => {
  const review = (daysAgo: number) =>
    ({
      id: `r${daysAgo}`,
      profileId: "p",
      reviewedAt: getStudyDayStart(Date.now(), 4) - daysAgo * DAY_MS + DAY_MS / 2,
    }) as ReviewLog;
  const streakOf = async (days: number[]) => {
    await db.reviews.clear();
    await db.reviews.bulkAdd(days.map(review));
    return getStreak("p", 4);
  };

  it("counts days in a row, with or without today", async () => {
    expect(await streakOf([])).toBe(0);
    expect(await streakOf([0])).toBe(1);
    expect(await streakOf([1, 2, 4])).toBe(2);
    expect(await streakOf([0, 1, 2, 4])).toBe(3);
    expect(await streakOf([2, 3])).toBe(0);
    expect(await streakOf(Array.from({ length: 40 }, (_, i) => i))).toBe(40);
  });
});

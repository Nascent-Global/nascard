import { describe, expect, it } from "vitest";
import {
  buildDeckTree,
  findNextStudyDeck,
  flattenDeckTree,
  getDeckAndDescendantIds,
  getDeckLeafName,
} from "../deckTree";
import type { Deck, DeckCounts } from "@/lib/db/types";

function makeDeck(id: string, title: string): Deck {
  return {
    id,
    profileId: "p1",
    title,
    description: "",
    createdAt: 1,
    updatedAt: 1,
  };
}

function makeCounts(newCount: number, learnCount = 0, dueCount = 0, totalCount = newCount): DeckCounts {
  return { newCount, learnCount, dueCount, totalCount, suspendedCount: 0 };
}

describe("nested deck tree utilities", () => {
  it("extracts leaf name from :: path", () => {
    expect(getDeckLeafName("CS::Algorithms::Graphs")).toBe("Graphs");
    expect(getDeckLeafName("Single")).toBe("Single");
  });

  it("builds virtual parent nodes and rolls up child counts", () => {
    const roots = buildDeckTree([
      { deck: makeDeck("d1", "CS::Algorithms"), counts: makeCounts(3, 1, 2, 10) },
      { deck: makeDeck("d2", "CS::Systems"), counts: makeCounts(2, 0, 1, 5) },
      { deck: makeDeck("d3", "Spanish"), counts: makeCounts(4, 0, 0, 4) },
    ]);

    expect(roots).toHaveLength(2);
    const cs = roots.find((r) => r.path === "CS")!;
    expect(cs.deck).toBeNull();
    expect(cs.rolledCounts).toEqual({
      newCount: 5,
      learnCount: 1,
      dueCount: 3,
      totalCount: 15,
      suspendedCount: 0,
    });
    expect(cs.children).toHaveLength(2);
  });

  it("flattens tree respecting collapsed paths", () => {
    const roots = buildDeckTree([
      { deck: makeDeck("d1", "CS::Algorithms"), counts: makeCounts(1) },
      { deck: makeDeck("d2", "CS::Systems"), counts: makeCounts(1) },
    ]);
    expect(flattenDeckTree(roots, new Set())).toHaveLength(3);
    expect(flattenDeckTree(roots, new Set(["CS"]))).toHaveLength(1);
  });

  it("returns deck and all descendant deck IDs", () => {
    const decks = [
      makeDeck("root", "Lang"),
      makeDeck("jp", "Lang::Japanese"),
      makeDeck("n5", "Lang::Japanese::N5"),
      makeDeck("other", "Languages"),
    ];
    expect(getDeckAndDescendantIds(decks, "root")).toEqual(["root", "jp", "n5"]);
  });
});

describe("findNextStudyDeck", () => {
  const roots = buildDeckTree([
    { deck: makeDeck("cs", "CS"), counts: makeCounts(1) },
    { deck: makeDeck("algo", "CS::Algorithms"), counts: makeCounts(1) },
    { deck: makeDeck("graphs", "Math::Graphs"), counts: makeCounts(1) },
  ]);
  const next = (...ids: string[]) => findNextStudyDeck(roots, (d) => ids.includes(d.id))?.id;

  it("prefers a parent, which also covers its subdecks", () => {
    expect(next("cs", "algo", "graphs")).toBe("cs");
  });

  it("goes into subdecks when the parent is finished or is only a group", () => {
    expect(next("algo", "graphs")).toBe("algo");
    expect(next("graphs")).toBe("graphs");
  });

  it("returns nothing when every deck is finished", () => {
    expect(next()).toBeUndefined();
  });
});

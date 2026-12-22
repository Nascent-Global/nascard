import { describe, expect, it } from "vitest";
import {
  decodeSharedDeckFromHash,
  encodeSharedDeckToHash,
  formatSharedDeckFilename,
  parseSharedDeckJson,
} from "../shareDeck";
import type { SharedDeckPayload } from "@/lib/db/types";

describe("single-deck sharing utilities", () => {
  const sample: SharedDeckPayload = {
    version: 1,
    kind: "nascard-deck",
    exportedAt: "2026-12-22T00:00:00.000Z",
    deck: {
      title: "CS::Graphs",
      description: "Core graph traversal cards",
    },
    cards: [
      { question: "BFS uses a ___?", answer: "Queue (FIFO)", tags: ["algo", "bfs"] },
      {
        question: "DFS uses a {{c1::stack}} or recursion.",
        answer: "LIFO order",
        tags: ["algo", "cloze"],
        cardType: "cloze",
        clozeIndex: 1,
      },
    ],
  };

  it("round-trips a shared deck through compressed URL hash", () => {
    const { encoded, tooLargeForUrl } = encodeSharedDeckToHash(sample);
    expect(tooLargeForUrl).toBe(false);
    const decoded = decodeSharedDeckFromHash(`#${encoded}`);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.payload).toEqual(sample);
    }
  });

  it("rejects invalid JSON or corrupted hash strings", () => {
    expect(parseSharedDeckJson("{bad").ok).toBe(false);
    expect(decodeSharedDeckFromHash("#").ok).toBe(false);
    expect(decodeSharedDeckFromHash("#not-valid-lz").ok).toBe(false);
  });

  it("formats .nascard.json filenames cleanly", () => {
    expect(formatSharedDeckFilename("CS::Graphs & Trees")).toBe(
      "cs-graphs-trees.nascard.json"
    );
  });
});

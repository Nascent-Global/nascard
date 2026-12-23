import { describe, expect, it } from "vitest";
import {
  collectReferencedMediaIds,
  computeMediaGcReport,
  formatBytes,
} from "../mediaGc";
import { createInitialCardFields } from "@/lib/srs/sm2";
import type { Card } from "@/lib/db/types";

function makeCard(overrides: Partial<Card> = {}): Card {
  const now = 1_700_000_000_000;
  return {
    id: overrides.id ?? "c1",
    profileId: "p1",
    deckId: "d1",
    question: "Q",
    answer: "A",
    tags: [],
    isStarred: false,
    suspended: false,
    ...createInitialCardFields(now),
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("media garbage collection", () => {
  it("collects media IDs from markdown links, occlusion, and audio attachments", () => {
    const cards: Card[] = [
      makeCard({
        id: "1",
        question: "Look ![diagram](nascard-media://img-1)",
        answer: "Answer ![extra](nascard-media://img-2)",
        audioMediaId: "aud-1",
      }),
      makeCard({
        id: "2",
        cardType: "occlusion",
        occlusion: {
          mediaId: "occ-1",
          boxes: [{ id: "b1", x: 10, y: 10, w: 20, h: 20 }],
          activeBoxId: "b1",
          hideMode: "one",
        },
      }),
    ];

    const refs = collectReferencedMediaIds(cards);
    expect(Array.from(refs).sort()).toEqual(["aud-1", "img-1", "img-2", "occ-1"]);
  });

  it("reports orphaned assets and byte totals accurately", () => {
    const cards = [
      makeCard({ id: "1", question: "![a](nascard-media://keep-1)" }),
    ];
    const assets = [
      { id: "keep-1", data: new Blob(), size: 1000 },
      { id: "orphan-1", data: new Blob(), size: 2048 },
      { id: "orphan-2", data: new Blob(), size: 512 },
    ];
    const report = computeMediaGcReport(cards, assets);
    expect(report).toEqual({
      totalAssets: 3,
      totalBytes: 3560,
      orphanAssets: 2,
      orphanBytes: 2560,
      orphanIds: ["orphan-1", "orphan-2"],
    });
  });

  it("formats byte sizes cleanly", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1.5 MB");
  });
});

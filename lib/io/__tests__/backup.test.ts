import { describe, expect, it } from "vitest";
import { formatBackupFilename, parseBackupJson } from "../backup";

describe("JSON backup utilities", () => {
  it("validates a well-formed v1 backup payload", () => {
    const payload = {
      version: 1,
      app: "nascard",
      exportedAt: "2026-12-22T00:00:00.000Z",
      profiles: [
        {
          id: "p1",
          name: "Default",
          dailyNewLimit: 20,
          dailyReviewLimit: 200,
          dayRolloverHour: 4,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      decks: [
        {
          id: "d1",
          profileId: "p1",
          title: "Math",
          description: "",
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      cards: [
        {
          id: "c1",
          profileId: "p1",
          deckId: "d1",
          question: "2+2",
          answer: "4",
          tags: ["arith"],
          isStarred: false,
          suspended: false,
          state: "new",
          due: 1,
          interval: 0,
          easeFactor: 2.5,
          reps: 0,
          lapses: 0,
          stepIndex: 0,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      reviews: [],
    };
    const res = parseBackupJson(JSON.stringify(payload));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.payload.cards).toHaveLength(1);
    }
  });

  it("rejects malformed JSON and wrong version numbers", () => {
    const badJson = parseBackupJson("{oops");
    expect(badJson.ok).toBe(false);

    const wrongVersion = parseBackupJson(
      JSON.stringify({ version: 2, app: "nascard", exportedAt: "", profiles: [], decks: [], cards: [], reviews: [] })
    );
    expect(wrongVersion.ok).toBe(false);
  });

  it("formats dated backup filenames", () => {
    expect(formatBackupFilename(new Date(2026, 0, 5))).toBe("nascard-backup-2026-01-05.json");
  });
});

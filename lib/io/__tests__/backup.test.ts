import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { buildBackupZip, formatBackupFilename, parseBackupJson, parseBackupZip } from "../backup";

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
      expect(res.media).toBeNull();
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
    expect(formatBackupFilename(new Date(2026, 0, 5))).toBe("nascard-backup-2026-01-05.zip");
  });
});

describe("zip backup", () => {
  const payload = {
    version: 1 as const,
    app: "nascard" as const,
    exportedAt: "2026-12-28T00:00:00.000Z",
    profiles: [],
    decks: [],
    cards: [],
    reviews: [],
    savedPresets: [],
  };
  const bytes = new Uint8Array([0, 255, 137, 80, 78, 71]);
  const image = {
    id: "img-1",
    name: "photo.png",
    mimeType: "image/png",
    data: new Blob([bytes], { type: "image/png" }),
    createdAt: 5,
  };

  it("keeps images and audio byte for byte", async () => {
    const res = await parseBackupZip(await buildBackupZip(payload, [image]));
    if (!res.ok || !res.media) throw new Error("expected a backup with media");
    expect(res.missingMedia).toBe(0);
    expect(res.media).toHaveLength(1);
    expect(res.media[0]).toMatchObject({ id: "img-1", name: "photo.png", createdAt: 5 });
    expect(res.media[0].data.type).toBe("image/png");
    expect(new Uint8Array(await res.media[0].data.arrayBuffer())).toEqual(bytes);
  });

  it("reports files missing from the zip", async () => {
    const zip = await JSZip.loadAsync(
      await (await buildBackupZip(payload, [image])).arrayBuffer()
    );
    zip.remove("media/img-1");
    const res = await parseBackupZip(new Blob([await zip.generateAsync({ type: "arraybuffer" })]));
    expect(res).toMatchObject({ ok: true, media: [], missingMedia: 1 });
  });

  it("rejects damaged and unrelated files", async () => {
    expect((await parseBackupZip(new Blob(["nope"]))).ok).toBe(false);
    const other = await new JSZip().file("a.txt", "a").generateAsync({ type: "arraybuffer" });
    expect((await parseBackupZip(new Blob([other]))).ok).toBe(false);
  });
});

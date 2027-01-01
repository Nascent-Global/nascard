import "fake-indexeddb/auto";
import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addDirectories,
  createCard,
  createDeck,
  db,
  deleteDeck,
  deleteProfile,
  ensureDefaultProfile,
  exportDatabase,
  getReviewsSince,
  moveCards,
  NascardDB,
  recordReview,
  relocateDirectory,
  removeDirectory,
  resetAllData,
  restoreDatabase,
  undoReview,
  updateCard,
  updateDeck,
  updateDirectory,
} from "../database";
import type { Card, Deck, Profile } from "../types";
import { buildBackupZip, parseBackupJson, parseBackupZip } from "@/lib/io/backup";
import { DAY_MS } from "@/lib/srs/sm2";

let profile: Profile;
let deck: Deck;
let card: Card;

/** Later than anything the setup wrote */
const later = (days = 1) => Date.now() + days * DAY_MS;

async function review(now: number, rating: 1 | 2 | 3 | 4 = 4) {
  const current = (await db.cards.get(card.id))!;
  return recordReview({ card: current, rating, elapsedMs: 1200, now });
}

beforeEach(async () => {
  profile = await resetAllData();
  deck = await createDeck({ profileId: profile.id, title: "Biology" });
  card = await createCard({
    profileId: profile.id,
    deckId: deck.id,
    question: "Q",
    answer: "A",
  });
});

describe("profiles", () => {
  it("creates only one default profile when called twice at once", async () => {
    await db.profiles.clear();
    const [a, b] = await Promise.all([ensureDefaultProfile(), ensureDefaultProfile()]);
    expect(a.id).toBe(b.id);
    expect(await db.profiles.count()).toBe(1);
  });
});

describe("recordReview and undoReview", () => {
  it("saves the new schedule together with a review", async () => {
    const now = later();
    const { nextCard, reviewLog } = await review(now);

    expect(await db.cards.get(card.id)).toEqual(nextCard);
    expect(nextCard).toMatchObject({ state: "review", reps: 1, updatedAt: now });
    expect(await db.reviews.toArray()).toEqual([reviewLog]);
    expect(reviewLog).toMatchObject({ cardId: card.id, deckId: deck.id, reviewedAt: now });
  });

  it("saves neither when one of them fails", async () => {
    const fail = () => {
      throw new Error("disk full");
    };
    db.reviews.hook("creating", fail);
    try {
      await expect(review(later())).rejects.toThrow("disk full");
    } finally {
      db.reviews.hook("creating").unsubscribe(fail);
    }
    expect(await db.cards.get(card.id)).toEqual(card);
  });

  it("puts everything back on undo", async () => {
    const { previousCard, reviewLog } = await review(later());
    await undoReview(previousCard, reviewLog.id);
    // Counts as a new change, so the undone answer cannot come back from another device
    const { updatedAt, ...restored } = (await db.cards.get(card.id))!;
    expect(updatedAt).toBeGreaterThanOrEqual(card.updatedAt);
    expect({ ...restored, updatedAt: 0 }).toEqual({ ...card, updatedAt: 0 });
    expect(await db.reviews.count()).toBe(0);
  });
});

describe("getReviewsSince", () => {
  it("returns only this profile's reviews from that moment on", async () => {
    const start = later(5);
    await review(start - 1);
    const { reviewLog } = await review(start);
    await db.reviews.add({ ...reviewLog, id: "other", profileId: "someone-else" });

    expect((await getReviewsSince(profile.id, start)).map((r) => r.id)).toEqual([reviewLog.id]);
  });
});

describe("restoreDatabase", () => {
  it("does not undo newer progress when an old backup is merged", async () => {
    const { payload, media } = await exportDatabase();
    const { nextCard, reviewLog } = await review(later());

    expect(await restoreDatabase(payload, media, "merge")).toBe(0);
    expect(await db.cards.get(card.id)).toEqual(nextCard);
    expect(await db.reviews.toArray()).toEqual([reviewLog]);
  });

  it("takes newer progress and missing cards from the backup", async () => {
    const { nextCard, reviewLog } = await review(later());
    const { payload, media } = await exportDatabase();
    await db.reviews.clear();
    await db.cards.put(card);
    const extra = { ...card, id: "extra" };

    const restored = await restoreDatabase(
      { ...payload, cards: [...payload.cards, extra] },
      media,
      "merge"
    );
    expect(restored).toBe(2);
    expect(await db.cards.get(card.id)).toEqual(nextCard);
    expect(await db.cards.get("extra")).toEqual(extra);
    expect(await db.reviews.toArray()).toEqual([reviewLog]);
  });

  it("keeps reviews in the same deck as their card", async () => {
    const target = await createDeck({ profileId: profile.id, title: "Chemistry" });
    await review(Date.now());
    const before = await exportDatabase();
    await db.cards.update(card.id, { updatedAt: 1 });
    before.payload.cards[0].updatedAt = 2;

    // The move is newer here than in the backup
    await moveCards([card.id], target.id);
    await restoreDatabase(before.payload, before.media, "merge");
    expect((await db.cards.get(card.id))!.deckId).toBe(target.id);
    expect((await db.reviews.toArray()).map((r) => r.deckId)).toEqual([target.id]);

    // And the other way around: the backup has the newer move
    before.payload.cards[0].updatedAt = later();
    await restoreDatabase(before.payload, before.media, "merge");
    expect((await db.cards.get(card.id))!.deckId).toBe(deck.id);
    expect((await db.reviews.toArray()).map((r) => r.deckId)).toEqual([deck.id]);
  });

  it("goes back to exactly the backup when replacing", async () => {
    const { payload, media } = await exportDatabase();
    await review(later());
    await updateCard(card.id, { question: "Changed" });
    await createDeck({ profileId: profile.id, title: "Later" });

    expect(await restoreDatabase(payload, media, "replace")).toBe(1);
    expect((await exportDatabase()).payload).toEqual({
      ...payload,
      exportedAt: expect.any(String),
    });
  });

  it("changes nothing when it fails halfway", async () => {
    const { payload } = await exportDatabase();
    const broken = { ...payload, reviews: [{ id: undefined }] } as unknown as typeof payload;
    await expect(restoreDatabase(broken, null, "replace")).rejects.toThrow();
    expect(await db.cards.get(card.id)).toEqual(card);
  });

  it("brings images back through a backup file", async () => {
    await db.media.add({
      id: "img-1",
      mimeType: "image/png",
      data: new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
      createdAt: 1,
    });
    const exported = await exportDatabase();
    const parsed = await parseBackupZip(await buildBackupZip(exported.payload, exported.media));
    if (!parsed.ok) throw new Error(parsed.error);

    await resetAllData();
    await restoreDatabase(parsed.payload, parsed.media, "replace");
    const image = (await db.media.get("img-1"))!;
    expect([...new Uint8Array(await image.data.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(await db.cards.get(card.id)).toEqual(card);
  });
});

describe("directories", () => {
  const subjects = ["GenAI", "Software Testing"].map((path) => ({ name: path, rootId: "r1", path }));

  it("adds each folder once and can link a deck and a syllabus", async () => {
    const [first] = await addDirectories(profile.id, subjects);
    expect(await addDirectories(profile.id, subjects)).toEqual([]);

    await updateDirectory(first.id, { deckId: deck.id, syllabusPath: "syllabus.pdf" });
    expect(await db.directories.get(first.id)).toMatchObject({
      deckId: deck.id,
      syllabusPath: "syllabus.pdf",
    });
    await updateDirectory(first.id, { syllabusPath: undefined });
    expect(await db.directories.get(first.id)).not.toHaveProperty("syllabusPath");
  });

  it("follows the name of its deck, and goes away with its profile", async () => {
    const [first] = await addDirectories(profile.id, subjects);
    await updateDirectory(first.id, { deckId: deck.id });
    await updateDeck(deck.id, { title: "Life Science" });
    expect(await db.directories.get(first.id)).toMatchObject({ name: "Life Science" });

    await db.profiles.add({ ...profile, id: "p2", name: "Second" });
    await deleteProfile(profile.id);
    expect(await db.directories.count()).toBe(0);
  });

  it("reports a root as free only after its last directory is removed", async () => {
    const [first, second] = await addDirectories(profile.id, subjects);
    expect(await removeDirectory(first.id)).toBeNull();
    expect(await removeDirectory(second.id)).toBe("r1");
  });

  it("fixes all subjects when their parent folder is picked again", async () => {
    const [first, second] = await addDirectories(profile.id, subjects);
    await relocateDirectory(first.id, { id: "r2", subfolders: ["GenAI", "Software Testing"] });
    expect(await db.directories.get(second.id)).toMatchObject({
      rootId: "r2",
      path: "Software Testing",
    });

    await relocateDirectory(first.id, { id: "r3", subfolders: ["Lab"] });
    expect(await db.directories.get(first.id)).toMatchObject({ rootId: "r3", path: "" });
    expect(await db.directories.get(second.id)).toMatchObject({ rootId: "r2" });
  });

  it("survives a backup, and backups made before directories still restore", async () => {
    const added = await addDirectories(profile.id, subjects);
    const { payload } = await exportDatabase();
    const parsed = parseBackupJson(JSON.stringify(payload));
    if (!parsed.ok) throw new Error(parsed.error);
    await resetAllData();
    await restoreDatabase(parsed.payload, null, "replace");
    expect(await db.directories.orderBy("createdAt").toArray()).toEqual(added);

    const old = parseBackupJson(JSON.stringify({ ...payload, directories: undefined }));
    expect(old.ok).toBe(true);
  });

  it("refuses a backup with a path that leaves the folder", async () => {
    await addDirectories(profile.id, subjects);
    const { payload } = await exportDatabase();
    payload.directories![0].path = "../../etc";
    expect(parseBackupJson(JSON.stringify(payload)).ok).toBe(false);
  });
});

describe("renaming a deck", () => {
  it("moves its subdecks along, and refuses a name that is taken", async () => {
    const cells = await createDeck({ profileId: profile.id, title: "Biology::Cells" });
    await updateDeck(deck.id, { title: "Science::Biology" });
    expect((await db.decks.get(cells.id))!.title).toBe("Science::Biology::Cells");

    await createDeck({ profileId: profile.id, title: "Other::Cells" });
    await expect(updateDeck(deck.id, { title: "Other" })).rejects.toThrow("already exists");
    expect((await db.decks.get(deck.id))!.title).toBe("Science::Biology");
  });
});

const titlesOf = async (from: NascardDB) => (await from.decks.toArray()).map((d) => d.title).sort();

describe("subjects", () => {
  const titles = () => titlesOf(db);

  it("exist for every topic", async () => {
    await createDeck({ profileId: profile.id, title: "CS::Algorithms::Graphs" });
    expect(await titles()).toEqual(["Biology", "CS", "CS::Algorithms::Graphs"]);
    // Names are unique whatever their case
    await createDeck({ profileId: profile.id, title: "cs::Sorting" });
    expect(await titles()).not.toContain("cs");
  });

  it("are added when an old backup without them is restored", async () => {
    const { payload } = await exportDatabase();
    payload.decks[0].title = "Science::Biology";
    await restoreDatabase(payload, null, "replace");
    expect(await titles()).toEqual(["Science", "Science::Biology"]);
  });

  it("are deleted with their topics, cards and reviews", async () => {
    const cells = await createDeck({ profileId: profile.id, title: "Biology::Cells" });
    await createCard({ profileId: profile.id, deckId: cells.id, question: "Q", answer: "A" });
    await review(later());
    await createDeck({ profileId: profile.id, title: "Biology 2" });
    await deleteDeck(deck.id);
    expect(await titles()).toEqual(["Biology 2"]);
    expect(await db.cards.count()).toBe(0);
    expect(await db.reviews.count()).toBe(0);
  });
});

describe("migrations", () => {
  it("adds missing subjects to version 5, and changes nothing else", async () => {
    db.close();
    await Dexie.delete("nascard-db");
    const old = new Dexie("nascard-db");
    old.version(5).stores({ decks: "id, profileId, [profileId+title], createdAt" });
    const topic = { ...deck, title: "CS::Algorithms" };
    await old.table("decks").bulkAdd([topic, { ...deck, id: "b" }]);
    old.close();

    await db.open();
    expect(await titlesOf(db)).toEqual(["Biology", "CS", "CS::Algorithms"]);
    expect(await db.decks.get(deck.id)).toEqual(topic);
  });

  it("keeps cards and reviews from the first version of the database", async () => {
    const { reviewLog } = await review(later());
    const saved = (await db.cards.get(card.id))!;
    db.close();
    await Dexie.delete("nascard-db");

    const old = new Dexie("nascard-db");
    old.version(1).stores({
      profiles: "id, name, createdAt",
      decks: "id, profileId, [profileId+title], createdAt",
      cards: "id, profileId, deckId, state, due, suspended, isStarred, *tags, [deckId+state]",
      reviews:
        "id, profileId, deckId, cardId, reviewedAt, [profileId+reviewedAt], [deckId+reviewedAt]",
    });
    await old.table("cards").add(saved);
    await old.table("reviews").add(reviewLog);
    old.close();

    const upgraded = new NascardDB();
    expect(await upgraded.cards.toArray()).toEqual([saved]);
    expect(await upgraded.reviews.toArray()).toEqual([reviewLog]);
    expect(await upgraded.media.count()).toBe(0);
    expect(await upgraded.savedPresets.count()).toBe(0);
    expect(await upgraded.directories.count()).toBe(0);
    upgraded.close();
    await db.open();
  });
});

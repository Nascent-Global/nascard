import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDirectories,
  createCard,
  createDeck,
  db,
  deleteCards,
  deleteDeck,
  exportDatabase,
  moveCards,
  recordReview,
  removeDirectory,
  renameDirectory,
  resetAllData,
  resetDeckProgress,
  restoreDatabase,
  saveMediaBlob,
  undoReview,
  updateCard,
  updateDeck,
} from "@/lib/db/database";
import type { StudyDirectory } from "@/lib/db/types";
import { buildDeckFile, hashContent, openDeckFile } from "../deckFile";
import { readDeckContent } from "../deckMerge";
import { syncDirectory } from "../deckSync";
import { connectFolder } from "@/store/directoryStore";

/** One shared folder per path, as if a sync program kept it equal on all devices */
const disk = vi.hoisted(() => ({
  files: new Map<string, { bytes: Uint8Array<ArrayBuffer>; modified: number }>(),
  writes: 0,
  clock: 1,
  readOnly: false,
  beforeWrite: null as null | (() => void),
}));

vi.mock("../client", async (original) => {
  const real = await original<typeof import("../client")>();
  const stampOf = (path: string) => {
    const file = disk.files.get(path);
    return file ? { size: file.bytes.length, modified: file.modified } : null;
  };
  return {
    ...real,
    readDeckStamp: async (_root: string, path: string) => stampOf(path),
    readFile: async (_root: string, path: string) =>
      disk.files.get(path.replace(/\/?nascard\.sqlite$/, ""))!.bytes,
    writeDeckFile: async (
      _root: string,
      path: string,
      expected: unknown,
      bytes: Uint8Array<ArrayBuffer>
    ) => {
      disk.beforeWrite?.();
      disk.beforeWrite = null;
      if (disk.readOnly) throw new real.LibraryError("no_access");
      if (JSON.stringify(stampOf(path)) !== JSON.stringify(expected)) {
        throw new real.LibraryError("changed");
      }
      disk.writes++;
      disk.files.set(path, { bytes, modified: disk.clock++ });
      return stampOf(path);
    },
  };
});

/** Each device is the whole app database, swapped in when it is used */
const devices = new Map<string, Array<[string, unknown[]]>>();
let current = "a";

async function on(name: string) {
  if (name === current) return;
  devices.set(
    current,
    await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()] as [string, unknown[]]))
  );
  current = name;
  const stored = devices.get(name);
  if (!stored) {
    await resetAllData();
    return;
  }
  for (const [table, rows] of stored) {
    await db.table(table).clear();
    await db.table(table).bulkPut(rows);
  }
}

// Every change gets its own millisecond, as it would with a person using the app
let now = Date.now();
const tick = () => vi.setSystemTime((now += 1000));

async function addDirectory(path = "DS"): Promise<StudyDirectory> {
  const profile = (await db.profiles.toCollection().first())!;
  const [added] = await addDirectories(profile.id, [{ name: path, rootId: `root-${current}`, path }]);
  await syncDirectory(added.id);
  return (await db.directories.get(added.id))!;
}

async function sync(name: string) {
  tick();
  await on(name);
  for (const directory of await db.directories.toArray()) await syncDirectory(directory.id);
}

async function addCard(deckId: string, question: string) {
  tick();
  const { profileId } = (await db.decks.get(deckId))!;
  return createCard({ profileId, deckId, question, answer: "A" });
}

async function review(cardId: string) {
  tick();
  return recordReview({ card: (await db.cards.get(cardId))!, rating: 3, elapsedMs: 1000 });
}

const questions = async () => (await db.cards.toArray()).map((c) => c.question).sort();

/** Syncs until nothing changes, then checks that both devices agree and stay quiet */
async function settle() {
  for (const name of ["a", "b", "a", "b"]) await sync(name);
  const writes = disk.writes;
  await sync("a");
  const { deckId } = (await db.directories.toCollection().first())!;
  const a = (await readDeckContent(deckId!)).content;
  await sync("b");
  const b = (await readDeckContent(deckId!)).content;
  expect(b).toEqual(a);
  expect(disk.writes).toBe(writes);
  expect((await db.deckFiles.toArray()).filter((s) => s.problem)).toEqual([]);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  tick();
  devices.clear();
  current = "a";
  Object.assign(disk, { files: new Map(), writes: 0, clock: 1, readOnly: false, beforeWrite: null });
  await resetAllData();
});

/** Device a has a directory with two cards, and device b has loaded it from the file */
async function twoDevices() {
  const { deckId } = await addDirectory();
  const first = await addCard(deckId!, "first");
  const second = await addCard(deckId!, "second");
  await sync("a");
  await on("b");
  await addDirectory();
  expect(await questions()).toEqual(["first", "second"]);
  return { deckId: deckId!, first, second };
}

describe("the deck of a directory", () => {
  it("is created with the name of the folder", async () => {
    const directory = await addDirectory();
    expect(await db.decks.get(directory.deckId!)).toMatchObject({ title: "DS" });
    expect(disk.writes).toBe(1);
  });

  it("is the deck with that name, unless another directory has it", async () => {
    const profile = (await db.profiles.toCollection().first())!;
    const deck = await createDeck({ profileId: profile.id, title: "ds" });
    expect((await addDirectory()).deckId).toBe(deck.id);

    const [other] = await addDirectories(profile.id, [{ name: "DS", rootId: "x", path: "y/DS" }]);
    await syncDirectory(other.id);
    const linked = (await db.directories.get(other.id))!.deckId!;
    expect(await db.decks.get(linked)).toMatchObject({ title: "DS (2)" });
  });

  it("follows a new name of the directory, together with its subdecks", async () => {
    const directory = await addDirectory();
    const lab = await createDeck({ profileId: directory.profileId, title: "DS::Lab" });
    await renameDirectory(directory.id, "Distributed");
    expect((await db.decks.get(directory.deckId!))!.title).toBe("Distributed");
    expect((await db.decks.get(lab.id))!.title).toBe("Distributed::Lab");
  });

  it("is deleted together with its subdecks, and comes back with the folder", async () => {
    const directory = await addDirectory();
    await addCard(directory.deckId!, "kept");
    const { profileId } = directory;
    const lab = await createDeck({ profileId, title: "DS::Lab" });
    await addCard(lab.id, "in lab");
    await syncDirectory(directory.id);
    tick();
    expect(await deleteDeck(directory.deckId!)).toEqual(["root-a"]);
    expect(await questions()).toEqual([]);
    expect(await db.decks.count()).toBe(0);
    expect(await db.directories.count()).toBe(0);
    tick();
    expect((await addDirectory()).deckId).toBe(directory.deckId);
    expect(await questions()).toEqual(["in lab", "kept"]);
  });

  it("cannot be used by two profiles", async () => {
    await addDirectory();
    const profile = (await db.profiles.toCollection().first())!;
    await db.profiles.add({ ...profile, id: "p2", name: "Second" });
    const folder = { name: "DS", rootId: "root-a", path: "DS" };
    await expect(addDirectories("p2", [folder])).rejects.toThrow("another profile");

    // A copy of the folder holds the same deck
    const [copy] = await addDirectories("p2", [{ ...folder, rootId: "copy" }]);
    await syncDirectory(copy.id);
    expect(await db.deckFiles.get(copy.id)).toMatchObject({ problem: "other_profile" });
  });
});

describe("connecting a folder to a subject", () => {
  it("keeps its cards and saves them there, and disconnecting keeps them too", async () => {
    const { id: profileId } = (await db.profiles.toCollection().first())!;
    const deck = await createDeck({ profileId, title: "Spanish" });
    await addCard(deck.id, "hola");
    await connectFolder(deck.id, { id: "" });
    const directory = (await db.directories.toCollection().first())!;
    expect(directory).toMatchObject({ name: "Spanish", deckId: deck.id });
    expect(disk.files.has("")).toBe(true);
    await expect(connectFolder(deck.id, { id: "" })).rejects.toThrow("already connected");

    await removeDirectory(directory.id);
    expect(await questions()).toEqual(["hola"]);
  });

  it("changes nothing when the folder belongs to another subject", async () => {
    const other = await addDirectory();
    await addCard(other.deckId!, "ds");
    await syncDirectory(other.id);
    const saved = disk.files.get("DS")!;
    disk.files.set("", saved);
    const deck = await createDeck({ profileId: other.profileId, title: "Spanish" });
    await expect(connectFolder(deck.id, { id: "copy" })).rejects.toThrow("another subject");
    expect(await db.directories.count()).toBe(1);
    expect(disk.files.get("")).toBe(saved);
    expect(await questions()).toEqual(["ds"]);
  });

  it("finds the top level of a topic that comes from another device", async () => {
    const directory = await addDirectory();
    await updateDeck(directory.deckId!, { title: "Semester 8::DS" });
    await sync("a");
    await on("b");
    await addDirectory();
    const titles = (await db.decks.toArray()).map((d) => d.title).sort();
    expect(titles).toEqual(["Semester 8", "Semester 8::DS"]);
    await settle();
  });
});

describe("the deck file", () => {
  it("brings back subdecks, progress and images on another device", async () => {
    const { deckId, profileId } = await addDirectory();
    const lab = await createDeck({ profileId, title: "DS::Lab" });
    const image = await saveMediaBlob(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }));
    const card = await addCard(lab.id, `![x](nascard-media://${image.id})`);
    await review(card.id);
    await sync("a");
    const saved = (await readDeckContent(deckId!)).content;

    await on("b");
    const directory = await addDirectory();
    expect(directory.deckId).toBe(deckId);
    expect((await readDeckContent(deckId!)).content).toEqual(saved);
    const blob = (await db.media.get(image.id))!.data;
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([1, 2, 3]);
    const [reviewRow] = await db.reviews.toArray();
    expect(reviewRow).toMatchObject({ deckId: lab.id, profileId: directory.profileId });
    await settle();
  });

  it("is not written again when nothing changed", async () => {
    await addDirectory();
    await sync("a");
    await sync("a");
    expect(disk.writes).toBe(1);
  });

  it("is merged again when it changes just before writing", async () => {
    const { deckId } = await twoDevices();
    await addCard(deckId, "from b");
    await sync("b");
    const newer = disk.files.get("DS")!;
    await on("a");
    disk.files.set("DS", { ...(await fileWithout(deckId, "from b")) });
    await sync("a");
    await addCard(deckId, "from a");
    disk.beforeWrite = () => disk.files.set("DS", newer);
    await sync("a");
    expect(await questions()).toEqual(["first", "from a", "from b", "second"]);
    await settle();
  });

  async function fileWithout(deckId: string, question: string) {
    const { content } = await readDeckContent(deckId);
    const cards = content.cards.filter((c) => c.question !== question);
    return { bytes: await buildDeckFile({ ...content, cards }, []), modified: disk.clock++ };
  }

  it("is left alone when it is damaged, until it is replaced", async () => {
    const directory = await addDirectory();
    const damaged = new Uint8Array([1, 2, 3, 4]);
    disk.files.set("DS", { bytes: damaged, modified: 99 });
    await addCard(directory.deckId!, "new");
    await sync("a");
    expect(disk.files.get("DS")!.bytes).toBe(damaged);
    expect(await db.deckFiles.get(directory.id)).toMatchObject({ problem: "unreadable" });

    await syncDirectory(directory.id, { replaceFile: true });
    expect((await db.deckFiles.get(directory.id))!.problem).toBeUndefined();
    const file = await openDeckFile(disk.files.get("DS")!.bytes);
    expect(file.content.cards).toHaveLength(1);
    file.close();
  });

  it("is left alone when it comes from a newer version", async () => {
    const init = (await import("sql.js")).default;
    const newer = new (await init()).Database();
    newer.run("CREATE TABLE meta (key TEXT, value TEXT); INSERT INTO meta VALUES ('format', '2')");
    disk.files.set("DS", { bytes: new Uint8Array(newer.export()), modified: 1 });
    const directory = await addDirectory();
    expect(await db.deckFiles.get(directory.id)).toMatchObject({ problem: "newer_version" });
    // The subject can still be studied
    expect(directory.deckId).toBeDefined();
    expect(disk.writes).toBe(0);
  });

  it("reports a folder that cannot be written, and recovers", async () => {
    disk.readOnly = true;
    const directory = await addDirectory();
    expect(await db.deckFiles.get(directory.id)).toMatchObject({ problem: "read_only" });
    disk.readOnly = false;
    await sync("a");
    expect((await db.deckFiles.get(directory.id))!.problem).toBeUndefined();
    expect(disk.writes).toBe(1);
  });

  it("of another subject is not mixed in", async () => {
    const other = await addDirectory("GenAI");
    await addCard(other.deckId!, "genai");
    await sync("a");
    await on("b");
    const directory = await addDirectory();
    disk.files.set("DS", disk.files.get("GenAI")!);
    await sync("b");
    expect(await db.deckFiles.get(directory.id)).toMatchObject({ problem: "other_deck" });
    expect(await questions()).toEqual([]);
  });
});

describe("two devices", () => {
  it("both keep reviews of different cards", async () => {
    const { first, second } = await twoDevices();
    await review(second.id);
    await on("a");
    await review(first.id);
    await settle();
    expect(await db.reviews.count()).toBe(2);
    expect((await db.cards.toArray()).every((c) => c.reps === 1)).toBe(true);
  });

  it("keep the later change of the same card", async () => {
    const { first } = await twoDevices();
    tick();
    await updateCard(first.id, { question: "earlier" });
    await on("a");
    tick();
    await updateCard(first.id, { question: "later" });
    await settle();
    expect(await questions()).toEqual(["later", "second"]);
  });

  it("agree when a card was changed twice in the same moment", async () => {
    const { first } = await twoDevices();
    tick();
    await updateCard(first.id, { question: "x" });
    await on("a");
    await updateCard(first.id, { question: "y" });
    await settle();
  });

  it("delete a card on both, unless it was changed after that", async () => {
    const { first, second } = await twoDevices();
    tick();
    await deleteCards([first.id, second.id]);
    await on("a");
    await review(second.id);
    await settle();
    expect(await questions()).toEqual(["second"]);
  });

  it("move a card out of the directory on both", async () => {
    const { first } = await twoDevices();
    const profile = (await db.profiles.toCollection().first())!;
    const elsewhere = await createDeck({ profileId: profile.id, title: "Elsewhere" });
    tick();
    await moveCards([first.id], elsewhere.id);
    await settle();
    // Now on b, which still has it in the other deck
    expect(await questions()).toEqual(["first", "second"]);
    await on("a");
    expect(await questions()).toEqual(["second"]);

    await on("b");
    tick();
    await moveCards([first.id], (await db.directories.toCollection().first())!.deckId!);
    await settle();
    await on("a");
    expect(await questions()).toEqual(["first", "second"]);
  });

  it("take a subdeck out of the directory and back in", async () => {
    const { deckId } = await twoDevices();
    const { profileId } = (await db.decks.get(deckId))!;
    const lab = await createDeck({ profileId, title: "DS::Lab" });
    await addCard(lab.id, "lab");
    await settle();
    tick();
    await updateDeck(lab.id, { title: "Lab" });
    await settle();
    await on("a");
    expect(await questions()).toEqual(["first", "second"]);
    await on("b");
    tick();
    await updateDeck(lab.id, { title: "DS::Lab" });
    await settle();
    await on("a");
    expect(await questions()).toEqual(["first", "lab", "second"]);
  });

  it("keep a subdeck that is made on one while the other renames the directory", async () => {
    const { deckId } = await twoDevices();
    const { profileId } = (await db.decks.get(deckId))!;
    tick();
    const lab = await createDeck({ profileId, title: "DS::Lab" });
    await addCard(lab.id, "lab");
    await on("a");
    tick();
    await updateDeck(deckId, { title: "Distributed" });
    await settle();
    expect((await db.decks.toArray()).map((d) => d.title).sort()).toEqual([
      "Distributed",
      "Distributed::Lab",
    ]);
  });

  it("join subdecks with the same name", async () => {
    const { deckId } = await twoDevices();
    const addLab = async (question: string) => {
      tick();
      const { profileId } = (await db.decks.get(deckId))!;
      const lab = await createDeck({ profileId, title: "DS::Lab" });
      await addCard(lab.id, question);
    };
    await addLab("lab b");
    await on("a");
    await addLab("lab a");
    await settle();
    expect(await db.decks.count()).toBe(2);
    expect(await questions()).toEqual(["first", "lab a", "lab b", "second"]);
  });

  it("join when both made a first file for the same folder", async () => {
    const a = await addDirectory();
    await addCard(a.deckId!, "a");
    await sync("a");
    const fileOfA = disk.files.get("DS")!;
    disk.files.delete("DS");
    await on("b");
    const b = await addDirectory();
    await addCard(b.deckId!, "b");
    await sync("b");
    disk.files.set("DS", { ...fileOfA, modified: 500 });
    await settle();
    expect(await questions()).toEqual(["a", "b"]);
    expect(await db.decks.count()).toBe(1);
  });

  it("keep a card that was added while its subdeck was deleted", async () => {
    const { deckId } = await twoDevices();
    const { profileId } = (await db.decks.get(deckId))!;
    const lab = await createDeck({ profileId, title: "DS::Lab" });
    await addCard(lab.id, "old");
    await settle();
    tick();
    await deleteDeck(lab.id);
    await on("a");
    await addCard(lab.id, "new");
    await settle();
    expect(await questions()).toEqual(["first", "new", "second"]);
    expect(await db.decks.count()).toBe(1);
  });

  it("do not bring back undone reviews or a reset", async () => {
    const { deckId, first, second } = await twoDevices();
    const { previousCard, reviewLog } = await review(first.id);
    await review(second.id);
    await settle();
    tick();
    await undoReview(previousCard, reviewLog.id);
    await settle();
    await on("a");
    expect(await db.reviews.count()).toBe(1);
    expect((await db.cards.get(first.id))!.reps).toBe(0);
    tick();
    await resetDeckProgress(deckId);
    await settle();
    expect(await db.reviews.count()).toBe(0);
    expect((await db.cards.get(second.id))!.state).toBe("new");
  });

  it("follow a backup that is restored, with cards that were deleted since", async () => {
    const { deckId, first, second } = await twoDevices();
    await review(first.id);
    await settle();
    const { payload, media } = await exportDatabase();
    tick();
    await deleteCards([first.id]);
    await review(second.id);
    await addCard(deckId, "too new");
    await settle();

    tick();
    await restoreDatabase(payload, media, "replace");
    await settle();
    await on("a");
    expect(await questions()).toEqual(["first", "second"]);
    expect((await db.cards.get(second.id))!.reps).toBe(0);
    expect(await db.reviews.count()).toBe(1);
  });

  it("get deleted cards back when a backup is merged", async () => {
    const { first } = await twoDevices();
    const { payload, media } = await exportDatabase();
    tick();
    await deleteCards([first.id]);
    await settle();
    tick();
    await restoreDatabase(payload, media, "merge");
    await settle();
    await on("a");
    expect(await questions()).toEqual(["first", "second"]);
  });
});

/** Raise with SEEDS=500 after changing the merge */
const SEEDS = Number(process.env.SEEDS ?? 20);

describe("skipping directories without changes", () => {
  const readsContent = () => vi.spyOn(db.media, "bulkGet");

  it("only reads the deck that changed", async () => {
    const [one, two] = [await addDirectory("One"), await addDirectory("Two")];
    const card = await addCard(one.deckId!, "card");
    for (let i = 0; i < 2; i++) await sync("a");

    const reads = readsContent();
    await sync("a");
    expect(reads).not.toHaveBeenCalled();
    await review(card.id);
    await syncDirectory(two.id);
    expect(reads).not.toHaveBeenCalled();
    const { writes } = disk;
    await syncDirectory(one.id);
    expect(reads).toHaveBeenCalled();
    expect(disk.writes).toBe(writes + 1);
    reads.mockRestore();
  });

  it("never misses a change", async () => {
    const [one, two] = [await addDirectory("One"), await addDirectory("Two")];
    const { profileId } = one;
    const sub = await createDeck({ profileId, title: "One::Sub" });
    const other = await createDeck({ profileId, title: "Elsewhere" });
    const a = await addCard(one.deckId!, "a");
    const b = await addCard(sub.id, "b");
    let undo: Awaited<ReturnType<typeof review>>;

    const steps: Array<[string, () => Promise<unknown>]> = [
      ["edit", () => updateCard(a.id, { question: "a2" })],
      ["edit in a subdeck", () => updateCard(b.id, { question: "b2" })],
      ["review", async () => (undo = await review(b.id))],
      ["undo", () => undoReview(undo.previousCard, undo.reviewLog.id)],
      ["move to the other directory", () => moveCards([a.id], two.deckId!)],
      ["move out of both", () => moveCards([a.id], other.id)],
      ["move back in", () => moveCards([a.id], sub.id)],
      ["add many", async () => {
        const ids = Array.from({ length: 80 }, (_, i) => `many${i}`);
        await db.cards.bulkAdd(ids.map((id) => ({ ...a, id, deckId: two.deckId! })));
      }],
      ["delete", () => deleteCards([b.id])],
      ["rename a subdeck", () => updateDeck(sub.id, { title: "One::Renamed" })],
      ["reset", () => resetDeckProgress(sub.id)],
      ["delete a subdeck", () => deleteDeck(sub.id)],
    ];
    for (const [name, step] of steps) {
      tick();
      await step();
      for (const { id, path, deckId } of [one, two]) {
        await syncDirectory(id);
        const file = await openDeckFile(disk.files.get(path)!.bytes);
        const { content } = await readDeckContent(deckId!);
        expect(await hashContent(file.content), `${path} after: ${name}`).toBe(
          await hashContent(content)
        );
        file.close();
      }
    }
  });
});

describe("random changes on two devices", () => {
  /** Small repeatable generator, so a failure can be run again */
  const generator = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  it.each(Array.from({ length: SEEDS }, (_, i) => i))("always end up equal (%i)", async (seed) => {
    const random = generator(seed);
    const pick = <T,>(items: T[]): T | undefined => items[Math.floor(random() * items.length)];
    const { deckId } = await twoDevices();
    const titles = ["DS::A", "DS::B", "DS::A::C", "Out", "Out::A", "DS"];

    for (let step = 0; step < 25; step++) {
      if (random() < 0.4) await on(pick(["a", "b"])!);
      // Clocks of two devices are never quite the same
      if (random() < 0.7) tick();
      const cards = await db.cards.toArray();
      const decks = await db.decks.toArray();
      const card = pick(cards);
      const deck = pick(decks)!;
      const other = pick(decks.filter((d) => d.id !== deckId));
      const action = Math.floor(random() * 10);
      try {
        if (action === 0) await addCard(deck.id, `card ${step}`);
        else if (action === 1 && card) await deleteCards([card.id]);
        else if (action === 2 && card) await moveCards([card.id], deck.id);
        else if (action === 3 && card) await updateCard(card.id, { question: `edit ${step}` });
        else if (action === 4 && card) await review(card.id);
        else if (action === 5) await createDeck({ profileId: deck.profileId, title: pick(titles)! });
        else if (action === 6 && other) await updateDeck(other.id, { title: pick(titles)! });
        else if (action === 7 && other) await deleteDeck(other.id);
        else if (action === 8) await updateDeck(deckId, { title: pick(["DS", "Distributed"])! });
        else if (action === 9) await sync(current);
      } catch (err) {
        if (!/already exists/.test(String(err))) throw err;
      }
    }
    await settle();
    // Nothing may point at a deck or card that is gone
    const deckIds = new Set((await db.decks.toArray()).map((d) => d.id));
    const cardIds = new Set((await db.cards.toArray()).map((c) => c.id));
    expect((await db.cards.toArray()).filter((c) => !deckIds.has(c.deckId))).toEqual([]);
    expect((await db.reviews.toArray()).filter((r) => !cardIds.has(r.cardId))).toEqual([]);
  });
});

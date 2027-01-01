import Dexie, { type Table } from "dexie";
import type {
  BackupPayload,
  Card,
  CardType,
  Deck,
  DeckFileState,
  Deletion,
  MediaAsset,
  Profile,
  Rating,
  ReviewLog,
  SavedCramPreset,
  SharedDeckPayload,
  StudyDirectory,
} from "./types";
import {
  createInitialCardFields,
  DAY_MS,
  getStudyDayStart,
  scheduleCardWithOptions,
  type ScheduleOptions,
} from "@/lib/srs/sm2";
import {
  DECK_PATH_SEPARATOR,
  getDeckAndDescendantIds,
  getDeckLeafName,
  isDeckOrDescendantTitle,
} from "@/lib/srs/deckTree";

export class NascardDB extends Dexie {
  profiles!: Table<Profile, string>;
  decks!: Table<Deck, string>;
  cards!: Table<Card, string>;
  reviews!: Table<ReviewLog, string>;
  media!: Table<MediaAsset, string>;
  savedPresets!: Table<SavedCramPreset, string>;
  directories!: Table<StudyDirectory, string>;
  deletions!: Table<Deletion, [string, string]>;
  deckFiles!: Table<DeckFileState, string>;

  constructor() {
    super("nascard-db");
    this.version(1).stores({
      profiles: "id, name, createdAt",
      decks: "id, profileId, [profileId+title], createdAt",
      cards: "id, profileId, deckId, state, due, suspended, isStarred, *tags, [deckId+state]",
      reviews: "id, profileId, deckId, cardId, reviewedAt, [profileId+reviewedAt], [deckId+reviewedAt]",
    });
    this.version(2).stores({
      profiles: "id, name, createdAt",
      decks: "id, profileId, [profileId+title], createdAt",
      cards:
        "id, profileId, deckId, state, due, suspended, isStarred, *tags, [deckId+state], noteGroupId",
      reviews: "id, profileId, deckId, cardId, reviewedAt, [profileId+reviewedAt], [deckId+reviewedAt]",
      media: "id, createdAt",
    });
    this.version(3).stores({
      profiles: "id, name, createdAt",
      decks: "id, profileId, [profileId+title], createdAt",
      cards:
        "id, profileId, deckId, state, due, suspended, isStarred, *tags, [deckId+state], noteGroupId",
      reviews: "id, profileId, deckId, cardId, reviewedAt, [profileId+reviewedAt], [deckId+reviewedAt]",
      media: "id, createdAt",
      savedPresets: "id, profileId, createdAt",
    });
    // Tables that are not listed stay as they are
    this.version(4).stores({
      directories: "id, profileId, deckId, createdAt",
    });
    this.version(5).stores({
      deletions: "[deckId+id], deckId, id",
      deckFiles: "id",
    });
    // "CS::Algorithms" could exist without "CS", but every subject can be opened now
    this.version(6)
      .stores({})
      .upgrade(async (tx) => {
        const decks = await tx.table<Deck, string>("decks").toArray();
        await tx.table("decks").bulkAdd(missingSubjects(decks));
      });
  }
}

/** The top-level decks that only exist as the first part of other names. */
function missingSubjects(decks: Deck[]): Deck[] {
  // Names are unique whatever their case, so "cs::Algorithms" does not get a "cs" next to "CS"
  const keyOf = (profileId: string, title: string) => `${profileId}/${title.toLowerCase()}`;
  const taken = new Set(decks.map((d) => keyOf(d.profileId, d.title)));
  const missing: Deck[] = [];
  const now = Date.now();
  for (const { profileId, title: path } of decks) {
    const title = path.split(DECK_PATH_SEPARATOR)[0].trim();
    if (!title || taken.has(keyOf(profileId, title))) continue;
    taken.add(keyOf(profileId, title));
    missing.push({
      id: crypto.randomUUID(),
      profileId,
      title,
      description: "",
      createdAt: now,
      updatedAt: now,
    });
  }
  return missing;
}

export const db = new NascardDB();

export const DEFAULT_PROFILE_LIMITS = {
  dailyNewLimit: 20,
  dailyReviewLimit: 200,
  dayRolloverHour: 4,
  scheduler: "fsrs" as const,
  desiredRetention: 0.9,
  enableFuzz: true,
  burySiblings: true,
  leechThreshold: 8,
  leechAction: "tag" as const,
} as const;

let bootstrapPromise: Promise<Profile> | null = null;

/**
 * Ensures at least one profile exists in IndexedDB and returns the default/first profile.
 * Deduplicated across concurrent StrictMode mounts.
 */
export async function ensureDefaultProfile(): Promise<Profile> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const existing = await db.profiles.orderBy("createdAt").first();
      if (existing) return existing;

      const now = Date.now();
      const profile: Profile = {
        id: crypto.randomUUID(),
        name: "Default",
        ...DEFAULT_PROFILE_LIMITS,
        createdAt: now,
        updatedAt: now,
      };
      await db.profiles.add(profile);
      return profile;
    })().finally(() => {
      bootstrapPromise = null;
    });
  }
  return bootstrapPromise;
}

// ---------------------------------------------------------------------------
// Media (IndexedDB Blobs)
// ---------------------------------------------------------------------------

export async function saveMediaBlob(file: Blob, name?: string): Promise<MediaAsset> {
  const asset: MediaAsset = {
    id: crypto.randomUUID(),
    name,
    mimeType: file.type || "application/octet-stream",
    data: file,
    createdAt: Date.now(),
  };
  await db.media.add(asset);
  return asset;
}

export async function getMediaBlob(id: string): Promise<MediaAsset | undefined> {
  return db.media.get(id);
}

export async function deleteMediaBlob(id: string): Promise<void> {
  await db.media.delete(id);
}

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------

export async function createProfile(name: string): Promise<Profile> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Profile name is required");

  const dup = await db.profiles
    .filter((p) => p.name.toLowerCase() === trimmed.toLowerCase())
    .first();
  if (dup) throw new Error(`A profile named "${trimmed}" already exists`);

  const now = Date.now();
  const profile: Profile = {
    id: crypto.randomUUID(),
    name: trimmed,
    ...DEFAULT_PROFILE_LIMITS,
    createdAt: now,
    updatedAt: now,
  };
  await db.profiles.add(profile);
  return profile;
}

export async function renameProfile(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Profile name is required");

  const dup = await db.profiles
    .filter((p) => p.id !== id && p.name.toLowerCase() === trimmed.toLowerCase())
    .first();
  if (dup) throw new Error(`A profile named "${trimmed}" already exists`);

  await db.profiles.update(id, { name: trimmed, updatedAt: Date.now() });
}

export async function updateProfileSettings(
  id: string,
  updates: Partial<
    Pick<
      Profile,
      | "dailyNewLimit"
      | "dailyReviewLimit"
      | "dayRolloverHour"
      | "name"
      | "scheduler"
      | "desiredRetention"
      | "enableFuzz"
      | "burySiblings"
      | "leechThreshold"
      | "leechAction"
    >
  >
): Promise<void> {
  await db.profiles.update(id, { ...updates, updatedAt: Date.now() });
}

export async function createCramPreset(
  params: Omit<SavedCramPreset, "id" | "createdAt">
): Promise<SavedCramPreset> {
  const name = params.name.trim();
  if (!name) throw new Error("Preset name is required");
  const preset: SavedCramPreset = {
    ...params,
    name,
    id: crypto.randomUUID(),
    createdAt: Date.now(),
  };
  await db.savedPresets.add(preset);
  return preset;
}

export async function deleteCramPreset(id: string): Promise<void> {
  await db.savedPresets.delete(id);
}

export async function deleteProfile(id: string): Promise<void> {
  const total = await db.profiles.count();
  if (total <= 1) {
    throw new Error("You must keep at least one profile");
  }
  await db.transaction(
    "rw",
    db.tables,
    async () => {
      const deckIds = await db.decks.where("profileId").equals(id).primaryKeys();
      const directoryIds = await db.directories.where("profileId").equals(id).primaryKeys();
      await db.deletions.where("deckId").anyOf(deckIds).delete();
      await db.deckFiles.bulkDelete(directoryIds);
      await db.reviews.where("profileId").equals(id).delete();
      await db.cards.where("profileId").equals(id).delete();
      await db.decks.where("profileId").equals(id).delete();
      await db.savedPresets.where("profileId").equals(id).delete();
      await db.directories.where("profileId").equals(id).delete();
      await db.profiles.delete(id);
    }
  );
}

// ---------------------------------------------------------------------------
// Directories
// ---------------------------------------------------------------------------

/**
 * Adds folders as directories and returns the new ones. Folders that are already there are skipped.
 * Without a `deckId`, they get their deck from `syncDirectory`, as the folder may already hold one.
 */
export async function addDirectories(
  profileId: string,
  folders: Array<Pick<StudyDirectory, "name" | "rootId" | "path" | "deckId">>
): Promise<StudyDirectory[]> {
  return db.transaction("rw", db.directories, async () => {
    const existing = await db.directories.toArray();
    const known = new Set(existing.map((d) => `${d.rootId}/${d.path}`));
    const elsewhere = folders.find(({ rootId, path }) =>
      existing.some((d) => d.profileId !== profileId && d.rootId === rootId && d.path === path)
    );
    // Both profiles would write the same cards to the same file
    if (elsewhere) throw new Error(`"${elsewhere.name}" is already used by another profile`);
    const now = Date.now();
    const added = folders
      .filter(({ rootId, path }) => !known.has(`${rootId}/${path}`))
      .map(({ name, rootId, path, deckId }, i) => ({
        id: crypto.randomUUID(),
        profileId,
        name,
        rootId,
        path,
        ...(deckId && { deckId }),
        createdAt: now + i,
        updatedAt: now,
      }));
    await db.directories.bulkAdd(added);
    return added;
  });
}

/** Setting `syllabusPath` to undefined removes the pin. */
export async function updateDirectory(
  id: string,
  updates: Partial<Pick<StudyDirectory, "deckId" | "syllabusPath">>
): Promise<void> {
  await db.directories.update(id, { ...updates, updatedAt: Date.now() });
}

/** Renames the subject. A folder that could not be opened yet has no deck to rename. */
export async function renameDirectory(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Name is required");
  await db.transaction("rw", db.directories, db.decks, db.cards, db.deletions, async () => {
    const directory = await db.directories.get(id);
    if (!directory) throw new Error("Subject not found");
    const deck = directory.deckId ? await db.decks.get(directory.deckId) : undefined;
    if (deck) {
      const parent = deck.title.slice(0, -getDeckLeafName(deck.title).length);
      await updateDeck(deck.id, { title: parent + toDeckName(trimmed) });
    } else {
      await db.directories.update(id, { name: trimmed, updatedAt: Date.now() });
    }
  });
}

/** A folder name as one deck name: "::" would make subdecks */
export function toDeckName(name: string): string {
  return name.replace(/:{2,}/g, ":").trim() || "Untitled";
}

/** Returns the root when no directory uses it any more, so the native side can forget it. */
export async function removeDirectory(id: string): Promise<string | null> {
  return db.transaction("rw", db.directories, db.deckFiles, async () => {
    const directory = await db.directories.get(id);
    if (!directory) return null;
    await db.directories.delete(id);
    await db.deckFiles.delete(id);
    const others = await db.directories.filter((d) => d.rootId === directory.rootId).count();
    return others === 0 ? directory.rootId : null;
  });
}

/**
 * Points a directory at a folder that was picked again, after a move or a restore on another
 * device. When the picked folder is the parent it came from, its siblings are fixed as well.
 */
export async function relocateDirectory(
  id: string,
  picked: { id: string; subfolders: string[] }
): Promise<void> {
  await db.transaction("rw", db.directories, db.deckFiles, async () => {
    const directory = await db.directories.get(id);
    if (!directory) throw new Error("Subject not found");
    const updatedAt = Date.now();
    // Whatever was known about the deck files belonged to the old place
    await db.deckFiles.clear();
    if (directory.path !== "" && picked.subfolders.includes(directory.path.split("/")[0])) {
      await db.directories
        .filter((d) => d.rootId === directory.rootId)
        .modify({ rootId: picked.id, updatedAt });
    } else {
      await db.directories.update(id, { rootId: picked.id, path: "", updatedAt });
    }
  });
}

// ---------------------------------------------------------------------------
// Deletions
// ---------------------------------------------------------------------------

function deckAndAncestorIds(decks: Deck[], title: string): string[] {
  return decks.filter((d) => isDeckOrDescendantTitle(title, d.title)).map((d) => d.id);
}

/**
 * Records that these rows left their deck and every deck above it, except the ones they are
 * still in: `targetDeckId` is where moved cards went.
 */
async function recordDeletions(
  rows: Array<{ id: string; deckId: string }>,
  deletedAt: number,
  targetDeckId?: string
): Promise<void> {
  const deckIds = new Set(rows.map((row) => row.deckId));
  if (targetDeckId) deckIds.add(targetDeckId);
  const involved = (await db.decks.bulkGet([...deckIds])).filter((d) => d !== undefined);
  const profileIds = [...new Set(involved.map((d) => d.profileId))];
  const decks = await db.decks.where("profileId").anyOf(profileIds).toArray();

  const scopes = new Map(
    involved.map((deck) => {
      const own = decks.filter((d) => d.profileId === deck.profileId);
      return [deck.id, deckAndAncestorIds(own, deck.title)];
    })
  );
  const kept = new Set(targetDeckId ? scopes.get(targetDeckId) : []);
  await db.deletions.bulkPut(
    rows.flatMap(({ id, deckId }) =>
      (scopes.get(deckId) ?? [])
        .filter((scope) => !kept.has(scope))
        .map((scope) => ({ deckId: scope, id, deletedAt }))
    )
  );
}

/**
 * Decks and cards that come back to a deck they had left must win over their own deletion,
 * so they count as changed now.
 */
async function reviveDeleted(ids: string[], updatedAt: number): Promise<void> {
  const gone = await db.deletions.where("id").anyOf(ids).toArray();
  if (gone.length === 0) return;
  const goneIds = [...new Set(gone.map((d) => d.id))];
  await db.cards.where("id").anyOf(goneIds).modify({ updatedAt });
  await db.decks.where("id").anyOf(goneIds).modify({ updatedAt });
  await db.deletions.bulkDelete(gone.map((d): [string, string] => [d.deckId, d.id]));
}

// ---------------------------------------------------------------------------
// Decks. A top-level deck is a subject in the app, and the decks below it are its topics.
// ---------------------------------------------------------------------------

/** Call this in the same transaction as whatever writes decks. */
export async function ensureSubjects(profileId: string): Promise<void> {
  const decks = await db.decks.where("profileId").equals(profileId).toArray();
  await db.decks.bulkAdd(missingSubjects(decks));
}

export async function createDeck(params: {
  profileId: string;
  title: string;
  description?: string;
  dailyNewLimit?: number;
  dailyReviewLimit?: number;
}): Promise<Deck> {
  const title = params.title
    .split("::")
    .map((s) => s.trim())
    .filter(Boolean)
    .join("::");
  if (!title) throw new Error("Name is required");

  const now = Date.now();
  const deck: Deck = {
    id: crypto.randomUUID(),
    profileId: params.profileId,
    title,
    description: params.description?.trim() ?? "",
    dailyNewLimit: params.dailyNewLimit,
    dailyReviewLimit: params.dailyReviewLimit,
    createdAt: now,
    updatedAt: now,
  };
  await db.transaction("rw", db.decks, async () => {
    const dup = await db.decks
      .where("profileId")
      .equals(params.profileId)
      .filter((d) => d.title.toLowerCase() === title.toLowerCase())
      .first();
    if (dup) throw new Error(`"${title}" already exists in this profile`);
    await db.decks.add(deck);
    await ensureSubjects(params.profileId);
  });
  return deck;
}

/** A new title also moves the subdecks along, and renames the directory. */
export async function updateDeck(
  id: string,
  updates: {
    title?: string;
    description?: string;
    dailyNewLimit?: number | undefined;
    dailyReviewLimit?: number | undefined;
  }
): Promise<void> {
  await db.transaction("rw", db.decks, db.cards, db.directories, db.deletions, async () => {
    const existing = await db.decks.get(id);
    if (!existing) throw new Error("Subject not found");
    const updatedAt = Date.now();

    if (updates.title !== undefined) {
      const title = updates.title
        .split("::")
        .map((s) => s.trim())
        .filter(Boolean)
        .join("::");
      if (!title) throw new Error("Name is required");
      if (title !== existing.title) await moveDeckTree(existing, title, updatedAt);
      updates = { ...updates, title };
    }
    await db.decks.update(id, { ...updates, updatedAt });
    if (updates.title !== undefined && updates.title !== existing.title) {
      const name = getDeckLeafName(updates.title);
      await db.directories.where("deckId").equals(id).modify({ name, updatedAt });
      await ensureSubjects(existing.profileId);
    }
  });
}

async function moveDeckTree(root: Deck, title: string, now: number): Promise<void> {
  const before = await db.decks.where("profileId").equals(root.profileId).toArray();
  const moved = new Map(
    before
      .filter((d) => isDeckOrDescendantTitle(d.title, root.title))
      .map((d) => [d.id, { ...d, title: title + d.title.slice(root.title.length), updatedAt: now }])
  );
  const taken = new Set(before.filter((d) => !moved.has(d.id)).map((d) => d.title.toLowerCase()));
  for (const deck of moved.values()) {
    if (taken.has(deck.title.toLowerCase())) {
      throw new Error(`"${deck.title}" already exists in this profile`);
    }
  }
  const after = before.map((d) => moved.get(d.id) ?? d);
  await db.decks.bulkPut([...moved.values()]);

  // The whole tree may have left one deck and entered another
  const oldParents = deckAndAncestorIds(before, root.title);
  const newParents = deckAndAncestorIds(after, title);
  const left = oldParents.filter((id) => !newParents.includes(id) && !moved.has(id));
  const entered = newParents.some((id) => !oldParents.includes(id));
  if (left.length === 0 && !entered) return;
  const cardIds = await db.cards.where("deckId").anyOf([...moved.keys()]).primaryKeys();
  const ids = [...moved.keys(), ...cardIds];
  if (entered) await reviveDeleted(ids, now);
  await db.deletions.bulkPut(
    left.flatMap((deckId) => ids.map((id) => ({ deckId, id, deletedAt: now })))
  );
}

/**
 * Deletes a deck with its subdecks and cards, and disconnects their folders. The files stay, so
 * adding a folder again brings its cards back. Returns the roots that nothing uses any more.
 */
export async function deleteDeck(id: string): Promise<string[]> {
  return db.transaction("rw", db.tables, async () => {
    const deck = await db.decks.get(id);
    if (!deck) return [];
    const own = await db.decks.where("profileId").equals(deck.profileId).toArray();
    const deckIds = getDeckAndDescendantIds(own, id);

    const freeRoots: string[] = [];
    for (const directoryId of await db.directories.where("deckId").anyOf(deckIds).primaryKeys()) {
      const root = await removeDirectory(directoryId);
      if (root) freeRoots.push(root);
    }

    const cards = await db.cards.where("deckId").anyOf(deckIds).toArray();
    await recordDeletions(
      [...deckIds.map((deckId) => ({ id: deckId, deckId })), ...cards],
      Date.now()
    );
    await db.deletions.where("deckId").anyOf(deckIds).delete();
    await db.reviews.where("deckId").anyOf(deckIds).delete();
    await db.cards.where("deckId").anyOf(deckIds).delete();
    await db.decks.bulkDelete(deckIds);
    return freeRoots;
  });
}

/** Includes its subdecks. */
export async function resetDeckProgress(rootDeckId: string): Promise<void> {
  const now = Date.now();
  await db.transaction("rw", db.decks, db.cards, db.reviews, db.deletions, async () => {
    const root = await db.decks.get(rootDeckId);
    if (!root) return;
    const own = await db.decks.where("profileId").equals(root.profileId).toArray();
    const deckIds = getDeckAndDescendantIds(own, rootDeckId);
    const reviews = await db.reviews.where("deckId").anyOf(deckIds).toArray();
    await recordDeletions(reviews, now);
    await db.reviews.bulkDelete(reviews.map((r) => r.id));
    const cards = await db.cards.where("deckId").anyOf(deckIds).toArray();
    const reset = cards.map((c) => ({
      ...c,
      ...createInitialCardFields(c.createdAt),
      updatedAt: now,
    }));
    await db.cards.bulkPut(reset);
  });
}

// ---------------------------------------------------------------------------
// Cards & Reviews
// ---------------------------------------------------------------------------

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.trim().replace(/^#/, "");
    if (!t) continue;
    const key = t.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(t);
    }
  }
  return out;
}

export async function createCard(params: {
  profileId: string;
  deckId: string;
  question: string;
  answer: string;
  tags?: string[];
  isStarred?: boolean;
  cardType?: CardType;
  clozeIndex?: number;
  noteGroupId?: string;
  occlusion?: Card["occlusion"];
  audioMediaId?: string;
}): Promise<Card> {
  const question = params.question.trim();
  const answer = params.answer.trim();
  const cardType = params.cardType ?? "basic";
  if (!question) throw new Error("Front content is required");
  if ((cardType === "basic" || cardType === "type") && !answer) {
    throw new Error("Back content is required");
  }

  const now = Date.now();
  const card: Card = {
    id: crypto.randomUUID(),
    profileId: params.profileId,
    deckId: params.deckId,
    question,
    answer,
    tags: normalizeTags(params.tags ?? []),
    isStarred: params.isStarred ?? false,
    suspended: false,
    cardType,
    clozeIndex: params.clozeIndex,
    noteGroupId: params.noteGroupId,
    occlusion: params.occlusion,
    audioMediaId: params.audioMediaId,
    ...createInitialCardFields(now),
    createdAt: now,
    updatedAt: now,
  };
  await db.cards.add(card);
  return card;
}

export async function updateCard(
  id: string,
  updates: Partial<
    Pick<
      Card,
      | "deckId"
      | "question"
      | "answer"
      | "tags"
      | "isStarred"
      | "suspended"
      | "cardType"
      | "clozeIndex"
      | "occlusion"
      | "audioMediaId"
    >
  >
): Promise<void> {
  const payload: Partial<Card> = { ...updates, updatedAt: Date.now() };
  if (updates.tags !== undefined) {
    payload.tags = normalizeTags(updates.tags);
  }
  await db.transaction("rw", db.decks, db.cards, db.reviews, db.deletions, async () => {
    if (updates.deckId !== undefined) await moveCards([id], updates.deckId);
    await db.cards.update(id, payload);
  });
}

export async function deleteCards(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.transaction("rw", db.decks, db.cards, db.reviews, db.deletions, async () => {
    const cards = await db.cards.where("id").anyOf(ids).toArray();
    await recordDeletions(cards, Date.now());
    await db.reviews.where("cardId").anyOf(ids).delete();
    await db.cards.bulkDelete(ids);
  });
}

export async function moveCards(ids: string[], targetDeckId: string): Promise<void> {
  if (ids.length === 0) return;
  await db.transaction("rw", db.decks, db.cards, db.reviews, db.deletions, async () => {
    const target = await db.decks.get(targetDeckId);
    if (!target) throw new Error("Subject not found");
    const now = Date.now();
    const cards = await db.cards.where("id").anyOf(ids).toArray();
    ids = cards.filter((c) => c.deckId !== targetDeckId).map((c) => c.id);
    if (ids.length === 0) return;
    await recordDeletions(cards, now, targetDeckId);
    await db.cards.where("id").anyOf(ids).modify({
      deckId: targetDeckId,
      profileId: target.profileId,
      updatedAt: now,
    });
    await db.reviews.where("cardId").anyOf(ids).modify({
      deckId: targetDeckId,
      profileId: target.profileId,
    });
  });
}

export async function setCardsSuspended(ids: string[], suspended: boolean): Promise<void> {
  if (ids.length === 0) return;
  await db.cards.where("id").anyOf(ids).modify({ suspended, updatedAt: Date.now() });
}

export async function resetCardsProgress(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const now = Date.now();
  await db.transaction("rw", db.decks, db.cards, db.reviews, db.deletions, async () => {
    const reviews = await db.reviews.where("cardId").anyOf(ids).toArray();
    await recordDeletions(reviews, now);
    await db.reviews.bulkDelete(reviews.map((r) => r.id));
    const cards = await db.cards.bulkGet(ids);
    const updated = cards
      .filter((c): c is Card => Boolean(c))
      .map((c) => ({
        ...c,
        ...createInitialCardFields(c.createdAt),
        updatedAt: now,
      }));
    await db.cards.bulkPut(updated);
  });
}

export async function recordReview(params: {
  card: Card;
  rating: Rating;
  elapsedMs: number;
  now?: number;
  options?: ScheduleOptions;
}): Promise<{
  previousCard: Card;
  nextCard: Card;
  reviewLog: ReviewLog;
  leechDetected: boolean;
  leechSuspended: boolean;
}> {
  const now = params.now ?? Date.now();
  const previousCard: Card = { ...params.card, tags: [...params.card.tags] };
  const result = scheduleCardWithOptions(params.card, params.rating, params.options, now);

  const reviewLog: ReviewLog = {
    id: crypto.randomUUID(),
    profileId: params.card.profileId,
    deckId: params.card.deckId,
    cardId: params.card.id,
    rating: params.rating,
    stateBefore: result.stateBefore,
    stateAfter: result.stateAfter,
    intervalBefore: result.intervalBefore,
    intervalAfter: result.intervalAfter,
    easeAfter: result.easeAfter,
    elapsedMs: Math.max(0, Math.round(params.elapsedMs)),
    reviewedAt: now,
  };

  await db.transaction("rw", db.cards, db.reviews, async () => {
    await db.cards.put(result.nextCard);
    await db.reviews.add(reviewLog);
  });

  return {
    previousCard,
    nextCard: result.nextCard,
    reviewLog,
    leechDetected: result.leechDetected,
    leechSuspended: result.leechSuspended,
  };
}

/** Reviews from `since` on, read through the index so a long history stays cheap. */
export function getReviewsSince(profileId: string, since: number): Promise<ReviewLog[]> {
  return db.reviews
    .where("[profileId+reviewedAt]")
    .between([profileId, since], [profileId, Infinity])
    .toArray();
}

/** Study days in a row up to today. Today only counts once something was reviewed. */
export async function getStreak(profileId: string, rolloverHour: number): Promise<number> {
  // Only looks whether a day has reviews, as reading all of them takes seconds
  const hasReviews = async ([start, end]: [number, number]) =>
    (await db.reviews
      .where("[profileId+reviewedAt]")
      .between([profileId, start], [profileId, end])
      .first()) !== undefined;

  let end = Infinity;
  let start = getStudyDayStart(Date.now(), rolloverHour);
  const previousDay = (): [number, number] => {
    end = start;
    start = getStudyDayStart(start - DAY_MS / 2, rolloverHour);
    return [start, end];
  };

  let streak = (await hasReviews([start, end])) ? 1 : 0;
  for (;;) {
    const days = await Promise.all(Array.from({ length: 14 }, previousDay).map(hasReviews));
    const gap = days.indexOf(false);
    if (gap >= 0) return streak + gap;
    streak += days.length;
  }
}

export async function undoReview(previousCard: Card, reviewLogId: string): Promise<void> {
  await db.transaction("rw", db.decks, db.cards, db.reviews, db.deletions, async () => {
    const now = Date.now();
    const review = await db.reviews.get(reviewLogId);
    if (review) await recordDeletions([review], now);
    // A change of its own, or the undone answer would come back from a deck file
    await db.cards.put({ ...previousCard, updatedAt: now });
    await db.reviews.delete(reviewLogId);
  });
}

// ---------------------------------------------------------------------------
// Single-Deck Sharing / Backup / Reset
// ---------------------------------------------------------------------------

export async function buildSharedDeckPayload(deckId: string): Promise<SharedDeckPayload> {
  const deck = await db.decks.get(deckId);
  if (!deck) throw new Error("Subject not found");
  const cards = await db.cards.where("deckId").equals(deckId).toArray();

  return {
    version: 1,
    kind: "nascard-deck",
    exportedAt: new Date().toISOString(),
    deck: {
      title: deck.title,
      description: deck.description,
    },
    cards: cards.map((c) => ({
      question: c.question,
      answer: c.answer,
      tags: c.tags,
      cardType: c.cardType,
      clozeIndex: c.clozeIndex,
    })),
  };
}

export async function importSharedDeckPayload(
  profileId: string,
  payload: SharedDeckPayload,
  overrideTitle?: string
): Promise<{ deck: Deck; cardCount: number }> {
  let title = (overrideTitle ?? payload.deck.title).trim();
  if (!title) title = "Imported cards";

  // Deduplicate deck name cleanly so importing a friend's deck never fails on collision
  const existingDecks = await db.decks.where("profileId").equals(profileId).toArray();
  const titles = new Set(existingDecks.map((d) => d.title.toLowerCase()));
  if (titles.has(title.toLowerCase())) {
    let n = 2;
    while (titles.has(`${title} (${n})`.toLowerCase())) n++;
    title = `${title} (${n})`;
  }

  const deck = await createDeck({
    profileId,
    title,
    description: payload.deck.description,
  });

  const base = Date.now();
  await db.cards.bulkAdd(
    payload.cards.map((c, i) => ({
      id: crypto.randomUUID(),
      profileId,
      deckId: deck.id,
      question: c.question,
      answer: c.answer,
      tags: normalizeTags(c.tags ?? []),
      isStarred: false,
      suspended: false,
      cardType: c.cardType ?? "basic",
      clozeIndex: c.clozeIndex,
      ...createInitialCardFields(base + i),
      createdAt: base + i,
      updatedAt: base + i,
    }))
  );

  return { deck, cardCount: payload.cards.length };
}

export async function resetAllData(): Promise<Profile> {
  await db.transaction(
    "rw",
    db.tables,
    async () => {
      await db.reviews.clear();
      await db.cards.clear();
      await db.decks.clear();
      await db.profiles.clear();
      await db.media.clear();
      await db.savedPresets.clear();
      await db.directories.clear();
      await db.deletions.clear();
      await db.deckFiles.clear();
    }
  );
  return ensureDefaultProfile();
}

export async function exportDatabase(): Promise<{ payload: BackupPayload; media: MediaAsset[] }> {
  // One transaction, so the backup is a consistent snapshot
  return db.transaction(
    "r",
    db.tables,
    async () => {
      const [profiles, decks, cards, reviews, savedPresets, directories, media] = await Promise.all([
        db.profiles.toArray(),
        db.decks.toArray(),
        db.cards.toArray(),
        db.reviews.toArray(),
        db.savedPresets.toArray(),
        db.directories.toArray(),
        db.media.toArray(),
      ]);
      const payload: BackupPayload = {
        version: 1,
        app: "nascard",
        exportedAt: new Date().toISOString(),
        profiles,
        decks,
        cards,
        reviews,
        savedPresets,
        directories,
      };
      return { payload, media };
    }
  );
}

/** Writes the rows that are missing here or newer than the copy here, and returns them. */
async function putNewer<T extends { id: string; updatedAt: number }>(
  table: Table<T, string>,
  incoming: T[]
): Promise<T[]> {
  const existing = await table.bulkGet(incoming.map((row) => row.id));
  const newer = incoming.filter((row, i) => {
    const current = existing[i];
    return !current || row.updatedAt > current.updatedAt;
  });
  await table.bulkPut(newer);
  return newer;
}

/**
 * Moving a card also moves its reviews, but reviews have no `updatedAt` of their own.
 * So after a merge, they follow whichever copy of the card was kept.
 */
async function mergeReviews(incoming: ReviewLog[], restoredCards: Card[]): Promise<void> {
  const existing = await db.reviews.bulkGet(incoming.map((r) => r.id));
  await db.reviews.bulkPut(incoming.filter((_, i) => !existing[i]));

  const cardIds = new Set([...incoming.map((r) => r.cardId), ...restoredCards.map((c) => c.id)]);
  const cards = await db.cards.bulkGet([...cardIds]);
  const cardById = new Map(cards.flatMap((c) => (c ? [[c.id, c] as const] : [])));
  const reviews = await db.reviews.where("cardId").anyOf([...cardById.keys()]).toArray();
  const moved = reviews.flatMap((r) => {
    const card = cardById.get(r.cardId);
    if (!card || (card.deckId === r.deckId && card.profileId === r.profileId)) return [];
    return [{ ...r, deckId: card.deckId, profileId: card.profileId }];
  });
  await db.reviews.bulkPut(moved);
}

/**
 * Replacing goes back in time, but the deck files in the directories still hold the newer cards.
 * So the restored cards of directories count as changed now, and the others there as deleted.
 */
async function outrankDeckFiles(payload: BackupPayload, now: number): Promise<BackupPayload> {
  const decksBefore = await db.decks.toArray();
  const linked = new Set<string>();
  for (const directory of [...(await db.directories.toArray()), ...(payload.directories ?? [])]) {
    if (directory.deckId) linked.add(directory.deckId);
  }
  const deletions: Deletion[] = [];
  const touched = new Set<string>();
  const undone = new Set<string>();

  for (const rootId of linked) {
    const scopeOf = (decks: Deck[]) => {
      const root = decks.find((d) => d.id === rootId);
      if (!root) return new Set<string>();
      const own = decks.filter((d) => d.profileId === root.profileId);
      return new Set(
        own.filter((d) => isDeckOrDescendantTitle(d.title, root.title)).map((d) => d.id)
      );
    };
    const scopeAfter = scopeOf(payload.decks);
    const after = new Set([
      ...scopeAfter,
      ...payload.cards.filter((c) => scopeAfter.has(c.deckId)).map((c) => c.id),
      ...payload.reviews.filter((r) => scopeAfter.has(r.deckId)).map((r) => r.id),
    ]);
    const scopeBefore = [...scopeOf(decksBefore)];
    const before = [
      ...scopeBefore,
      ...(await db.cards.where("deckId").anyOf(scopeBefore).primaryKeys()),
      ...(await db.reviews.where("deckId").anyOf(scopeBefore).primaryKeys()),
    ];
    const known = await db.deletions.where("deckId").equals(rootId).toArray();
    for (const { id } of known) undone.add(id);
    for (const id of after) touched.add(id);
    for (const id of new Set([...before, ...known.map((d) => d.id)])) {
      // The deck itself is never deleted by its own file
      if (!after.has(id) && id !== rootId) deletions.push({ deckId: rootId, id, deletedAt: now });
    }
  }

  await db.deletions.clear();
  await db.deletions.bulkPut(deletions);
  const touch = <T extends { id: string; updatedAt: number }>(row: T) =>
    touched.has(row.id) ? { ...row, updatedAt: now } : row;
  return {
    ...payload,
    decks: payload.decks.map(touch),
    cards: payload.cards.map(touch),
    // Reviews have no time of change, so one that was undone comes back as a new one
    reviews: payload.reviews.map((r) =>
      touched.has(r.id) && undone.has(r.id) ? { ...r, id: crypto.randomUUID() } : r
    ),
  };
}

/**
 * "merge" keeps the newer copy of every profile, deck and card, so an old backup cannot undo
 * later progress. `media` is null for old backups without images and audio. Stored files are
 * then left alone. Returns how many cards were written.
 */
export async function restoreDatabase(
  payload: BackupPayload,
  media: MediaAsset[] | null,
  mode: "replace" | "merge"
): Promise<number> {
  return db.transaction(
    "rw",
    db.tables,
    async () => {
      const now = Date.now();
      await db.deckFiles.clear();
      if (mode === "replace") {
        payload = await outrankDeckFiles(payload, now);
        await db.reviews.clear();
        await db.cards.clear();
        await db.decks.clear();
        await db.profiles.clear();
        await db.savedPresets.clear();
        await db.directories.clear();
        if (media) await db.media.clear();
      } else {
        // Reviews that were undone or reset stay away
        const gone = await db.deletions.bulkGet(payload.reviews.map((r) => [r.deckId, r.id]));
        payload = { ...payload, reviews: payload.reviews.filter((_, i) => !gone[i]) };
      }
      await putNewer(db.profiles, payload.profiles);
      const restoredDecks = await putNewer(db.decks, payload.decks);
      const restoredCards = await putNewer(db.cards, payload.cards);
      if (mode === "merge") {
        await reviveDeleted([...restoredDecks, ...restoredCards].map((row) => row.id), now);
      }
      await mergeReviews(payload.reviews, restoredCards);
      if (payload.savedPresets?.length) await db.savedPresets.bulkPut(payload.savedPresets);
      if (payload.directories?.length) await putNewer(db.directories, payload.directories);
      if (media?.length) await db.media.bulkPut(media);
      for (const profileId of await db.profiles.toCollection().primaryKeys()) {
        await ensureSubjects(profileId);
      }
      return restoredCards.length;
    }
  );
}

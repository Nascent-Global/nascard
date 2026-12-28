import Dexie, { type Table } from "dexie";
import type {
  BackupPayload,
  Card,
  CardType,
  Deck,
  MediaAsset,
  Profile,
  Rating,
  ReviewLog,
  SavedCramPreset,
  SharedDeckPayload,
} from "./types";
import {
  createInitialCardFields,
  scheduleCardWithOptions,
  type ScheduleOptions,
} from "@/lib/srs/sm2";

export class NascardDB extends Dexie {
  profiles!: Table<Profile, string>;
  decks!: Table<Deck, string>;
  cards!: Table<Card, string>;
  reviews!: Table<ReviewLog, string>;
  media!: Table<MediaAsset, string>;
  savedPresets!: Table<SavedCramPreset, string>;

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
  }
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
    db.profiles,
    db.decks,
    db.cards,
    db.reviews,
    db.savedPresets,
    async () => {
      await db.reviews.where("profileId").equals(id).delete();
      await db.cards.where("profileId").equals(id).delete();
      await db.decks.where("profileId").equals(id).delete();
      await db.savedPresets.where("profileId").equals(id).delete();
      await db.profiles.delete(id);
    }
  );
}

// ---------------------------------------------------------------------------
// Decks
// ---------------------------------------------------------------------------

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
  if (!title) throw new Error("Deck title is required");

  const dup = await db.decks
    .where("profileId")
    .equals(params.profileId)
    .filter((d) => d.title.toLowerCase() === title.toLowerCase())
    .first();
  if (dup) throw new Error(`A deck named "${title}" already exists in this profile`);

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
  await db.decks.add(deck);
  return deck;
}

export async function updateDeck(
  id: string,
  updates: {
    title?: string;
    description?: string;
    dailyNewLimit?: number | undefined;
    dailyReviewLimit?: number | undefined;
  }
): Promise<void> {
  const existing = await db.decks.get(id);
  if (!existing) throw new Error("Deck not found");

  if (updates.title !== undefined) {
    const trimmed = updates.title
      .split("::")
      .map((s) => s.trim())
      .filter(Boolean)
      .join("::");
    if (!trimmed) throw new Error("Deck title is required");
    const dup = await db.decks
      .where("profileId")
      .equals(existing.profileId)
      .filter((d) => d.id !== id && d.title.toLowerCase() === trimmed.toLowerCase())
      .first();
    if (dup) throw new Error(`A deck named "${trimmed}" already exists in this profile`);
    updates.title = trimmed;
  }

  await db.decks.update(id, {
    ...updates,
    updatedAt: Date.now(),
  });
}

export async function deleteDeck(id: string): Promise<void> {
  await db.transaction("rw", db.decks, db.cards, db.reviews, async () => {
    await db.reviews.where("deckId").equals(id).delete();
    await db.cards.where("deckId").equals(id).delete();
    await db.decks.delete(id);
  });
}

export async function resetDeckProgress(deckId: string): Promise<void> {
  const now = Date.now();
  await db.transaction("rw", db.cards, db.reviews, async () => {
    await db.reviews.where("deckId").equals(deckId).delete();
    const cards = await db.cards.where("deckId").equals(deckId).toArray();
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
  await db.cards.update(id, payload);
}

export async function deleteCards(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.transaction("rw", db.cards, db.reviews, async () => {
    await db.reviews.where("cardId").anyOf(ids).delete();
    await db.cards.bulkDelete(ids);
  });
}

export async function moveCards(ids: string[], targetDeckId: string): Promise<void> {
  if (ids.length === 0) return;
  const target = await db.decks.get(targetDeckId);
  if (!target) throw new Error("Target deck not found");
  const now = Date.now();
  await db.transaction("rw", db.cards, db.reviews, async () => {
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
  await db.transaction("rw", db.cards, db.reviews, async () => {
    await db.reviews.where("cardId").anyOf(ids).delete();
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

export async function undoReview(previousCard: Card, reviewLogId: string): Promise<void> {
  await db.transaction("rw", db.cards, db.reviews, async () => {
    await db.cards.put(previousCard);
    await db.reviews.delete(reviewLogId);
  });
}

// ---------------------------------------------------------------------------
// Single-Deck Sharing / Backup / Reset / Sample Data
// ---------------------------------------------------------------------------

export async function buildSharedDeckPayload(deckId: string): Promise<SharedDeckPayload> {
  const deck = await db.decks.get(deckId);
  if (!deck) throw new Error("Deck not found");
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
  if (!title) title = "Imported Deck";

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
    [db.profiles, db.decks, db.cards, db.reviews, db.media, db.savedPresets],
    async () => {
      await db.reviews.clear();
      await db.cards.clear();
      await db.decks.clear();
      await db.profiles.clear();
      await db.media.clear();
      await db.savedPresets.clear();
    }
  );
  return ensureDefaultProfile();
}

export async function exportDatabase(): Promise<{ payload: BackupPayload; media: MediaAsset[] }> {
  // One transaction, so the backup is a consistent snapshot
  return db.transaction(
    "r",
    [db.profiles, db.decks, db.cards, db.reviews, db.media, db.savedPresets],
    async () => {
      const [profiles, decks, cards, reviews, savedPresets, media] = await Promise.all([
        db.profiles.toArray(),
        db.decks.toArray(),
        db.cards.toArray(),
        db.reviews.toArray(),
        db.savedPresets.toArray(),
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
      };
      return { payload, media };
    }
  );
}

/** `media` is null for old backups without images and audio. Stored files are then left alone. */
export async function restoreDatabase(
  payload: BackupPayload,
  media: MediaAsset[] | null,
  mode: "replace" | "merge"
): Promise<void> {
  await db.transaction(
    "rw",
    [db.profiles, db.decks, db.cards, db.reviews, db.media, db.savedPresets],
    async () => {
      if (mode === "replace") {
        await db.reviews.clear();
        await db.cards.clear();
        await db.decks.clear();
        await db.profiles.clear();
        await db.savedPresets.clear();
        if (media) await db.media.clear();
      }
      if (payload.profiles.length > 0) await db.profiles.bulkPut(payload.profiles);
      if (payload.decks.length > 0) await db.decks.bulkPut(payload.decks);
      if (payload.cards.length > 0) await db.cards.bulkPut(payload.cards);
      if (payload.reviews.length > 0) await db.reviews.bulkPut(payload.reviews);
      if (payload.savedPresets?.length) await db.savedPresets.bulkPut(payload.savedPresets);
      if (media?.length) await db.media.bulkPut(media);
    }
  );
}

export async function seedSampleDeck(profileId: string): Promise<Deck> {
  let deckTitle = "Getting Started";
  const exists = await db.decks
    .where("profileId")
    .equals(profileId)
    .filter((d) => d.title.toLowerCase() === deckTitle.toLowerCase())
    .first();
  if (exists) {
    deckTitle = `Getting Started (${Math.floor(Math.random() * 90 + 10)})`;
  }

  const deck = await createDeck({
    profileId,
    title: deckTitle,
    description: "Sample flashcards demonstrating Markdown, code blocks, math, cloze, and SM-2 study.",
  });

  const sampleCards: Array<{
    question: string;
    answer: string;
    tags: string[];
    cardType?: CardType;
    clozeIndex?: number;
  }> = [
    {
      question: "What is the **capital of Nepal**?",
      answer: "**Kathmandu** — located in the Kathmandu Valley in the foothills of the Himalayas.",
      tags: ["geography", "sample"],
    },
    {
      question:
        "The SM-2 algorithm starts every new card with an ease factor of {{c1::2.5}} and enforces a minimum floor of {{c2::1.3::lowest ease}}.",
      answer: "Default ease is 2.5; it never drops below 1.3.",
      tags: ["srs", "cloze", "sample"],
      cardType: "cloze",
      clozeIndex: 1,
    },
    {
      question: "Write the **quadratic formula** in math notation.",
      answer: "$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$",
      tags: ["math", "sample"],
    },
    {
      question: "What is the time complexity of **binary search** on a sorted array?",
      answer:
        "$O(\\log n)$ time and $O(1)$ iterative space.\n\n```ts\nfunction binarySearch(arr: number[], target: number) {\n  let l = 0, r = arr.length - 1;\n  while (l <= r) {\n    const mid = (l + r) >> 1;\n    if (arr[mid] === target) return mid;\n    arr[mid] < target ? (l = mid + 1) : (r = mid - 1);\n  }\n  return -1;\n}\n```",
      tags: ["algorithms", "code", "sample"],
    },
    {
      question: "Which keyboard shortcuts control a **study session**?",
      answer:
        "| Key | Action |\n| :--- | :--- |\n| `Space` / `Enter` | Show answer |\n| `1` – `4` | Rate Again / Hard / Good / Easy |\n| `Ctrl+Z` | Undo last review |\n| `E` | Edit card |\n| `S` | Suspend card |",
      tags: ["shortcuts", "sample"],
    },
  ];

  const base = Date.now();
  await db.cards.bulkAdd(
    sampleCards.map((sc, i) => ({
      id: crypto.randomUUID(),
      profileId,
      deckId: deck.id,
      question: sc.question,
      answer: sc.answer,
      tags: sc.tags,
      isStarred: i === 0,
      suspended: false,
      cardType: sc.cardType ?? "basic",
      clozeIndex: sc.clozeIndex,
      ...createInitialCardFields(base + i),
      createdAt: base + i,
      updatedAt: base + i,
    }))
  );

  return deck;
}

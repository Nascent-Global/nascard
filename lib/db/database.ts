import Dexie, { type Table } from "dexie";
import type { BackupPayload, Card, Deck, Profile, Rating, ReviewLog } from "./types";
import { createInitialCardFields, scheduleCard } from "@/lib/srs/sm2";

export class NascardDB extends Dexie {
  profiles!: Table<Profile, string>;
  decks!: Table<Deck, string>;
  cards!: Table<Card, string>;
  reviews!: Table<ReviewLog, string>;

  constructor() {
    super("nascard-db");
    this.version(1).stores({
      profiles: "id, name, createdAt",
      decks: "id, profileId, [profileId+title], createdAt",
      cards: "id, profileId, deckId, state, due, suspended, isStarred, *tags, [deckId+state]",
      reviews: "id, profileId, deckId, cardId, reviewedAt, [profileId+reviewedAt], [deckId+reviewedAt]",
    });
  }
}

export const db = new NascardDB();

export const DEFAULT_PROFILE_LIMITS = {
  dailyNewLimit: 20,
  dailyReviewLimit: 200,
  dayRolloverHour: 4,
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
  updates: Partial<Pick<Profile, "dailyNewLimit" | "dailyReviewLimit" | "dayRolloverHour" | "name">>
): Promise<void> {
  await db.profiles.update(id, { ...updates, updatedAt: Date.now() });
}

export async function deleteProfile(id: string): Promise<void> {
  const total = await db.profiles.count();
  if (total <= 1) {
    throw new Error("You must keep at least one profile");
  }
  await db.transaction("rw", db.profiles, db.decks, db.cards, db.reviews, async () => {
    await db.reviews.where("profileId").equals(id).delete();
    await db.cards.where("profileId").equals(id).delete();
    await db.decks.where("profileId").equals(id).delete();
    await db.profiles.delete(id);
  });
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
  const title = params.title.trim();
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
    const trimmed = updates.title.trim();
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
}): Promise<Card> {
  const question = params.question.trim();
  const answer = params.answer.trim();
  if (!question) throw new Error("Front content is required");
  if (!answer) throw new Error("Back content is required");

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
    ...createInitialCardFields(now),
    createdAt: now,
    updatedAt: now,
  };
  await db.cards.add(card);
  return card;
}

export async function updateCard(
  id: string,
  updates: Partial<Pick<Card, "deckId" | "question" | "answer" | "tags" | "isStarred" | "suspended">>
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
}): Promise<{ previousCard: Card; nextCard: Card; reviewLog: ReviewLog }> {
  const now = params.now ?? Date.now();
  const previousCard: Card = { ...params.card, tags: [...params.card.tags] };
  const result = scheduleCard(params.card, params.rating, now);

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

  return { previousCard, nextCard: result.nextCard, reviewLog };
}

export async function undoReview(previousCard: Card, reviewLogId: string): Promise<void> {
  await db.transaction("rw", db.cards, db.reviews, async () => {
    await db.cards.put(previousCard);
    await db.reviews.delete(reviewLogId);
  });
}

// ---------------------------------------------------------------------------
// Backup / Reset / Sample Data
// ---------------------------------------------------------------------------

export async function resetAllData(): Promise<Profile> {
  await db.transaction("rw", db.profiles, db.decks, db.cards, db.reviews, async () => {
    await db.reviews.clear();
    await db.cards.clear();
    await db.decks.clear();
    await db.profiles.clear();
  });
  return ensureDefaultProfile();
}

export async function exportDatabasePayload(): Promise<BackupPayload> {
  const [profiles, decks, cards, reviews] = await Promise.all([
    db.profiles.toArray(),
    db.decks.toArray(),
    db.cards.toArray(),
    db.reviews.toArray(),
  ]);
  return {
    version: 1,
    app: "nascard",
    exportedAt: new Date().toISOString(),
    profiles,
    decks,
    cards,
    reviews,
  };
}

export async function restoreDatabasePayload(
  payload: BackupPayload,
  mode: "replace" | "merge"
): Promise<void> {
  await db.transaction("rw", db.profiles, db.decks, db.cards, db.reviews, async () => {
    if (mode === "replace") {
      await db.reviews.clear();
      await db.cards.clear();
      await db.decks.clear();
      await db.profiles.clear();
    }
    if (payload.profiles.length > 0) await db.profiles.bulkPut(payload.profiles);
    if (payload.decks.length > 0) await db.decks.bulkPut(payload.decks);
    if (payload.cards.length > 0) await db.cards.bulkPut(payload.cards);
    if (payload.reviews.length > 0) await db.reviews.bulkPut(payload.reviews);
  });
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
    description: "Sample flashcards demonstrating Markdown, code blocks, math, and SM-2 study.",
  });

  const sampleCards: Array<{ question: string; answer: string; tags: string[] }> = [
    {
      question: "What is the **capital of Nepal**?",
      answer: "**Kathmandu** — located in the Kathmandu Valley in the foothills of the Himalayas.",
      tags: ["geography", "sample"],
    },
    {
      question: "What is the **SM-2 algorithm** used for in Anki?",
      answer:
        "SM-2 is a **spaced repetition** algorithm that adjusts review intervals based on your recall rating (`Again`, `Hard`, `Good`, `Easy`) and each card's **ease factor** (starting at `2.5`, minimum `1.3`).",
      tags: ["srs", "sample"],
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
      ...createInitialCardFields(base + i),
      createdAt: base + i,
      updatedAt: base + i,
    }))
  );

  return deck;
}

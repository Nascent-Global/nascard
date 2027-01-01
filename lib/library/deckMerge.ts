import { db, ensureSubjects, toDeckName } from "@/lib/db/database";
import { collectReferencedMediaIds } from "@/lib/db/mediaGc";
import { rowsWhere } from "@/lib/db/read";
import type { Card, Deck, MediaAsset, ReviewLog, StudyDirectory } from "@/lib/db/types";
import { isDeckOrDescendantTitle } from "@/lib/srs/deckTree";
import { canonicalJson, DeckFileError, type DeckContent } from "./deckFile";

/**
 * Two devices that merge each other's deck file must end up with exactly the same content, or
 * they would overwrite the file in turns forever. So every choice here depends only on the data:
 * never on the current time, or on which copy is the local one.
 */

function withoutProfile<T extends { profileId: string }>(row: T): Omit<T, "profileId"> {
  const { profileId: _, ...rest } = row;
  return rest;
}

/** The later change wins. The text decides a tie, so both devices pick the same copy. */
function outranks(a: { updatedAt: number }, b: { updatedAt: number }): boolean {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt;
  const text = (row: object) => canonicalJson({ ...row, profileId: undefined });
  return text(a) > text(b);
}

function uniqueTitle(title: string, decks: Iterable<Deck>): string {
  const taken = new Set(Array.from(decks, (d) => d.title.toLowerCase()));
  if (!taken.has(title.toLowerCase())) return title;
  let n = 2;
  while (taken.has(`${title} (${n})`.toLowerCase())) n++;
  return `${title} (${n})`;
}

export interface DeckSnapshot {
  content: DeckContent;
  /** Images and audio the cards use, as far as they are on this device */
  media: Array<{ id: string; size: number }>;
}

/** The reviews of these cards. They are found by deck, which is much faster than card by card. */
async function readReviews(cards: Card[], deckIds: Iterable<string>): Promise<ReviewLog[]> {
  const found = new Map(cards.map((c): [string, ReviewLog[]] => [c.id, []]));
  for (const review of await rowsWhere(db.reviews, "deckId", deckIds)) {
    found.get(review.cardId)?.push(review);
  }
  // Older versions could leave the reviews of a moved card in its former deck
  const incomplete = cards.filter((c) => found.get(c.id)!.length < c.reps).map((c) => c.id);
  for (const id of incomplete) found.set(id, []);
  for (const review of await rowsWhere(db.reviews, "cardId", incomplete)) {
    found.get(review.cardId)?.push(review);
  }
  return [...found.values()].flat();
}

/** Everything that belongs in the deck file. */
export async function readDeckContent(deckId: string): Promise<DeckSnapshot> {
  return db.transaction("r", [db.decks, db.cards, db.reviews, db.deletions, db.media], async () => {
    const root = await db.decks.get(deckId);
    if (!root) throw new Error("Deck not found");
    const profileDecks = await db.decks.where("profileId").equals(root.profileId).toArray();
    const decks = profileDecks.filter((d) => isDeckOrDescendantTitle(d.title, root.title));
    const deckIds = decks.map((d) => d.id);
    const cards = await rowsWhere(db.cards, "deckId", deckIds);
    const reviews = await readReviews(cards, deckIds);
    const deletions = await db.deletions.where("deckId").equals(deckId).toArray();
    const media = await db.media.bulkGet([...collectReferencedMediaIds(cards)]);
    return {
      content: {
        deckId,
        decks: decks.map(withoutProfile),
        cards: cards.map(withoutProfile),
        reviews: reviews.map(({ deckId: _, ...review }) => withoutProfile(review)),
        deletions: deletions.map(({ id, deletedAt }) => ({ id, deletedAt })),
      },
      media: media.flatMap((asset) => (asset ? [{ id: asset.id, size: asset.data.size }] : [])),
    };
  });
}

/** Gives a directory without a deck file its deck: the one with its name, or a new one. */
export async function attachDeck(directoryId: string): Promise<void> {
  await db.transaction("rw", db.directories, db.decks, async () => {
    const directory = await db.directories.get(directoryId);
    if (!directory) return;
    const decks = await db.decks.where("profileId").equals(directory.profileId).toArray();
    if (decks.some((d) => d.id === directory.deckId)) return;

    const linked = new Set((await db.directories.toArray()).map((d) => d.deckId));
    const title = toDeckName(directory.name);
    const now = Date.now();
    let deck = decks.find((d) => d.title.toLowerCase() === title.toLowerCase());
    if (!deck || linked.has(deck.id)) {
      deck = {
        id: crypto.randomUUID(),
        profileId: directory.profileId,
        title: uniqueTitle(title, decks),
        description: "",
        createdAt: now,
        updatedAt: now,
      };
      await db.decks.add(deck);
    }
    await db.directories.update(directoryId, { deckId: deck.id, updatedAt: now });
  });
}

/** Merges a deck file into the app database, and links its deck to the directory. */
export async function mergeDeckContent(
  directoryId: string,
  file: DeckContent,
  media: MediaAsset[]
): Promise<void> {
  await db.transaction("rw", db.tables, async () => {
    const directory = await db.directories.get(directoryId);
    if (!directory) return;
    const { profileId } = directory;
    const before = await db.decks.where("profileId").equals(profileId).toArray();
    const decks = new Map(before.map((d) => [d.id, d]));

    const known = await db.decks.bulkGet(file.decks.map((d) => d.id));
    if (known.some((d) => d && d.profileId !== profileId)) {
      throw new DeckFileError("other_profile");
    }

    // --- Which deck is the root? ---
    const localRoot = directory.deckId ? decks.get(directory.deckId) : undefined;
    const fileRoot = file.decks.find((d) => d.id === file.deckId)!;
    let rootId = file.deckId;
    if (localRoot && localRoot.id !== file.deckId) {
      // Two devices can both have made the first file for one folder. Anything else is a mistake,
      // such as locating the folder of another subject.
      if (localRoot.title.toLowerCase() !== fileRoot.title.toLowerCase()) {
        throw new DeckFileError("other_deck");
      }
      rootId = localRoot.id < file.deckId ? localRoot.id : file.deckId;
    }
    const rootIds = new Set([rootId, file.deckId, ...(localRoot ? [localRoot.id] : [])]);

    // --- Deletions of both sides ---
    const deletions = new Map<string, number>();
    const addDeletion = (id: string, deletedAt: number) => {
      if (deletedAt > (deletions.get(id) ?? -1)) deletions.set(id, deletedAt);
    };
    for (const d of await db.deletions.where("deckId").anyOf([...rootIds]).toArray()) {
      addDeletion(d.id, d.deletedAt);
    }
    for (const d of file.deletions) addDeletion(d.id, d.deletedAt);
    for (const id of rootIds) deletions.delete(id);
    const isGone = (row: { id: string; updatedAt: number }) =>
      (deletions.get(row.id) ?? -1) >= row.updatedAt;

    // --- Decks ---
    const others = (await db.directories.toArray()).filter((d) => d.id !== directoryId);
    /** Decks of other directories must never disappear */
    const linkedElsewhere = new Set(others.flatMap((d) => (d.deckId ? [d.deckId] : [])));
    const own = new Set(
      localRoot
        ? before.filter((d) => isDeckOrDescendantTitle(d.title, localRoot.title)).map((d) => d.id)
        : []
    );
    const scopeBefore = new Set(own);
    for (const row of file.decks) {
      if (isGone(row)) continue;
      own.add(row.id);
      const incoming: Deck = { ...row, profileId };
      const current = decks.get(row.id);
      if (!current || outranks(incoming, current)) decks.set(row.id, incoming);
    }
    for (const id of scopeBefore) {
      const deck = decks.get(id)!;
      if (!isGone(deck)) continue;
      if (linkedElsewhere.has(id)) {
        decks.set(id, { ...deck, updatedAt: deletions.get(id)! + 1 });
      } else {
        decks.delete(id);
        own.delete(id);
      }
    }

    const change = (deck: Deck, title: string) =>
      decks.set(deck.id, { ...deck, title, updatedAt: deck.updatedAt + 1 });

    const sameTitle = (a: Deck, b: Deck) => a.title.toLowerCase() === b.title.toLowerCase();
    let root = decks.get(rootId)!;
    const taken = [...decks.values()].some(
      (d) => !rootIds.has(d.id) && linkedElsewhere.has(d.id) && sameTitle(d, root)
    );
    const mergedTitle = root.title;
    if (taken) {
      change(root, uniqueTitle(root.title, decks.values()));
      root = decks.get(rootId)!;
    }

    // Subdecks follow when the root was renamed on the other device
    const oldTitles = [mergedTitle, fileRoot.title, ...(localRoot ? [localRoot.title] : [])];
    for (const id of own) {
      const deck = decks.get(id);
      if (!deck || id === rootId || isDeckOrDescendantTitle(deck.title, root.title)) continue;
      const old = oldTitles.find((title) => isDeckOrDescendantTitle(deck.title, title));
      if (old !== undefined) change(deck, root.title + deck.title.slice(old.length));
    }

    // Decks with the same title become one, as titles have to be unique
    const inScope = () =>
      [...decks.values()].filter((d) => isDeckOrDescendantTitle(d.title, root.title));
    const absorbed = new Map<string, string>();
    for (const deck of inScope()) {
      const group = [...decks.values()].filter((d) => sameTitle(d, deck));
      if (group.length < 2) continue;
      const rank = (d: Deck) => (d.id === rootId ? 0 : linkedElsewhere.has(d.id) ? 1 : 2);
      const [keep, ...rest] = group.sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1));
      for (const loser of rest) {
        if (linkedElsewhere.has(loser.id) && !rootIds.has(loser.id)) {
          change(loser, uniqueTitle(loser.title, decks.values()));
          continue;
        }
        decks.delete(loser.id);
        absorbed.set(loser.id, keep.id);
        addDeletion(loser.id, loser.updatedAt);
      }
    }

    const scopeAfter = new Set(inScope().map((d) => d.id));
    const oldDecks = new Map(before.map((d) => [d.id, d]));
    await db.decks.bulkPut([...decks.values()].filter((d) => oldDecks.get(d.id) !== d));
    await db.decks.bulkDelete(before.filter((d) => !decks.has(d.id)).map((d) => d.id));
    for (const [from, to] of absorbed) {
      await db.directories.where("deckId").equals(from).modify({ deckId: to });
      await db.savedPresets.filter((p) => p.deckId === from).modify({ deckId: to });
    }
    await ensureSubjects(profileId);

    // --- Cards ---
    const inside = new Set([...scopeBefore, ...scopeAfter, ...absorbed.keys()]);
    const localCards = [
      ...(await rowsWhere(db.cards, "deckId", inside)),
      ...(await db.cards.bulkGet(file.cards.map((c) => c.id))).filter((c) => c !== undefined),
    ];
    const oldCards = new Map(localCards.map((c) => [c.id, c]));
    const cards = new Map(oldCards);
    for (const row of file.cards) {
      if (isGone(row)) continue;
      const incoming: Card = { ...row, profileId };
      const current = cards.get(row.id);
      if (!current || outranks(incoming, current)) cards.set(row.id, incoming);
    }
    const goneCards: string[] = [];
    for (const [id, card] of cards) {
      const target = absorbed.get(card.deckId);
      if ((inside.has(card.deckId) || !decks.has(card.deckId)) && isGone(card)) {
        cards.delete(id);
        goneCards.push(id);
      } else if (target) {
        cards.set(id, { ...card, deckId: target, updatedAt: card.updatedAt + 1 });
      } else if (!decks.has(card.deckId)) {
        // Changed here after its subdeck was deleted there
        cards.set(id, { ...card, deckId: rootId });
      }
    }
    await db.cards.bulkPut([...cards.values()].filter((c) => oldCards.get(c.id) !== c));
    await db.cards.bulkDelete(goneCards);
    await db.reviews.where("cardId").anyOf(goneCards).delete();

    // What was moved elsewhere on this device has to leave the file as well
    for (const { id } of file.decks) {
      const deck = decks.get(id);
      if (deck && !scopeAfter.has(id)) addDeletion(id, deck.updatedAt);
    }
    for (const { id } of file.cards) {
      const card = cards.get(id);
      if (card && !scopeAfter.has(card.deckId)) addDeletion(id, card.updatedAt);
    }

    // --- Reviews ---
    const scopeCards = new Map(
      [...cards].filter(([, card]) => scopeAfter.has(card.deckId))
    );
    const incomingReviews = file.reviews.filter((r) => scopeCards.has(r.cardId));
    const existing = await db.reviews.bulkGet(incomingReviews.map((r) => r.id));
    await db.reviews.bulkPut(
      incomingReviews
        .filter((_, i) => !existing[i])
        .map((r) => ({ ...r, profileId, deckId: scopeCards.get(r.cardId)!.deckId }))
    );
    const reviews = await readReviews([...scopeCards.values()], [...inside, ...scopeAfter]);
    await db.reviews.bulkDelete(reviews.filter((r) => deletions.has(r.id)).map((r) => r.id));
    await db.reviews.bulkPut(
      reviews.flatMap((r) => {
        const { deckId } = scopeCards.get(r.cardId)!;
        return deletions.has(r.id) || r.deckId === deckId ? [] : [{ ...r, deckId }];
      })
    );

    // --- The rest ---
    await db.media.bulkPut(media);
    await db.deletions.where("deckId").anyOf([...rootIds]).delete();
    await db.deletions.bulkPut(
      Array.from(deletions, ([id, deletedAt]) => ({ deckId: rootId, id, deletedAt }))
    );
    if (directory.deckId !== rootId) {
      const changes: Partial<StudyDirectory> = { deckId: rootId, updatedAt: Date.now() };
      await db.directories.update(directoryId, changes);
    }
  });
}

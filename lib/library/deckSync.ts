import Dexie from "dexie";
import { changedIds } from "@/lib/db/changes";
import { db } from "@/lib/db/database";
import type { DeckFileProblem, DeckFileState } from "@/lib/db/types";
import { LibraryError, readFile, readDeckStamp, writeDeckFile, type DeckStamp } from "./client";
import { buildDeckFile, DECK_FILE, DeckFileError, hashContent, openDeckFile } from "./deckFile";
import { attachDeck, mergeDeckContent, readDeckContent } from "./deckMerge";
import { getDeckAndDescendantIds } from "@/lib/srs/deckTree";
import { joinPath } from "./paths";

const MB = 1024 * 1024;
const MAX_FILE_BYTES = 300 * MB;
/** Android receives files as a list of numbers, which takes far more memory */
const maxMediaBytes = () =>
  typeof navigator !== "undefined" && /Android/.test(navigator.userAgent) ? 20 * MB : 200 * MB;

/** The file can change between reading and writing, when another program syncs the folder */
const ATTEMPTS = 3;

const sameStamp = (a: DeckStamp | null | undefined, b: DeckStamp | null | undefined) =>
  a?.size === b?.size && a?.modified === b?.modified;

/** Directories whose deck did not change since their last sync, so it need not be read again */
const unchanged = new Map<string, { deckId: string }>();
/** Changes that `unchanged` does not take into account yet */
const changes = { anywhere: false, cards: new Set<string>(), reviews: new Set<string>() };
let isWatching = false;

function watchChanges() {
  if (isWatching) return;
  isWatching = true;
  Dexie.on("storagemutated", (parts: object) => {
    // Rare, and hard to trace back to one directory. Whatever leaves a deck adds a deletion.
    const others = ["decks", "deletions", "directories", "media"];
    if (others.some((table) => changedIds(parts, table))) changes.anywhere = true;
    for (const table of ["cards", "reviews"] as const) {
      const ids = changedIds(parts, table);
      if (ids === "all") changes.anywhere = true;
      else ids?.forEach((id) => changes[table].add(id));
    }
  });
}

async function applyChanges(): Promise<void> {
  const { anywhere } = changes;
  const [cardIds, reviewIds] = [[...changes.cards], [...changes.reviews]];
  changes.anywhere = false;
  changes.cards.clear();
  changes.reviews.clear();
  if (unchanged.size === 0 || (!anywhere && cardIds.length + reviewIds.length === 0)) return;

  const rows = anywhere
    ? []
    : [...(await db.cards.bulkGet(cardIds)), ...(await db.reviews.bulkGet(reviewIds))];
  if (anywhere || rows.includes(undefined)) {
    unchanged.clear();
    return;
  }
  const changedDecks = new Set(rows.map((row) => row!.deckId));
  const decks = await db.decks.toArray();
  for (const [id, { deckId: rootId }] of [...unchanged]) {
    const root = decks.find((d) => d.id === rootId);
    const own = decks.filter((d) => d.profileId === root?.profileId);
    if (!root || getDeckAndDescendantIds(own, root.id).some((deckId) => changedDecks.has(deckId))) {
      unchanged.delete(id);
    }
  }
}

function toProblem(err: unknown): DeckFileProblem {
  if (err instanceof DeckFileError) return err.problem;
  if (err instanceof LibraryError && err.code === "not_found") return "not_found";
  if (err instanceof LibraryError && err.code === "too_large") return "unreadable";
  console.error("Deck file could not be synced:", err);
  return "failed";
}

async function saveState(id: string, state: Omit<DeckFileState, "id">): Promise<void> {
  // The directory may have been removed in the meantime
  await db.transaction("rw", db.directories, db.deckFiles, async () => {
    if (await db.directories.get(id)) await db.deckFiles.put({ id, ...state });
  });
}

/** Returns false when the file changed while this was running. */
async function syncOnce(id: string, replaceFile: boolean): Promise<boolean> {
  const directory = await db.directories.get(id);
  if (!directory) return true;
  const { rootId, path } = directory;
  const state = await db.deckFiles.get(id);
  const stamp = await readDeckStamp(rootId, path);

  let inFile = { hash: state?.hash, mediaIds: state?.mediaIds ?? [] };
  const isKnown = directory.deckId && state?.hash && sameStamp(state.stamp, stamp);
  if (stamp && isKnown && !state.problem && !replaceFile && unchanged.has(id)) return true;

  // 1. Take over what is new in the file
  if (stamp && !isKnown && !replaceFile) {
    const file = await openDeckFile(await readFile(rootId, joinPath(path, DECK_FILE), MAX_FILE_BYTES));
    try {
      const existing = new Set(await db.media.where("id").anyOf(file.mediaIds).primaryKeys());
      const missing = file.readMedia(file.mediaIds.filter((mediaId) => !existing.has(mediaId)));
      await mergeDeckContent(id, file.content, missing);
      inFile = { hash: file.hash, mediaIds: file.mediaIds };
    } finally {
      file.close();
    }
  }

  // 2. Write the file when it is not the same
  await attachDeck(id);
  const deckId = (await db.directories.get(id))?.deckId;
  if (!deckId) return true;
  const { content, media } = await readDeckContent(deckId);
  const isSaved = () => unchanged.set(id, { deckId });
  const hash = await hashContent(content);
  const withoutMedia = media.reduce((sum, m) => sum + m.size, 0) > maxMediaBytes();
  const mediaIds = withoutMedia ? [] : media.map((m) => m.id);
  const stored = new Set(inFile.mediaIds);

  if (stamp && !replaceFile && hash === inFile.hash && mediaIds.every((m) => stored.has(m))) {
    if (!isKnown || state?.problem) {
      await saveState(id, {
        stamp, hash, mediaIds: inFile.mediaIds, savedAt: Date.now(),
        withoutMedia: withoutMedia && !media.every((m) => stored.has(m.id)),
      });
    }
    isSaved();
    return true;
  }

  const assets = (await db.media.bulkGet(mediaIds)).filter((asset) => asset !== undefined);
  const bytes = await buildDeckFile(content, assets);
  try {
    const written = await writeDeckFile(rootId, path, stamp, bytes);
    await saveState(id, { stamp: written, hash, mediaIds, savedAt: Date.now(), withoutMedia });
    isSaved();
  } catch (err) {
    if (err instanceof LibraryError && err.code === "changed") return false;
    if (err instanceof LibraryError && err.code === "no_access") {
      await saveState(id, { ...state, stamp: stamp ?? undefined, ...inFile, problem: "read_only" });
      return true;
    }
    throw err;
  }
  return true;
}

async function sync(id: string, replaceFile: boolean): Promise<void> {
  try {
    watchChanges();
    await applyChanges();
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      if (await syncOnce(id, replaceFile)) return;
    }
    // Something else keeps writing. The next sync tries again.
  } catch (err) {
    const problem = toProblem(err);
    // The subject can be studied anyway. Its folder is there, only the file is no use.
    if (problem === "unreadable" || problem === "newer_version") await attachDeck(id);
    const state = await db.deckFiles.get(id);
    if (state?.problem !== problem) await saveState(id, { ...state, problem });
  }
}

/** One at a time, as two directories can share a deck */
let queue: Promise<void> = Promise.resolve();

/** Never rejects: problems are kept in `db.deckFiles` and shown in the directory options. */
export function syncDirectory(id: string, options?: { replaceFile?: boolean }): Promise<void> {
  queue = queue
    .then(() => sync(id, options?.replaceFile ?? false))
    .catch((err) => console.error("Sync failed:", err));
  return queue;
}

/** The whole file is written every time, so large ones wait until the user leaves the app */
const LARGE_FILE_BYTES = 20 * MB;

export async function syncAllDirectories(options?: { skipLarge?: boolean }): Promise<void> {
  const large = options?.skipLarge
    ? await db.deckFiles.filter((f) => (f.stamp?.size ?? 0) > LARGE_FILE_BYTES).primaryKeys()
    : [];
  const all = await db.directories.toCollection().primaryKeys();
  const ids = all.filter((id) => !large.includes(id));
  await Promise.all(ids.map((id) => syncDirectory(id)));
}

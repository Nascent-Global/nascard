import type { Database } from "sql.js";
import { z } from "zod";
import type { Card, Deck, Deletion, MediaAsset, ReviewLog } from "@/lib/db/types";
import { loadSqlJs } from "@/lib/io/sqlJs";
import {
  BackupMediaSchema,
  CardRecordSchema,
  DeckRecordSchema,
  ReviewLogRecordSchema,
} from "@/lib/schemas/schema";

/**
 * The deck of a directory as one SQLite file inside that folder. The app database stays the
 * working copy; see deckSync.ts. The native side only ever writes a file with this name.
 */
export const DECK_FILE = "nascard.sqlite";

/** Raise it when an older version of the app could no longer read or keep everything */
const FORMAT_VERSION = 1;

/** Profiles differ between devices, so they are left out. Reviews follow their card. */
export type FileDeck = Omit<Deck, "profileId">;
export type FileCard = Omit<Card, "profileId">;
export type FileReview = Omit<ReviewLog, "profileId" | "deckId">;
export type FileDeletion = Omit<Deletion, "deckId">;

export interface DeckContent {
  /** The deck of the directory. The others are its subdecks. */
  deckId: string;
  decks: FileDeck[];
  cards: FileCard[];
  reviews: FileReview[];
  deletions: FileDeletion[];
}

export interface OpenDeckFile {
  content: DeckContent;
  hash: string;
  mediaIds: string[];
  readMedia: (ids: string[]) => MediaAsset[];
  close: () => void;
}

export class DeckFileError extends Error {
  constructor(readonly problem: "unreadable" | "newer_version" | "other_deck" | "other_profile") {
    super(`Deck file: ${problem}`);
  }
}

const TABLES = {
  decks: DeckRecordSchema.omit({ profileId: true }),
  cards: CardRecordSchema.omit({ profileId: true }),
  reviews: ReviewLogRecordSchema.omit({ profileId: true, deckId: true }),
  deletions: z.object({ id: z.string().min(1), deletedAt: z.number() }),
};

/** The same content always gives the same text, whatever order it was stored in */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v
  );
}

function sortedById<T extends { id: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
}

export async function hashContent(content: DeckContent): Promise<string> {
  const text = canonicalJson([
    content.deckId,
    sortedById(content.decks),
    sortedById(content.cards),
    sortedById(content.reviews),
    sortedById(content.deletions),
  ]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function buildDeckFile(
  content: DeckContent,
  media: MediaAsset[]
): Promise<Uint8Array<ArrayBuffer>> {
  const sql = await loadSqlJs();
  const hash = await hashContent(content);
  // Read before the database is open: nothing may be awaited while it holds memory
  const files = await Promise.all(
    media.map(async ({ data, ...info }) => ({ info, bytes: new Uint8Array(await data.arrayBuffer()) }))
  );

  const file = new sql.Database();
  try {
    file.run("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    file.run("CREATE TABLE media (id TEXT PRIMARY KEY, info TEXT NOT NULL, data BLOB NOT NULL)");
    file.run("BEGIN");
    const meta = { format: String(FORMAT_VERSION), deckId: content.deckId, hash };
    for (const [key, value] of Object.entries(meta)) {
      file.run("INSERT INTO meta VALUES (?, ?)", [key, value]);
    }
    for (const table of Object.keys(TABLES) as Array<keyof typeof TABLES>) {
      file.run(`CREATE TABLE ${table} (id TEXT PRIMARY KEY, data TEXT NOT NULL)`);
      const insert = file.prepare(`INSERT INTO ${table} VALUES (?, ?)`);
      for (const row of content[table]) insert.run([row.id, canonicalJson(row)]);
      insert.free();
    }
    for (const { info, bytes } of files) {
      file.run("INSERT INTO media VALUES (?, ?, ?)", [info.id, canonicalJson(info), bytes]);
    }
    file.run("COMMIT");
    return new Uint8Array(file.export());
  } finally {
    file.close();
  }
}

function column(file: Database, query: string): unknown[] {
  return file.exec(query)[0]?.values.map((row) => row[0]) ?? [];
}

/** Call `close` when done, or the file stays in memory. */
export async function openDeckFile(bytes: Uint8Array): Promise<OpenDeckFile> {
  const sql = await loadSqlJs();
  let file: Database | null = null;
  try {
    file = new sql.Database(bytes);
    const open = file;
    const meta = new Map(open.exec("SELECT key, value FROM meta")[0]?.values as [string, string][]);
    if (Number(meta.get("format")) > FORMAT_VERSION) throw new DeckFileError("newer_version");

    const read = <S extends z.ZodType>(table: string, schema: S): z.infer<S>[] =>
      column(open, `SELECT data FROM ${table}`).map((data) =>
        schema.parse(JSON.parse(String(data)))
      );
    const deckId = z.string().min(1).parse(meta.get("deckId"));
    const content: DeckContent = {
      deckId,
      decks: read("decks", TABLES.decks),
      cards: read("cards", TABLES.cards),
      reviews: read("reviews", TABLES.reviews),
      deletions: read("deletions", TABLES.deletions),
    };
    if (!content.decks.some((d) => d.id === deckId)) throw new Error("The deck itself is missing");

    return {
      content,
      hash: meta.get("hash") ?? "",
      mediaIds: column(open, "SELECT id FROM media").map(String),
      readMedia: (ids) =>
        ids.flatMap((id) => {
          const row = open.exec("SELECT info, data FROM media WHERE id = ?", [id])[0]?.values[0];
          if (!row) return [];
          const info = BackupMediaSchema.parse(JSON.parse(String(row[0])));
          return [{ ...info, data: new Blob([row[1] as Uint8Array<ArrayBuffer>], { type: info.mimeType }) }];
        }),
      close: () => open.close(),
    };
  } catch (err) {
    file?.close();
    if (err instanceof DeckFileError) throw err;
    console.warn("Deck file cannot be read:", err);
    throw new DeckFileError("unreadable");
  }
}

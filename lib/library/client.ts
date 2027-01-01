import { invoke, isTauri } from "@tauri-apps/api/core";
import type { DeckFileState } from "@/lib/db/types";

/** The commands in src-tauri/src/library. Nothing else in the app calls them. */

export interface FolderEntry {
  name: string;
  isDir: boolean;
  size: number;
  modified: number | null;
}

export interface PickedFolder {
  id: string;
  name: string;
  subfolders: string[];
}

export type LibraryErrorCode = "not_found" | "no_access" | "too_large" | "changed" | "other";

const MESSAGES: Record<LibraryErrorCode, string> = {
  not_found: "This file or folder is no longer there.",
  no_access: "Nascard is not allowed to open this.",
  too_large: "This file is too large to show here.",
  changed: "This file was changed by another program.",
  other: "Something went wrong while opening this.",
};

export class LibraryError extends Error {
  constructor(readonly code: LibraryErrorCode) {
    super(MESSAGES[code]);
  }
}

/** Folders can only be read by the installed app, and not on iPhone and iPad yet. */
export function canUseDirectories(): boolean {
  return isTauri() && !/iPhone|iPad/.test(navigator.userAgent);
}

async function call<T>(...args: Parameters<typeof invoke>): Promise<T> {
  const [command] = args;
  try {
    return await invoke<T>(...args);
  } catch (err) {
    if (typeof err === "string" && err in MESSAGES) throw new LibraryError(err as LibraryErrorCode);
    console.error(`${command} failed:`, err);
    throw new LibraryError("other");
  }
}

/** Returns null when the user closes the picker. */
export async function pickFolder(): Promise<PickedFolder | null> {
  const picked = await call<PickedFolder | null>("library_pick_folder");
  picked?.subfolders.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return picked;
}

/** Folders first, then files, both by name */
export function sortEntries(entries: FolderEntry[]): FolderEntry[] {
  return [...entries].sort(
    (a, b) =>
      Number(b.isDir) - Number(a.isDir) ||
      a.name.localeCompare(b.name, undefined, { numeric: true })
  );
}

export async function listFolder(rootId: string, path: string): Promise<FolderEntry[]> {
  return sortEntries(await call<FolderEntry[]>("library_list", { rootId, path }));
}

export async function readFile(
  rootId: string,
  path: string,
  maxBytes: number
): Promise<Uint8Array<ArrayBuffer>> {
  // An ArrayBuffer, or a plain list of numbers when the webview lacks the fast channel
  const data = await call<ArrayBuffer | number[]>("library_read", { rootId, path, maxBytes });
  return new Uint8Array(data);
}

export interface FileParts {
  size: number;
  /** From `start` up to `end`. Fails with "changed" when the file is no longer the same. */
  read: (start: number, end: number) => Promise<Uint8Array<ArrayBuffer>>;
}

/** The largest part that can be read at once */
const MAX_PART_BYTES = 16 * 1024 * 1024;

/** For large files that are only needed in part. */
export async function openFileParts(rootId: string, path: string): Promise<FileParts> {
  const expected = await call<DeckStamp>("library_file_stamp", { rootId, path });
  const readPart = async (start: number, end: number) =>
    new Uint8Array(
      await call<ArrayBuffer | number[]>("library_read_part", { rootId, path, expected, start, end })
    );
  return {
    size: expected.size,
    read: async (start, end) => {
      if (end - start <= MAX_PART_BYTES) return readPart(start, end);
      const bytes = new Uint8Array(end - start);
      for (let at = start; at < end; at += MAX_PART_BYTES) {
        bytes.set(await readPart(at, Math.min(end, at + MAX_PART_BYTES)), at - start);
      }
      return bytes;
    },
  };
}

export type DeckStamp = NonNullable<DeckFileState["stamp"]>;

/** Size and time of the deck file, or null when the folder has none. */
export function readDeckStamp(rootId: string, path: string): Promise<DeckStamp | null> {
  return call("library_deck_stamp", { rootId, path });
}

/**
 * Writes the deck file of a folder, the only file Nascard ever writes there. Fails with "changed"
 * when the file is no longer the one described by `expected`.
 */
export function writeDeckFile(
  rootId: string,
  path: string,
  expected: DeckStamp | null,
  bytes: Uint8Array
): Promise<DeckStamp> {
  // The bytes are the whole message, so the rest goes in a header, which only takes ASCII
  const target = JSON.stringify({ rootId, path, expected }).replace(
    /[^\x20-\x7e]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
  return call("library_write_deck", bytes, { headers: { target } });
}

export function openInDefaultApp(rootId: string, path: string): Promise<void> {
  return call("library_open_external", { rootId, path });
}

export async function rootLabels(): Promise<Map<string, string>> {
  const roots = await call<Array<{ id: string; label: string }>>("library_roots");
  return new Map(roots.map((root) => [root.id, root.label]));
}

export function forgetRoot(rootId: string): Promise<void> {
  return call("library_forget", { rootId });
}

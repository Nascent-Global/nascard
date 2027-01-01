import type { Deck, DeckCounts, StudyDirectory } from "@/lib/db/types";
import { canUseDirectories } from "./client";
import { flattenDeckTree, type DeckTreeNode } from "@/lib/srs/deckTree";

/** A top-level deck with its folder, or a topic: any deck below one */
export interface Subject {
  /** For addresses: the id of the deck, or of the directory as long as it has no deck */
  id: string;
  name: string;
  /** Null when the folder could not be opened yet, so its cards are unknown */
  deck: Deck | null;
  directory: StudyDirectory | null;
  counts: DeckCounts | null;
  waiting: number;
  /** From the subject down to the topic above this one. Empty for a subject. */
  parents: Array<{ id: string | null; name: string; hasFolder: boolean }>;
}

export const countWaiting = (counts: DeckCounts) =>
  counts.newCount + counts.learnCount + counts.dueCount;

/** Takes the id of a deck or of a directory. */
export function findSubject(
  id: string,
  tree: DeckTreeNode[],
  directories: StudyDirectory[]
): Subject | null {
  const byId = directories.find((d) => d.id === id);
  const deckId = byId ? byId.deckId : id;
  const nodes = flattenDeckTree(tree, new Set());
  const node = nodes.find((n) => n.deck && n.deck.id === deckId);
  const ofDeck = (deck: Deck | null) => directories.find((d) => deck && d.deckId === deck.id);
  const directory = byId ?? ofDeck(node?.deck ?? null) ?? null;
  if (!node) {
    if (!directory) return null;
    const { name } = directory;
    return { id: directory.id, name, deck: null, directory, counts: null, waiting: 0, parents: [] };
  }
  return {
    id: node.deck!.id,
    name: node.label,
    deck: node.deck,
    directory,
    counts: node.rolledCounts,
    waiting: countWaiting(node.rolledCounts),
    parents: nodes
      .filter((n) => node.path.startsWith(`${n.path}::`))
      .map((n) => ({
        id: n.deck?.id ?? null,
        name: n.label,
        hasFolder: Boolean(ofDeck(n.deck)),
      })),
  };
}

/** Directories that no deck in the tree stands for. They are listed on their own. */
export function directoriesWithoutDeck(
  tree: DeckTreeNode[],
  directories: StudyDirectory[]
): StudyDirectory[] {
  const free = new Set(flattenDeckTree(tree, new Set()).flatMap((n) => (n.deck ? [n.deck.id] : [])));
  // Each deck stands for one directory. A second one can only come from older versions.
  return directories.filter((d) => !d.deckId || !free.delete(d.deckId));
}

/** Topics use the folder of their subject, unless they have one of their own. */
export function canHaveFiles(subject: Subject): boolean {
  return canUseDirectories() && (subject.directory !== null || subject.parents.length === 0);
}

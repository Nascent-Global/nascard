import type { Deck, DeckCounts } from "@/lib/db/types";

export const DECK_PATH_SEPARATOR = "::";

export function getDeckLeafName(title: string): string {
  const parts = title.split(DECK_PATH_SEPARATOR);
  return parts[parts.length - 1]?.trim() || title;
}

export function getDeckParentPath(title: string): string | null {
  const parts = title.split(DECK_PATH_SEPARATOR);
  if (parts.length <= 1) return null;
  return parts.slice(0, -1).join(DECK_PATH_SEPARATOR);
}

/**
 * Returns true if `candidateTitle` is equal to `parentTitle` or a nested child under it.
 */
export function isDeckOrDescendantTitle(candidateTitle: string, parentTitle: string): boolean {
  if (candidateTitle === parentTitle) return true;
  return candidateTitle.startsWith(`${parentTitle}${DECK_PATH_SEPARATOR}`);
}

/**
 * Returns all deck IDs matching a root deck plus its nested subdecks (`::`).
 */
export function getDeckAndDescendantIds(allDecks: Deck[], rootDeckId: string): string[] {
  const root = allDecks.find((d) => d.id === rootDeckId);
  if (!root) return [rootDeckId];
  return allDecks
    .filter((d) => isDeckOrDescendantTitle(d.title, root.title))
    .map((d) => d.id);
}

export interface DeckTreeNode {
  /** Full `::` path */
  path: string;
  /** Short leaf label for display */
  label: string;
  /** Nesting depth (0 for top-level) */
  depth: number;
  /** Underlying real Deck record, or null for virtual intermediate group nodes */
  deck: Deck | null;
  /** Counts for this deck + all descendant decks */
  rolledCounts: DeckCounts;
  /** Own direct counts (0 if virtual) */
  ownCounts: DeckCounts;
  children: DeckTreeNode[];
}

const EMPTY_COUNTS: DeckCounts = {
  newCount: 0,
  learnCount: 0,
  dueCount: 0,
  totalCount: 0,
  suspendedCount: 0,
};

function addCounts(a: DeckCounts, b: DeckCounts): DeckCounts {
  return {
    newCount: a.newCount + b.newCount,
    learnCount: a.learnCount + b.learnCount,
    dueCount: a.dueCount + b.dueCount,
    totalCount: a.totalCount + b.totalCount,
    suspendedCount: a.suspendedCount + b.suspendedCount,
  };
}

/**
 * Builds a sorted hierarchical deck tree from flat decks using `::` as delimiter,
 * rolling up child counts into every ancestor node.
 */
export function buildDeckTree(
  entries: Array<{ deck: Deck; counts: DeckCounts }>
): DeckTreeNode[] {
  const nodeMap = new Map<string, DeckTreeNode>();
  const roots: DeckTreeNode[] = [];

  const sorted = [...entries].sort((a, b) => a.deck.title.localeCompare(b.deck.title));

  const ensureNode = (path: string, label: string, depth: number): DeckTreeNode => {
    let node = nodeMap.get(path);
    if (!node) {
      node = {
        path,
        label,
        depth,
        deck: null,
        rolledCounts: { ...EMPTY_COUNTS },
        ownCounts: { ...EMPTY_COUNTS },
        children: [],
      };
      nodeMap.set(path, node);
      if (depth === 0) {
        roots.push(node);
      } else {
        const parentPath = getDeckParentPath(path)!;
        const parent = nodeMap.get(parentPath);
        if (parent) parent.children.push(node);
      }
    }
    return node;
  };

  for (const { deck, counts } of sorted) {
    const parts = deck.title
      .split(DECK_PATH_SEPARATOR)
      .map((s) => s.trim())
      .filter(Boolean);
    let currentPath = "";
    for (let i = 0; i < parts.length; i++) {
      currentPath = i === 0 ? parts[i] : `${currentPath}${DECK_PATH_SEPARATOR}${parts[i]}`;
      const node = ensureNode(currentPath, parts[i], i);
      if (i === parts.length - 1) {
        node.deck = deck;
        node.ownCounts = { ...counts };
      }
    }
  }

  const computeRollup = (node: DeckTreeNode): DeckCounts => {
    let sum = { ...node.ownCounts };
    for (const child of node.children) {
      sum = addCounts(sum, computeRollup(child));
    }
    node.rolledCounts = sum;
    return sum;
  };

  for (const r of roots) computeRollup(r);
  return roots;
}

/**
 * Flattens a deck tree respecting which node paths are collapsed.
 */
export function flattenDeckTree(
  roots: DeckTreeNode[],
  collapsedPaths: Set<string>
): DeckTreeNode[] {
  const out: DeckTreeNode[] = [];
  const visit = (nodes: DeckTreeNode[]) => {
    for (const node of nodes) {
      out.push(node);
      if (node.children.length > 0 && !collapsedPaths.has(node.path)) {
        visit(node.children);
      }
    }
  };
  visit(roots);
  return out;
}

/**
 * First deck, in display order, that still has cards to study. A parent covers its subdecks,
 * so those are only considered when the parent itself has nothing left.
 */
export function findNextStudyDeck(
  roots: DeckTreeNode[],
  canStudy: (deck: Deck) => boolean
): Deck | null {
  for (const node of roots) {
    if (node.deck && canStudy(node.deck)) return node.deck;
    const inSubdecks = findNextStudyDeck(node.children, canStudy);
    if (inSubdecks) return inSubdecks;
  }
  return null;
}

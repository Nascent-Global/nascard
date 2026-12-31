import { db } from "./database";

/** Dexie keeps changed keys in a tree of ranges. From another tab it arrives as a plain object. */
interface RangeNode {
  from?: unknown;
  to?: unknown;
  l?: RangeNode | null;
  r?: RangeNode | null;
}

/**
 * The ids of changed rows in a table, from Dexie's `storagemutated` event. "all" when the event
 * does not name them one by one, as after a large import, and null when nothing changed.
 */
export function changedIds(parts: object, table: string): string[] | "all" | null {
  const byPart = parts as Record<string, RangeNode | undefined>;
  // Dexie's own way to say that anything may have changed
  if (byPart.all || byPart[""]) return "all";
  const root = byPart[`idb://${db.name}/${table}/`];
  if (!root) return null;

  const ids: string[] = [];
  const open: Array<RangeNode | null | undefined> = [root];
  while (open.length > 0) {
    const node = open.pop();
    if (!node || node.from === undefined) continue;
    if (typeof node.from !== "string" || node.from !== node.to) return "all";
    ids.push(node.from);
    open.push(node.l, node.r);
  }
  return ids.length > 0 ? ids : null;
}

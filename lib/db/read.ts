import type { Table } from "dexie";

/**
 * Rows whose index has one of these values. The same as `anyOf`, which walks through the rows one
 * by one. WebKit is up to 15 times faster when it reads them per value.
 */
export async function rowsWhere<T>(
  table: Table<T, string>,
  index: string,
  values: Iterable<string>
): Promise<T[]> {
  const groups = await Promise.all(
    Array.from(new Set(values), (value) => table.where(index).equals(value).toArray())
  );
  return groups.flat();
}

const CHUNK = 5000;

/** All rows of a large table, in parts, so that the app can react in between. */
export async function readWholeTable<T extends { id: string }>(
  table: Table<T, string>
): Promise<T[]> {
  const parts: T[][] = [];
  for (let last = ""; ; ) {
    const part = await table.where(":id").above(last).limit(CHUNK).toArray();
    parts.push(part);
    if (part.length < CHUNK) return parts.flat();
    last = part[part.length - 1].id;
  }
}

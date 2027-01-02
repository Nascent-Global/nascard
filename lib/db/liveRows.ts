import Dexie, { type Table } from "dexie";
import { changedIds } from "./changes";

export interface RowSource<T> {
  table: Table<T, string>;
  load: () => Promise<T[]>;
  /** Whether a changed row belongs in here */
  keep: (row: T) => boolean;
  sort?: (a: T, b: T) => number;
}

type Rows = Record<string, { id: string }>;
type Sources<R extends Rows> = { [K in keyof R]: RowSource<R[K]> };
export type Snapshot<R extends Rows> = { readonly [K in keyof R]: R[K][] };

/** With more changes than this, reading everything again is faster */
const MAX_SINGLE_READS = 1000;

/**
 * Rows kept in memory and up to date. Reading thousands of rows takes long in WebKit, so they are
 * read once, and after that only the ones that changed. Tables without changes keep their array.
 */
export class LiveRows<R extends Rows> {
  private snapshot: Snapshot<R> | undefined;
  private error: unknown;
  private rows = new Map<keyof R, Map<string, R[keyof R]>>();
  private pending = new Map<keyof R, Set<string> | "all">();
  private listeners = new Set<() => void>();
  /** A new object each time it starts, so that late reads of an earlier start are ignored */
  private session: { reading: boolean } | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly sources: Sources<R>,
    /** How long the rows stay in memory after their last use. Infinity is forever. */
    private readonly keepMs: number
  ) {}

  /** Undefined while loading */
  get = (): Snapshot<R> | undefined => {
    if (this.error) throw this.error;
    return this.snapshot;
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    clearTimeout(this.stopTimer);
    if (!this.session) this.start();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size > 0) return;
      clearTimeout(this.stopTimer);
      if (this.keepMs !== Infinity) this.stopTimer = setTimeout(this.stop, this.keepMs);
    };
  };

  /** Starts reading before anything shows the rows */
  preload = () => this.subscribe(() => {})();

  private start() {
    this.session = { reading: false };
    this.error = undefined;
    // Before the first read, so that no change in between is missed
    Dexie.on("storagemutated", this.onChange);
    for (const name of Object.keys(this.sources)) this.pending.set(name, "all");
    void this.read();
  }

  stop = () => {
    clearTimeout(this.stopTimer);
    Dexie.on.storagemutated.unsubscribe(this.onChange);
    this.session = null;
    this.snapshot = undefined;
    this.rows.clear();
    this.pending.clear();
  };

  private onChange = (parts: object) => {
    for (const name of Object.keys(this.sources)) {
      const ids = changedIds(parts, this.sources[name].table.name);
      const known = this.pending.get(name);
      if (!ids || known === "all") continue;
      if (ids === "all") this.pending.set(name, "all");
      else this.pending.set(name, new Set([...(known ?? []), ...ids]));
    }
    // The event comes from inside the transaction that made the change, which is over by now
    Dexie.ignoreTransaction(() => void this.read());
  };

  private async read() {
    const { session } = this;
    if (!session || session.reading) return;
    session.reading = true;
    try {
      while (this.pending.size > 0) {
        const batch = [...this.pending];
        this.pending.clear();
        const results = await Promise.all(
          batch.map(async ([name, changed]) => {
            const { table, load } = this.sources[name];
            if (changed === "all" || changed.size > MAX_SINGLE_READS) {
              return { name, ids: null, rows: await load() };
            }
            const ids = [...changed];
            return { name, ids, rows: await table.bulkGet(ids) };
          })
        );
        if (this.session !== session) return;
        const next = { ...this.snapshot } as { [K in keyof R]: R[K][] };
        for (const { name, ids, rows } of results) next[name] = this.apply(name, ids, rows);
        this.snapshot = next;
        this.listeners.forEach((listener) => listener());
      }
    } catch (err) {
      if (this.session !== session) return;
      this.stop();
      this.error = err;
      this.listeners.forEach((listener) => listener());
    } finally {
      session.reading = false;
    }
  }

  private apply<K extends keyof R>(
    name: K,
    ids: string[] | null,
    changed: Array<R[K] | undefined>
  ): R[K][] {
    const { keep, sort } = this.sources[name];
    const rows = ((ids && this.rows.get(name)) ?? new Map()) as Map<string, R[K]>;
    changed.forEach((row, i) => {
      if (row && keep(row)) rows.set(row.id, row);
      else if (ids) rows.delete(ids[i]);
    });
    this.rows.set(name, rows);
    return sort ? [...rows.values()].sort(sort) : [...rows.values()];
  }
}

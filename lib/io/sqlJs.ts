import type { SqlJsStatic } from "sql.js";

let promise: Promise<SqlJsStatic> | null = null;

/** SQLite for Anki files and the deck files of directories. Loaded once, on first use. */
export function loadSqlJs(): Promise<SqlJsStatic> {
  promise ??= import("sql.js").then(({ default: init }) =>
    // The name it asks for differs between its builds, but the file is the same.
    // Tests run without a web server, and find it on their own.
    init(typeof window === "undefined" ? undefined : { locateFile: () => "/sql-wasm.wasm" })
  );
  // A failed load must not block the next try
  promise.catch(() => (promise = null));
  return promise;
}

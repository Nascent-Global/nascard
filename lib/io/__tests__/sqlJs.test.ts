import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

it("serves the WASM file of the installed sql.js version", () => {
  const root = path.resolve(__dirname, "../../..");
  const served = readFileSync(path.join(root, "public/sql-wasm.wasm"));
  // Bundlers pick the browser build, tests the other one
  for (const name of ["sql-wasm-browser.wasm", "sql-wasm.wasm"]) {
    expect(served.equals(readFileSync(path.join(root, "node_modules/sql.js/dist", name)))).toBe(true);
  }
});

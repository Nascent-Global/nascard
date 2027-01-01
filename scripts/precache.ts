/** Runs after `next build`: tells the service worker which files to keep for offline use. */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildPrecacheList, injectPrecache } from "../lib/pwa/precache";

const outDir = path.resolve(__dirname, "../out");
const swPath = path.join(outDir, "sw.js");

const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) =>
    path.relative(outDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/")
  )
  .sort();

const source = readFileSync(swPath, "utf8");
const hash = createHash("sha256").update(source);
for (const file of files) {
  if (file !== "sw.js") hash.update(file).update(readFileSync(path.join(outDir, file)));
}

const list = buildPrecacheList(files);
writeFileSync(swPath, injectPrecache(source, hash.digest("hex").slice(0, 12), list));
console.log(`Offline: ${list.pages.length} pages and ${list.assets.length} files`);

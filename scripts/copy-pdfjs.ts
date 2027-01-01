/** Runs before `dev` and `build`: copies PDF.js into public/, so it works offline. */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const source = path.join(root, "node_modules/pdfjs-dist");
const target = path.join(root, "public/pdfjs");

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });

// The legacy build also runs in the older webviews of Linux and Android
for (const file of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
  cpSync(path.join(source, "legacy/build", file), path.join(target, file));
}
for (const folder of ["cmaps", "iccs", "standard_fonts", "wasm"]) {
  cpSync(path.join(source, folder), path.join(target, folder), { recursive: true });
}
cpSync(path.join(source, "LICENSE"), path.join(target, "LICENSE"));

// Only the text layer rules: the full stylesheet is for Mozilla's own viewer
const css = readFileSync(path.join(source, "web/pdf_viewer.css"), "utf8");
const textLayer = /^\.textLayer ?\{[\s\S]*?^\}/m.exec(css)?.[0];
if (!textLayer) throw new Error("PDF.js has no .textLayer styles any more");
writeFileSync(path.join(target, "text-layer.css"), `${textLayer}\n`);

/** The line in `public/sw.js` that the build replaces */
const PLACEHOLDER = 'const BUILD = { version: "dev", pages: [], assets: [] };';

/**
 * Files the website never asks for: leftovers, font formats every supported browser skips, and
 * the PDF viewer, which only the installed app uses
 */
const IGNORED = /^pdfjs\/|^(404\.html|sw\.js|(file|globe|next|vercel|window)\.svg)$|\.(ttf|woff|map)$/;

export interface PrecacheList {
  pages: string[];
  assets: string[];
}

/** Turns the files of a static export into the URLs the browser asks for. */
export function buildPrecacheList(files: string[]): PrecacheList {
  const pages: string[] = [];
  const assets: string[] = [];
  for (const file of [...files].sort()) {
    if (IGNORED.test(file)) continue;
    if (file.endsWith(".html")) {
      pages.push(`/${file.slice(0, -".html".length)}`.replace(/\/index$/, "/"));
    } else {
      assets.push(`/${file}`);
    }
  }
  return { pages, assets };
}

export function injectPrecache(source: string, version: string, list: PrecacheList): string {
  if (!source.includes(PLACEHOLDER)) {
    throw new Error("sw.js has no precache placeholder");
  }
  return source.replace(PLACEHOLDER, () => `const BUILD = ${JSON.stringify({ version, ...list })};`);
}

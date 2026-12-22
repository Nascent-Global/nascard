import JSZip from "jszip";
import type { CardType } from "@/lib/db/types";
import { saveMediaBlob } from "@/lib/db/database";
import { hasClozeSyntax } from "@/lib/srs/cloze";

export interface ApkgImportedCard {
  deckName: string;
  question: string;
  answer: string;
  tags: string[];
  cardType: CardType;
  clozeIndex?: number;
}

export interface ApkgParseResult {
  cards: ApkgImportedCard[];
  deckNames: string[];
  mediaCount: number;
}

/**
 * Lightweight HTML-to-Markdown cleanup for Anki note fields.
 * Replaces local media `<img src="filename">` references with `nascard-media://<id>`.
 */
export function ankiHtmlToMarkdown(
  rawHtml: string,
  mediaUrlMap: Map<string, string>
): string {
  let text = rawHtml ?? "";

  // Replace <img src="..."> with Markdown images (mapped to IndexedDB media ID if available)
  text = text.replace(/<img[^>]*src=["']([^"']+)["'][^>]*\/?>/gi, (_m, src: string) => {
    const cleanSrc = src.trim();
    const mapped = mediaUrlMap.get(cleanSrc);
    if (mapped) return `![image](${mapped})`;
    return `![image](${cleanSrc})`;
  });

  // Basic formatting tags
  text = text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, "\n```\n$1\n```\n")
    .replace(/<[^>]+>/g, "");

  // Decode common HTML entities
  text = text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  // Trim excessive blank lines
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

function guessImageMime(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

/**
 * Parses an Anki `.apkg` archive entirely in the browser using JSZip + sql.js (WASM).
 * Extracts image media assets into IndexedDB blobs and returns normalized cards.
 */
export async function parseApkgFile(file: File | ArrayBuffer): Promise<ApkgParseResult> {
  const buffer = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  // Locate SQLite collection database (prefer anki21 if present)
  const dbEntry =
    zip.file("collection.anki21") ??
    zip.file("collection.anki2") ??
    Object.values(zip.files).find((f) => /collection\.anki2/i.test(f.name));

  if (!dbEntry) {
    throw new Error(
      "Could not find collection.anki2 or collection.anki21 inside this .apkg file."
    );
  }

  // Extract media manifest and store image blobs in IndexedDB
  const mediaUrlMap = new Map<string, string>();
  let mediaCount = 0;
  const mediaManifestFile = zip.file("media");
  if (mediaManifestFile) {
    try {
      const manifestText = await mediaManifestFile.async("text");
      const manifest = JSON.parse(manifestText) as Record<string, string>;
      for (const [zipKey, originalName] of Object.entries(manifest)) {
        const mime = guessImageMime(originalName);
        if (!mime.startsWith("image/")) continue;
        const entry = zip.file(zipKey);
        if (!entry) continue;
        const blobData = await entry.async("uint8array");
        const safeBytes = new Uint8Array(blobData.byteLength);
        safeBytes.set(blobData);
        const blob = new Blob([safeBytes], { type: mime });
        const saved = await saveMediaBlob(blob, originalName);
        mediaUrlMap.set(originalName, `nascard-media://${saved.id}`);
        mediaCount++;
      }
    } catch {
      // Non-fatal: continue importing text cards even if media manifest is unreadable
    }
  }

  // Initialize sql.js using locally served WASM in /public
  const initSqlJs = (await import("sql.js")).default;
  const SQL = await initSqlJs({
    locateFile: (filename: string) => `/${filename}`,
  });

  const dbBytes = await dbEntry.async("uint8array");
  const sqliteDb = new SQL.Database(dbBytes);

  try {
    // Load deck names from col.decks JSON
    const deckNameById = new Map<number, string>();
    const colRes = sqliteDb.exec("SELECT decks FROM col LIMIT 1");
    if (colRes.length > 0 && colRes[0].values.length > 0) {
      const rawDecks = String(colRes[0].values[0][0] ?? "{}");
      const decksJson = JSON.parse(rawDecks) as Record<string, { name?: string }>;
      for (const [idStr, info] of Object.entries(decksJson)) {
        if (info?.name) deckNameById.set(Number(idStr), info.name);
      }
    }

    // Read notes joined with cards so we keep deck assignment and cloze ordinal
    const queryRes = sqliteDb.exec(`
      SELECT c.did, c.ord, n.flds, n.tags
      FROM cards c
      JOIN notes n ON c.nid = n.id
    `);

    const cards: ApkgImportedCard[] = [];
    const deckNamesSet = new Set<string>();

    if (queryRes.length > 0) {
      for (const row of queryRes[0].values) {
        const did = Number(row[0]);
        const ord = Number(row[1]);
        const rawFields = String(row[2] ?? "");
        const rawTags = String(row[3] ?? "");

        const fields = rawFields.split("\x1f");
        const deckName = deckNameById.get(did) || "Imported Anki Deck";
        const tags = rawTags
          .split(/\s+/)
          .map((t) => t.trim())
          .filter(Boolean);

        const field0 = ankiHtmlToMarkdown(fields[0] ?? "", mediaUrlMap);
        const field1 = ankiHtmlToMarkdown(fields[1] ?? "", mediaUrlMap);

        if (!field0) continue;

        if (hasClozeSyntax(field0)) {
          cards.push({
            deckName,
            question: field0,
            answer: field1,
            tags,
            cardType: "cloze",
            clozeIndex: ord + 1,
          });
          deckNamesSet.add(deckName);
        } else {
          if (!field1) continue;
          cards.push({
            deckName,
            question: field0,
            answer: field1,
            tags,
            cardType: "basic",
          });
          deckNamesSet.add(deckName);
        }
      }
    }

    return {
      cards,
      deckNames: Array.from(deckNamesSet),
      mediaCount,
    };
  } finally {
    sqliteDb.close();
  }
}

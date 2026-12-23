import JSZip from "jszip";
import type { Card, Deck } from "@/lib/db/types";
import { getMediaBlob } from "@/lib/db/database";
import { collectReferencedMediaIds } from "@/lib/db/mediaGc";

const BASIC_MODEL_ID = 1607392319;
const CLOZE_MODEL_ID = 1607392320;

/**
 * Simple deterministic string hash for Anki note GUIDs.
 */
function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).padStart(7, "0");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Lightweight Markdown-to-HTML conversion for Anki `.apkg` fields.
 * Rewrites `nascard-media://<id>` image links to local Anki filenames.
 */
export function markdownToAnkiHtml(
  md: string,
  mediaFilenameById: Map<string, string>
): string {
  let text = md ?? "";

  // Preserve fenced code blocks
  const codeBlocks: string[] = [];
  text = text.replace(/```[^\n]*\n([\s\S]*?)```/g, (_m, code: string) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre><code>${escapeHtml(code.trimEnd())}</code></pre>`);
    return `__NASCARD_CODE_${idx}__`;
  });

  // Images
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt: string, url: string) => {
    const cleanUrl = url.trim();
    if (cleanUrl.startsWith("nascard-media://")) {
      const id = cleanUrl.slice("nascard-media://".length);
      const fname = mediaFilenameById.get(id);
      if (fname) return `<img src="${escapeHtml(fname)}" alt="${escapeHtml(alt)}" />`;
    }
    return `<img src="${escapeHtml(cleanUrl)}" alt="${escapeHtml(alt)}" />`;
  });

  // Links
  text = text.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
    (_m, label: string, url: string) => `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`
  );

  // Inline formatting
  text = text
    .replace(/`([^`]+)`/g, (_m, c: string) => `<code>${escapeHtml(c)}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\*([^*]+)\*/g, "<i>$1</i>")
    .replace(/\r?\n/g, "<br>");

  // Restore code blocks
  text = text.replace(/__NASCARD_CODE_(\d+)__/g, (_m, idxStr: string) => codeBlocks[Number(idxStr)] ?? "");

  return text;
}

function extFromMime(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/gif") return "gif";
  if (mime === "image/webp") return "webp";
  if (mime === "image/svg+xml") return "svg";
  if (mime === "audio/mpeg") return "mp3";
  if (mime === "audio/ogg") return "ogg";
  if (mime === "audio/wav") return "wav";
  if (mime === "audio/webm") return "webm";
  if (mime === "audio/mp4") return "m4a";
  return "bin";
}

function buildAnkiModels(nowSec: number) {
  return {
    [String(BASIC_MODEL_ID)]: {
      id: BASIC_MODEL_ID,
      name: "Nascard Basic",
      type: 0,
      mod: nowSec,
      usn: -1,
      sortf: 0,
      did: 1,
      tmpls: [
        {
          name: "Card 1",
          ord: 0,
          qfmt: "{{Front}}",
          afmt: "{{FrontSide}}<hr id=answer>{{Back}}",
          bqfmt: "",
          bafmt: "",
          did: null,
          bfont: "",
          bsize: 0,
        },
      ],
      flds: [
        { name: "Front", ord: 0, sticky: false, rtl: false, font: "Arial", size: 20, media: [] },
        { name: "Back", ord: 1, sticky: false, rtl: false, font: "Arial", size: 20, media: [] },
      ],
      css: ".card { font-family: arial; font-size: 20px; text-align: center; color: black; background-color: white; }",
      latexPre: "",
      latexPost: "",
      latexsvg: false,
      req: [[0, "any", [0]]],
    },
    [String(CLOZE_MODEL_ID)]: {
      id: CLOZE_MODEL_ID,
      name: "Nascard Cloze",
      type: 1,
      mod: nowSec,
      usn: -1,
      sortf: 0,
      did: 1,
      tmpls: [
        {
          name: "Cloze",
          ord: 0,
          qfmt: "{{cloze:Text}}",
          afmt: "{{cloze:Text}}<br>{{Extra}}",
          bqfmt: "",
          bafmt: "",
          did: null,
          bfont: "",
          bsize: 0,
        },
      ],
      flds: [
        { name: "Text", ord: 0, sticky: false, rtl: false, font: "Arial", size: 20, media: [] },
        { name: "Extra", ord: 1, sticky: false, rtl: false, font: "Arial", size: 20, media: [] },
      ],
      css: ".card { font-family: arial; font-size: 20px; text-align: center; color: black; background-color: white; } .cloze { font-weight: bold; color: blue; }",
      latexPre: "",
      latexPost: "",
      latexsvg: false,
      req: [[0, "any", [0]]],
    },
  };
}

/**
 * Exports one or more decks + cards + referenced IndexedDB media into an Anki `.apkg` Blob
 * entirely in the browser using local `sql.js` WASM and `jszip`.
 */
export async function exportDeckToApkg(
  decks: Deck[],
  cards: Card[],
  wasmLocateFile?: (filename: string) => string
): Promise<Blob> {
  const initSqlJs = (await import("sql.js")).default;
  const SQL = await initSqlJs({
    locateFile: wasmLocateFile ?? ((filename: string) => `/${filename}`),
  });

  const sqliteDb = new SQL.Database();
  const zip = new JSZip();
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);

  try {
    // Minimal Anki collection.anki2 schema
    sqliteDb.run(`
      CREATE TABLE col (
        id integer primary key,
        crt integer not null,
        mod integer not null,
        scm integer not null,
        ver integer not null,
        dty integer not null,
        usn integer not null,
        ls integer not null,
        conf text not null,
        models text not null,
        decks text not null,
        dconf text not null,
        tags text not null
      );
      CREATE TABLE notes (
        id integer primary key,
        guid text not null,
        mid integer not null,
        mod integer not null,
        usn integer not null,
        tags text not null,
        flds text not null,
        sfld text not null,
        csum integer not null,
        flags integer not null,
        data text not null
      );
      CREATE TABLE cards (
        id integer primary key,
        nid integer not null,
        did integer not null,
        ord integer not null,
        mod integer not null,
        usn integer not null,
        type integer not null,
        queue integer not null,
        due integer not null,
        ivl integer not null,
        factor integer not null,
        reps integer not null,
        lapses integer not null,
        left integer not null,
        odue integer not null,
        odid integer not null,
        flags integer not null,
        data text not null
      );
      CREATE TABLE revlog (
        id integer primary key,
        cid integer not null,
        usn integer not null,
        ease integer not null,
        ivl integer not null,
        lastIvl integer not null,
        factor integer not null,
        time integer not null,
        type integer not null
      );
      CREATE TABLE graves (
        usn integer not null,
        oid integer not null,
        type integer not null
      );
    `);

    // Map Nascard deck IDs to numeric Anki deck IDs
    const ankiDeckIdById = new Map<string, number>();
    const decksJson: Record<string, Record<string, unknown>> = {
      "1": {
        id: 1,
        mod: nowSec,
        name: "Default",
        usn: -1,
        lrnToday: [0, 0],
        revToday: [0, 0],
        newToday: [0, 0],
        timeToday: [0, 0],
        collapsed: false,
        browserCollapsed: false,
        desc: "",
        dyn: 0,
        conf: 1,
        extendNew: 10,
        extendRev: 50,
      },
    };

    decks.forEach((d, idx) => {
      const numericId = nowMs + idx + 1;
      ankiDeckIdById.set(d.id, numericId);
      decksJson[String(numericId)] = {
        id: numericId,
        mod: nowSec,
        name: d.title,
        usn: -1,
        lrnToday: [0, 0],
        revToday: [0, 0],
        newToday: [0, 0],
        timeToday: [0, 0],
        collapsed: false,
        browserCollapsed: false,
        desc: d.description ?? "",
        dyn: 0,
        conf: 1,
        extendNew: 10,
        extendRev: 50,
      };
    });

    const confJson = {
      activeDecks: [1],
      curDeck: 1,
      newSpread: 0,
      collapseTime: 1200,
      timeLim: 0,
      estTimes: true,
      dueCounts: true,
      curModel: String(BASIC_MODEL_ID),
      nextPos: cards.length + 1,
      sortType: "noteFld",
      sortBackwards: false,
      addToCur: true,
    };

    const dconfJson = {
      "1": {
        id: 1,
        mod: nowSec,
        name: "Default",
        usn: 0,
        maxTaken: 60,
        autoplay: true,
        timer: 0,
        replayq: true,
        new: {
          bury: true,
          delays: [1, 10],
          initialFactor: 2500,
          separate: true,
          ints: [1, 4, 7],
          order: 1,
          perDay: 20,
        },
        lapse: {
          delays: [10],
          leechAction: 1,
          leechFails: 8,
          minInt: 1,
          mult: 0.5,
        },
        rev: {
          bury: true,
          ease4: 1.3,
          fuzz: 0.05,
          ivlFct: 1,
          maxIvl: 36500,
          minSpace: 1,
          perDay: 200,
        },
      },
    };

    sqliteDb.run(
      `INSERT INTO col VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        1,
        nowSec,
        nowMs,
        nowMs,
        11,
        0,
        0,
        0,
        JSON.stringify(confJson),
        JSON.stringify(buildAnkiModels(nowSec)),
        JSON.stringify(decksJson),
        JSON.stringify(dconfJson),
        "{}",
      ]
    );

    // Pack referenced IndexedDB media into the zip
    const mediaIds = Array.from(collectReferencedMediaIds(cards));
    const mediaManifest: Record<string, string> = {};
    const mediaFilenameById = new Map<string, string>();
    let mediaIdx = 0;

    for (const id of mediaIds) {
      const asset = await getMediaBlob(id).catch(() => undefined);
      if (!asset) continue;
      const ext = extFromMime(asset.mimeType);
      const filename = `nascard_${id.slice(0, 8)}_${mediaIdx}.${ext}`;
      const bytes = new Uint8Array(await asset.data.arrayBuffer());
      zip.file(String(mediaIdx), bytes);
      mediaManifest[String(mediaIdx)] = filename;
      mediaFilenameById.set(id, filename);
      mediaIdx++;
    }
    zip.file("media", JSON.stringify(mediaManifest));

    // Insert notes & cards
    const insertNote = sqliteDb.prepare(
      `INSERT INTO notes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertCard = sqliteDb.prepare(
      `INSERT INTO cards VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    cards.forEach((card, i) => {
      const nid = nowMs + 10_000 + i;
      const cid = nowMs + 20_000 + i;
      const did = ankiDeckIdById.get(card.deckId) ?? 1;
      const isCloze = card.cardType === "cloze";
      const mid = isCloze ? CLOZE_MODEL_ID : BASIC_MODEL_ID;
      const ord = isCloze ? Math.max(0, (card.clozeIndex ?? 1) - 1) : 0;

      let frontHtml = markdownToAnkiHtml(card.question, mediaFilenameById);
      let backHtml = markdownToAnkiHtml(card.answer, mediaFilenameById);

      // Include occlusion image fallback for Anki compatibility
      if (card.cardType === "occlusion" && card.occlusion) {
        const fname = mediaFilenameById.get(card.occlusion.mediaId);
        if (fname) {
          frontHtml = `${frontHtml}<br><img src="${escapeHtml(fname)}" />`;
          const activeBox = card.occlusion.boxes.find(
            (b) => b.id === card.occlusion?.activeBoxId
          );
          if (activeBox?.label && !backHtml) {
            backHtml = escapeHtml(activeBox.label);
          }
        }
      }

      // Include attached audio clip using Anki's [sound:...] syntax
      if (card.audioMediaId) {
        const audioFname = mediaFilenameById.get(card.audioMediaId);
        if (audioFname) {
          frontHtml = `${frontHtml} [sound:${audioFname}]`;
        }
      }

      const flds = `${frontHtml}\x1f${backHtml}`;
      const tagsStr = card.tags.length > 0 ? ` ${card.tags.join(" ")} ` : "";
      const guid = shortHash(`${card.id}:${card.question}`);
      const csum = i + 1;

      insertNote.run([nid, guid, mid, nowSec, -1, tagsStr, flds, card.question.slice(0, 80), csum, 0, ""]);
      insertCard.run([
        cid,
        nid,
        did,
        ord,
        nowSec,
        -1,
        0,
        card.suspended ? -1 : 0,
        i + 1,
        Math.round(card.interval),
        Math.round((card.easeFactor || 2.5) * 1000),
        card.reps,
        card.lapses,
        0,
        0,
        0,
        0,
        "",
      ]);
    });

    insertNote.free();
    insertCard.free();

    const dbBinary = sqliteDb.export();
    zip.file("collection.anki2", dbBinary);

    return await zip.generateAsync({ type: "blob" });
  } finally {
    sqliteDb.close();
  }
}

export function formatApkgFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/::/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "nascard-deck"}.apkg`;
}

export function downloadBlobFile(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

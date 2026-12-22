import type { Card } from "@/lib/db/types";

export type Delimiter = "," | "\t" | ";";

export interface ParsedDelimited {
  delimiter: Delimiter;
  rows: string[][];
}

/**
 * Detects the most likely delimiter from the first non-empty line.
 */
export function detectDelimiter(text: string): Delimiter {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? "";
  const candidates: Delimiter[] = ["\t", ",", ";"];
  let best: Delimiter = ",";
  let bestCount = 0;

  for (const delim of candidates) {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') {
        if (inQuotes && firstLine[i + 1] === '"') {
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        count++;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

/**
 * RFC-4180 compliant parser for CSV / TSV / semicolon-delimited text.
 * Supports quoted fields, escaped quotes (""), and embedded newlines.
 */
export function parseDelimited(text: string, explicitDelimiter?: Delimiter): ParsedDelimited {
  const cleaned = text.replace(/^\uFEFF/, ""); // Strip UTF-8 BOM
  const delimiter = explicitDelimiter ?? detectDelimiter(cleaned);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];

    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && cleaned[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  // Trailing row
  row.push(field);
  if (row.some((cell) => cell.trim().length > 0)) {
    rows.push(row);
  }

  return { delimiter, rows };
}

export function escapeCsvCell(value: string, delimiter: Delimiter = ","): string {
  const needsQuote =
    value.includes(delimiter) ||
    value.includes('"') ||
    value.includes("\n") ||
    value.includes("\r");
  if (!needsQuote) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

export function serializeCardsToCsv(
  cards: Array<Pick<Card, "question" | "answer" | "tags">>,
  delimiter: Delimiter = ","
): string {
  const header = ["Front", "Back", "Tags"].join(delimiter);
  const lines = cards.map((card) =>
    [
      escapeCsvCell(card.question, delimiter),
      escapeCsvCell(card.answer, delimiter),
      escapeCsvCell(card.tags.join(" "), delimiter),
    ].join(delimiter)
  );
  return [header, ...lines].join("\n");
}

export interface CsvColumnMapping {
  frontIndex: number;
  backIndex: number;
  tagsIndex: number | null;
  skipHeader: boolean;
}

export interface MappedCardRow {
  question: string;
  answer: string;
  tags: string[];
}

export function mapRowsToCards(
  rows: string[][],
  mapping: CsvColumnMapping
): MappedCardRow[] {
  const start = mapping.skipHeader ? 1 : 0;
  const out: MappedCardRow[] = [];

  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    const question = (r[mapping.frontIndex] ?? "").trim();
    const answer = (r[mapping.backIndex] ?? "").trim();
    if (!question || !answer) continue;

    const rawTags = mapping.tagsIndex !== null ? r[mapping.tagsIndex] ?? "" : "";
    const tags = rawTags
      .split(/[,\s]+/)
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);

    out.push({ question, answer, tags });
  }
  return out;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

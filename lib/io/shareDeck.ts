import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from "lz-string";
import { SharedDeckSchema } from "@/lib/schemas/schema";
import type { SharedDeckPayload } from "@/lib/db/types";

export const SHARE_URL_MAX_SAFE_LENGTH = 16_000;

export type ParseSharedDeckResult =
  | { ok: true; payload: SharedDeckPayload }
  | { ok: false; error: string };

export function parseSharedDeckJson(rawText: string): ParseSharedDeckResult {
  let json: unknown;
  try {
    json = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  const parsed = SharedDeckSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first?.path.join(".") || "root";
    return {
      ok: false,
      error: `Invalid shared deck format at "${where}": ${first?.message ?? "unknown error"}`,
    };
  }
  return { ok: true, payload: parsed.data };
}

export function encodeSharedDeckToHash(payload: SharedDeckPayload): {
  encoded: string;
  tooLargeForUrl: boolean;
} {
  const json = JSON.stringify(payload);
  const encoded = compressToEncodedURIComponent(json);
  return {
    encoded,
    tooLargeForUrl: encoded.length > SHARE_URL_MAX_SAFE_LENGTH,
  };
}

export function decodeSharedDeckFromHash(hash: string): ParseSharedDeckResult {
  const cleaned = hash.replace(/^#/, "").trim();
  if (!cleaned) {
    return { ok: false, error: "No shared deck data found in this link." };
  }
  const decompressed = decompressFromEncodedURIComponent(cleaned);
  if (!decompressed) {
    return { ok: false, error: "Could not decompress shared deck link (it may be truncated)." };
  }
  return parseSharedDeckJson(decompressed);
}

export function formatSharedDeckFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/::/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "deck"}.nascard.json`;
}

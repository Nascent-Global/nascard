import type { Card, MediaAsset } from "./types";
import { db } from "./database";

const MEDIA_REF_REGEX = /nascard-media:\/\/([a-zA-Z0-9_-]+)/g;

export interface MediaGcReport {
  totalAssets: number;
  totalBytes: number;
  orphanAssets: number;
  orphanBytes: number;
  orphanIds: string[];
}

/**
 * Pure helper to collect all media IDs referenced by a list of cards.
 * Checks Markdown `nascard-media://<id>` links in question/answer,
 * `card.occlusion?.mediaId`, and `card.audioMediaId`.
 */
export function collectReferencedMediaIds(cards: Card[]): Set<string> {
  const refs = new Set<string>();
  const re = new RegExp(MEDIA_REF_REGEX.source, "g");

  for (const card of cards) {
    if (card.occlusion?.mediaId) refs.add(card.occlusion.mediaId);
    if (card.audioMediaId) refs.add(card.audioMediaId);

    for (const field of [card.question, card.answer]) {
      if (!field) continue;
      let match: RegExpExecArray | null;
      re.lastIndex = 0;
      while ((match = re.exec(field)) !== null) {
        refs.add(match[1]);
      }
    }
  }
  return refs;
}

/**
 * Pure helper that identifies unreferenced media blobs and calculates storage totals.
 */
export function computeMediaGcReport(
  cards: Card[],
  assets: Array<Pick<MediaAsset, "id" | "data"> & { size?: number }>
): MediaGcReport {
  const referenced = collectReferencedMediaIds(cards);
  let totalBytes = 0;
  let orphanBytes = 0;
  const orphanIds: string[] = [];

  for (const asset of assets) {
    const size = typeof asset.size === "number" ? asset.size : asset.data?.size ?? 0;
    totalBytes += size;
    if (!referenced.has(asset.id)) {
      orphanBytes += size;
      orphanIds.push(asset.id);
    }
  }

  return {
    totalAssets: assets.length,
    totalBytes,
    orphanAssets: orphanIds.length,
    orphanBytes,
    orphanIds,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace(/\.0$/, "")} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1).replace(/\.0$/, "")} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export async function inspectMediaStorage(): Promise<MediaGcReport> {
  const [cards, assets] = await Promise.all([db.cards.toArray(), db.media.toArray()]);
  return computeMediaGcReport(cards, assets);
}

export async function cleanupOrphanedMedia(): Promise<{
  deletedCount: number;
  freedBytes: number;
}> {
  const report = await inspectMediaStorage();
  if (report.orphanIds.length === 0) {
    return { deletedCount: 0, freedBytes: 0 };
  }
  await db.media.bulkDelete(report.orphanIds);
  return {
    deletedCount: report.orphanIds.length,
    freedBytes: report.orphanBytes,
  };
}

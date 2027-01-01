import JSZip from "jszip";
import { BackupSchema } from "@/lib/schemas/schema";
import type { BackupPayload, MediaAsset } from "@/lib/db/types";

/**
 * A backup is a zip with `backup.json` and one file per image or audio clip in `media/`.
 * Backups made before media was included are a bare JSON file, and still restore.
 */
const DATA_FILE = "backup.json";
const mediaPath = (id: string) => `media/${id}`;

export interface ParsedBackup {
  payload: BackupPayload;
  /** null when the backup predates media support */
  media: MediaAsset[] | null;
  /** Files listed in the backup but absent or unreadable */
  missingMedia: number;
}

export type ParseBackupResult = ({ ok: true } & ParsedBackup) | { ok: false; error: string };

export function parseBackupJson(rawText: string): ParseBackupResult {
  let json: unknown;
  try {
    json = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  const parsed = BackupSchema.safeParse(json);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const where = firstIssue?.path.join(".") || "root";
    return {
      ok: false,
      error: `Invalid Nascard backup format at "${where}": ${firstIssue?.message ?? "unknown error"}`,
    };
  }

  return { ok: true, payload: parsed.data, media: null, missingMedia: 0 };
}

export async function buildBackupZip(payload: BackupPayload, media: MediaAsset[]): Promise<Blob> {
  const zip = new JSZip();
  const data: BackupPayload = {
    ...payload,
    media: media.map(({ id, name, mimeType, createdAt }) => ({ id, name, mimeType, createdAt })),
  };
  zip.file(DATA_FILE, JSON.stringify(data), { compression: "DEFLATE" });
  for (const asset of media) {
    // Images and audio are already compressed
    zip.file(mediaPath(asset.id), await asset.data.arrayBuffer(), { compression: "STORE" });
  }
  const bytes = await zip.generateAsync({ type: "arraybuffer" });
  return new Blob([bytes], { type: "application/zip" });
}

export async function parseBackupZip(file: Blob): Promise<ParseBackupResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    return { ok: false, error: "This backup file is damaged or incomplete." };
  }
  const dataFile = zip.file(DATA_FILE);
  if (!dataFile) return { ok: false, error: "This zip file is not a Nascard backup." };

  const res = parseBackupJson(await dataFile.async("string"));
  if (!res.ok) return res;

  const media: MediaAsset[] = [];
  let missingMedia = 0;
  for (const info of res.payload.media ?? []) {
    // Cards matter more than one lost image, so count unreadable files and carry on
    const bytes = await zip
      .file(mediaPath(info.id))
      ?.async("arraybuffer")
      .catch(() => undefined);
    if (bytes) media.push({ ...info, data: new Blob([bytes], { type: info.mimeType }) });
    else missingMedia++;
  }
  return { ok: true, payload: res.payload, media, missingMedia };
}

export function formatBackupFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `nascard-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.zip`;
}

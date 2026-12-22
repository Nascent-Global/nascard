import { BackupSchema } from "@/lib/schemas/schema";
import type { BackupPayload } from "@/lib/db/types";

export interface ParseBackupResult {
  ok: true;
  payload: BackupPayload;
}

export interface ParseBackupError {
  ok: false;
  error: string;
}

export function parseBackupJson(rawText: string): ParseBackupResult | ParseBackupError {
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

  return { ok: true, payload: parsed.data };
}

export function formatBackupFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `nascard-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

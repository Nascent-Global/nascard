"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { createBackup } from "./logic/handleKeyboard";
import { db } from "@/lib/db/database";
import { DAY_MS } from "@/lib/srs/sm2";
import { useAppStore } from "@/store/appStore";

const REMIND_AFTER_MS = 14 * DAY_MS;
const SNOOZE_MS = 7 * DAY_MS;

/**
 * True once there are reviews older than two weeks that no backup contains. Undefined while
 * loading: a page that does not wait for it is pushed down when the reminder appears.
 */
export function useNeedsBackup(): boolean | undefined {
  const lastBackupAt = useAppStore((s) => s.lastBackupAt);
  const snoozedUntil = useAppStore((s) => s.backupReminderSnoozedUntil);

  const oldestUnsaved = useLiveQuery(
    async () => (await db.reviews.where("reviewedAt").above(lastBackupAt ?? 0).first()) ?? null,
    [lastBackupAt]
  );

  const now = Date.now();
  if (now < snoozedUntil) return false;
  if (oldestUnsaved === undefined) return undefined;
  return oldestUnsaved !== null && now - oldestUnsaved.reviewedAt >= REMIND_AFTER_MS;
}

/** Shown when `useNeedsBackup()` says so */
export default function BackupReminder() {
  const lastBackupAt = useAppStore((s) => s.lastBackupAt);
  const snooze = useAppStore((s) => s.snoozeBackupReminder);

  return (
    <Alert
      severity="info"
      action={
        <>
          <Button size="small" onClick={() => snooze(Date.now() + SNOOZE_MS)}>
            Later
          </Button>
          <Button size="small" onClick={() => void createBackup()}>
            Back up now
          </Button>
        </>
      }
    >
      {lastBackupAt
        ? "Your latest reviews are not backed up."
        : "Your cards and progress are only on this device."}
    </Alert>
  );
}

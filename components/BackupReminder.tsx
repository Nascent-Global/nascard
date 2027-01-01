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

/** Shows up once there are reviews older than two weeks that no backup contains. */
export default function BackupReminder() {
  const lastBackupAt = useAppStore((s) => s.lastBackupAt);
  const snoozedUntil = useAppStore((s) => s.backupReminderSnoozedUntil);
  const snooze = useAppStore((s) => s.snoozeBackupReminder);

  const oldestUnsaved = useLiveQuery(
    () => db.reviews.where("reviewedAt").above(lastBackupAt ?? 0).first(),
    [lastBackupAt]
  );

  const now = Date.now();
  if (!oldestUnsaved || now - oldestUnsaved.reviewedAt < REMIND_AFTER_MS || now < snoozedUntil) {
    return null;
  }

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

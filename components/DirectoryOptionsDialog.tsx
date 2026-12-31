"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import AppDialog from "./AppDialog";
import { useDirectory } from "./logic/useDirectory";
import { db, relocateDirectory, removeDirectory, renameDirectory } from "@/lib/db/database";
import type { DeckFileProblem } from "@/lib/db/types";
import { forgetRoot, pickFolder, rootLabels } from "@/lib/library/client";
import { syncAllDirectories, syncDirectory } from "@/lib/library/deckSync";
import { joinPath } from "@/lib/library/paths";
import { useAppStore } from "@/store/appStore";
import { confirmAction } from "@/store/confirmStore";
import { forgetRootIfUnused, useDirectoryStore } from "@/store/directoryStore";

export const DECK_FILE_PROBLEMS: Record<DeckFileProblem, string> = {
  not_found: "The folder was not found. Its cards are safe in Nascard.",
  read_only: "The cards are not saved to this folder, because it is read-only.",
  unreadable: "The deck file in this folder cannot be read.",
  newer_version: "The deck file in this folder needs a newer version of Nascard.",
  other_deck: "This folder holds the cards of another directory. Locate the right folder.",
  other_profile: "The cards in this folder already belong to another profile.",
  failed: "The cards could not be saved to this folder.",
};

/** Problems with the file itself, which writing a new one solves */
const REPLACEABLE: Array<DeckFileProblem | undefined> = ["unreadable", "newer_version"];

/** Lets the user pick the folder of a directory again, after it was moved or renamed. */
export async function locateDirectory(id: string, oldRootId: string): Promise<void> {
  const { toast } = useAppStore.getState();
  try {
    const picked = await pickFolder();
    if (!picked) return;
    await relocateDirectory(id, picked);
    if (picked.id !== oldRootId) await forgetRootIfUnused(oldRootId);
    await syncAllDirectories();
  } catch (err) {
    toast(err instanceof Error ? err.message : "Could not open this folder", "error");
  }
}

export default function DirectoryOptionsDialog() {
  const router = useRouter();
  const editingId = useDirectoryStore((s) => s.editingId);
  const closeOptions = useDirectoryStore((s) => s.closeOptions);
  const toast = useAppStore((s) => s.toast);
  const directory = useDirectory(editingId);
  const file = useLiveQuery(
    () => (editingId ? db.deckFiles.get(editingId) : undefined),
    [editingId]
  );

  const [name, setName] = useState("");
  const [location, setLocation] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!directory) return;
    setName(directory.name);
    setError(null);
  }, [directory]);

  const rootId = directory?.rootId;
  const path = directory?.path ?? "";
  useEffect(() => {
    setLocation(null);
    if (!rootId) return;
    let cancelled = false;
    rootLabels()
      .then((labels) => {
        const label = labels.get(rootId);
        if (!cancelled && label) setLocation(joinPath(label, path));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [rootId, path]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directory) return;
    try {
      await renameDirectory(directory.id, name);
      closeOptions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    }
  };

  const handleReplaceFile = async () => {
    if (!directory) return;
    const confirmed = await confirmAction({
      title: "Replace deck file?",
      message: "The file in the folder is replaced with the cards in Nascard. Anything that is only in the file is lost.",
      confirmLabel: "Replace file",
      destructive: true,
    });
    if (confirmed) await syncDirectory(directory.id, { replaceFile: true });
  };

  const handleRemove = async () => {
    if (!directory) return;
    const confirmed = await confirmAction({
      title: "Remove directory?",
      message: `"${directory.name}" is removed from Directories. Its cards stay in Decks, and the files on your device stay where they are.`,
      confirmLabel: "Remove directory",
      destructive: true,
    });
    if (!confirmed) return;
    const freeRoot = await removeDirectory(directory.id);
    if (freeRoot) await forgetRoot(freeRoot).catch(() => {});
    toast(`Removed "${directory.name}"`, "info");
    closeOptions();
    router.push("/directories");
  };

  return (
    <AppDialog
      open={Boolean(editingId && directory)}
      onClose={closeOptions}
      title="Directory options"
      onSubmit={handleSave}
      actions={
        <>
          <Button onClick={closeOptions}>Cancel</Button>
          <Button type="submit" variant="contained">
            Save
          </Button>
        </>
      }
    >
      <TextField
        id="directory-name"
        label="Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        slotProps={{ htmlInput: { maxLength: 120 } }}
      />
      {error && <Alert severity="error">{error}</Alert>}

      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <div className="flex flex-col gap-1 text-sm text-muted-foreground">
          {location && <p className="break-all">{location}</p>}
          {file?.savedAt && !file.problem && (
            <p>
              Cards saved to this folder {new Date(file.savedAt).toLocaleString()}
              {file.withoutMedia && ", without images and audio, because they are too large"}
            </p>
          )}
        </div>
        {file?.problem && <Alert severity="warning">{DECK_FILE_PROBLEMS[file.problem]}</Alert>}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outlined"
            onClick={() => directory && void locateDirectory(directory.id, directory.rootId)}
          >
            Locate folder
          </Button>
          {REPLACEABLE.includes(file?.problem) && (
            <Button variant="outlined" onClick={() => void handleReplaceFile()}>
              Replace file
            </Button>
          )}
          <Button variant="outlined" color="error" onClick={() => void handleRemove()}>
            Remove directory
          </Button>
        </div>
      </div>
    </AppDialog>
  );
}

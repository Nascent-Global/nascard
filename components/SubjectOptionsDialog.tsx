"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import AppDialog from "./AppDialog";
import { useSubject } from "./logic/useSubjects";
import {
  db,
  deleteDeck,
  relocateDirectory,
  removeDirectory,
  renameDirectory,
  resetDeckProgress,
  updateDeck,
} from "@/lib/db/database";
import type { DeckFileProblem } from "@/lib/db/types";
import { forgetRoot, pickFolder, rootLabels } from "@/lib/library/client";
import { syncAllDirectories, syncDirectory } from "@/lib/library/deckSync";
import { joinPath } from "@/lib/library/paths";
import { canHaveFiles } from "@/lib/library/subjects";
import { getDeckAndDescendantIds } from "@/lib/srs/deckTree";
import { useAppStore } from "@/store/appStore";
import { confirmAction } from "@/store/confirmStore";
import {
  forgetRootIfUnused,
  startConnectingFolder,
  useDirectoryStore,
} from "@/store/directoryStore";

export const DECK_FILE_PROBLEMS: Record<DeckFileProblem, string> = {
  not_found: "The folder was not found. Its cards are safe in Nascard.",
  read_only: "The cards are not saved to this folder, because it is read-only.",
  unreadable: "The cards in this folder cannot be read.",
  newer_version: "The cards in this folder need a newer version of Nascard.",
  other_deck: "This folder holds the cards of another subject. Locate the right folder.",
  other_profile: "The cards in this folder already belong to another profile.",
  failed: "The cards could not be saved to this folder.",
};

/** Problems with the file itself, which writing a new one solves */
const REPLACEABLE: Array<DeckFileProblem | undefined> = ["unreadable", "newer_version"];

/** Lets the user pick the folder of a subject again, after it was moved or renamed. */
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

/** An empty field means the limit of the profile */
function toLimit(value: string): number | undefined {
  const limit = Math.max(0, Number(value));
  return value.trim() === "" || !Number.isFinite(limit) ? undefined : limit;
}

/** For subjects and topics alike. Only a subject can be connected to a folder. */
export default function SubjectOptionsDialog() {
  const router = useRouter();
  const pathname = usePathname();
  const editingId = useDirectoryStore((s) => s.editingId);
  const isOpen = useDirectoryStore((s) => s.optionsOpen);
  const closeOptions = useDirectoryStore((s) => s.closeOptions);
  const toast = useAppStore((s) => s.toast);
  const subject = useSubject(editingId);
  const deck = subject?.deck ?? null;
  const directory = subject?.directory ?? null;
  const directoryId = directory?.id;
  const file = useLiveQuery(
    () => (directoryId ? db.deckFiles.get(directoryId) : undefined),
    [directoryId]
  );

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [dailyNewLimit, setDailyNewLimit] = useState("");
  const [dailyReviewLimit, setDailyReviewLimit] = useState("");
  const [location, setLocation] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const directoryName = directory?.name;
  useEffect(() => {
    if (!isOpen) return;
    setName(deck?.title ?? directoryName ?? "");
    setDescription(deck?.description ?? "");
    setDailyNewLimit(deck?.dailyNewLimit?.toString() ?? "");
    setDailyReviewLimit(deck?.dailyReviewLimit?.toString() ?? "");
    setError(null);
  }, [isOpen, editingId, deck, directoryName]);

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

  if (!subject) return null;
  const isTopic = subject.parents.length > 0;
  const kind = isTopic ? "topic" : "subject";

  const leave = () => {
    closeOptions();
    if (pathname?.startsWith("/subject")) router.push("/");
  };

  /** Runs one action at a time, and shows in the dialog when it fails */
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (deck) {
        await updateDeck(deck.id, {
          title: name,
          description,
          dailyNewLimit: toLimit(dailyNewLimit),
          dailyReviewLimit: toLimit(dailyReviewLimit),
        });
      } else if (directory) {
        await renameDirectory(directory.id, name);
      }
      closeOptions();
    });
  };

  const handleReplaceFile = async () => {
    if (!directory) return;
    const confirmed = await confirmAction({
      title: "Replace saved cards?",
      message:
        "The cards saved in the folder are replaced with the cards in Nascard. Anything that is only in the folder is lost.",
      confirmLabel: "Replace",
      destructive: true,
    });
    if (confirmed) await syncDirectory(directory.id, { replaceFile: true });
  };

  const handleDisconnect = async () => {
    if (!directory) return;
    const confirmed = await confirmAction({
      title: deck ? "Disconnect folder?" : "Remove subject?",
      message: deck
        ? `"${subject.name}" keeps its cards and stays in your library. The files on your device stay where they are.`
        : `"${subject.name}" is removed from your library. The files on your device stay where they are.`,
      confirmLabel: deck ? "Disconnect folder" : "Remove subject",
      destructive: !deck,
    });
    if (!confirmed) return;
    await run(async () => {
      const freeRoot = await removeDirectory(directory.id);
      if (freeRoot) await forgetRoot(freeRoot).catch(() => {});
      if (!deck) leave();
    });
  };

  const handleReset = async () => {
    if (!deck) return;
    const confirmed = await confirmAction({
      title: "Reset progress?",
      message: `All cards in "${subject.name}" become New again and lose their scheduling.`,
      confirmLabel: "Reset progress",
      destructive: true,
    });
    if (!confirmed) return;
    await run(async () => {
      await resetDeckProgress(deck.id);
      toast(`Progress reset for "${subject.name}"`, "info");
      closeOptions();
    });
  };

  const handleDelete = async () => {
    if (!deck) return;
    await run(async () => {
      // The folder gets the latest changes first, as it is the only copy that remains
      if (directory) await syncDirectory(directory.id);
      const isSaved = directory && !(await db.deckFiles.get(directory.id))?.problem;
      const own = await db.decks.where("profileId").equals(deck.profileId).toArray();
      const topics = getDeckAndDescendantIds(own, deck.id).length - 1;
      const cards = subject.counts?.totalCount ?? 0;
      const content = [
        ...(topics > 0 ? [`${topics} ${topics === 1 ? "topic" : "topics"}`] : []),
        `${cards} ${cards === 1 ? "card" : "cards"}`,
      ].join(" and ");
      const confirmed = await confirmAction({
        title: `Delete ${kind}?`,
        message:
          `"${subject.name}" is deleted with ${content}. ` +
          (isSaved
            ? "Its folder stays on your device. Add the folder again to get the cards back."
            : "This cannot be undone."),
        confirmLabel: `Delete ${kind}`,
        destructive: true,
      });
      if (!confirmed) return;
      const freeRoots = await deleteDeck(deck.id);
      await Promise.all(freeRoots.map((root) => forgetRoot(root).catch(() => {})));
      toast(`Deleted "${subject.name}"`, "info");
      leave();
    });
  };

  return (
    <AppDialog
      open={isOpen}
      onClose={closeOptions}
      title={isTopic ? "Topic options" : "Subject options"}
      onSubmit={handleSave}
      actions={
        <>
          <Button onClick={closeOptions}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={busy}>
            Save
          </Button>
        </>
      }
    >
      <TextField
        id="subject-name"
        label="Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        helperText={isTopic ? "Subject::Topic. Change the first part to move it." : undefined}
        slotProps={{ htmlInput: { maxLength: 200 } }}
      />
      {deck && (
        <>
          <TextField
            id="subject-description"
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            multiline
            rows={2}
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField
              id="subject-new"
              label="New cards / day"
              type="number"
              value={dailyNewLimit}
              onChange={(e) => setDailyNewLimit(e.target.value)}
              helperText="Empty uses the profile limit"
              slotProps={{ htmlInput: { min: 0 } }}
            />
            <TextField
              id="subject-reviews"
              label="Reviews / day"
              type="number"
              value={dailyReviewLimit}
              onChange={(e) => setDailyReviewLimit(e.target.value)}
              helperText="Empty uses the profile limit"
              slotProps={{ htmlInput: { min: 0 } }}
            />
          </div>
        </>
      )}
      {error && <Alert severity="error">{error}</Alert>}

      {canHaveFiles(subject) && (
        <section
          aria-labelledby="subject-folder"
          className="flex flex-col gap-3 border-t border-border pt-4"
        >
          <div className="flex flex-col gap-1 text-sm text-muted-foreground">
            <h3 id="subject-folder" className="font-medium text-foreground">
              Folder
            </h3>
            {!directory && <p>Not connected</p>}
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
            {directory ? (
              <>
                <Button
                  variant="outlined"
                  onClick={() => void locateDirectory(directory.id, directory.rootId)}
                >
                  Locate folder
                </Button>
                {REPLACEABLE.includes(file?.problem) && (
                  <Button variant="outlined" onClick={() => void handleReplaceFile()}>
                    Replace saved cards
                  </Button>
                )}
                <Button
                  variant="outlined"
                  color={deck ? "primary" : "error"}
                  disabled={busy}
                  onClick={() => void handleDisconnect()}
                >
                  {deck ? "Disconnect folder" : "Remove subject"}
                </Button>
              </>
            ) : (
              <Button
                variant="outlined"
                onClick={() => deck && void startConnectingFolder(deck.id)}
              >
                Connect folder
              </Button>
            )}
          </div>
        </section>
      )}

      {deck && (
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <Button variant="outlined" disabled={busy} onClick={() => void handleReset()}>
            Reset progress
          </Button>
          <Button
            variant="outlined"
            color="error"
            disabled={busy}
            onClick={() => void handleDelete()}
          >
            Delete {kind}
          </Button>
        </div>
      )}
    </AppDialog>
  );
}

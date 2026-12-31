"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import AppDialog from "./AppDialog";
import { db, deleteDeck, resetDeckProgress, updateDeck } from "@/lib/db/database";
import { confirmAction } from "@/store/confirmStore";
import { useAppStore } from "@/store/appStore";

export default function DeckSettingsDialog() {
  const editingDeckId = useAppStore((s) => s.editingDeckId);
  const closeDeckSettings = useAppStore((s) => s.closeDeckSettings);
  const toast = useAppStore((s) => s.toast);

  const deck = useLiveQuery(
    () => (editingDeckId ? db.decks.get(editingDeckId) : undefined),
    [editingDeckId]
  );
  const directory = useLiveQuery(
    () =>
      editingDeckId ? db.directories.where("deckId").equals(editingDeckId).first() : undefined,
    [editingDeckId]
  );

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dailyNewLimit, setDailyNewLimit] = useState("");
  const [dailyReviewLimit, setDailyReviewLimit] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (deck) {
      setTitle(deck.title);
      setDescription(deck.description);
      setDailyNewLimit(deck.dailyNewLimit !== undefined ? String(deck.dailyNewLimit) : "");
      setDailyReviewLimit(
        deck.dailyReviewLimit !== undefined ? String(deck.dailyReviewLimit) : ""
      );
      setError(null);
    }
  }, [deck]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deck) return;
    setSaving(true);
    setError(null);
    try {
      const parsedNew =
        dailyNewLimit.trim() === "" ? undefined : Math.max(0, Number(dailyNewLimit));
      const parsedReview =
        dailyReviewLimit.trim() === "" ? undefined : Math.max(0, Number(dailyReviewLimit));

      await updateDeck(deck.id, {
        title,
        description,
        dailyNewLimit: Number.isFinite(parsedNew) ? parsedNew : undefined,
        dailyReviewLimit: Number.isFinite(parsedReview) ? parsedReview : undefined,
      });
      toast("Deck updated", "success");
      closeDeckSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update deck");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!deck) return;
    const confirmed = await confirmAction({
      title: "Reset progress?",
      message: `All cards in "${deck.title}" become New again and lose their scheduling.`,
      confirmLabel: "Reset progress",
      destructive: true,
    });
    if (!confirmed) return;
    await resetDeckProgress(deck.id);
    toast(`Progress reset for "${deck.title}"`, "info");
    closeDeckSettings();
  };

  const handleDelete = async () => {
    if (!deck) return;
    const confirmed = await confirmAction({
      title: "Delete deck?",
      message: `"${deck.title}" and all of its cards will be deleted. This cannot be undone.`,
      confirmLabel: "Delete deck",
      destructive: true,
    });
    if (!confirmed) return;
    await deleteDeck(deck.id);
    toast(`Deleted deck "${deck.title}"`, "info");
    closeDeckSettings();
  };

  return (
    <AppDialog
      open={Boolean(editingDeckId)}
      onClose={closeDeckSettings}
      title="Deck options"
      onSubmit={handleSave}
      actions={
        <>
          <Button onClick={closeDeckSettings}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      <TextField
        id="edit-deck-title"
        label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        slotProps={{ htmlInput: { maxLength: 100 } }}
      />
      <TextField
        id="edit-deck-desc"
        label="Description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        multiline
        rows={2}
        slotProps={{ htmlInput: { maxLength: 500 } }}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          id="edit-deck-new"
          label="New cards / day"
          type="number"
          value={dailyNewLimit}
          onChange={(e) => setDailyNewLimit(e.target.value)}
          helperText="Empty uses the profile limit"
          slotProps={{ htmlInput: { min: 0 } }}
        />
        <TextField
          id="edit-deck-review"
          label="Reviews / day"
          type="number"
          value={dailyReviewLimit}
          onChange={(e) => setDailyReviewLimit(e.target.value)}
          helperText="Empty uses the profile limit"
          slotProps={{ htmlInput: { min: 0 } }}
        />
      </div>

      {error && <Alert severity="error">{error}</Alert>}

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        <Button variant="outlined" onClick={() => void handleReset()}>
          Reset progress
        </Button>
        <Button
          variant="outlined"
          color="error"
          disabled={Boolean(directory)}
          onClick={() => void handleDelete()}
        >
          Delete deck
        </Button>
        {directory && (
          <p className="basis-full text-sm text-muted-foreground">
            To delete this deck, first remove the directory &quot;{directory.name}&quot;.
          </p>
        )}
      </div>
    </AppDialog>
  );
}

"use client";

import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import AppDialog from "./AppDialog";
import { useDeckStore } from "@/store/createDeckStore";
import { createDeck } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile } from "./logic/useActiveProfile";

export default function CreateDeckDialog() {
  const { isOpen, closeDialog } = useDeckStore();
  const profile = useActiveProfile();
  const toast = useAppStore((s) => s.toast);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTitle("");
      setDescription("");
      setError(null);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      setError("No active profile found.");
      return;
    }
    if (!title.trim()) {
      setError("Please enter a deck name.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await createDeck({
        profileId: profile.id,
        title,
        description,
      });
      toast(`Deck "${title.trim()}" created`, "success");
      closeDialog();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create deck");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      open={isOpen}
      onClose={closeDialog}
      title="Create deck"
      description={
        <>
          Add a new deck to profile <strong>{profile?.name ?? "Default"}</strong>.
        </>
      }
      onSubmit={handleSubmit}
      actions={
        <>
          <Button onClick={closeDialog}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? "Creating…" : "Create"}
          </Button>
        </>
      }
    >
      <TextField
        id="deck-title"
        label="Deck name"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        helperText="Use :: for subdecks, e.g. CS::Algorithms"
        autoFocus
        slotProps={{ htmlInput: { maxLength: 120 } }}
      />
      <TextField
        id="deck-desc"
        label="Description (optional)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        multiline
        rows={2}
        slotProps={{ htmlInput: { maxLength: 500 } }}
      />
      {error && <Alert severity="error">{error}</Alert>}
    </AppDialog>
  );
}

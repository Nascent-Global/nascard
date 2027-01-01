"use client";

import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import AppDialog from "./AppDialog";
import { useDeckStore } from "@/store/createDeckStore";
import { createDeck, toDeckName } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";
import { getDeckLeafName } from "@/lib/srs/deckTree";
import { useActiveProfile } from "./logic/useActiveProfile";

export default function CreateSubjectDialog() {
  const { isOpen, parent, closeDialog } = useDeckStore();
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
    const name = title.trim();
    if (!name) {
      setError("Please enter a name.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await createDeck({
        profileId: profile.id,
        title: parent ? `${parent.title}::${toDeckName(name)}` : name,
        description,
      });
      toast(`Created "${name}"`, "success");
      closeDialog();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create it");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppDialog
      open={isOpen}
      onClose={closeDialog}
      title={parent ? `New topic in ${getDeckLeafName(parent.title)}` : "New subject"}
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
        id="new-subject-name"
        label="Name"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus
        slotProps={{ htmlInput: { maxLength: 120 } }}
      />
      <TextField
        id="new-subject-description"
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

"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import TextField from "@mui/material/TextField";
import AddIcon from "@mui/icons-material/Add";
import CheckIcon from "@mui/icons-material/Check";
import DeleteIcon from "@mui/icons-material/DeleteOutlined";
import EditIcon from "@mui/icons-material/EditOutlined";
import AppDialog from "./AppDialog";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { confirmAction } from "@/store/confirmStore";
import { useAppStore } from "@/store/appStore";
import {
  createProfile,
  db,
  deleteProfile,
  renameProfile,
} from "@/lib/db/database";

export default function ProfilePicker() {
  const { isOpen, closeDialog } = useProfileDialogStore();
  const activeProfileId = useAppStore((s) => s.activeProfileId);
  const setActiveProfileId = useAppStore((s) => s.setActiveProfileId);
  const toast = useAppStore((s) => s.toast);

  const profiles =
    useLiveQuery(() => db.profiles.orderBy("createdAt").toArray(), []) ?? [];

  const [selectedId, setSelectedId] = useState<string>("");
  const [mode, setMode] = useState<"idle" | "add" | "rename">("idle");
  const [nameInput, setNameInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedId((prev) => activeProfileId ?? prev ?? profiles[0]?.id ?? "");
      setMode("idle");
      setNameInput("");
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeProfileId]);

  const selectedProfile = profiles.find((p) => p.id === selectedId) ?? profiles[0];

  const handleOpen = () => {
    if (!selectedProfile) return;
    setActiveProfileId(selectedProfile.id);
    toast(`Switched to profile "${selectedProfile.name}"`, "info");
    closeDialog();
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await createProfile(nameInput);
      setSelectedId(created.id);
      setMode("idle");
      setNameInput("");
      toast(`Profile "${created.name}" created`, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create profile");
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfile) return;
    setError(null);
    try {
      await renameProfile(selectedProfile.id, nameInput);
      setMode("idle");
      setNameInput("");
      toast("Profile renamed", "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rename profile");
    }
  };

  const handleDelete = async () => {
    if (!selectedProfile) return;
    if (profiles.length <= 1) {
      setError("You must keep at least one profile.");
      return;
    }
    const confirmed = await confirmAction({
      title: "Delete profile?",
      message: `"${selectedProfile.name}" and all of its decks, cards and review history will be deleted. This cannot be undone.`,
      confirmLabel: "Delete profile",
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await deleteProfile(selectedProfile.id);
      const remaining = profiles.filter((p) => p.id !== selectedProfile.id);
      const nextId = remaining[0]?.id ?? null;
      if (selectedProfile.id === activeProfileId && nextId) {
        setActiveProfileId(nextId);
      }
      setSelectedId(nextId ?? "");
      toast(`Deleted profile "${selectedProfile.name}"`, "info");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete profile");
    }
  };

  return (
    <AppDialog
      open={isOpen}
      onClose={closeDialog}
      title="Profiles"
      description="Each profile keeps its own decks, cards, limits and review history."
      maxWidth="xs"
      actions={
        <>
          <Button onClick={closeDialog}>Cancel</Button>
          <Button variant="contained" onClick={handleOpen} disabled={!selectedProfile}>
            Open profile
          </Button>
        </>
      }
    >
      <List disablePadding className="max-h-60 shrink-0 overflow-y-auto rounded-xl bg-muted">
        {profiles.map((profile) => (
          <ListItemButton
            key={profile.id}
            selected={selectedProfile?.id === profile.id}
            aria-current={activeProfileId === profile.id ? "true" : undefined}
            onClick={() => {
              setSelectedId(profile.id);
              setMode("idle");
              setError(null);
            }}
            onDoubleClick={() => {
              setActiveProfileId(profile.id);
              closeDialog();
            }}
          >
            <ListItemText
              primary={profile.name}
              slotProps={{ primary: { noWrap: true } }}
            />
            {activeProfileId === profile.id && (
              <CheckIcon fontSize="small" titleAccess="Active profile" />
            )}
          </ListItemButton>
        ))}
      </List>

      <div className="flex flex-wrap gap-1">
        <Button
          startIcon={<AddIcon />}
          onClick={() => {
            setMode("add");
            setNameInput("");
            setError(null);
          }}
        >
          Add
        </Button>
        <Button
          startIcon={<EditIcon />}
          disabled={!selectedProfile}
          onClick={() => {
            if (!selectedProfile) return;
            setMode("rename");
            setNameInput(selectedProfile.name);
            setError(null);
          }}
        >
          Rename
        </Button>
        <Button
          color="error"
          startIcon={<DeleteIcon />}
          disabled={!selectedProfile || profiles.length <= 1}
          onClick={() => void handleDelete()}
        >
          Delete
        </Button>
      </div>

      {mode !== "idle" && (
        <form
          key={mode}
          onSubmit={mode === "add" ? handleAddSubmit : handleRenameSubmit}
          className="flex items-center gap-2"
        >
          <TextField
            label={mode === "add" ? "New profile name" : "Profile name"}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            autoFocus
            slotProps={{ htmlInput: { maxLength: 60 } }}
          />
          <Button type="submit" variant="tonal" className="shrink-0">
            {mode === "add" ? "Create" : "Save"}
          </Button>
        </form>
      )}

      {error && <Alert severity="error">{error}</Alert>}
    </AppDialog>
  );
}

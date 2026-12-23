"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { useAppStore } from "@/store/appStore";
import {
  createProfile,
  db,
  deleteProfile,
  renameProfile,
} from "@/lib/db/database";
import { cn } from "@/lib/utils";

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
    if (
      !window.confirm(
        `Delete profile "${selectedProfile.name}" and all of its decks, cards, and review history?`
      )
    ) {
      return;
    }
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
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Profiles</DialogTitle>
          <DialogDescription>
            Each profile keeps its own decks, cards, limits, and review history.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-5 gap-3">
          <div className="col-span-3 flex max-h-56 flex-col gap-1 overflow-y-auto rounded-md border border-border bg-muted/40 p-1.5">
            {profiles.map((profile) => {
              const isSelected = selectedProfile?.id === profile.id;
              const isActive = activeProfileId === profile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(profile.id);
                    setMode("idle");
                    setError(null);
                  }}
                  onDoubleClick={() => {
                    setActiveProfileId(profile.id);
                    closeDialog();
                  }}
                  className={cn(
                    "flex items-center justify-between rounded px-2.5 py-1.5 text-left text-sm cursor-pointer transition-colors",
                    isSelected
                      ? "bg-primary text-primary-foreground font-medium"
                      : "hover:bg-accent text-foreground"
                  )}
                >
                  <span className="truncate">{profile.name}</span>
                  {isActive && <Check className="size-3.5 shrink-0 opacity-80" />}
                </button>
              );
            })}
          </div>

          <div className="col-span-2 flex flex-col gap-2">
            <Button onClick={handleOpen} disabled={!selectedProfile}>
              Open
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setMode("add");
                setNameInput("");
                setError(null);
              }}
            >
              <Plus className="size-3.5" /> Add
            </Button>
            <Button
              variant="outline"
              disabled={!selectedProfile}
              onClick={() => {
                if (!selectedProfile) return;
                setMode("rename");
                setNameInput(selectedProfile.name);
                setError(null);
              }}
            >
              <Pencil className="size-3.5" /> Rename
            </Button>
            <Button
              variant="outline"
              className="text-destructive hover:text-destructive"
              disabled={!selectedProfile || profiles.length <= 1}
              onClick={() => void handleDelete()}
            >
              <Trash2 className="size-3.5" /> Delete
            </Button>
          </div>
        </div>

        {mode !== "idle" && (
          <form
            onSubmit={mode === "add" ? handleAddSubmit : handleRenameSubmit}
            className="flex items-center gap-2 border-t border-border pt-3"
          >
            <Input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={mode === "add" ? "New profile name…" : "Updated name…"}
              autoFocus
              maxLength={60}
            />
            <Button type="submit" size="sm">
              {mode === "add" ? "Create" : "Save"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setMode("idle");
                setError(null);
              }}
            >
              Cancel
            </Button>
          </form>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}

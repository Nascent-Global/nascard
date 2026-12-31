"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import AppDialog from "./AppDialog";
import { useActiveProfile } from "./logic/useActiveProfile";
import { db } from "@/lib/db/database";
import { forgetRootIfUnused, saveDirectories, useDirectoryStore } from "@/store/directoryStore";

type AddMode = "subfolders" | "whole";

/** Shown after picking a folder that has subfolders, such as one semester with its subjects. */
export default function AddDirectoryDialog() {
  const picked = useDirectoryStore((s) => s.picked);
  const closeAddDialog = useDirectoryStore((s) => s.closeAddDialog);
  const profile = useActiveProfile();

  const [mode, setMode] = useState<AddMode>("subfolders");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!picked) return;
    setMode("subfolders");
    setExcluded(new Set());
    setError(null);
  }, [picked]);

  const existing = useLiveQuery(async () => {
    if (!picked || !profile) return new Set<string>();
    const rows = await db.directories.where("profileId").equals(profile.id).toArray();
    return new Set(rows.filter((d) => d.rootId === picked.id).map((d) => d.path));
  }, [picked, profile]);

  const isAdded = (folder: string) => existing?.has(folder) ?? false;
  const chosen = (picked?.subfolders ?? []).filter((f) => !excluded.has(f) && !isAdded(f));

  const close = () => {
    closeAddDialog();
    if (picked) void forgetRootIfUnused(picked.id).catch(() => {});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picked) return;
    try {
      await saveDirectories(
        mode === "whole"
          ? [{ name: picked.name, rootId: picked.id, path: "" }]
          : chosen.map((folder) => ({ name: folder, rootId: picked.id, path: folder }))
      );
      closeAddDialog();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the directories");
    }
  };

  const toggle = (folder: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (!next.delete(folder)) next.add(folder);
      return next;
    });

  return (
    <AppDialog
      open={picked !== null}
      onClose={close}
      title={`Add "${picked?.name ?? ""}"`}
      onSubmit={handleSubmit}
      actions={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            type="submit"
            variant="contained"
            disabled={mode === "subfolders" && chosen.length === 0}
          >
            {mode === "subfolders" && chosen.length > 1
              ? `Add ${chosen.length} directories`
              : "Add directory"}
          </Button>
        </>
      }
    >
      <RadioGroup
        value={mode}
        onChange={(_, next) => setMode(next as AddMode)}
        aria-label="How to add this folder"
      >
        <FormControlLabel
          value="subfolders"
          control={<Radio size="small" />}
          label="Each subfolder as its own directory"
        />
        {mode === "subfolders" && (
          <div role="group" aria-label="Subfolders" className="flex flex-col pb-2 pl-7">
            {picked?.subfolders.map((folder) => (
              <FormControlLabel
                key={folder}
                control={
                  <Checkbox
                    size="small"
                    checked={isAdded(folder) || !excluded.has(folder)}
                    disabled={isAdded(folder)}
                    onChange={() => toggle(folder)}
                  />
                }
                label={isAdded(folder) ? `${folder} (already added)` : folder}
                slotProps={{ typography: { variant: "body2" } }}
              />
            ))}
          </div>
        )}
        <FormControlLabel
          value="whole"
          control={<Radio size="small" />}
          label="The whole folder as one directory"
        />
      </RadioGroup>
      {error && <Alert severity="error">{error}</Alert>}
    </AppDialog>
  );
}

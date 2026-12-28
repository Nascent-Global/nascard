"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import BookmarkAddIcon from "@mui/icons-material/BookmarkAddOutlined";
import AppDialog from "./AppDialog";
import SelectField from "./SelectField";
import { createCramPreset, db } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";

type CramFilter = "all" | "new" | "lapsed" | "starred";

const FILTER_OPTIONS: Array<{ value: CramFilter; label: string }> = [
  { value: "all", label: "All cards" },
  { value: "lapsed", label: "Missed / lapsed" },
  { value: "starred", label: "Starred only" },
  { value: "new", label: "New cards only" },
];

export default function CramDialog() {
  const router = useRouter();
  const isOpen = useAppStore((s) => s.isCramDialogOpen);
  const defaultDeckId = useAppStore((s) => s.cramDefaultDeckId);
  const closeDialog = useAppStore((s) => s.closeCramDialog);
  const toast = useAppStore((s) => s.toast);

  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);

  const allTags = useLiveQuery(async () => {
    if (!profile) return [];
    const cards = await db.cards.where("profileId").equals(profile.id).toArray();
    const set = new Set<string>();
    for (const c of cards) {
      for (const t of c.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [profile]);

  const [deckId, setDeckId] = useState("all");
  const [filter, setFilter] = useState<CramFilter>("all");
  const [tag, setTag] = useState("all");
  const [limit, setLimit] = useState("25");
  const [presetName, setPresetName] = useState("");

  useEffect(() => {
    if (isOpen) {
      setDeckId(defaultDeckId ?? "all");
      setFilter("all");
      setTag("all");
      setLimit("25");
      setPresetName("");
    }
  }, [isOpen, defaultDeckId]);

  const tagsList = useMemo(() => allTags ?? [], [allTags]);

  const handleSavePreset = async () => {
    if (!profile) return;
    const defaultLabel =
      presetName.trim() ||
      [
        deckId === "all"
          ? "All"
          : decks.find((d) => d.id === deckId)?.title ?? "Deck",
        filter !== "all" ? filter : null,
        tag !== "all" ? `#${tag}` : null,
      ]
        .filter(Boolean)
        .join(" · ");

    try {
      await createCramPreset({
        profileId: profile.id,
        name: defaultLabel,
        deckId,
        filter,
        tag,
        limit: Math.max(1, Math.min(500, Number(limit) || 25)),
      });
      toast(`Saved filtered deck "${defaultLabel}"`, "success");
      setPresetName("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save preset", "error");
    }
  };

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    params.set("mode", "cram");
    if (deckId !== "all") params.set("deckId", deckId);
    if (filter !== "all") params.set("filter", filter);
    if (tag !== "all") params.set("tag", tag);
    const n = Math.max(1, Math.min(500, Number(limit) || 25));
    params.set("limit", String(n));
    closeDialog();
    router.push(`/study?${params.toString()}`);
  };

  return (
    <AppDialog
      open={isOpen}
      onClose={closeDialog}
      title="Custom study / cram"
      description="Practice outside your daily schedule without changing review intervals, or save the selection as a filtered deck."
      onSubmit={handleStart}
      actions={
        <>
          <Button onClick={closeDialog}>Cancel</Button>
          <Button type="submit" variant="contained">
            Start cram session
          </Button>
        </>
      }
    >
      <SelectField
        id="cram-deck"
        label="Deck (includes subdecks)"
        value={deckId}
        onChange={setDeckId}
        options={[
          { value: "all", label: `All decks in ${profile?.name ?? "profile"}` },
          ...decks.map((d) => ({ value: d.id, label: d.title })),
        ]}
      />
      <div className="grid grid-cols-2 gap-3">
        <SelectField
          id="cram-filter"
          label="Card filter"
          value={filter}
          onChange={setFilter}
          options={FILTER_OPTIONS}
        />
        <SelectField
          id="cram-tag"
          label="Tag"
          value={tag}
          onChange={setTag}
          options={[
            { value: "all", label: "Any tag" },
            ...tagsList.map((t) => ({ value: t, label: `#${t}` })),
          ]}
        />
      </div>
      <TextField
        id="cram-limit"
        label="Max cards"
        type="number"
        value={limit}
        onChange={(e) => setLimit(e.target.value)}
        slotProps={{ htmlInput: { min: 1, max: 500 } }}
      />
      <div className="flex items-center gap-2 border-t border-border pt-4">
        <TextField
          id="cram-preset-name"
          label="Save to home screen as (optional)"
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
        />
        <Button
          variant="tonal"
          startIcon={<BookmarkAddIcon />}
          className="shrink-0"
          onClick={() => void handleSavePreset()}
        >
          Save
        </Button>
      </div>
    </AppDialog>
  );
}

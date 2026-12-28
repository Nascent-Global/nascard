"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import BoltIcon from "@mui/icons-material/BoltOutlined";
import { db, deleteCramPreset } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile } from "./logic/useActiveProfile";

export default function SavedPresetsBar() {
  const profile = useActiveProfile();
  const toast = useAppStore((s) => s.toast);

  const presets =
    useLiveQuery(
      () =>
        profile
          ? db.savedPresets.where("profileId").equals(profile.id).sortBy("createdAt")
          : [],
      [profile]
    ) ?? [];

  if (presets.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <Typography variant="h3" component="h2">
        Saved filtered decks
      </Typography>
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => {
          const params = new URLSearchParams({ mode: "cram", limit: String(preset.limit) });
          if (preset.deckId !== "all") params.set("deckId", preset.deckId);
          if (preset.filter !== "all") params.set("filter", preset.filter);
          if (preset.tag !== "all") params.set("tag", preset.tag);

          return (
            // The link sits inside the label: a chip that is itself a link cannot hold a delete button
            <Chip
              key={preset.id}
              variant="outlined"
              icon={<BoltIcon />}
              label={
                <Link href={`/study?${params.toString()}`} className="hover:underline">
                  {preset.name} ({preset.limit})
                </Link>
              }
              onDelete={async () => {
                await deleteCramPreset(preset.id);
                toast(`Removed preset "${preset.name}"`, "info");
              }}
              slotProps={{ root: { "aria-label": `Saved preset ${preset.name}` } }}
            />
          );
        })}
      </div>
    </section>
  );
}

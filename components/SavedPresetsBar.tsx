"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Trash2, Zap } from "lucide-react";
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
    <div className="mt-5 flex flex-col gap-2">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Saved Filtered Decks
      </div>
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => {
          const params = new URLSearchParams({ mode: "cram", limit: String(preset.limit) });
          if (preset.deckId !== "all") params.set("deckId", preset.deckId);
          if (preset.filter !== "all") params.set("filter", preset.filter);
          if (preset.tag !== "all") params.set("tag", preset.tag);

          return (
            <div
              key={preset.id}
              className="group inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs shadow-xs hover:bg-accent transition-colors"
            >
              <Link
                href={`/study?${params.toString()}`}
                className="inline-flex items-center gap-1.5 font-medium text-foreground"
              >
                <Zap className="size-3.5 text-amber-500" />
                <span>{preset.name}</span>
                <span className="text-muted-foreground tabular-nums">({preset.limit})</span>
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await deleteCramPreset(preset.id);
                  toast(`Removed preset "${preset.name}"`, "info");
                }}
                title="Remove saved preset"
                aria-label={`Remove preset ${preset.name}`}
                className="ml-0.5 rounded p-0.5 text-muted-foreground/60 hover:bg-destructive/15 hover:text-destructive cursor-pointer"
              >
                <Trash2 className="size-3" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import { Plus, Upload, Zap } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { Button } from "./ui/button";
import { db } from "@/lib/db/database";
import { useDeckStore } from "@/store/createDeckStore";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile } from "./logic/useActiveProfile";

export default function DeckOptions() {
  const openCreateDeck = useDeckStore((s) => s.openDialog);
  const openImportExport = useAppStore((s) => s.openImportExport);
  const openCramDialog = useAppStore((s) => s.openCramDialog);
  const profile = useActiveProfile();

  const deckCount = useLiveQuery(async () => {
    if (!profile) return 0;
    return db.decks.where("profileId").equals(profile.id).count();
  }, [profile]);

  if (!deckCount) return null;

  return (
    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
      <Button onClick={openCreateDeck} variant="outline" size="sm">
        <Plus className="size-4" /> Create Deck
      </Button>
      <Button onClick={() => openCramDialog()} variant="outline" size="sm">
        <Zap className="size-4 text-amber-500" /> Custom Study
      </Button>
      <Button
        onClick={() => openImportExport("apkg")}
        variant="outline"
        size="sm"
      >
        <Upload className="size-4" /> Import File
      </Button>
    </div>
  );
}

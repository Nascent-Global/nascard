"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { Zap } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { db } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";

export default function CramDialog() {
  const router = useRouter();
  const isOpen = useAppStore((s) => s.isCramDialogOpen);
  const defaultDeckId = useAppStore((s) => s.cramDefaultDeckId);
  const closeDialog = useAppStore((s) => s.closeCramDialog);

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
  const [filter, setFilter] = useState<"all" | "new" | "lapsed" | "starred">("all");
  const [tag, setTag] = useState("all");
  const [limit, setLimit] = useState("25");

  useEffect(() => {
    if (isOpen) {
      setDeckId(defaultDeckId ?? "all");
      setFilter("all");
      setTag("all");
      setLimit("25");
    }
  }, [isOpen, defaultDeckId]);

  const tagsList = useMemo(() => allTags ?? [], [allTags]);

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
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="size-4 text-amber-500" /> Custom Study / Cram
          </DialogTitle>
          <DialogDescription>
            Practice cards outside your daily SM-2 schedule without changing their review intervals.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleStart} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Deck (includes subdecks)</Label>
            <Select value={deckId} onValueChange={setDeckId}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All decks in {profile?.name ?? "profile"}</SelectItem>
                {decks.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Card filter</Label>
              <Select
                value={filter}
                onValueChange={(v) => setFilter(v as typeof filter)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All cards</SelectItem>
                  <SelectItem value="lapsed">Missed / Lapsed</SelectItem>
                  <SelectItem value="starred">Starred only</SelectItem>
                  <SelectItem value="new">New cards only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>Tag</Label>
              <Select value={tag} onValueChange={setTag}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any tag</SelectItem>
                  {tagsList.map((t) => (
                    <SelectItem key={t} value={t}>
                      #{t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cram-limit">Max cards</Label>
            <Input
              id="cram-limit"
              type="number"
              min={1}
              max={500}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button type="submit">Start Cram Session</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

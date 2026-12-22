"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { db, deleteDeck, resetDeckProgress, updateDeck } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";

export default function DeckSettingsDialog() {
  const editingDeckId = useAppStore((s) => s.editingDeckId);
  const closeDeckSettings = useAppStore((s) => s.closeDeckSettings);
  const toast = useAppStore((s) => s.toast);

  const deck = useLiveQuery(
    () => (editingDeckId ? db.decks.get(editingDeckId) : undefined),
    [editingDeckId]
  );

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dailyNewLimit, setDailyNewLimit] = useState("");
  const [dailyReviewLimit, setDailyReviewLimit] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (deck) {
      setTitle(deck.title);
      setDescription(deck.description);
      setDailyNewLimit(deck.dailyNewLimit !== undefined ? String(deck.dailyNewLimit) : "");
      setDailyReviewLimit(
        deck.dailyReviewLimit !== undefined ? String(deck.dailyReviewLimit) : ""
      );
      setError(null);
    }
  }, [deck]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deck) return;
    setSaving(true);
    setError(null);
    try {
      const parsedNew =
        dailyNewLimit.trim() === "" ? undefined : Math.max(0, Number(dailyNewLimit));
      const parsedReview =
        dailyReviewLimit.trim() === "" ? undefined : Math.max(0, Number(dailyReviewLimit));

      await updateDeck(deck.id, {
        title,
        description,
        dailyNewLimit: Number.isFinite(parsedNew) ? parsedNew : undefined,
        dailyReviewLimit: Number.isFinite(parsedReview) ? parsedReview : undefined,
      });
      toast("Deck updated", "success");
      closeDeckSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update deck");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!deck) return;
    if (!window.confirm(`Reset all review progress in "${deck.title}"? Cards will become New.`)) {
      return;
    }
    await resetDeckProgress(deck.id);
    toast(`Progress reset for "${deck.title}"`, "info");
    closeDeckSettings();
  };

  const handleDelete = async () => {
    if (!deck) return;
    if (
      !window.confirm(
        `Delete deck "${deck.title}" and all of its cards? This cannot be undone.`
      )
    ) {
      return;
    }
    await deleteDeck(deck.id);
    toast(`Deleted deck "${deck.title}"`, "info");
    closeDeckSettings();
  };

  return (
    <Dialog open={Boolean(editingDeckId)} onOpenChange={(open) => !open && closeDeckSettings()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Deck Options</DialogTitle>
          <DialogDescription>
            Rename this deck, customize its daily study limits, or manage progress.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-deck-title">Title</Label>
            <Input
              id="edit-deck-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-deck-desc">Description</Label>
            <Textarea
              id="edit-deck-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={500}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-deck-new">New cards / day</Label>
              <Input
                id="edit-deck-new"
                type="number"
                min={0}
                value={dailyNewLimit}
                onChange={(e) => setDailyNewLimit(e.target.value)}
                placeholder="Profile default"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-deck-review">Reviews / day</Label>
              <Input
                id="edit-deck-review"
                type="number"
                min={0}
                value={dailyReviewLimit}
                onChange={(e) => setDailyReviewLimit(e.target.value)}
                placeholder="Profile default"
              />
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex items-center justify-between border-t border-border pt-3">
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleReset}>
                Reset Progress
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={handleDelete}
              >
                Delete
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeDeckSettings}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

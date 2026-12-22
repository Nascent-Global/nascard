"use client";

import { useEffect, useState } from "react";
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
import { Button } from "@/components/ui/button";
import { useAppStore, type ThemeMode } from "@/store/appStore";
import { useActiveProfile } from "./logic/useActiveProfile";
import { resetAllData, updateProfileSettings } from "@/lib/db/database";
import { cn } from "@/lib/utils";

export default function PreferencesDialog() {
  const isOpen = useAppStore((s) => s.isPreferencesOpen);
  const setOpen = useAppStore((s) => s.setPreferencesOpen);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const resetZoom = useAppStore((s) => s.resetZoom);
  const showAnswerTimer = useAppStore((s) => s.showAnswerTimer);
  const setShowAnswerTimer = useAppStore((s) => s.setShowAnswerTimer);
  const showKeyboardHints = useAppStore((s) => s.showKeyboardHints);
  const setShowKeyboardHints = useAppStore((s) => s.setShowKeyboardHints);
  const setActiveProfileId = useAppStore((s) => s.setActiveProfileId);
  const toast = useAppStore((s) => s.toast);

  const profile = useActiveProfile();

  const [dailyNew, setDailyNew] = useState("20");
  const [dailyReview, setDailyReview] = useState("200");
  const [rolloverHour, setRolloverHour] = useState("4");

  useEffect(() => {
    if (isOpen && profile) {
      setDailyNew(String(profile.dailyNewLimit));
      setDailyReview(String(profile.dailyReviewLimit));
      setRolloverHour(String(profile.dayRolloverHour));
    }
  }, [isOpen, profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    await updateProfileSettings(profile.id, {
      dailyNewLimit: Math.max(0, Math.min(9999, Number(dailyNew) || 0)),
      dailyReviewLimit: Math.max(0, Math.min(9999, Number(dailyReview) || 0)),
      dayRolloverHour: Math.max(0, Math.min(23, Number(rolloverHour) || 0)),
    });
    toast("Preferences saved", "success");
    setOpen(false);
  };

  const handleResetAll = async () => {
    if (
      !window.confirm(
        "Permanently delete ALL profiles, decks, cards, and review history from this browser?"
      )
    ) {
      return;
    }
    const fresh = await resetAllData();
    setActiveProfileId(fresh.id);
    toast("All local data reset", "info");
    setOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Preferences</DialogTitle>
          <DialogDescription>
            Appearance settings and default study limits for{" "}
            <strong>{profile?.name ?? "Default"}</strong>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="flex flex-col gap-4">
          {/* Theme */}
          <div className="flex flex-col gap-1.5">
            <Label>Theme</Label>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/60 p-1 text-sm">
              {(["light", "dark", "system"] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={cn(
                    "rounded-md py-1.5 capitalize cursor-pointer transition-colors",
                    theme === mode
                      ? "bg-card text-foreground font-medium shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Study limits */}
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pref-new">New / day</Label>
              <Input
                id="pref-new"
                type="number"
                min={0}
                max={9999}
                value={dailyNew}
                onChange={(e) => setDailyNew(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pref-review">Reviews / day</Label>
              <Input
                id="pref-review"
                type="number"
                min={0}
                max={9999}
                value={dailyReview}
                onChange={(e) => setDailyReview(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pref-rollover">Day starts (hr)</Label>
              <Input
                id="pref-rollover"
                type="number"
                min={0}
                max={23}
                value={rolloverHour}
                onChange={(e) => setRolloverHour(e.target.value)}
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3 text-sm">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Show answer timer during study</span>
              <input
                type="checkbox"
                checked={showAnswerTimer}
                onChange={(e) => setShowAnswerTimer(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Show keyboard shortcut badges</span>
              <input
                type="checkbox"
                checked={showKeyboardHints}
                onChange={(e) => setShowKeyboardHints(e.target.checked)}
              />
            </label>
            <div className="flex items-center justify-between pt-1">
              <span>Zoom level: {Math.round(zoomLevel * 100)}%</span>
              <Button type="button" variant="ghost" size="sm" onClick={resetZoom}>
                Reset
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => void handleResetAll()}
            >
              Reset All Data
            </Button>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

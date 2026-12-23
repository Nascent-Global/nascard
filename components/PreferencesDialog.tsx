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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppStore, type ThemeMode } from "@/store/appStore";
import { useActiveProfile } from "./logic/useActiveProfile";
import { resetAllData, updateProfileSettings } from "@/lib/db/database";
import {
  cleanupOrphanedMedia,
  formatBytes,
  inspectMediaStorage,
  type MediaGcReport,
} from "@/lib/db/mediaGc";
import type { LeechAction, SchedulerAlgorithm } from "@/lib/db/types";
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
  const [scheduler, setScheduler] = useState<SchedulerAlgorithm>("fsrs");
  const [desiredRetention, setDesiredRetention] = useState("90");
  const [enableFuzz, setEnableFuzz] = useState(true);
  const [burySiblings, setBurySiblings] = useState(true);
  const [leechThreshold, setLeechThreshold] = useState("8");
  const [leechAction, setLeechAction] = useState<LeechAction>("tag");
  const [mediaReport, setMediaReport] = useState<MediaGcReport | null>(null);
  const [cleaningMedia, setCleaningMedia] = useState(false);

  useEffect(() => {
    if (isOpen && profile) {
      setDailyNew(String(profile.dailyNewLimit));
      setDailyReview(String(profile.dailyReviewLimit));
      setRolloverHour(String(profile.dayRolloverHour));
      setScheduler(profile.scheduler ?? "fsrs");
      setDesiredRetention(String(Math.round((profile.desiredRetention ?? 0.9) * 100)));
      setEnableFuzz(profile.enableFuzz ?? true);
      setBurySiblings(profile.burySiblings ?? true);
      setLeechThreshold(String(profile.leechThreshold ?? 8));
      setLeechAction(profile.leechAction ?? "tag");
      void inspectMediaStorage().then(setMediaReport);
    }
  }, [isOpen, profile]);

  const handleCleanupMedia = async () => {
    setCleaningMedia(true);
    try {
      const res = await cleanupOrphanedMedia();
      toast(
        res.deletedCount > 0
          ? `Removed ${res.deletedCount} orphaned file(s) (${formatBytes(res.freedBytes)} freed)`
          : "No orphaned media files found",
        "success"
      );
      setMediaReport(await inspectMediaStorage());
    } finally {
      setCleaningMedia(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const clampedRetention = Math.max(70, Math.min(99, Number(desiredRetention) || 90)) / 100;
    await updateProfileSettings(profile.id, {
      dailyNewLimit: Math.max(0, Math.min(9999, Number(dailyNew) || 0)),
      dailyReviewLimit: Math.max(0, Math.min(9999, Number(dailyReview) || 0)),
      dayRolloverHour: Math.max(0, Math.min(23, Number(rolloverHour) || 0)),
      scheduler,
      desiredRetention: clampedRetention,
      enableFuzz,
      burySiblings,
      leechThreshold: Math.max(2, Math.min(50, Number(leechThreshold) || 8)),
      leechAction,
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
      <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Preferences</DialogTitle>
          <DialogDescription>
            Appearance, scheduler algorithm, and study rules for{" "}
            <strong>{profile?.name ?? "Default"}</strong>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="flex flex-1 flex-col gap-4 overflow-y-auto pr-1">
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

          {/* Scheduler algorithm */}
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label className="text-sm font-semibold">Scheduling Algorithm</Label>
                <p className="text-xs text-muted-foreground">
                  FSRS v4.5 adapts intervals using stability &amp; difficulty.
                </p>
              </div>
              <Select
                value={scheduler}
                onValueChange={(v) => setScheduler(v as SchedulerAlgorithm)}
              >
                <SelectTrigger className="w-32 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sm2">SM-2</SelectItem>
                  <SelectItem value="fsrs">FSRS v4.5</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {scheduler === "fsrs" && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <Label htmlFor="pref-retention" className="text-xs">
                  Desired retention (%)
                </Label>
                <Input
                  id="pref-retention"
                  type="number"
                  min={70}
                  max={99}
                  value={desiredRetention}
                  onChange={(e) => setDesiredRetention(e.target.value)}
                  className="h-8 w-20 bg-card"
                />
              </div>
            )}
          </div>

          {/* Daily limits */}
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

          {/* Leech detection */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="pref-leech-threshold" className="text-xs">
                Leech threshold (lapses)
              </Label>
              <Input
                id="pref-leech-threshold"
                type="number"
                min={2}
                max={50}
                value={leechThreshold}
                onChange={(e) => setLeechThreshold(e.target.value)}
                className="h-8 bg-card"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs">Leech action</Label>
              <Select
                value={leechAction}
                onValueChange={(v) => setLeechAction(v as LeechAction)}
              >
                <SelectTrigger size="sm" className="w-full bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="tag">Tag #leech</SelectItem>
                  <SelectItem value="suspend">Tag &amp; auto-suspend</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3 text-sm">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Interval fuzz (spread due dates)</span>
              <input
                type="checkbox"
                checked={enableFuzz}
                onChange={(e) => setEnableFuzz(e.target.checked)}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Bury reverse/cloze siblings until tomorrow</span>
              <input
                type="checkbox"
                checked={burySiblings}
                onChange={(e) => setBurySiblings(e.target.checked)}
              />
            </label>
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

          {/* Media Garbage Collection */}
          {mediaReport && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <div>
                <div className="font-semibold text-foreground">
                  Media Storage ({mediaReport.totalAssets} file{mediaReport.totalAssets === 1 ? "" : "s"} ·{" "}
                  {formatBytes(mediaReport.totalBytes)})
                </div>
                <div className="text-muted-foreground">
                  {mediaReport.orphanAssets > 0
                    ? `${mediaReport.orphanAssets} orphaned (${formatBytes(mediaReport.orphanBytes)}) ready to clean`
                    : "All stored images/audio are actively referenced."}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cleaningMedia || mediaReport.orphanAssets === 0}
                onClick={() => void handleCleanupMedia()}
              >
                {cleaningMedia ? "Cleaning…" : "Clean Up"}
              </Button>
            </div>
          )}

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

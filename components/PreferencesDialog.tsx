"use client";

import { useEffect, useState } from "react";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import AppDialog from "./AppDialog";
import Disclosure from "./Disclosure";
import SelectField from "./SelectField";
import { confirmAction } from "@/store/confirmStore";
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

const THEME_MODES: ThemeMode[] = ["light", "dark", "system"];

const SCHEDULER_OPTIONS: Array<{ value: SchedulerAlgorithm; label: string }> = [
  { value: "fsrs", label: "FSRS v4.5" },
  { value: "sm2", label: "SM-2" },
];

const LEECH_OPTIONS: Array<{ value: LeechAction; label: string }> = [
  { value: "tag", label: "Tag #leech" },
  { value: "suspend", label: "Tag and suspend" },
];

function SwitchRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <FormControlLabel
      control={<Switch checked={checked} onChange={(e) => onChange(e.target.checked)} />}
      label={label}
      labelPlacement="start"
      className="m-0 justify-between"
      slotProps={{ typography: { variant: "body2" } }}
    />
  );
}

export default function PreferencesDialog() {
  const isOpen = useAppStore((s) => s.isPreferencesOpen);
  const setOpen = useAppStore((s) => s.setPreferencesOpen);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const zoomIn = useAppStore((s) => s.zoomIn);
  const zoomOut = useAppStore((s) => s.zoomOut);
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
    const confirmed = await confirmAction({
      title: "Reset all data?",
      message:
        "Every profile, deck, card and review on this device will be permanently deleted. Create a backup first if you might need them.",
      confirmLabel: "Delete everything",
      destructive: true,
    });
    if (!confirmed) return;
    const fresh = await resetAllData();
    setActiveProfileId(fresh.id);
    toast("All local data reset", "info");
    setOpen(false);
  };

  return (
    <AppDialog
      open={isOpen}
      onClose={() => setOpen(false)}
      title="Preferences"
      description={
        <>
          Study rules apply to profile <strong>{profile?.name ?? "Default"}</strong>.
        </>
      }
      fullScreenOnMobile
      onSubmit={handleSave}
      actions={
        <>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit" variant="contained">
            Save
          </Button>
        </>
      }
    >
      <section className="flex flex-col gap-3">
        <Typography variant="h3">Theme</Typography>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={theme}
          onChange={(_, next: ThemeMode | null) => next && setTheme(next)}
          aria-label="Theme"
        >
          {THEME_MODES.map((mode) => (
            <ToggleButton key={mode} value={mode} className="capitalize">
              {mode}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </section>

      <section className="flex flex-col gap-4 pt-2">
        <Typography variant="h3">Daily limits</Typography>
        <div className="grid grid-cols-2 gap-4">
          <TextField
            id="pref-new"
            label="New / day"
            type="number"
            value={dailyNew}
            onChange={(e) => setDailyNew(e.target.value)}
            slotProps={{ htmlInput: { min: 0, max: 9999 } }}
          />
          <TextField
            id="pref-review"
            label="Reviews / day"
            type="number"
            value={dailyReview}
            onChange={(e) => setDailyReview(e.target.value)}
            slotProps={{ htmlInput: { min: 0, max: 9999 } }}
          />
        </div>
      </section>

      <Disclosure label="Advanced">
        <Typography variant="h3">Display</Typography>
        <div className="flex flex-col">
          <div className="flex items-center justify-between text-sm">
            <span>Zoom</span>
            <span className="flex items-center gap-1 tabular-nums">
              <IconButton onClick={zoomOut} aria-label="Zoom out">
                <RemoveIcon fontSize="small" />
              </IconButton>
              <Button size="small" onClick={resetZoom} title="Reset zoom">
                {Math.round(zoomLevel * 100)}%
              </Button>
              <IconButton onClick={zoomIn} aria-label="Zoom in">
                <AddIcon fontSize="small" />
              </IconButton>
            </span>
          </div>
        <SwitchRow
          label="Show answer timer during study"
          checked={showAnswerTimer}
          onChange={setShowAnswerTimer}
        />
        <SwitchRow
          label="Show keyboard shortcut badges"
          checked={showKeyboardHints}
          onChange={setShowKeyboardHints}
        />
        </div>

        <Typography variant="h3">Scheduling</Typography>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField
            id="pref-scheduler"
            label="Algorithm"
            value={scheduler}
            onChange={setScheduler}
            options={SCHEDULER_OPTIONS}
            helperText="FSRS adapts to stability and difficulty"
          />
          {scheduler === "fsrs" && (
            <TextField
              id="pref-retention"
              label="Desired retention (%)"
              type="number"
              value={desiredRetention}
              onChange={(e) => setDesiredRetention(e.target.value)}
              slotProps={{ htmlInput: { min: 70, max: 99 } }}
            />
          )}
        </div>
          <TextField
            id="pref-rollover"
            label="Day starts (hour)"
            type="number"
            value={rolloverHour}
            onChange={(e) => setRolloverHour(e.target.value)}
            slotProps={{ htmlInput: { min: 0, max: 23 } }}
          />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id="pref-leech-threshold"
            label="Leech threshold (lapses)"
            type="number"
            value={leechThreshold}
            onChange={(e) => setLeechThreshold(e.target.value)}
            slotProps={{ htmlInput: { min: 2, max: 50 } }}
          />
          <SelectField
            id="pref-leech-action"
            label="Leech action"
            value={leechAction}
            onChange={setLeechAction}
            options={LEECH_OPTIONS}
          />
        </div>
        <div className="flex flex-col">
          <SwitchRow
            label="Interval fuzz (spread due dates)"
            checked={enableFuzz}
            onChange={setEnableFuzz}
          />
          <SwitchRow
            label="Bury reverse/cloze siblings until tomorrow"
            checked={burySiblings}
            onChange={setBurySiblings}
          />
        </div>

        <Typography variant="h3">Data</Typography>
        {mediaReport && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm">
              <div>
                Media storage: {mediaReport.totalAssets} file
                {mediaReport.totalAssets === 1 ? "" : "s"} ({formatBytes(mediaReport.totalBytes)})
              </div>
              <div className="text-xs text-muted-foreground">
                {mediaReport.orphanAssets > 0
                  ? `${mediaReport.orphanAssets} orphaned (${formatBytes(mediaReport.orphanBytes)}) ready to clean`
                  : "All stored images and audio are in use."}
              </div>
            </div>
            <Button
              variant="tonal"
              disabled={cleaningMedia || mediaReport.orphanAssets === 0}
              onClick={() => void handleCleanupMedia()}
            >
              {cleaningMedia ? "Cleaning…" : "Clean up"}
            </Button>
          </div>
        )}
        <Button
          variant="outlined"
          color="error"
          className="self-start"
          onClick={() => void handleResetAll()}
        >
          Reset all data
        </Button>
      </Disclosure>
    </AppDialog>
  );
}

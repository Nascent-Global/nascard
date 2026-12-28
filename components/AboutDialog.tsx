"use client";

import Typography from "@mui/material/Typography";
import AppDialog from "./AppDialog";
import { Kbd } from "./common";
import { useAppStore } from "@/store/appStore";

const SHORTCUTS = [
  ["Ctrl+K", "Open Command Palette"],
  ["Space / Enter / Tap", "Reveal card answer during study"],
  ["1 / 2 / 3 / 4", "Rate Again / Hard / Good / Easy (or Quiz options)"],
  ["Swipe ← / → / ↑", "Rate Again / Good / Easy (mobile)"],
  ["V", "Read card aloud (offline TTS)"],
  ["Ctrl+Z", "Undo last review in study session"],
  ["E", "Edit current card in study session"],
  ["*", "Toggle star on current card"],
  ["S", "Suspend current card"],
  ["j / k / Enter / /", "Navigate, edit, and search in Card Browser"],
  ["A", "Open Add Card dialog (outside inputs)"],
  ["Ctrl+Enter", "Save card in card editor"],
  ["Ctrl+Shift+P", "Switch profile"],
  ["Ctrl+I", "Import a file"],
  ["Ctrl+E", "Back up now"],
  ["Ctrl+,", "Open Preferences"],
  ["Ctrl++ / - / 0", "Zoom In / Out / Reset"],
  ["Ctrl+Shift+F", "Toggle Full Screen"],
] as const;

export default function AboutDialog() {
  const isOpen = useAppStore((s) => s.isAboutOpen);
  const setOpen = useAppStore((s) => s.setAboutOpen);

  return (
    <AppDialog
      open={isOpen}
      onClose={() => setOpen(false)}
      title="Nascard"
      description="Offline-first spaced repetition flashcards with FSRS and SM-2 scheduling, Markdown and KaTeX."
    >
      <Typography variant="h3">Keyboard shortcuts</Typography>
      <dl className="flex flex-col">
        {SHORTCUTS.map(([keys, desc]) => (
          <div
            key={keys}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border py-2 text-sm last:border-b-0"
          >
            <dt>
              <Kbd>{keys}</Kbd>
            </dt>
            <dd className="text-muted-foreground">{desc}</dd>
          </div>
        ))}
      </dl>
      <Typography variant="body2" color="textSecondary">
        All data stays on this device. Use{" "}
        <strong>More options → Back up now</strong> regularly to keep a copy elsewhere.
      </Typography>
    </AppDialog>
  );
}

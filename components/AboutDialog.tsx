"use client";

import AppDialog from "./AppDialog";
import { Kbd } from "./common";
import { useAppStore } from "@/store/appStore";

const SHORTCUTS = [
  ["?", "Show this list"],
  ["Ctrl+K", "Search for any action or subject"],
  ["Alt+1 / 2 / 3 / 4", "Go to Library / Browse / Stats / Quiz"],
  ["N", "New subject"],
  ["[", "Collapse or expand the sidebar"],
  ["↑ / ↓", "Move between subjects, cards or quiz options"],
  ["← / →", "Hide or show subdecks"],
  ["Space / Enter / Tap", "Reveal card answer during study"],
  ["Space / Enter", "Go to the next quiz question"],
  ["1 / 2 / 3 / 4", "Rate Again / Hard / Good / Easy (or Quiz options)"],
  ["↑ / ↓ / PgUp / PgDn", "Scroll a long card during study"],
  ["Esc", "Leave study, quiz or a file, or close a dialog"],
  ["+ / - / 0", "Zoom a PDF, or fit it to the window"],
  ["Swipe ← / → / ↑", "Rate Again / Good / Easy (mobile)"],
  ["V", "Read card aloud (offline TTS)"],
  ["Ctrl+Z", "Undo last review in study session"],
  ["E", "Edit current card in study session"],
  ["*", "Toggle star on current card"],
  ["S", "Suspend current card"],
  ["j / k / Enter / /", "Move, edit and search in Browse"],
  ["X / Delete", "Select or delete cards in Browse"],
  ["A", "Open Add Card dialog (outside inputs)"],
  ["Arrows / Shift+Arrows", "Move or resize an image occlusion box"],
  ["Ctrl+Enter", "Save card in card editor"],
  ["Ctrl+Shift+P", "Switch profile"],
  ["Ctrl+I", "Import a file"],
  ["Ctrl+E", "Back up now"],
  ["Ctrl+,", "Open Preferences"],
  ["Ctrl++ / - / 0", "Zoom In / Out / Reset"],
  ["Ctrl+Shift+F", "Toggle Full Screen"],
] as const;

function isMac() {
    return typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
}

function formatKeys(keys: string, mac: boolean) {
    if (!mac) return keys;
    return keys.split("Ctrl").flatMap((part, i) =>
        i === 0
        ? [part]
        : [<span key={i} className="font-sans text-[0.8125rem] leading-none">⌘</span>, part]
    );
}

export default function AboutDialog() {
  const isOpen = useAppStore((s) => s.isAboutOpen);
    const setOpen = useAppStore((s) => s.setAboutOpen);
    const mac = isMac();

  return (
    <AppDialog
      open={isOpen}
      onClose={() => setOpen(false)}
      title="Keyboard shortcuts"
    >
      <dl className="flex flex-col">
        {SHORTCUTS.map(([keys, desc]) => (
          <div
            key={keys}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border py-2 text-sm last:border-b-0"
          >
            <dt>
              <Kbd>{formatKeys(keys, mac)}</Kbd>
            </dt>
            <dd className="text-muted-foreground">{desc}</dd>
          </div>
        ))}
      </dl>
    </AppDialog>
  );
}

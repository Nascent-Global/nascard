"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  ["Ctrl+I", "Import CSV / TSV"],
  ["Ctrl+E", "Export full JSON backup"],
  ["Ctrl+,", "Open Preferences"],
  ["Ctrl++ / - / 0", "Zoom In / Out / Reset"],
  ["Ctrl+Shift+F", "Toggle Full Screen"],
] as const;

export default function AboutDialog() {
  const isOpen = useAppStore((s) => s.isAboutOpen);
  const setOpen = useAppStore((s) => s.setAboutOpen);

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nascard</DialogTitle>
          <DialogDescription>
            Offline-first spaced repetition flashcards powered by IndexedDB (Dexie), SM-2 scheduling, Markdown, and KaTeX.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Keyboard Shortcuts</h3>
          <div className="max-h-72 overflow-y-auto rounded-md border border-border">
            <table className="w-full text-xs">
              <tbody>
                {SHORTCUTS.map(([keys, desc]) => (
                  <tr key={keys} className="border-b border-border last:border-0">
                    <td className="w-36 whitespace-nowrap px-3 py-1.5 font-mono font-medium">
                      <kbd className="rounded border border-border bg-muted px-1.5 py-0.5">
                        {keys}
                      </kbd>
                    </td>
                    <td className="px-3 py-1.5 text-muted-foreground">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="pt-1 text-xs text-muted-foreground">
            All data stays locally in your browser&apos;s IndexedDB. Use{" "}
            <strong>File → Create Backup (JSON)</strong> regularly to back up across devices.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

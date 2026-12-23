"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BarChart3,
  Download,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Palette,
  Play,
  Plus,
  Search,
  Settings,
  Upload,
  User,
  Zap,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { db } from "@/lib/db/database";
import { useAppStore } from "@/store/appStore";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { useDeckStore } from "@/store/createDeckStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { triggerQuickJsonExport } from "./logic/handleKeyboard";
import { cn } from "@/lib/utils";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

export default function CommandPalette() {
  const router = useRouter();
  const isOpen = useAppStore((s) => s.isCommandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openOcclusionDialog = useAppStore((s) => s.openOcclusionDialog);
  const openCramDialog = useAppStore((s) => s.openCramDialog);
  const openImportExport = useAppStore((s) => s.openImportExport);
  const setPreferencesOpen = useAppStore((s) => s.setPreferencesOpen);
  const cycleTheme = useAppStore((s) => s.cycleTheme);
  const openProfileDialog = useProfileDialogStore((s) => s.openDialog);
  const openCreateDeck = useDeckStore((s) => s.openDialog);

  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);
  const rawPresets = useLiveQuery(
    () =>
      profile ? db.savedPresets.where("profileId").equals(profile.id).toArray() : [],
    [profile]
  );
  const presets = useMemo(() => rawPresets ?? [], [rawPresets]);

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const items = useMemo<CommandItem[]>(() => {
    const close = () => setOpen(false);
    const list: CommandItem[] = [
      {
        id: "act-add-card",
        group: "Actions",
        label: "Add Card",
        hint: "A",
        icon: Plus,
        onSelect: () => {
          close();
          openAddCard();
        },
      },
      {
        id: "act-occlusion",
        group: "Actions",
        label: "Image Occlusion",
        icon: ImageIcon,
        onSelect: () => {
          close();
          openOcclusionDialog();
        },
      },
      {
        id: "act-quiz",
        group: "Actions",
        label: "Quiz Mode (Multiple Choice)",
        icon: HelpCircle,
        onSelect: () => {
          close();
          router.push("/quiz");
        },
      },
      {
        id: "act-create-deck",
        group: "Actions",
        label: "Create Deck",
        icon: Layers,
        onSelect: () => {
          close();
          openCreateDeck();
        },
      },
      {
        id: "act-cram",
        group: "Actions",
        label: "Custom Study / Cram",
        icon: Zap,
        onSelect: () => {
          close();
          openCramDialog();
        },
      },
      {
        id: "act-import",
        group: "Actions",
        label: "Import File (JSON / .apkg / CSV)",
        icon: Upload,
        onSelect: () => {
          close();
          openImportExport("apkg");
        },
      },
      {
        id: "act-export",
        group: "Actions",
        label: "Export Full JSON Backup",
        hint: "Ctrl+E",
        icon: Download,
        onSelect: () => {
          close();
          void triggerQuickJsonExport();
        },
      },
      {
        id: "act-theme",
        group: "Actions",
        label: "Cycle Theme (Light / Dark / System)",
        icon: Palette,
        onSelect: () => {
          close();
          cycleTheme();
        },
      },
      {
        id: "act-profile",
        group: "Actions",
        label: "Switch Profile",
        hint: "Ctrl+Shift+P",
        icon: User,
        onSelect: () => {
          close();
          openProfileDialog();
        },
      },
      {
        id: "act-prefs",
        group: "Actions",
        label: "Open Preferences (FSRS / Limits / Leech)",
        hint: "Ctrl+,",
        icon: Settings,
        onSelect: () => {
          close();
          setPreferencesOpen(true);
        },
      },
      {
        id: "nav-decks",
        group: "Navigate",
        label: "Go to Decks",
        icon: Layers,
        onSelect: () => {
          close();
          router.push("/");
        },
      },
      {
        id: "nav-browse",
        group: "Navigate",
        label: "Go to Card Browser",
        icon: Search,
        onSelect: () => {
          close();
          router.push("/browse");
        },
      },
      {
        id: "nav-stats",
        group: "Navigate",
        label: "Go to Statistics",
        icon: BarChart3,
        onSelect: () => {
          close();
          router.push("/stats");
        },
      },
    ];

    for (const preset of presets) {
      const params = new URLSearchParams({ mode: "cram", limit: String(preset.limit) });
      if (preset.deckId !== "all") params.set("deckId", preset.deckId);
      if (preset.filter !== "all") params.set("filter", preset.filter);
      if (preset.tag !== "all") params.set("tag", preset.tag);
      list.push({
        id: `preset-${preset.id}`,
        group: "Saved Filtered Decks",
        label: preset.name,
        hint: `${preset.limit} max`,
        icon: Zap,
        onSelect: () => {
          close();
          router.push(`/study?${params.toString()}`);
        },
      });
    }

    for (const deck of decks) {
      list.push({
        id: `deck-${deck.id}`,
        group: "Study Deck",
        label: deck.title,
        icon: Play,
        onSelect: () => {
          close();
          router.push(`/study?deckId=${encodeURIComponent(deck.id)}`);
        },
      });
    }

    return list;
  }, [
    decks,
    presets,
    router,
    setOpen,
    openAddCard,
    openOcclusionDialog,
    openCreateDeck,
    openCramDialog,
    openImportExport,
    cycleTheme,
    openProfileDialog,
    setPreferencesOpen,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].onSelect();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-lg" onKeyDown={handleKeyDown}>
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command, deck, or saved preset…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            Esc
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No matching commands or decks.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              return (
                <div key={item.id}>
                  {item.group !== prevGroup && (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={item.onSelect}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm cursor-pointer transition-colors",
                      idx === selectedIndex
                        ? "bg-accent text-foreground font-medium"
                        : "text-foreground/90 hover:bg-accent/60"
                    )}
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.hint && (
                      <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {item.hint}
                      </kbd>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

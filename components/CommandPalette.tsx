"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import Dialog from "@mui/material/Dialog";
import InputBase from "@mui/material/InputBase";
import type { SvgIconComponent } from "@mui/icons-material";
import AccountCircleIcon from "@mui/icons-material/AccountCircleOutlined";
import AddIcon from "@mui/icons-material/Add";
import BarChartIcon from "@mui/icons-material/BarChart";
import BoltIcon from "@mui/icons-material/BoltOutlined";
import DownloadIcon from "@mui/icons-material/DownloadOutlined";
import FolderIcon from "@mui/icons-material/FolderOutlined";
import ImageIcon from "@mui/icons-material/ImageOutlined";
import LibraryIcon from "@mui/icons-material/LibraryBooksOutlined";
import PaletteIcon from "@mui/icons-material/PaletteOutlined";
import PlayArrowIcon from "@mui/icons-material/PlayArrowOutlined";
import QuizIcon from "@mui/icons-material/QuizOutlined";
import SearchIcon from "@mui/icons-material/Search";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import StyleIcon from "@mui/icons-material/StyleOutlined";
import UploadIcon from "@mui/icons-material/FileUploadOutlined";
import { Kbd } from "./common";
import { db } from "@/lib/db/database";
import { canUseDirectories } from "@/lib/library/client";
import { subjectHref } from "@/lib/library/paths";
import { useAppStore } from "@/store/appStore";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { useDeckStore } from "@/store/createDeckStore";
import { startAddingDirectory } from "@/store/directoryStore";
import { useActiveProfile, useProfileDecks } from "./logic/useActiveProfile";
import { useDirectories } from "./logic/useSubjects";
import { createBackup } from "./logic/handleKeyboard";
import { cn } from "@/lib/utils";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: SvgIconComponent;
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
  const createSubject = useDeckStore((s) => s.createSubject);

  const profile = useActiveProfile();
  const decks = useProfileDecks(profile?.id);
  const rawPresets = useLiveQuery(
    () =>
      profile ? db.savedPresets.where("profileId").equals(profile.id).toArray() : [],
    [profile]
  );
  const presets = useMemo(() => rawPresets ?? [], [rawPresets]);
  const directories = useDirectories();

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
        icon: AddIcon,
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
        icon: QuizIcon,
        onSelect: () => {
          close();
          router.push("/quiz");
        },
      },
      {
        id: "act-create-subject",
        group: "Actions",
        label: "Create Subject",
        icon: LibraryIcon,
        onSelect: () => {
          close();
          createSubject();
        },
      },
      ...(isOpen && canUseDirectories()
        ? [
            {
              id: "act-add-folder",
              group: "Actions",
              label: "Add Subject From Folder",
              icon: FolderIcon,
              onSelect: () => {
                close();
                void startAddingDirectory();
              },
            },
          ]
        : []),
      {
        id: "act-cram",
        group: "Actions",
        label: "Custom Study / Cram",
        icon: BoltIcon,
        onSelect: () => {
          close();
          openCramDialog();
        },
      },
      {
        id: "act-import",
        group: "Actions",
        label: "Import File",
        icon: UploadIcon,
        onSelect: () => {
          close();
          openImportExport("import");
        },
      },
      {
        id: "act-export",
        group: "Actions",
        label: "Back Up Now",
        hint: "Ctrl+E",
        icon: DownloadIcon,
        onSelect: () => {
          close();
          void createBackup();
        },
      },
      {
        id: "act-theme",
        group: "Actions",
        label: "Cycle Theme (Light / Dark / System)",
        icon: PaletteIcon,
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
        icon: AccountCircleIcon,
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
        icon: SettingsIcon,
        onSelect: () => {
          close();
          setPreferencesOpen(true);
        },
      },
      {
        id: "nav-library",
        group: "Navigate",
        label: "Go to Library",
        icon: LibraryIcon,
        onSelect: () => {
          close();
          router.push("/");
        },
      },
      {
        id: "nav-browse",
        group: "Navigate",
        label: "Go to Card Browser",
        icon: StyleIcon,
        onSelect: () => {
          close();
          router.push("/browse");
        },
      },
      {
        id: "nav-stats",
        group: "Navigate",
        label: "Go to Statistics",
        icon: BarChartIcon,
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
        group: "Saved Custom Study",
        label: preset.name,
        hint: `${preset.limit} max`,
        icon: BoltIcon,
        onSelect: () => {
          close();
          router.push(`/study?${params.toString()}`);
        },
      });
    }

    for (const deck of decks) {
      const directory = directories?.find((d) => d.deckId === deck.id);
      list.push({
        id: `subject-${deck.id}`,
        group: "Open",
        label: deck.title,
        icon: directory ? FolderIcon : LibraryIcon,
        onSelect: () => {
          close();
          router.push(subjectHref(deck.id, Boolean(directory)));
        },
      });
    }
    for (const deck of decks) {
      list.push({
        id: `study-${deck.id}`,
        group: "Study",
        label: deck.title,
        icon: PlayArrowIcon,
        onSelect: () => {
          close();
          router.push(`/study?deckId=${encodeURIComponent(deck.id)}`);
        },
      });
    }

    return list;
  }, [
    isOpen,
    decks,
    directories,
    presets,
    router,
    setOpen,
    openAddCard,
    openOcclusionDialog,
    createSubject,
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

  const selectedId = filtered[selectedIndex]?.id;
  useEffect(() => {
    if (selectedId) {
      document.getElementById(`command-${selectedId}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedId]);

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
    <Dialog
      open={isOpen}
      onClose={() => setOpen(false)}
      onKeyDown={handleKeyDown}
      maxWidth="sm"
      fullWidth
      aria-label="Command palette"
      className="[&_.MuiDialog-container]:items-start"
    >
      <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3">
        <SearchIcon className="text-muted-foreground" />
        <InputBase
          autoFocus
          fullWidth
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search commands and subjects"
          slotProps={{
            input: {
              role: "combobox",
              "aria-label": "Search commands",
              "aria-expanded": true,
              "aria-controls": "command-list",
              "aria-activedescendant": selectedId ? `command-${selectedId}` : undefined,
            },
          }}
        />
        <Kbd>Esc</Kbd>
      </div>

      <div id="command-list" role="listbox" aria-label="Commands" className="max-h-96 overflow-y-auto p-2">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No matching commands or decks.
          </p>
        ) : (
          filtered.map((item, idx) => {
            const Icon = item.icon;
            const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
            return (
              <div key={item.id} role="presentation">
                {item.group !== prevGroup && (
                  <div role="presentation" className="px-3 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                    {item.group}
                  </div>
                )}
                {/* Focus stays in the search field; arrow keys move the selection */}
                <div
                  id={`command-${item.id}`}
                  role="option"
                  aria-selected={idx === selectedIndex}
                  onMouseMove={() => setSelectedIndex(idx)}
                  onClick={item.onSelect}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
                    idx === selectedIndex && "bg-accent"
                  )}
                >
                  <Icon fontSize="small" className="text-muted-foreground" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.hint && <span className="text-xs text-muted-foreground">{item.hint}</span>}
                </div>
              </div>
            );
          })
        )}
      </div>
    </Dialog>
  );
}

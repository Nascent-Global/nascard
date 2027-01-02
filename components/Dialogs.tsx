"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import { idle } from "@/lib/idle";
import { useAppStore } from "@/store/appStore";
import { useConfirmStore } from "@/store/confirmStore";
import { useDeckStore } from "@/store/createDeckStore";
import { useDirectoryStore } from "@/store/directoryStore";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { CardBrowser, StatsDashboard } from "./lazyViews";
import { useIsSettled } from "./logic/useIsSettled";

interface DialogEntry {
  useIsOpen: () => boolean;
  load: () => Promise<{ default: ComponentType }>;
  /** Removed once it is closed, because it would follow every change to the cards */
  isTemporary?: boolean;
}

/** Every dialog, the most used first. None is part of the code that the app starts with. */
const DIALOGS: DialogEntry[] = [
  { useIsOpen: () => useAppStore((s) => s.isCardDialogOpen), load: () => import("./CardEditorDialog") },
  {
    useIsOpen: () => useAppStore((s) => s.isCommandPaletteOpen),
    load: () => import("./CommandPalette"),
    isTemporary: true,
  },
  { useIsOpen: () => useConfirmStore((s) => s.isOpen), load: () => import("./ConfirmDialog") },
  { useIsOpen: () => useDeckStore((s) => s.isOpen), load: () => import("./CreateSubjectDialog") },
  {
    useIsOpen: () => useDirectoryStore((s) => s.optionsOpen),
    load: () => import("./SubjectOptionsDialog"),
  },
  {
    useIsOpen: () => useDirectoryStore((s) => s.picked !== null),
    load: () => import("./AddFolderDialog"),
  },
  { useIsOpen: () => useProfileDialogStore((s) => s.isOpen), load: () => import("./ProfilePicker") },
  { useIsOpen: () => useAppStore((s) => s.isPreferencesOpen), load: () => import("./PreferencesDialog") },
  { useIsOpen: () => useAppStore((s) => s.isImportExportOpen), load: () => import("./ImportExportDialog") },
  { useIsOpen: () => useAppStore((s) => s.sharingDeckId !== null), load: () => import("./ShareDeckDialog") },
  { useIsOpen: () => useAppStore((s) => s.isCramDialogOpen), load: () => import("./CramDialog") },
  { useIsOpen: () => useAppStore((s) => s.isOcclusionOpen), load: () => import("./ImageOcclusionDialog") },
  { useIsOpen: () => useAppStore((s) => s.isAboutOpen), load: () => import("./AboutDialog") },
];

/** Longer than the closing animation */
const CLOSE_MS = 500;

/** The pages behind the menu, the most used first */
const PAGES = ["/study", "/subject", "/subject/cards", "/browse", "/quiz", "/stats"];

function DialogOnDemand({ useIsOpen, load, isTemporary }: DialogEntry) {
  const isOpen = useIsOpen();
  const [Dialog, setDialog] = useState<ComponentType | null>(null);

  useEffect(() => {
    if (!isOpen || Dialog) return;
    let cancelled = false;
    load()
      .then((loaded) => !cancelled && setDialog(() => loaded.default))
      .catch((err) => {
        console.error("Could not load the dialog:", err);
        useAppStore.getState().toast("This could not be opened. Restart Nascard.", "error");
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, Dialog, load]);

  useEffect(() => {
    if (!isTemporary || isOpen || !Dialog) return;
    const timer = setTimeout(() => setDialog(null), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [isTemporary, isOpen, Dialog]);

  return Dialog && <Dialog />;
}

export default function Dialogs() {
  const router = useRouter();
  const isSettled = useIsSettled();

  // Pages and dialogs are loaded one by one in the background, so that they open at once
  useEffect(() => {
    if (!isSettled) return;
    let cancelled = false;
    void (async () => {
      for (const page of PAGES) {
        await idle();
        if (cancelled) return;
        router.prefetch(page);
      }
      for (const load of [CardBrowser.preload, ...DIALOGS.map((d) => d.load), StatsDashboard.preload]) {
        await idle();
        if (cancelled) return;
        await load().catch(() => {});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isSettled, router]);

  return DIALOGS.map((dialog, index) => <DialogOnDemand key={index} {...dialog} />);
}

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useDeckStore } from "@/store/createDeckStore";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { useAppStore } from "@/store/appStore";
import { toggleFullScreen } from "./fullScreen";
import { exportDatabase } from "@/lib/db/database";
import { buildBackupZip, formatBackupFilename } from "@/lib/io/backup";
import { canUseDirectories } from "@/lib/library/client";
import { saveFile } from "@/lib/io/saveFile";

/** True when a key press belongs to a field, dropdown, menu or dialog rather than the page. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  // A checkbox takes no text, so shortcuts keep working right after ticking one
  if (target instanceof HTMLInputElement && target.type === "checkbox") {
    return target.closest(".MuiModal-root") !== null;
  }
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (target.isContentEditable) return true;
  // MUI dialogs, menus and select popups all render inside a Modal
  return target.closest('.MuiModal-root, [role="combobox"]') !== null;
}

/** True when Enter or Space already does something on the focused element, so pages must not take it. */
export function isActivatable(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('a[href], button, input, select, summary, audio, [role="button"]') !== null
  );
}

/** Pages in navigation order: Alt+1 opens the first one */
const PAGE_SHORTCUTS = ["/", "/browse", "/stats", "/quiz", "/directories"];

export async function createBackup() {
  const { toast, setLastBackupAt } = useAppStore.getState();
  try {
    const { payload, media } = await exportDatabase();
    const saved = await saveFile(formatBackupFilename(), await buildBackupZip(payload, media));
    if (saved) {
      setLastBackupAt(Date.parse(payload.exportedAt));
      toast("Backup saved", "success");
    }
  } catch (err) {
    toast(err instanceof Error ? err.message : "Could not create the backup", "error");
  }
}

export function useGlobalShortcuts() {
  const router = useRouter();
  const openProfileDialog = useProfileDialogStore((s) => s.openDialog);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCtrl = e.ctrlKey || e.metaKey;
      const isShift = e.shiftKey;
      const key = e.key.toLowerCase();
      const store = useAppStore.getState();

      if (isCtrl && isShift && key === "p") {
        e.preventDefault();
        openProfileDialog();
        return;
      }

      if (isCtrl && isShift && key === "f") {
        e.preventDefault();
        toggleFullScreen();
        return;
      }

      if (isCtrl && !isShift && key === "k") {
        e.preventDefault();
        store.toggleCommandPalette();
        return;
      }

      if (isCtrl && !isShift && key === "i") {
        e.preventDefault();
        store.openImportExport("import");
        return;
      }

      if (isCtrl && !isShift && key === "e") {
        e.preventDefault();
        void createBackup();
        return;
      }

      if (isCtrl && !isShift && key === ",") {
        e.preventDefault();
        store.setPreferencesOpen(true);
        return;
      }

      if (isCtrl && !isShift && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        store.zoomIn();
        return;
      }

      if (isCtrl && !isShift && e.key === "-") {
        e.preventDefault();
        store.zoomOut();
        return;
      }

      if (isCtrl && !isShift && e.key === "0") {
        e.preventDefault();
        store.resetZoom();
        return;
      }

      // e.code, because Alt changes the character on some keyboard layouts
      const page = /^Digit([1-5])$/.exec(e.code);
      if (page && e.altKey && !isCtrl && !isShift && !isTypingTarget(e.target)) {
        e.preventDefault();
        const href = PAGE_SHORTCUTS[Number(page[1]) - 1];
        if (href !== "/directories" || canUseDirectories()) router.push(href);
        return;
      }

      // Single-key shortcuts only when no dialog is open and not typing
      const anyDialogOpen =
        store.isCardDialogOpen ||
        store.isCommandPaletteOpen ||
        store.isPreferencesOpen ||
        store.isImportExportOpen ||
        store.isAboutOpen ||
        store.editingDeckId !== null;

      if (isCtrl || e.altKey || isTypingTarget(e.target) || anyDialogOpen) return;

      // Typing "?" takes Shift on most layouts
      if (e.key === "?") {
        e.preventDefault();
        store.setAboutOpen(true);
      } else if (e.key === "[") {
        e.preventDefault();
        store.toggleSidebar();
      } else if (!isShift && key === "a") {
        e.preventDefault();
        store.openAddCard();
      } else if (!isShift && key === "n") {
        e.preventDefault();
        useDeckStore.getState().openDialog();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openProfileDialog, router]);
}

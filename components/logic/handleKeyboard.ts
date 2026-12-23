import { useEffect } from "react";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { useAppStore } from "@/store/appStore";
import { toggleFullScreen } from "./fullScreen";
import { exportDatabasePayload } from "@/lib/db/database";
import { formatBackupFilename } from "@/lib/io/backup";
import { downloadTextFile } from "@/lib/io/csv";

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (target.isContentEditable) return true;
  return false;
}

export async function triggerQuickJsonExport() {
  try {
    const payload = await exportDatabasePayload();
    downloadTextFile(
      formatBackupFilename(),
      JSON.stringify(payload, null, 2),
      "application/json"
    );
    useAppStore.getState().toast("Backup exported successfully", "success");
  } catch (err) {
    useAppStore
      .getState()
      .toast(err instanceof Error ? err.message : "Failed to export backup", "error");
  }
}

export function useGlobalShortcuts() {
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
        store.openImportExport("csv-import");
        return;
      }

      if (isCtrl && !isShift && key === "e") {
        e.preventDefault();
        void triggerQuickJsonExport();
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

      // Single-key shortcuts only when no dialog is open and not typing
      const anyDialogOpen =
        store.isCardDialogOpen ||
        store.isCommandPaletteOpen ||
        store.isPreferencesOpen ||
        store.isImportExportOpen ||
        store.isAboutOpen ||
        store.editingDeckId !== null;

      if (!isCtrl && !isShift && !e.altKey && !isTypingTarget(e.target) && !anyDialogOpen) {
        if (key === "a") {
          e.preventDefault();
          store.openAddCard();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openProfileDialog]);
}

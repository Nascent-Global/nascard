import { useEffect } from "react";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { exportDB } from "./downloadDB";
import { importDB } from "./importDB";
import { toggleFullScreen } from "./fullScreen";

export function useGlobalShortcuts() {
  const openDialog = useProfileDialogStore((state) => state.openDialog);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCtrl = e.ctrlKey || e.metaKey;
      const isShift = e.shiftKey;
      const key = e.key.toLowerCase();

      if (isCtrl && isShift && key === "p") {
        e.preventDefault();
        openDialog();
      }

      if (isCtrl && !isShift && key === "i") {
        e.preventDefault();
        importDB();
      }
      if (isCtrl && !isShift && key === "e") {
        e.preventDefault();
        exportDB();
      }

      if (isCtrl && isShift && key === "f") {
        toggleFullScreen();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openDialog]);
}

"use client";

import { useRouter } from "next/navigation";
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from "@/components/ui/menubar";
import { useProfileDialogStore } from "@/store/useProfileDialogStore";
import { useAppStore } from "@/store/appStore";
import {
  triggerQuickJsonExport,
  useGlobalShortcuts,
} from "./logic/handleKeyboard";
import { toggleFullScreen } from "./logic/fullScreen";

export default function MenuBar() {
  const router = useRouter();
  const openProfileDialog = useProfileDialogStore((s) => s.openDialog);
  const openAddCard = useAppStore((s) => s.openAddCard);
  const openOcclusionDialog = useAppStore((s) => s.openOcclusionDialog);
  const openCramDialog = useAppStore((s) => s.openCramDialog);
  const openImportExport = useAppStore((s) => s.openImportExport);
  const setPreferencesOpen = useAppStore((s) => s.setPreferencesOpen);
  const setAboutOpen = useAppStore((s) => s.setAboutOpen);
  const cycleTheme = useAppStore((s) => s.cycleTheme);
  const theme = useAppStore((s) => s.theme);
  const zoomIn = useAppStore((s) => s.zoomIn);
  const zoomOut = useAppStore((s) => s.zoomOut);
  const resetZoom = useAppStore((s) => s.resetZoom);

  useGlobalShortcuts();

  return (
    <Menubar className="rounded-none border-x-0 border-t-0 border-b border-border/80 bg-background/95 px-2 shadow-none backdrop-blur-sm">
      <MenubarMenu>
        <MenubarTrigger className="cursor-pointer">File</MenubarTrigger>
        <MenubarContent>
          <MenubarItem onClick={openProfileDialog}>
            Switch Profile <MenubarShortcut>Ctrl+Shift+P</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem onClick={() => openImportExport("deck-json")}>
            Import Deck JSON (.nascard.json)
          </MenubarItem>
          <MenubarItem onClick={() => openImportExport("apkg")}>
            Import Anki Deck (.apkg)
          </MenubarItem>
          <MenubarItem onClick={() => openImportExport("csv-import")}>
            Import CSV / TSV <MenubarShortcut>Ctrl+I</MenubarShortcut>
          </MenubarItem>
          <MenubarItem onClick={() => openImportExport("csv-export")}>
            Export Deck CSV
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem onClick={() => void triggerQuickJsonExport()}>
            Create Backup (JSON) <MenubarShortcut>Ctrl+E</MenubarShortcut>
          </MenubarItem>
          <MenubarItem onClick={() => openImportExport("backup")}>
            Restore Backup
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger className="cursor-pointer">View</MenubarTrigger>
        <MenubarContent>
          <MenubarItem onClick={toggleFullScreen}>
            Toggle Full Screen <MenubarShortcut>Ctrl+Shift+F</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem onClick={zoomIn}>
            Zoom In <MenubarShortcut>Ctrl++</MenubarShortcut>
          </MenubarItem>
          <MenubarItem onClick={zoomOut}>
            Zoom Out <MenubarShortcut>Ctrl+-</MenubarShortcut>
          </MenubarItem>
          <MenubarItem onClick={resetZoom}>
            Reset Zoom <MenubarShortcut>Ctrl+0</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem onClick={cycleTheme}>
            Theme: {theme.charAt(0).toUpperCase() + theme.slice(1)}
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger className="cursor-pointer">Tools</MenubarTrigger>
        <MenubarContent>
          <MenubarItem onClick={() => openAddCard()}>
            Add Card <MenubarShortcut>A</MenubarShortcut>
          </MenubarItem>
          <MenubarItem onClick={() => openOcclusionDialog()}>
            Image Occlusion
          </MenubarItem>
          <MenubarItem onClick={() => openCramDialog()}>
            Custom Study / Cram
          </MenubarItem>
          <MenubarItem onClick={() => router.push("/quiz")}>
            Quiz Mode (Multiple Choice)
          </MenubarItem>
          <MenubarItem onClick={() => router.push("/browse")}>
            Card Browser
          </MenubarItem>
          <MenubarItem onClick={() => router.push("/stats")}>
            Statistics
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem onClick={() => setPreferencesOpen(true)}>
            Preferences <MenubarShortcut>Ctrl+,</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger className="cursor-pointer">Help</MenubarTrigger>
        <MenubarContent>
          <MenubarItem onClick={() => setAboutOpen(true)}>
            Keyboard Shortcuts &amp; About
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
}

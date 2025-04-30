"use client";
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
import { exportDB } from "./logic/downloadDB";
import { importDB } from "./logic/importDB";
import { useGlobalShortcuts } from "./logic/handleKeyboard";
import { toggleFullScreen } from "./logic/fullScreen";

export default function MenuBar() {
  const openDialog = useProfileDialogStore((state) => state.openDialog);
  useGlobalShortcuts();
  return (
    <Menubar>
      <MenubarMenu>
        <MenubarTrigger>File</MenubarTrigger>
        <MenubarContent>
          <MenubarItem onClick={openDialog}>
            Switch Profile <MenubarShortcut>C-S-p</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem onClick={importDB}>Import</MenubarItem>
          <MenubarItem onClick={exportDB}>Export</MenubarItem>
          <MenubarSeparator />
          <MenubarItem>Create Backup</MenubarItem>
          <MenubarItem>Restore Backup</MenubarItem>
          <MenubarSeparator />
          <MenubarItem>
            Exit
            <MenubarShortcut>C-w</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger>View</MenubarTrigger>
        <MenubarContent>
          <MenubarItem onClick={toggleFullScreen}>
            Toggle Full Screen <MenubarShortcut>C-S-f</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem>
            Zoom In
            <MenubarShortcut>C-+</MenubarShortcut>
          </MenubarItem>
          <MenubarItem>
            Zoom Out
            <MenubarShortcut>C--</MenubarShortcut>
          </MenubarItem>
          <MenubarItem>
            Reset Zoom
            <MenubarShortcut>C-0</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem>Toggle theme</MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger>Tools</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>
            Study Deck
            <MenubarShortcut>C-/</MenubarShortcut>
          </MenubarItem>
          <MenubarItem>
            Preferences
            <MenubarShortcut>C-,</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>

      <MenubarMenu>
        <MenubarTrigger>Help</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>Support </MenubarItem>
          <MenubarItem>
            About
            <MenubarShortcut>C-M-a</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
}

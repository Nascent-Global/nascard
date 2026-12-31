import { create } from "zustand";
import { addDirectories, db } from "@/lib/db/database";
import { forgetRoot, pickFolder, type PickedFolder } from "@/lib/library/client";
import { syncDirectory } from "@/lib/library/deckSync";
import { useAppStore } from "./appStore";

interface DirectoryState {
  /** A picked folder with subfolders, waiting for the choice how to add it */
  picked: PickedFolder | null;
  closeAddDialog: () => void;
  editingId: string | null;
  openOptions: (id: string) => void;
  closeOptions: () => void;
}

export const useDirectoryStore = create<DirectoryState>((set) => ({
  picked: null,
  closeAddDialog: () => set({ picked: null }),
  editingId: null,
  openOptions: (id) => set({ editingId: id }),
  closeOptions: () => set({ editingId: null }),
}));

/** Lets the native side drop a picked folder that no directory uses. */
export async function forgetRootIfUnused(rootId: string): Promise<void> {
  const used = await db.directories.filter((d) => d.rootId === rootId).count();
  if (used === 0) await forgetRoot(rootId);
}

export async function saveDirectories(
  folders: Array<{ name: string; rootId: string; path: string }>
): Promise<void> {
  const { activeProfileId, toast } = useAppStore.getState();
  if (!activeProfileId) return;
  const added = await addDirectories(activeProfileId, folders);
  // Creates their decks, or loads the ones that are already in the folders
  await Promise.all(added.map(({ id }) => syncDirectory(id)));
  if (added.length === 0) toast("This directory is already here", "info");
  else if (added.length === 1) toast(`Added "${added[0].name}"`, "success");
  else toast(`Added ${added.length} directories`, "success");
}

/** Opens the folder picker. The dialog only follows when there is something to choose. */
export async function startAddingDirectory(): Promise<void> {
  try {
    const picked = await pickFolder();
    if (!picked) return;
    if (picked.subfolders.length > 0) useDirectoryStore.setState({ picked });
    else await saveDirectories([{ name: picked.name, rootId: picked.id, path: "" }]);
  } catch (err) {
    useAppStore
      .getState()
      .toast(err instanceof Error ? err.message : "Could not add the directory", "error");
  }
}

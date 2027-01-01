import { create } from "zustand";
import { addDirectories, db, removeDirectory } from "@/lib/db/database";
import { forgetRoot, pickFolder, type PickedFolder } from "@/lib/library/client";
import { syncDirectory } from "@/lib/library/deckSync";
import { getDeckLeafName } from "@/lib/srs/deckTree";
import { useAppStore } from "./appStore";

interface DirectoryState {
  /** A picked folder with subfolders, waiting for the choice how to add it */
  picked: PickedFolder | null;
  closeAddDialog: () => void;
  /** The subject or topic whose options are open: the id of its deck or its directory */
  editingId: string | null;
  optionsOpen: boolean;
  openOptions: (id: string) => void;
  closeOptions: () => void;
}

export const useDirectoryStore = create<DirectoryState>((set) => ({
  picked: null,
  closeAddDialog: () => set({ picked: null }),
  editingId: null,
  optionsOpen: false,
  openOptions: (id) => set({ editingId: id, optionsOpen: true }),
  // The id stays, so the content does not disappear while the dialog closes
  closeOptions: () => set({ optionsOpen: false }),
}));

/**
 * Gives a subject a folder. A folder with the cards of another subject or profile is refused,
 * and everything stays as it was.
 */
export async function connectFolder(
  deckId: string,
  picked: Pick<PickedFolder, "id">
): Promise<void> {
  const deck = await db.decks.get(deckId);
  if (!deck) throw new Error("Subject not found");
  const [added] = await addDirectories(deck.profileId, [
    { name: getDeckLeafName(deck.title), rootId: picked.id, path: "", deckId },
  ]);
  if (!added) throw new Error("This folder is already connected to a subject");
  await syncDirectory(added.id);
  const problem = (await db.deckFiles.get(added.id))?.problem;
  if (problem !== "other_deck" && problem !== "other_profile") return;
  await removeDirectory(added.id);
  throw new Error(
    problem === "other_profile"
      ? "The cards in this folder already belong to another profile."
      : "This folder already belongs to another subject. Add it with Subject from folder."
  );
}

/** Opens the folder picker for a subject that has no folder yet. */
export async function startConnectingFolder(deckId: string): Promise<void> {
  const { toast } = useAppStore.getState();
  try {
    const picked = await pickFolder();
    if (!picked) return;
    try {
      await connectFolder(deckId, picked);
    } catch (err) {
      await forgetRootIfUnused(picked.id).catch(() => {});
      throw err;
    }
  } catch (err) {
    toast(err instanceof Error ? err.message : "Could not connect the folder", "error");
  }
}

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
  if (added.length === 0) toast("This folder is already in your library", "info");
  else if (added.length === 1) toast(`Added "${added[0].name}"`, "success");
  else toast(`Added ${added.length} subjects`, "success");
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
      .toast(err instanceof Error ? err.message : "Could not add the folder", "error");
  }
}

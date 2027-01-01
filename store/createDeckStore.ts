import { create } from "zustand";
import type { Deck } from "@/lib/db/types";

type DeckStoreType = {
  isOpen: boolean;
  /** The subject or topic that gets a new topic. Null for a new subject. */
  parent: Deck | null;
  createSubject: () => void;
  createTopic: (parent: Deck) => void;
  closeDialog: () => void;
};

export const useDeckStore = create<DeckStoreType>((set) => ({
  isOpen: false,
  parent: null,
  createSubject: () => set({ isOpen: true, parent: null }),
  createTopic: (parent) => set({ isOpen: true, parent }),
  closeDialog: () => set({ isOpen: false }),
}));

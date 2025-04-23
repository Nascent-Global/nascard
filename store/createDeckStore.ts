import { create } from "zustand";

type DeckStoreType = {
  isOpen: boolean;
  openDialog: () => void;
  closeDialog: () => void;
};

export const useDeckStore = create<DeckStoreType>((set) => ({
  isOpen: false,
  openDialog: () => set({ isOpen: true }),
  closeDialog: () => set({ isOpen: false }),
}));

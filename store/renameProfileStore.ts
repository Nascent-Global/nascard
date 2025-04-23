import { create } from "zustand";

type RenameProfileStore = {
  isRDOpen: boolean;
  openRDialog: () => void;
  closeRDialog: () => void;
};

export const useRenameProfileStore = create<RenameProfileStore>((set) => ({
  isRDOpen: false,
  openRDialog: () => set({ isRDOpen: true }),
  closeRDialog: () => set({ isRDOpen: false }),
}));

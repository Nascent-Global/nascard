import { create } from "zustand";

type ProfileStore = {
  isOpen: boolean;
  openDialog: () => void;
  closeDialog: () => void;
};

export const useNewProfileStore = create<ProfileStore>((set) => ({
  isOpen: false,
  openDialog: () => set({ isOpen: true }),
  closeDialog: () => set({ isOpen: false }),
}));

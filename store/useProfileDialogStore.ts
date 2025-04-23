import { create } from "zustand";

type ProfileDialogStore = {
  isOpen: boolean;
  openDialog: () => void;
  closeDialog: () => void;
};

export const useProfileDialogStore = create<ProfileDialogStore>((set) => ({
  isOpen: false,
  openDialog: () => set({ isOpen: true }),
  closeDialog: () => set({ isOpen: false }),
}));

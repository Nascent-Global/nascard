import { create } from "zustand";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
}

interface ConfirmState {
  isOpen: boolean;
  request: ConfirmRequest | null;
  resolve: ((confirmed: boolean) => void) | null;
  settle: (confirmed: boolean) => void;
}

export const useConfirmStore = create<ConfirmState>((set, get) => ({
  isOpen: false,
  request: null,
  resolve: null,
  // `request` is kept so the text stays in place during the closing animation
  settle: (confirmed) => {
    get().resolve?.(confirmed);
    set({ isOpen: false, resolve: null });
  },
}));

/** Themed replacement for the browser's confirm(). Resolves to false when dismissed. */
export function confirmAction(request: ConfirmRequest): Promise<boolean> {
  useConfirmStore.getState().resolve?.(false);
  return new Promise((resolve) => {
    useConfirmStore.setState({ isOpen: true, request, resolve });
  });
}

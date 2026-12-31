import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "light" | "dark" | "system";
export type ImportExportTab = "import" | "export";

export interface ToastMessage {
  id: string;
  message: string;
  variant: "info" | "success" | "error";
}

interface AppState {
  // Persisted UI preferences
  activeProfileId: string | null;
  theme: ThemeMode;
  zoomLevel: number;
  showAnswerTimer: boolean;
  showKeyboardHints: boolean;
  collapsedDeckPaths: string[];
  sidebarCollapsed: boolean;
  /** Width of the card details panel in Browse, in rem */
  detailsWidth: number;
  /** When the newest backup was made, or null if there is none */
  lastBackupAt: number | null;
  /** The backup reminder stays hidden until then */
  backupReminderSnoozedUntil: number;

  setActiveProfileId: (id: string | null) => void;
  setTheme: (theme: ThemeMode) => void;
  cycleTheme: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  setShowAnswerTimer: (show: boolean) => void;
  setShowKeyboardHints: (show: boolean) => void;
  toggleDeckCollapsed: (path: string) => void;
  toggleSidebar: () => void;
  setDetailsWidth: (width: number) => void;
  setLastBackupAt: (time: number) => void;
  snoozeBackupReminder: (until: number) => void;

  // Ephemeral dialog states
  isCardDialogOpen: boolean;
  editingCardId: string | null;
  defaultCardDeckId: string | null;
  openAddCard: (deckId?: string | null) => void;
  openEditCard: (cardId: string) => void;
  closeCardDialog: () => void;

  editingDeckId: string | null;
  openDeckSettings: (deckId: string) => void;
  closeDeckSettings: () => void;

  sharingDeckId: string | null;
  openShareDeck: (deckId: string) => void;
  closeShareDeck: () => void;

  isCramDialogOpen: boolean;
  cramDefaultDeckId: string | null;
  openCramDialog: (deckId?: string | null) => void;
  closeCramDialog: () => void;

  isCommandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleCommandPalette: () => void;

  isOcclusionOpen: boolean;
  occlusionDefaultDeckId: string | null;
  openOcclusionDialog: (deckId?: string | null) => void;
  closeOcclusionDialog: () => void;

  isPreferencesOpen: boolean;
  setPreferencesOpen: (open: boolean) => void;

  isImportExportOpen: boolean;
  importExportTab: ImportExportTab;
  openImportExport: (tab?: ImportExportTab) => void;
  closeImportExport: () => void;

  isAboutOpen: boolean;
  setAboutOpen: (open: boolean) => void;

  // Toasts
  toasts: ToastMessage[];
  toast: (message: string, variant?: ToastMessage["variant"]) => void;
  dismissToast: (id: string) => void;
}

const THEME_ORDER: ThemeMode[] = ["light", "dark", "system"];

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      activeProfileId: null,
      theme: "system",
      zoomLevel: 1,
      showAnswerTimer: true,
      showKeyboardHints: true,
      collapsedDeckPaths: [],
      sidebarCollapsed: false,
      detailsWidth: 22,
      lastBackupAt: null,
      backupReminderSnoozedUntil: 0,

      setActiveProfileId: (id) => set({ activeProfileId: id }),
      setTheme: (theme) => set({ theme }),
      cycleTheme: () => {
        const cur = get().theme;
        const next = THEME_ORDER[(THEME_ORDER.indexOf(cur) + 1) % THEME_ORDER.length];
        set({ theme: next });
        get().toast(`Theme: ${next.charAt(0).toUpperCase() + next.slice(1)}`, "info");
      },
      zoomIn: () =>
        set((s) => ({ zoomLevel: Math.min(1.5, Number((s.zoomLevel + 0.1).toFixed(1))) })),
      zoomOut: () =>
        set((s) => ({ zoomLevel: Math.max(0.8, Number((s.zoomLevel - 0.1).toFixed(1))) })),
      resetZoom: () => set({ zoomLevel: 1 }),
      setShowAnswerTimer: (show) => set({ showAnswerTimer: show }),
      setShowKeyboardHints: (show) => set({ showKeyboardHints: show }),
      toggleDeckCollapsed: (path) =>
        set((s) => ({
          collapsedDeckPaths: s.collapsedDeckPaths.includes(path)
            ? s.collapsedDeckPaths.filter((p) => p !== path)
            : [...s.collapsedDeckPaths, path],
        })),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setDetailsWidth: (width) => set({ detailsWidth: Math.min(36, Math.max(18, width)) }),
      setLastBackupAt: (time) => set({ lastBackupAt: time }),
      snoozeBackupReminder: (until) => set({ backupReminderSnoozedUntil: until }),

      isCardDialogOpen: false,
      editingCardId: null,
      defaultCardDeckId: null,
      openAddCard: (deckId = null) =>
        set({ isCardDialogOpen: true, editingCardId: null, defaultCardDeckId: deckId }),
      openEditCard: (cardId) =>
        set({ isCardDialogOpen: true, editingCardId: cardId, defaultCardDeckId: null }),
      closeCardDialog: () =>
        set({ isCardDialogOpen: false, editingCardId: null }),

      editingDeckId: null,
      openDeckSettings: (deckId) => set({ editingDeckId: deckId }),
      closeDeckSettings: () => set({ editingDeckId: null }),

      sharingDeckId: null,
      openShareDeck: (deckId) => set({ sharingDeckId: deckId }),
      closeShareDeck: () => set({ sharingDeckId: null }),

      isCramDialogOpen: false,
      cramDefaultDeckId: null,
      openCramDialog: (deckId = null) =>
        set({ isCramDialogOpen: true, cramDefaultDeckId: deckId }),
      closeCramDialog: () =>
        set({ isCramDialogOpen: false, cramDefaultDeckId: null }),

      isCommandPaletteOpen: false,
      setCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),
      toggleCommandPalette: () =>
        set((s) => ({ isCommandPaletteOpen: !s.isCommandPaletteOpen })),

      isOcclusionOpen: false,
      occlusionDefaultDeckId: null,
      openOcclusionDialog: (deckId = null) =>
        set({ isOcclusionOpen: true, occlusionDefaultDeckId: deckId }),
      closeOcclusionDialog: () =>
        set({ isOcclusionOpen: false, occlusionDefaultDeckId: null }),

      isPreferencesOpen: false,
      setPreferencesOpen: (open) => set({ isPreferencesOpen: open }),

      isImportExportOpen: false,
      importExportTab: "import",
      openImportExport: (tab = "import") =>
        set({ isImportExportOpen: true, importExportTab: tab }),
      closeImportExport: () => set({ isImportExportOpen: false }),

      isAboutOpen: false,
      setAboutOpen: (open) => set({ isAboutOpen: open }),

      toasts: [],
      toast: (message, variant = "info") => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, variant }] }));
        setTimeout(() => {
          set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
        }, 3200);
      },
      dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    }),
    {
      name: "nascard-prefs",
      partialize: (state) => ({
        activeProfileId: state.activeProfileId,
        theme: state.theme,
        zoomLevel: state.zoomLevel,
        showAnswerTimer: state.showAnswerTimer,
        showKeyboardHints: state.showKeyboardHints,
        collapsedDeckPaths: state.collapsedDeckPaths,
        sidebarCollapsed: state.sidebarCollapsed,
        detailsWidth: state.detailsWidth,
        lastBackupAt: state.lastBackupAt,
        backupReminderSnoozedUntil: state.backupReminderSnoozedUntil,
      }),
    }
  )
);

import { create } from "zustand";

export type DeckType = {
  id: string;
  title: string;
  newCard?: number;
  learn?: number;
  due?: number;
  profileId: string;
};

interface DeckState {
  decks: DeckType[];
  addDeck: (deck: DeckType) => void;
}

export const useDeckListStore = create<DeckState>((set) => ({
  decks: [],

  addDeck: (deck: DeckType) =>
    set((state) => ({
      decks: [...state.decks, deck],
    })),
}));

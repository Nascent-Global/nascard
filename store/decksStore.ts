import { create } from "zustand";

export type DeckType = {
  title: string;
  newCard?: number;
  learn?: number;
  due?: number;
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

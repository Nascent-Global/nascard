import { create } from "zustand";

export type DeckType = {
  id?: string;
  title: string;
  newCard?: number;
  learn?: number;
  due?: number;
  profileId: string;
};

interface DeckState {
  decks: DeckType[];
  addDeck: (deck: DeckType) => void;
  addMultipleDecks: (multipleDecks: DeckType[]) => void;
}

export const useDeckListStore = create<DeckState>((set) => ({
  decks: [],

  addDeck: (deck: DeckType) =>
    set((state) => ({
      decks: [...state.decks, deck],
    })),

  addMultipleDecks: (newDecks) => {
    set(
      { decks: newDecks }
      // => {
      // const existingIds = new Set(state.decks.map((d) => d.id));
      // const filteredDecks = newDecks.filter((d) => !existingIds.has(d.id));
      // return { decks: [...filteredDecks] }; }
    );
  },
}));

type DeckSync = typeof import("./deckSync");

/** `deckSync` with its code loaded at the first use, as it brings the validation of whole files. */
const deckSync = () => import("./deckSync");

export const syncDirectory: DeckSync["syncDirectory"] = async (...args) =>
  (await deckSync()).syncDirectory(...args);

export const syncAllDirectories: DeckSync["syncAllDirectories"] = async (...args) =>
  (await deckSync()).syncAllDirectories(...args);

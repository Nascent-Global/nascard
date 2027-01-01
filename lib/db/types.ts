export type CardState = "new" | "learning" | "review" | "relearning";

export type CardType = "basic" | "cloze" | "type" | "occlusion";

export type SchedulerAlgorithm = "sm2" | "fsrs";

export type LeechAction = "tag" | "suspend";

/** 1 = Again, 2 = Hard, 3 = Good, 4 = Easy */
export type Rating = 1 | 2 | 3 | 4;

export interface OcclusionBox {
  id: string;
  /** Percentage coordinates (0–100) relative to image dimensions */
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface OcclusionData {
  mediaId: string;
  boxes: OcclusionBox[];
  activeBoxId: string;
  /** "one" hides only the active box; "all" hides every box while highlighting the active one */
  hideMode: "one" | "all";
}

export interface Profile {
  id: string;
  name: string;
  dailyNewLimit: number;
  dailyReviewLimit: number;
  dayRolloverHour: number;
  /** Optional scheduling preferences (default FSRS v4.5; SM-2 available in Preferences) */
  scheduler?: SchedulerAlgorithm;
  desiredRetention?: number;
  enableFuzz?: boolean;
  burySiblings?: boolean;
  leechThreshold?: number;
  leechAction?: LeechAction;
  createdAt: number;
  updatedAt: number;
}

export interface Deck {
  id: string;
  profileId: string;
  title: string;
  description: string;
  dailyNewLimit?: number;
  dailyReviewLimit?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Card {
  id: string;
  profileId: string;
  deckId: string;
  question: string;
  answer: string;
  tags: string[];
  isStarred: boolean;
  suspended: boolean;
  cardType?: CardType;
  clozeIndex?: number;
  noteGroupId?: string;
  /** Optional image occlusion definition when cardType === "occlusion" */
  occlusion?: OcclusionData;
  /** Optional attached audio blob ID stored in db.media */
  audioMediaId?: string;
  state: CardState;
  /** Epoch milliseconds when the card is next due (for new cards, creation order) */
  due: number;
  /** Interval in days (0 for new/ungraduated cards) */
  interval: number;
  /** SM-2 ease factor (default 2.5, minimum 1.3) */
  easeFactor: number;
  /** FSRS memory stability in days (optional; initialized on first FSRS review) */
  stability?: number;
  /** FSRS difficulty in [1, 10] (optional; initialized on first FSRS review) */
  difficulty?: number;
  /** Total review count */
  reps: number;
  /** Total times forgotten from review state */
  lapses: number;
  /** Current step index within learning/relearning steps */
  stepIndex: number;
  lastReviewedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ReviewLog {
  id: string;
  profileId: string;
  deckId: string;
  cardId: string;
  rating: Rating;
  stateBefore: CardState;
  stateAfter: CardState;
  intervalBefore: number;
  intervalAfter: number;
  easeAfter: number;
  elapsedMs: number;
  reviewedAt: number;
}

export interface MediaAsset {
  id: string;
  name?: string;
  mimeType: string;
  data: Blob;
  createdAt: number;
}

export interface SavedCramPreset {
  id: string;
  profileId: string;
  name: string;
  deckId: string; // "all" or deck ID
  filter: "all" | "new" | "lapsed" | "starred";
  tag: string; // "all" or tag name
  limit: number;
  createdAt: number;
}

/** A folder on this device, opened from inside the app. Only the installed app can read it. */
export interface StudyDirectory {
  id: string;
  profileId: string;
  name: string;
  /** The picked folder, as known to the native side. Several directories can share one. */
  rootId: string;
  /** Folder inside the root, such as "GenAI", or "" for the root itself */
  path: string;
  /** The deck of this directory. Missing until the folder could be opened once. */
  deckId?: string;
  /** Pinned file, relative to this directory */
  syllabusPath?: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * Remembers that something left a deck, so the deck file of another device cannot bring it back.
 * Only counts against copies that are not newer.
 */
export interface Deletion {
  /** The deck it left. There is one record for every deck above it as well. */
  deckId: string;
  /** Id of the deck, card or review */
  id: string;
  deletedAt: number;
}

export type DeckFileProblem =
  | "not_found"
  | "read_only"
  | "unreadable"
  | "newer_version"
  | "other_deck"
  | "other_profile"
  | "failed";

/** What this device knows about the deck file of a directory. Not part of a backup. */
export interface DeckFileState {
  /** Id of the directory */
  id: string;
  /** Size and time of the file when it was last read or written */
  stamp?: { size: number; modified: number | null };
  hash?: string;
  /** Images and audio inside the file */
  mediaIds?: string[];
  /** When the deck and the file were last the same */
  savedAt?: number;
  /** The images and audio were too large to include */
  withoutMedia?: boolean;
  problem?: DeckFileProblem;
}

export interface DeckCounts {
  newCount: number;
  learnCount: number;
  dueCount: number;
  totalCount: number;
  suspendedCount: number;
}

export interface BackupPayload {
  version: 1;
  app: "nascard";
  exportedAt: string;
  profiles: Profile[];
  decks: Deck[];
  cards: Card[];
  reviews: ReviewLog[];
  savedPresets?: SavedCramPreset[];
  directories?: StudyDirectory[];
  /** Describes the files stored next to the data in the backup zip */
  media?: Array<Omit<MediaAsset, "data">>;
}

export interface SharedDeckCard {
  question: string;
  answer: string;
  tags: string[];
  cardType?: CardType;
  clozeIndex?: number;
}

export interface SharedDeckPayload {
  version: 1;
  kind: "nascard-deck";
  exportedAt: string;
  deck: {
    title: string;
    description: string;
  };
  cards: SharedDeckCard[];
}

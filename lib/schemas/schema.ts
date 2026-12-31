import { z } from "zod";

export const CardStateSchema = z.enum(["new", "learning", "review", "relearning"]);
export const CardTypeSchema = z.enum(["basic", "cloze", "type", "occlusion"]);
export const SchedulerAlgorithmSchema = z.enum(["sm2", "fsrs"]);
export const LeechActionSchema = z.enum(["tag", "suspend"]);
export const RatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);

export const OcclusionBoxSchema = z.object({
  id: z.string().min(1),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  w: z.number().min(0.1).max(100),
  h: z.number().min(0.1).max(100),
  label: z.string().optional(),
});

export const OcclusionDataSchema = z.object({
  mediaId: z.string().min(1),
  boxes: z.array(OcclusionBoxSchema),
  activeBoxId: z.string().min(1),
  hideMode: z.enum(["one", "all"]),
});

export const ProfileInputSchema = z.object({
  name: z.string().trim().min(1, "Profile name is required").max(60),
  dailyNewLimit: z.number().int().min(0).max(9999).default(20),
  dailyReviewLimit: z.number().int().min(0).max(9999).default(200),
  dayRolloverHour: z.number().int().min(0).max(23).default(4),
  scheduler: SchedulerAlgorithmSchema.optional(),
  desiredRetention: z.number().min(0.7).max(0.99).optional(),
  enableFuzz: z.boolean().optional(),
  burySiblings: z.boolean().optional(),
  leechThreshold: z.number().int().min(2).max(50).optional(),
  leechAction: LeechActionSchema.optional(),
});

export const DeckInputSchema = z.object({
  title: z.string().trim().min(1, "Deck title is required").max(120),
  description: z.string().trim().max(500).default(""),
  dailyNewLimit: z.number().int().min(0).max(9999).optional(),
  dailyReviewLimit: z.number().int().min(0).max(9999).optional(),
  profileId: z.string().min(1),
});

export const CardInputSchema = z.object({
  deckId: z.string().min(1, "Please select a deck"),
  profileId: z.string().min(1),
  question: z.string().trim().min(1, "Front content is required"),
  answer: z.string().trim().default(""),
  tags: z.array(z.string().trim().min(1)).default([]),
  isStarred: z.boolean().default(false),
  suspended: z.boolean().default(false),
  cardType: CardTypeSchema.default("basic"),
  clozeIndex: z.number().int().min(1).optional(),
  occlusion: OcclusionDataSchema.optional(),
  audioMediaId: z.string().optional(),
});

export const ProfileRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  dailyNewLimit: z.number().int().min(0),
  dailyReviewLimit: z.number().int().min(0),
  dayRolloverHour: z.number().int().min(0).max(23),
  scheduler: SchedulerAlgorithmSchema.optional(),
  desiredRetention: z.number().min(0.7).max(0.99).optional(),
  enableFuzz: z.boolean().optional(),
  burySiblings: z.boolean().optional(),
  leechThreshold: z.number().int().min(2).max(50).optional(),
  leechAction: LeechActionSchema.optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const DeckRecordSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(""),
  dailyNewLimit: z.number().int().min(0).optional(),
  dailyReviewLimit: z.number().int().min(0).optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const CardRecordSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  deckId: z.string().min(1),
  question: z.string(),
  answer: z.string(),
  tags: z.array(z.string()),
  isStarred: z.boolean(),
  suspended: z.boolean(),
  cardType: CardTypeSchema.optional(),
  clozeIndex: z.number().int().min(1).optional(),
  noteGroupId: z.string().optional(),
  occlusion: OcclusionDataSchema.optional(),
  audioMediaId: z.string().optional(),
  state: CardStateSchema,
  due: z.number(),
  interval: z.number().min(0),
  easeFactor: z.number().min(1.0),
  stability: z.number().min(0).optional(),
  difficulty: z.number().min(1).max(10).optional(),
  reps: z.number().int().min(0),
  lapses: z.number().int().min(0),
  stepIndex: z.number().int().min(0),
  lastReviewedAt: z.number().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const ReviewLogRecordSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  deckId: z.string().min(1),
  cardId: z.string().min(1),
  rating: RatingSchema,
  stateBefore: CardStateSchema,
  stateAfter: CardStateSchema,
  intervalBefore: z.number(),
  intervalAfter: z.number(),
  easeAfter: z.number(),
  elapsedMs: z.number().min(0),
  reviewedAt: z.number(),
});

export const SavedCramPresetSchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string(),
  deckId: z.string().min(1),
  filter: z.enum(["all", "new", "lapsed", "starred"]),
  tag: z.string(),
  limit: z.number().int().min(1),
  createdAt: z.number(),
});

const RelativePathSchema = z
  .string()
  .refine((path) => path === "" || path.split("/").every((p) => !["", ".", ".."].includes(p)));

export const StudyDirectorySchema = z.object({
  id: z.string().min(1),
  profileId: z.string().min(1),
  name: z.string().min(1),
  rootId: z.string().min(1),
  path: RelativePathSchema,
  deckId: z.string().optional(),
  syllabusPath: RelativePathSchema.optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const BackupMediaSchema = z.object({
  id: z.string().regex(/^[\w-]+$/),
  name: z.string().optional(),
  mimeType: z.string(),
  createdAt: z.number(),
});

export const BackupSchema = z.object({
  version: z.literal(1),
  app: z.literal("nascard"),
  exportedAt: z.string(),
  profiles: z.array(ProfileRecordSchema),
  decks: z.array(DeckRecordSchema),
  cards: z.array(CardRecordSchema),
  reviews: z.array(ReviewLogRecordSchema),
  savedPresets: z.array(SavedCramPresetSchema).optional(),
  directories: z.array(StudyDirectorySchema).optional(),
  media: z.array(BackupMediaSchema).optional(),
});

export const SharedDeckCardSchema = z.object({
  question: z.string().min(1),
  answer: z.string(),
  tags: z.array(z.string()).default([]),
  cardType: CardTypeSchema.optional(),
  clozeIndex: z.number().int().min(1).optional(),
});

export const SharedDeckSchema = z.object({
  version: z.literal(1),
  kind: z.literal("nascard-deck"),
  exportedAt: z.string(),
  deck: z.object({
    title: z.string().trim().min(1).max(120),
    description: z.string().max(500).default(""),
  }),
  cards: z.array(SharedDeckCardSchema),
});

export type ProfileInput = z.infer<typeof ProfileInputSchema>;
export type DeckInput = z.infer<typeof DeckInputSchema>;
export type CardInput = z.infer<typeof CardInputSchema>;

import { z } from "zod";

export const ProfileSchema = z.object({
  name: z.string().min(1),
});

export const DeckSchema = z.object({
  id: z.string().min(1).optional(),
  title: z.string().min(1).max(20),
  new: z.number().optional(),
  learn: z.number().optional(),
  due: z.number().optional(),
  profileId: z.string().min(1),
});

export const CardSchema = z.object({
  deckId: z.string().uuid(),
  isStarred: z.boolean().optional(),
  tag: z.string().min(1).optional(),
  question: z.string().min(1),
  answer: z.string().min(1),
});

export type ProfileType = z.infer<typeof ProfileSchema>;
export type DeckType = z.infer<typeof DeckSchema>;
export type CardType = z.infer<typeof CardSchema>;

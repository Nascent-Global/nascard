import { PrismaClient } from "@prisma/client";

type CardType = {
  deckId: string;
  isStarred?: boolean;
  tag?: boolean;
  question: string;
  answer: string;
};

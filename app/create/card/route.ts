import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type CardType = {
  deckId: string;
  isStarred?: boolean;
  tag?: string;
  question: string;
  answer: string;
};

const headerJson = {
  "Content-Type": "application/json",
};

export async function POST(req: Request) {
  try {
    const { deckId, isStarred, tag, question, answer }: CardType =
      await req.json();
    if (!deckId || !question || !answer) {
      return new Response(JSON.stringify({ error: "Incomplete data" }), {
        status: 400,
        headers: headerJson,
      });
    }

    const newCard = await prisma.card.create({
      data: {
        deckId,
        isStarred,
        tag,
        question,
        answer,
      },
    });

    return new Response(JSON.stringify({ newCard }), {
      status: 201,
      headers: headerJson,
    });
  } catch (error) {
    console.log("Error creating card: ", error);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: headerJson,
    });
  }
}

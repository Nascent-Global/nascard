import { PrismaClient } from "@prisma/client";
import { headerJson } from "@/lib/constants/constants";
import { CardType, CardSchema } from "@/lib/schemas/schema";

const prisma = new PrismaClient();
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsedBody = CardSchema.safeParse(body);
    if (!parsedBody.success) {
      return new Response(
        JSON.stringify({
          error: "Incomplete data",
          issues: parsedBody.error.errors,
        }),
        {
          status: 400,
          headers: headerJson,
        }
      );
    }

    const { deckId, isStarred, tag, question, answer } = parsedBody.data;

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

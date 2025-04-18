import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type DeckType = {
  title: string;
  profileId: number;
};

export async function POST(req: Request) {
  try {
    const { title, profileId }: DeckType = await req.json();

    if (!title || !profileId) {
      return new Response(JSON.stringify({ error: "Title required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const newDeck = await prisma.deck.create({
      data: {
        title,
        profile: { connect: { id: profileId } },
      },
    });

    return new Response(JSON.stringify({ newDeck }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error creating deck: ", error);
    return new Response(JSON.stringify({ error: "Internal Server Error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

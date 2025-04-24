import { CardSchema } from "@/lib/schemas/schema";
import { PrismaClient } from "@prisma/client";
import { NextResponse } from "next/server";

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const deckId = url.searchParams.get("deckId");
    let cards;
    if (deckId) {
      cards = await prisma.card.findMany({
        where: {
          deckId,
        },
      });
    } else {
      cards = await prisma.card.findMany();
    }

    return NextResponse.json(cards, { status: 200 });
  } catch (error) {
    console.error("Error getting cards:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

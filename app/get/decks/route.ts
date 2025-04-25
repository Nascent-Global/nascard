import { PrismaClient } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const profileId = url.searchParams.get("profileId");
    let decks;
    if (profileId) {
      decks = await prisma.deck.findMany({
        where: {
          profileId,
        },
      });
    } else {
      return NextResponse.json(
        { error: "Can't read profileId" },
        { status: 400 }
      );
    }
    return NextResponse.json(decks, { status: 200 });
  } catch (error) {
    console.error("Error getting decks: ", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

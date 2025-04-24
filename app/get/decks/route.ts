import { PrismaClient } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

const prisma = new PrismaClient();

export async function GET() {
  try {
    const decks = await prisma.deck.findMany();
    return NextResponse.json(decks, { status: 200 });
  } catch (error) {
    console.error("Error getting decks: ", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

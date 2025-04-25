import { PrismaClient } from "@prisma/client";
import { headerJson } from "@/lib/constants/constants";
import { DeckType, DeckSchema } from "@/lib/schemas/schema";
import { NextResponse } from "next/server";

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    console.log("Received request body:", body);
    
    const parsedBody = DeckSchema.safeParse(body);
    if (!parsedBody.success) {
      console.error("Validation error:", parsedBody.error);
      return new Response(
        JSON.stringify({
          error: "Invalid request data",
          issues: parsedBody.error.errors,
        }),
        {
          status: 400,
          headers: headerJson,
        }
      );
    }

    const { title, profileId } = parsedBody.data;
    console.log("Creating deck with:", { title, profileId });

    const profileExists = await prisma.profile.findUnique({
      where: { id: profileId },
    });

    if (!profileExists) {
      console.error("Profile not found:", profileId);
      return NextResponse.json(
        { error: "Invalid profileId" },
        {
          status: 400,
          headers: headerJson,
        }
      );
    }

    const existingDeck = await prisma.deck.findFirst({
      where: {
        title: title,
        profileId: profileId,
      },
    });

    if (existingDeck) {
      return NextResponse.json(
        { error: "A deck with this title already exists" },
        {
          status: 409,
          headers: headerJson,
        }
      );
    }

    const newDeck = await prisma.deck.create({
      data: {
        title,
        profile: { connect: { id: profileId } },
      },
    });

    console.log("Successfully created deck:", newDeck);
    return new Response(JSON.stringify({ newDeck }), {
      status: 201,
      headers: headerJson,
    });
  } catch (error: any) {
    console.error("Error creating deck:", error);
    return new Response(
      JSON.stringify({
        error: "Internal Server Error",
        message: error.message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      }),
      {
        status: 500,
        headers: headerJson,
      }
    );
  }
}

import { PrismaClient } from "@prisma/client";
import { headerJson } from "@/lib/constants/constants";
import { DeckType, DeckSchema } from "@/lib/schemas/schema";
import { NextResponse } from "next/server";

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsedBody = DeckSchema.safeParse(body);
    if (!parsedBody.success) {
      return new Response(
        JSON.stringify({
          error: "Title required",
          issues: parsedBody.error.errors,
        }),
        {
          status: 400,
          headers: headerJson,
        }
      );
    }

    const { title, profileId } = parsedBody.data;
    console.log("Route: ", { title, profileId });

    const profileExists = await prisma.profile.findUnique({
      where: { id: profileId },
    });

    if (!profileExists) {
      return (
        NextResponse.json({ error: "Invalid profileId" }),
        {
          status: 400,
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

    return new Response(JSON.stringify({ newDeck }), {
      status: 201,
      headers: headerJson,
    });
  } catch (error: any) {
    console.error("Error creating deck: ", error);
    return new Response(
      JSON.stringify({
        error: "Internal Server Error",
        message: error.message,
      }),
      {
        status: 500,
        headers: headerJson,
      }
    );
  }
}

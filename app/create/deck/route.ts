import { PrismaClient } from "@prisma/client";
import { headerJson } from "@/lib/constants/constants";
import { DeckType, DeckSchema } from "@/lib/schemas/schema";
import Head from "next/head";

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
        },
      );
    }

    const { title, profileId } = parsedBody.data;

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
  } catch (error) {
    console.error("Error creating deck: ", error);
    return new Response(JSON.stringify({ error: "Internal Server Error" }), {
      status: 500,
      headers: headerJson,
    });
  }
}

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

type ProfileType = {
  name: string;
};

const headerJson = {
  "Content-Type": "application/json",
};

export async function POST(req: Request) {
  try {
    const { name }: ProfileType = await req.json();
    if (!name) {
      return new Response(JSON.stringify("Invalid Profile name"), {
        status: 400,
        headers: headerJson,
      });
    }

    const newProfile = await prisma.profile.create({
      data: {
        name,
      },
    });

    return new Response(JSON.stringify({ newProfile }), {
      status: 201,
      headers: headerJson,
    });
  } catch (error) {
    console.error("Error creating profile: ", error);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: headerJson,
    });
  }
}

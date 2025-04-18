import { PrismaClient } from "@prisma/client";
import { headerJson } from "@/lib/constants/constants";
import { ProfileSchema, ProfileType } from "@/lib/schemas/schema";

const prisma = new PrismaClient();
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsedBody = ProfileSchema.safeParse(body);
    if (!parsedBody.success) {
      return new Response(
        JSON.stringify({
          error: "Invalid data",
          issues: parsedBody.error.errors,
        }),
        {
          status: 400,
          headers: headerJson,
        },
      );
    }

    const { name }: ProfileType = parsedBody.data;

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

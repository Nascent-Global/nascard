import { PrismaClient } from "@prisma/client";
import { headerJson } from "@/lib/constants/constants";
import { ProfileSchema, ProfileType } from "@/lib/schemas/schema";
import { NextResponse } from "next/server";

const prisma = new PrismaClient();

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const name = url.searchParams.get("name");
    const defaultProfile = await prisma.profile.findFirst({
      where: {
        name: "default",
      },
    });

    if (!defaultProfile) {
      await prisma.profile.create({
        data: {
          name: "default",
        },
      });
    }
    let profiles;
    name
      ? (profiles = await prisma.profile.findFirst({
          where: {
            name,
          },
        }))
      : (profiles = await prisma.profile.findMany());
    return NextResponse.json(profiles, { status: 200 });
  } catch (error) {
    console.error("Error getting profile: ", error);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: headerJson,
    });
  }
}

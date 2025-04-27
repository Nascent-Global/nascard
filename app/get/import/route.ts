import { NextRequest } from "next/server";
import path from "path";
import { promises as fs } from "fs";

export const config = {
  api: {
    bodyParse: false,
  },
};

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;
    
    if (!file) {
      return new Response("No file uploaded", { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const destinationPath = path.resolve(process.cwd(), "prisma/db/dev.db");
    await fs.writeFile(destinationPath, buffer);

    return new Response("Database uploaded successfully", { status: 200 });
  } catch (error) {
    console.error("Upload error: ", error);
    return new Response("Failed to import DB", { status: 500 });
  }
}

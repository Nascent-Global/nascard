import { NextRequest } from "next/server";
import path from "path";
import { promises as fs } from "fs";
import { existsSync } from "fs";

export async function GET(req: Request, res: Response) {
  const filePath = path.resolve(process.cwd(), "prisma/db/dev.db");
  if (!existsSync(filePath)) {
    return new Response(JSON.stringify({ error: "Database file not found" }), {
      status: 404,
    });
  }

  const fileBuffer = await fs.readFile(filePath);

  return new Response(fileBuffer, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="dev.db',
    },
  });
}

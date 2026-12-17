import path from "node:path";
import { NextResponse } from "next/server";
import { currentSession } from "@/shared/auth/session";
import { buildExport } from "@/shared/data/export";
import { db } from "@/shared/db/client";

/**
 * Settings → Privacy → Download my data. A ZIP of the signed-in student's own data (never the demo's, never anyone
 * else's), built fresh and never cached.
 */
export async function GET() {
  const session = await currentSession();
  if (!session || !session.emailVerified || !session.studentId)
    return new NextResponse("Sign in to download your data.", {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  const now = new Date();
  const zip = buildExport(
    db,
    session.studentId,
    path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data/uploads"),
    now,
  );
  const day = now.toISOString().slice(0, 10);
  return new NextResponse(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="my-student-success-advisor-data-${day}.zip"`,
      "Content-Length": String(zip.length),
      "Cache-Control": "no-store",
    },
  });
}

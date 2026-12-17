import path from "node:path";
import { NextResponse } from "next/server";
import { limitedFor, recordHit, TOKEN_TRIES, waitText } from "@/shared/auth/rate-limit";
import { clientAddress } from "@/shared/auth/client-ip";
import { peekEmailToken } from "@/shared/auth/email-tokens";
import { buildExport, buildZip } from "@/shared/data/export";
import { db } from "@/shared/db/client";
import { staffExportFiles } from "@/shared/institution/staff-export";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * A personal export link from a license-ending or "you've left" email. The token in the address is the key, so it works
 * when the school account is already gone. It can be used more than once until it expires (30 days).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const address = await clientAddress();
  const wait = limitedFor(TOKEN_TRIES, address);
  if (wait > 0) return new NextResponse(waitText(wait), { status: 429, headers: NO_STORE });
  const who = peekEmailToken(db, (await params).token, "export");
  if (!who) {
    recordHit(TOKEN_TRIES, address);
    return new NextResponse("This download link has expired or isn't valid.", { status: 404, headers: NO_STORE });
  }
  const now = new Date();
  const row = db.$client.prepare("select student_id as studentId from accounts where id = ?").get(who.accountId) as
    { studentId: string | null } | undefined;
  const zip = row?.studentId
    ? buildExport(db, row.studentId, path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data/uploads"), now)
    : buildZip(staffExportFiles(db, who.accountId), now);
  return new NextResponse(new Uint8Array(zip), {
    headers: {
      ...NO_STORE,
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="my-data-${now.toISOString().slice(0, 10)}.zip"`,
      "Content-Length": String(zip.length),
    },
  });
}

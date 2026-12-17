import { NextResponse, type NextRequest } from "next/server";
import { requireOwner } from "@/shared/auth/admin";
import { SUPPORT_COOKIE } from "@/shared/auth/support-cookie";
import { db } from "@/shared/db/client";
import { recordEvent } from "@/shared/institution/events";
import { getInstitution } from "@/shared/institution/institutions";

/**
 * POST /support (institution=<id>) opens the owner's read-only support view of an institution; POST /support (exit=1)
 * closes it. Opening is written to the institution's record, and every page viewed after that is too.
 */
export async function POST(request: NextRequest) {
  await requireOwner();
  const form = await request.formData();
  const back = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  const institutionId = String(form.get("institution") ?? "");
  if (form.get("exit")) {
    const res = back(
      institutionId ? `/owner/institutions/${encodeURIComponent(institutionId)}` : "/owner/institutions",
    );
    res.cookies.delete(SUPPORT_COOKIE);
    return res;
  }
  const inst = getInstitution(db, institutionId);
  if (!inst) return back("/owner/institutions");
  recordEvent(db, inst.id, "support.started", "Support");
  const res = back("/institution");
  res.cookies.set(SUPPORT_COOKIE, inst.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/",
  });
  return res;
}

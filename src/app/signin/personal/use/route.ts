import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/shared/auth/constants";
import { createSession } from "@/shared/auth/accounts";
import { consumePersonalSignin } from "@/shared/auth/personal-email";
import { db } from "@/shared/db/client";

const NO_STORE = { "Cache-Control": "no-store" };

/** The link from the "Can't use your school sign-in?" email: spent once, then a session starts. */
export async function GET(request: NextRequest) {
  const accountId = consumePersonalSignin(db, request.nextUrl.searchParams.get("token") ?? "");
  if (!accountId)
    return new NextResponse(null, {
      status: 303,
      headers: {
        ...NO_STORE,
        Location: `/login?sso=${encodeURIComponent("That sign-in link has expired or was already used.")}`,
      },
    });
  const res = new NextResponse(null, { status: 303, headers: { ...NO_STORE, Location: "/" } });
  res.cookies.set(SESSION_COOKIE, createSession(db, accountId), sessionCookieOptions());
  return res;
}

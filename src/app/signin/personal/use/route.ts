import { NextResponse, type NextRequest } from "next/server";
import { MFA_COOKIE, SESSION_COOKIE, mfaCookieOptions, sessionCookieOptions } from "@/shared/auth/constants";
import { mfaOn, signChallenge } from "@/shared/auth/mfa";
import { getSecretKey } from "@/shared/secrets/key";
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
  // An account with two-step sign-in still needs its code: the emailed link is not a second step.
  if (mfaOn(db, accountId)) {
    const asked = new NextResponse(null, { status: 303, headers: { ...NO_STORE, Location: "/login/verify" } });
    asked.cookies.set(MFA_COOKIE, signChallenge(accountId, getSecretKey()), mfaCookieOptions());
    return asked;
  }
  const res = new NextResponse(null, { status: 303, headers: { ...NO_STORE, Location: "/" } });
  res.cookies.set(SESSION_COOKIE, createSession(db, accountId), sessionCookieOptions());
  return res;
}

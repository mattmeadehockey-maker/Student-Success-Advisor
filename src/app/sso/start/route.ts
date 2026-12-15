import { NextResponse, type NextRequest } from "next/server";
import { clientAddress } from "@/shared/auth/client-ip";
import { limitedFor, recordHit, SIGN_UPS } from "@/shared/auth/rate-limit";
import { db } from "@/shared/db/client";
import { institutionForEmail } from "@/shared/institution/sso/identity";
import { entraSettings, redirectUri, SSO_COOKIE } from "@/shared/institution/sso/flow";
import { authorizationUrl, newPkce, newToken } from "@/shared/institution/sso/oidc";

const NO_STORE = { "Cache-Control": "no-store" };
const back = (msg: string) =>
  new NextResponse(null, { status: 303, headers: { ...NO_STORE, Location: `/login?sso=${encodeURIComponent(msg)}` } });

/** Starts a school sign-in: finds the institution from the email's domain and sends the browser to Microsoft. */
export async function GET(request: NextRequest) {
  const ip = await clientAddress();
  if (limitedFor(SIGN_UPS, ip) > 0) return back("Too many tries. Wait a little and try again.");
  recordHit(SIGN_UPS, ip);
  const email = (request.nextUrl.searchParams.get("email") ?? "").trim().toLowerCase();
  const institution = institutionForEmail(db, email);
  const settings = institution ? entraSettings(institution.id) : null;
  if (!institution || !settings)
    return back("We couldn't find a school sign-in for that email. Use your email and password.");
  const { verifier, challenge } = newPkce();
  const state = newToken();
  const nonce = newToken();
  const res = new NextResponse(null, {
    status: 303,
    headers: {
      ...NO_STORE,
      Location: authorizationUrl(settings.cfg, {
        redirectUri: redirectUri(),
        state,
        nonce,
        challenge,
        loginHint: email,
      }),
    },
  });
  res.cookies.set(SSO_COOKIE, JSON.stringify({ state, nonce, verifier, institutionId: institution.id }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/sso",
    maxAge: 600,
  });
  return res;
}

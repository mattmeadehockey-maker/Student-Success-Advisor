import { NextResponse, type NextRequest } from "next/server";
import { MFA_COOKIE, SESSION_COOKIE, mfaCookieOptions, sessionCookieOptions } from "@/shared/auth/constants";
import { mfaOn, signChallenge } from "@/shared/auth/mfa";
import { getSecretKey } from "@/shared/secrets/key";
import { createSession } from "@/shared/auth/accounts";
import { db } from "@/shared/db/client";
import { entraSettings, redirectUri, SSO_COOKIE } from "@/shared/institution/sso/flow";
import { setConnectionStatus } from "@/shared/institution/connections";
import { notifyAdvisorWaiting, notifySeatsFull } from "@/shared/institution/notify";
import { signInWithSso } from "@/shared/institution/sso/identity";
import { exchangeCode, fetchJwks, verifyIdToken } from "@/shared/institution/sso/oidc";

const NO_STORE = { "Cache-Control": "no-store" };

function fail(message: string) {
  const res = new NextResponse(null, {
    status: 303,
    headers: { ...NO_STORE, Location: `/login?sso=${encodeURIComponent(message)}` },
  });
  res.cookies.delete({ name: SSO_COOKIE, path: "/sso" });
  return res;
}

/** Microsoft sends the browser back here with a one-time code. Everything is checked before a session starts. */
export async function GET(request: NextRequest) {
  let saved: { state: string; nonce: string; verifier: string; institutionId: string } | null = null;
  try {
    saved = JSON.parse(request.cookies.get(SSO_COOKIE)?.value ?? "null");
  } catch {
    saved = null;
  }
  const q = request.nextUrl.searchParams;
  if (!saved?.state || q.get("state") !== saved.state) return fail("That sign-in link expired. Start again.");
  if (q.get("error") || !q.get("code")) return fail("Microsoft did not complete the sign-in.");
  const settings = entraSettings(saved.institutionId);
  if (!settings) return fail("This institution is not set up for sign-in.");
  const got = await exchangeCode(settings.cfg, {
    code: q.get("code")!,
    redirectUri: redirectUri(),
    verifier: saved.verifier,
    clientSecret: settings.clientSecret,
  });
  if (!got.ok) return fail(got.reason);
  const jwks = await fetchJwks(settings.cfg.tenantId);
  if (!jwks) return fail("Could not reach Microsoft. Try again.");
  const verified = verifyIdToken(got.idToken, { cfg: settings.cfg, nonce: saved.nonce, jwks, now: new Date() });
  if (!verified.ok) return fail(verified.reason);
  const result = signInWithSso(db, saved.institutionId, verified.claims);
  if (!result.ok) {
    if (/no seats/.test(result.message)) await notifySeatsFull(saved.institutionId);
    return fail(result.message);
  }
  setConnectionStatus(db, saved.institutionId, "sso", "ok"); // a real sign-in is the best test of the connection
  if (result.newAdvisor) await notifyAdvisorWaiting(saved.institutionId, verified.claims.email);
  // An account that also has the app's own two-step sign-in on (the site owner) still needs its code.
  if (mfaOn(db, result.accountId)) {
    const asked = new NextResponse(null, { status: 303, headers: { ...NO_STORE, Location: "/login/verify" } });
    asked.cookies.set(MFA_COOKIE, signChallenge(result.accountId, getSecretKey()), mfaCookieOptions());
    asked.cookies.delete({ name: SSO_COOKIE, path: "/sso" });
    return asked;
  }
  const res = new NextResponse(null, { status: 303, headers: { ...NO_STORE, Location: "/" } });
  res.cookies.set(SESSION_COOKIE, createSession(db, result.accountId), sessionCookieOptions());
  res.cookies.delete({ name: SSO_COOKIE, path: "/sso" });
  return res;
}

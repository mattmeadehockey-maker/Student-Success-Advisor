import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { db } from "@/shared/db/client";
import { createSession, deleteSession, findSession } from "./accounts";
import { SESSION_COOKIE, sessionCookieOptions } from "./constants";

/** Signs the browser in: a new session row, and its token in an httpOnly cookie. */
export async function startSession(accountId: string): Promise<void> {
  const token = createSession(db, accountId);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
}

/** The signed-in account and student, or null. Reading cookies makes the caller dynamic, so render it inside <Suspense>. */
export async function currentSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await connection(); // the clock below is a request-time value
  return findSession(db, token, new Date());
}

/** The cookie's raw token, for keeping the current browser signed in while others are signed out. */
export async function currentSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) deleteSession(db, token);
  store.delete(SESSION_COOKIE);
}

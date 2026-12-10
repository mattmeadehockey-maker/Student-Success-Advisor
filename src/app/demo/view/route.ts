import { NextResponse, type NextRequest } from "next/server";
import {
  DEMO_EDITED_COOKIE,
  DEMO_FULL_COOKIE,
  DEMO_NEW_COOKIE,
  PEEK_DEMO_COOKIE,
  VISITOR_DEMO_COOKIE,
} from "@/shared/auth/constants";
import { clientAddress } from "@/shared/auth/client-ip";
import { DEMO_STARTS, limitedFor, recordHit } from "@/shared/auth/rate-limit";
import { currentSession } from "@/shared/auth/session";
import { db } from "@/shared/db/client";
import { VISITOR_DEMO_COOKIE_MAX_AGE_S, startEmptyDemo, startVisitorDemo } from "@/shared/data/demo";
import { findDemoStudentRow, isVisitorDemo } from "@/shared/data/demo-store";
import { students } from "@/shared/db/schema";
import { eq } from "drizzle-orm";

const NO_STORE = { "Cache-Control": "no-store" };

/** The id of a visitor demo student that really exists, or undefined (a forged or expired cookie gives nothing). */
function liveDemoId(id: string | undefined): string | undefined {
  const student = id ? findDemoStudentRow(db, id) : undefined;
  return student && isVisitorDemo(student) ? student.id : undefined;
}

/**
 * Switches the demo a browser is looking at, from the demo bar: ?mode=full (the sample student), ?mode=new (a brand-new
 * empty account, so the setup wizard and empty pages show) or ?mode=reset (throw both away and start the sample over).
 * Needs a demo already open; a prefetch does nothing.
 */
export async function GET(request: NextRequest) {
  if (request.headers.get("next-router-prefetch") || request.headers.get("purpose") === "prefetch")
    return new NextResponse(null, { status: 204, headers: NO_STORE });

  const signedIn = (await currentSession()) !== null;
  const activeName = signedIn ? PEEK_DEMO_COOKIE : VISITOR_DEMO_COOKIE;
  const jar = request.cookies;
  const active = liveDemoId(jar.get(activeName)?.value);
  const go = (path: string) => new NextResponse(null, { status: 303, headers: { ...NO_STORE, Location: path } });
  if (!active) return go(signedIn ? "/" : "/demo");

  const mode = request.nextUrl.searchParams.get("mode");
  let full = liveDemoId(jar.get(DEMO_FULL_COOKIE)?.value);
  let empty = liveDemoId(jar.get(DEMO_NEW_COOKIE)?.value);
  // The demo opened first is the sample student; remember it so switching back finds it.
  if (!full && active !== empty) full = active;

  const who = await clientAddress();
  if (limitedFor(DEMO_STARTS, who) > 0)
    return new NextResponse("Too many demos from this connection. Try again in a little while.", {
      status: 429,
      headers: NO_STORE,
    });

  let next: string;
  let landing = "/";
  if (mode === "reset") {
    for (const id of new Set([full, empty, active])) if (id) db.delete(students).where(eq(students.id, id)).run();
    recordHit(DEMO_STARTS, who);
    full = startVisitorDemo("America/New_York");
    empty = undefined;
    next = full;
    landing = "/";
  } else if (mode === "new") {
    if (!empty) {
      recordHit(DEMO_STARTS, who);
      empty = startEmptyDemo("America/New_York");
    }
    next = empty;
  } else {
    if (!full) {
      recordHit(DEMO_STARTS, who);
      full = startVisitorDemo("America/New_York");
    }
    next = full;
    landing = "/";
  }

  const response = go(landing);
  if (mode === "reset") response.cookies.delete(DEMO_EDITED_COOKIE);
  const opts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: VISITOR_DEMO_COOKIE_MAX_AGE_S,
  };
  response.cookies.set(activeName, next, opts);
  if (full) response.cookies.set(DEMO_FULL_COOKIE, full, opts);
  if (empty) response.cookies.set(DEMO_NEW_COOKIE, empty, opts);
  else response.cookies.delete(DEMO_NEW_COOKIE);
  return response;
}

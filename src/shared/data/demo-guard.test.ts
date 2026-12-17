/**
 * The public demo is read-only: a signed-out visitor holding a demo cookie sees the demo student, and any server action
 * they run is sent to the "this is the demo" page instead of changing anything.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/shared/db/connection";

const h = vi.hoisted(() => ({
  db: null as unknown as Db,
  cookieJar: new Map<string, string>(),
  requestHeaders: new Map<string, string>(),
  requestObject: { get: (): string | null => null } as { get(name: string): string | null },
  signedIn: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (h.cookieJar.has(k) ? { value: h.cookieJar.get(k) } : undefined) }),
  // One object per request, like Next: the guard tells requests apart by it.
  headers: async () => h.requestObject,
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));
vi.mock("@/shared/db/client", () => ({
  get db() {
    return h.db;
  },
}));
vi.mock("@/shared/auth/session", () => ({
  currentSession: async () =>
    h.signedIn ? { accountId: "a", studentId: "none", emailVerified: true, isOwner: false } : null,
}));

import { openDb } from "@/shared/db/connection";
import { VISITOR_DEMO_COOKIE } from "@/shared/auth/constants";
import { createVisitorDemo } from "@/shared/data/demo-store";
import { getCurrentStudent, withDemoReadsAllowed } from "@/shared/data/courses";
import { students } from "@/shared/db/schema";

let demoId: string;
beforeEach(() => {
  h.db = openDb(":memory:");
  h.cookieJar.clear();
  h.requestHeaders.clear();
  h.requestObject = { get: (k: string) => h.requestHeaders.get(k) ?? null };
  h.signedIn = false;
  demoId = createVisitorDemo(h.db, "America/New_York");
});

describe("getCurrentStudent for a demo visitor", () => {
  it("shows the demo student when the page is read", async () => {
    h.cookieJar.set(VISITOR_DEMO_COOKIE, demoId);
    expect((await getCurrentStudent()).id).toBe(demoId);
  });

  it("refuses a server action: the visitor is sent to the demo notice", async () => {
    h.cookieJar.set(VISITOR_DEMO_COOKIE, demoId);
    h.requestHeaders.set("next-action", "abc123");
    await expect(getCurrentStudent()).rejects.toThrow("NEXT_REDIRECT /demo/read-only");
  });

  it("lets a background read through, so a page's own on-load calls don't bounce the visitor", async () => {
    h.cookieJar.set(VISITOR_DEMO_COOKIE, demoId);
    h.requestHeaders.set("next-action", "abc123");
    expect((await withDemoReadsAllowed(getCurrentStudent)).id).toBe(demoId);
  });

  it("refuses a request once only: the notice page rendered inside it may read the student", async () => {
    h.cookieJar.set(VISITOR_DEMO_COOKIE, demoId);
    h.requestHeaders.set("next-action", "abc123");
    await expect(getCurrentStudent()).rejects.toThrow("NEXT_REDIRECT /demo/read-only");
    expect((await getCurrentStudent()).id).toBe(demoId); // same request, now rendering the notice page
    h.requestObject = { get: (k: string) => h.requestHeaders.get(k) ?? null }; // the next request is refused again
    await expect(getCurrentStudent()).rejects.toThrow("NEXT_REDIRECT /demo/read-only");
  });

  it("sends a visitor with no demo, or a forged cookie, to sign-in", async () => {
    await expect(getCurrentStudent()).rejects.toThrow("NEXT_REDIRECT /login");
    h.cookieJar.set(VISITOR_DEMO_COOKIE, "not-a-student");
    await expect(getCurrentStudent()).rejects.toThrow("NEXT_REDIRECT /login");
  });

  it("never treats a real student's id as a demo", async () => {
    const real = h.db.insert(students).values({ name: "Real Person" }).returning().get();
    h.cookieJar.set(VISITOR_DEMO_COOKIE, real.id);
    await expect(getCurrentStudent()).rejects.toThrow("NEXT_REDIRECT /login");
  });

  it("ignores the demo cookie once someone is signed in", async () => {
    h.cookieJar.set(VISITOR_DEMO_COOKIE, demoId);
    h.signedIn = true; // the session's student doesn't exist here, so this falls through to sign-in, not the demo
    await expect(getCurrentStudent()).rejects.toThrow("NEXT_REDIRECT /login");
  });
});

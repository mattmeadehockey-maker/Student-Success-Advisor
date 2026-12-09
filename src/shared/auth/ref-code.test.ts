import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { openDb } from "@/shared/db/connection";
import { signUpSources } from "@/shared/usage/sign-up-sources";
import { accounts } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { proxy } from "@/proxy";
import { createAccount } from "./accounts";
import { parseRef, REF_COOKIE } from "./ref-code";

describe("parseRef", () => {
  it("accepts plain short words, lower-cased and trimmed", () => {
    expect(parseRef("finclub")).toBe("finclub");
    expect(parseRef("  Orientation-2027 ")).toBe("orientation-2027");
    expect(parseRef("ra_board")).toBe("ra_board");
  });
  it("refuses anything else", () => {
    for (const bad of ["", " ", null, undefined, "a b", "<script>", "x".repeat(33), "café", "a/b", "a.b", "a&b=c"])
      expect(parseRef(bad as string | null | undefined), String(bad)).toBeNull();
    expect(parseRef("x".repeat(32))).toBe("x".repeat(32));
  });
});

describe("the proxy remembers a ref code for signed-out visitors", () => {
  const get = (url: string) => proxy(new NextRequest(url));
  it("sets a cookie from a valid code on a public page", () => {
    const res = get("http://localhost/welcome?ref=FinClub");
    expect(res.cookies.get(REF_COOKIE)?.value).toBe("finclub");
  });
  it("ignores a missing or bad code", () => {
    expect(get("http://localhost/welcome").cookies.get(REF_COOKIE)).toBeUndefined();
    expect(get("http://localhost/welcome?ref=%3Cb%3E").cookies.get(REF_COOKIE)).toBeUndefined();
  });
});

describe("sign-ups carry their code", () => {
  const make = (db: ReturnType<typeof openDb>, name: string, signupRef: string | null, daysAgo: number, now: Date) => {
    const r = createAccount(db, { username: name, email: `${name}@x.test`, passwordHash: "x", signupRef });
    if (!r.ok) throw new Error(r.message);
    db.update(accounts)
      .set({ createdAt: new Date(now.getTime() - daysAgo * 86_400_000) })
      .where(eq(accounts.id, r.accountId))
      .run();
  };

  it("stores the code on the account and counts sign-ups by code and period", () => {
    const db = openDb(":memory:");
    const now = new Date("2026-12-20T12:00:00Z");
    make(db, "a", null, 40, now);
    make(db, "b", "finclub", 2, now);
    make(db, "c", "finclub", 20, now);
    make(db, "d", "finclub", 60, now);
    make(db, "e", "orientation", 1, now);
    make(db, "f", null, 3, now);
    const out = signUpSources(db, now);
    expect(out.rows).toEqual([
      { ref: "finclub", last7: 1, last30: 2, total: 3 },
      { ref: "orientation", last7: 1, last30: 1, total: 1 },
    ]);
    expect(out.withoutCode).toBe(2);
  });

  it("is empty on a new site", () => {
    expect(signUpSources(openDb(":memory:"))).toEqual({ rows: [], withoutCode: 0 });
  });
});

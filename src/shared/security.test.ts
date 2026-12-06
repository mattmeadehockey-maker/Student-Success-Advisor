import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";
import { openDb, type Db } from "@/shared/db/connection";
import { students, syllabusDocs } from "@/shared/db/schema";
import { canvasOrigin, createCanvasClient } from "@/features/data/canvas/client";
import { fetchIcsFeed } from "@/features/data/canvas/ics";
import { assertPublicHost, isPrivateAddress } from "@/features/data/canvas/outbound";
import { contentSecurityPolicy, securityHeaders } from "./lib/security-headers";
import { MAX_STORED_UPLOADS, MAX_UPLOADS_PER_DAY, uploadAllowance } from "@/features/courses/syllabus/limits";
import { CanvasError } from "@/features/data/canvas/errors";

afterEach(() => vi.unstubAllEnvs());

describe("security headers", () => {
  const names = (production: boolean) => securityHeaders(production).map((h) => h.key);
  const value = (production: boolean, key: string) => securityHeaders(production).find((h) => h.key === key)?.value;

  it("always sends the basics", () => {
    for (const production of [false, true])
      expect(names(production)).toEqual(
        expect.arrayContaining([
          "X-Content-Type-Options",
          "X-Frame-Options",
          "Referrer-Policy",
          "Permissions-Policy",
          "Cross-Origin-Opener-Policy",
        ]),
      );
    expect(value(true, "X-Frame-Options")).toBe("DENY");
    expect(value(true, "X-Content-Type-Options")).toBe("nosniff");
  });

  it("adds the content policy and HSTS only for a production build", () => {
    expect(names(false)).not.toContain("Content-Security-Policy");
    expect(names(false)).not.toContain("Strict-Transport-Security");
    expect(names(true)).toEqual(expect.arrayContaining(["Content-Security-Policy", "Strict-Transport-Security"]));
  });

  it("locks the policy down: nothing from other sites, no plugins, no framing, no eval", () => {
    const csp = contentSecurityPolicy();
    for (const part of [
      "default-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "connect-src 'self'",
    ])
      expect(csp).toContain(part);
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/https?:\/\//); // no outside site is allowed anywhere
    expect(csp).not.toContain("*");
  });

  it("next.config applies them to every page except the syllabus PDF", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    const re = new RegExp(`^${rules[0].source}$`);
    for (const p of ["/", "/courses", "/settings/account", "/syllabus/abc", "/login"]) expect(re.test(p), p).toBe(true);
    expect(re.test("/syllabus/6f1c-22/pdf")).toBe(false);
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});

describe("addresses the server may fetch", () => {
  it("recognises private and special-purpose addresses", () => {
    for (const ip of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254", // cloud metadata
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
      "::1",
      "::",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:10.0.0.1",
      "not-an-ip",
    ])
      expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "104.18.2.3", "172.32.0.1", "172.15.0.1", "2606:4700::1111", "::ffff:8.8.8.8"])
      expect(isPrivateAddress(ip), ip).toBe(false);
  });

  it("in production, refuses a normal-looking name that resolves somewhere private, without saying where", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const sneaky = async () => ["93.184.216.34", "169.254.169.254"];
    const e = await assertPublicHost("canvas.evil.example", sneaky).catch((x) => x);
    expect(e).toBeInstanceOf(CanvasError);
    expect(e.message).not.toContain("169.254");
    expect(e.message).not.toContain("evil");
    await expect(assertPublicHost("school.instructure.com", async () => ["104.18.2.3"])).resolves.toBeUndefined();
    await expect(assertPublicHost("10.0.0.5", async () => [])).rejects.toBeInstanceOf(CanvasError); // literal
    await expect(assertPublicHost("nope.example", async () => [])).rejects.toBeInstanceOf(CanvasError);
    await expect(
      assertPublicHost("nope.example", async () => {
        throw new Error("ENOTFOUND nope.example");
      }),
    ).rejects.toThrow(/Couldn't find that address/);
  });

  it("outside production the lookup is skipped, so local tests and dev servers keep working", async () => {
    const boom = async () => {
      throw new Error("should not be called");
    };
    await expect(assertPublicHost("localhost", boom)).resolves.toBeUndefined();
  });

  it("plain http to localhost is allowed in development and refused in production", async () => {
    expect(canvasOrigin("http://localhost:3999")).toBe("http://localhost:3999");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => canvasOrigin("http://localhost:3999")).toThrow(/https/);
    expect(() => canvasOrigin("http://127.0.0.1:3999")).toThrow(/https/);
    await expect(
      fetchIcsFeed("http://localhost:3999/x.ics", (async () => new Response("")) as typeof fetch),
    ).rejects.toThrow(/https/);
    expect(canvasOrigin("https://school.instructure.com/x")).toBe("https://school.instructure.com");
  });

  it("in production the real client checks the host before sending the token anywhere", async () => {
    vi.stubEnv("NODE_ENV", "production");
    // No fetch is passed, so the guard runs: an IP literal is refused before any request is made.
    const client = createCanvasClient({ baseUrl: "https://10.0.0.5", token: "tok-1234567890" });
    await expect(client.listCourses()).rejects.toThrow(/public Canvas site/);
    await expect(fetchIcsFeed("https://169.254.169.254/latest/x.ics")).rejects.toThrow(/public Canvas site/);
  });
});

describe("upload limits", () => {
  let db: Db;
  let sid: string;
  const NOW = new Date("2026-12-03T12:00:00Z");
  const add = (studentId: string, uploadedAt: Date, n = 1) => {
    for (let i = 0; i < n; i++)
      db.insert(syllabusDocs)
        .values({ studentId, filePath: `x/${i}.pdf`, uploadedAt })
        .run();
  };
  beforeEach(() => {
    db = openDb(":memory:");
    sid = db.insert(students).values({ name: "a" }).returning({ id: students.id }).get().id;
  });

  it("allows an ordinary account", () => {
    add(sid, NOW, 3);
    expect(uploadAllowance(db, sid, NOW)).toEqual({ ok: true });
  });

  it("stops at the daily count, and recovers a day later", () => {
    add(sid, new Date(NOW.getTime() - 3_600_000), MAX_UPLOADS_PER_DAY);
    expect(uploadAllowance(db, sid, NOW)).toMatchObject({ ok: false });
    expect(uploadAllowance(db, sid, new Date(NOW.getTime() + 86_400_000))).toEqual({ ok: true });
  });

  it("stops at the stored count however old the uploads are", () => {
    add(sid, new Date("2026-01-01T00:00:00Z"), MAX_STORED_UPLOADS);
    expect(uploadAllowance(db, sid, NOW)).toMatchObject({ ok: false, message: expect.stringContaining("Discard") });
  });

  it("counts each account on its own", () => {
    const other = db.insert(students).values({ name: "b" }).returning({ id: students.id }).get().id;
    add(other, NOW, MAX_UPLOADS_PER_DAY);
    expect(uploadAllowance(db, sid, NOW)).toEqual({ ok: true });
  });
});

// --- nothing secret reaches an error message, a log line or a page's code for the browser -------------------

const TOKEN = "9876~SECRETtokenVALUE0123456789";
const FEED = `https://school.instructure.com/feeds/calendars/user_${"SECRETFEEDCODE123"}.ics`;
const SITE = "https://school.instructure.com";

/** A message is fine to show if it holds neither secret, nor any part of a URL path. */
function expectClean(message: string) {
  for (const bad of [TOKEN, "SECRETtoken", "SECRETFEEDCODE123", "user_", "/feeds/", "/api/v1", "Bearer", "ECONN"])
    expect(message, message).not.toContain(bad);
}

describe("secrets never show up in error text", () => {
  const failures: [string, typeof fetch][] = [
    [
      "a network error carrying the URL and token",
      (async (u: unknown) => {
        throw new Error(`connect ECONNREFUSED ${String(u)} Bearer ${TOKEN}`);
      }) as typeof fetch,
    ],
    [
      "a 401 whose body repeats the token",
      (async () => new Response(`bad token ${TOKEN}`, { status: 401 })) as typeof fetch,
    ],
    [
      "a 403 whose body repeats the token",
      (async () => new Response(`denied ${TOKEN} /api/v1/courses`, { status: 403 })) as typeof fetch,
    ],
    ["a 404", (async () => new Response(`no ${SITE}/api/v1/courses`, { status: 404 })) as typeof fetch],
    ["a 500", (async () => new Response(TOKEN, { status: 500 })) as typeof fetch],
    ["a 418", (async () => new Response(TOKEN, { status: 418 })) as typeof fetch],
    ["a body that isn't JSON", (async () => new Response(`<html>${TOKEN}</html>`, { status: 200 })) as typeof fetch],
    [
      "a link to another site",
      (async () =>
        new Response("[]", {
          status: 200,
          headers: { link: `<https://evil.example/${TOKEN}>; rel="next"` },
        })) as typeof fetch,
    ],
  ];

  for (const [name, fetchImpl] of failures)
    it(`Canvas client: ${name}`, async () => {
      const client = createCanvasClient({ baseUrl: SITE, token: TOKEN, fetch: fetchImpl });
      const e = await client.listCourses().catch((x) => x);
      expect(e).toBeInstanceOf(CanvasError);
      expectClean(`${e.message} ${e.name} ${String(e.cause ?? "")}`);
    });

  const feedFailures: [string, typeof fetch][] = [
    [
      "a network error carrying the feed URL",
      (async (u: unknown) => {
        throw new Error(`getaddrinfo ENOTFOUND ${String(u)}`);
      }) as typeof fetch,
    ],
    ["a 404", (async () => new Response("", { status: 404 })) as typeof fetch],
    ["a 500", (async () => new Response("", { status: 500 })) as typeof fetch],
    ["not a calendar", (async () => new Response(`hello ${FEED}`)) as typeof fetch],
    ["too large", (async () => new Response("x".repeat(6 * 1024 * 1024))) as typeof fetch],
  ];
  for (const [name, fetchImpl] of feedFailures)
    it(`calendar feed: ${name}`, async () => {
      const e = await fetchIcsFeed(FEED, fetchImpl).catch((x) => x);
      expect(e).toBeInstanceOf(CanvasError);
      expectClean(`${e.message} ${String(e.cause ?? "")}`);
    });

  it("a badly formed address is reported without being repeated", async () => {
    const e = await fetchIcsFeed(`ht!tp://${FEED}`).catch((x) => x);
    expect(e).toBeInstanceOf(CanvasError);
    expectClean(e.message);
    expect(() => canvasOrigin(`not a url ${TOKEN}`)).toThrow(CanvasError);
    try {
      canvasOrigin(`not a url ${TOKEN}`);
    } catch (x) {
      expectClean((x as Error).message);
    }
  });
});

describe("source scan", () => {
  const root = path.resolve(__dirname, "..");
  const files: string[] = [];
  (function walk(dir: string) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f.name) && !/\.test\.tsx?$/.test(f.name)) files.push(p);
    }
  })(root);
  const rel = (p: string) => path.relative(root, p).split(path.sep).join("/");
  const read = (p: string) => fs.readFileSync(p, "utf8");

  it("the app never logs: no console calls outside the command-line tools", () => {
    // The email sender is the one exception: it reports why Resend refused a message (status and Resend's words,
    // for fly logs), and in development only prints the message so its links can be clicked. See send.test.ts.
    const offenders = files
      .filter((p) => !/-cli\.ts$|db\/seed\.ts$|^shared\/email\/send\.ts$/.test(rel(p)))
      .filter((p) => /\bconsole\.(log|info|warn|error|debug|trace)\b/.test(read(p)))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it("nothing is exposed to the browser through NEXT_PUBLIC_ variables", () => {
    expect(files.filter((p) => /NEXT_PUBLIC_/.test(read(p))).map(rel)).toEqual([]);
  });

  it("browser components never read the environment or import anything that holds secrets", () => {
    const secretish = /process\.env|@\/lib\/secrets|@\/lib\/integrations|@\/lib\/db\/client|node:fs|node:crypto/;
    const offenders = files
      .filter((p) => /^\s*["']use client["']/.test(read(p)))
      .filter((p) => secretish.test(read(p)))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});

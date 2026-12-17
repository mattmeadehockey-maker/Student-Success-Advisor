import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAccount, createStaffAccount } from "./accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { createInstitution } from "@/shared/institution/institutions";
import { addStaff } from "@/shared/institution/staff";
import type { SessionInfo } from "./accounts";

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("@/shared/db/client", () => ({
  get db() {
    return state.db;
  },
}));
vi.mock("./session", () => ({ currentSession: async () => state.session }));
vi.mock("@/shared/data/courses", () => ({ getCurrentStudent: async () => ({ id: "student" }) }));
vi.mock("./admin", () => ({ requireOwner: async () => ({ accountId: "owner", username: "owner" }) }));

import { currentStaff, requireAdministrator, requireAdvisorRole, requireStaff, staffHome } from "./guards";

let db: Db;
let institutionId: string;

function sessionOf(accountId: string, role: "student" | "staff"): SessionInfo {
  return {
    accountId,
    role,
    studentId: role === "student" ? "s1" : null,
    username: "u",
    emailVerified: true,
    isOwner: false,
  };
}

function staffAccount(name: string, role: "advisor" | "administrator", status: "active" | "pending" = "active") {
  const made = createStaffAccount(db, { username: name, email: `${name}@x.test`, passwordHash: "h", verified: true });
  if (!made.ok) throw new Error(made.message);
  addStaff(db, { institutionId, accountId: made.accountId, role, status, primary: role === "administrator" });
  return made.accountId;
}

/** What Next throws for notFound() and redirect(): both carry a digest that says which. */
async function outcome(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
    return "allowed";
  } catch (e) {
    const digest = String((e as { digest?: string }).digest ?? e);
    if (digest.includes("404")) return "404";
    if (digest.includes("NEXT_REDIRECT")) return `redirect ${digest.split(";")[2]}`;
    throw e;
  }
}

beforeEach(() => {
  db = openDb(":memory:");
  state.db = db;
  institutionId = createInstitution(db, "College A")!.id;
});

describe("role guards", () => {
  it("a student account gets a 404 on every staff guard", async () => {
    const made = createAccount(db, { username: "sam", email: "sam@x.test", passwordHash: "h" });
    if (!made.ok) throw new Error(made.message);
    state.session = sessionOf(made.accountId, "student");
    for (const guard of [currentStaff, requireStaff, requireAdvisorRole, requireAdministrator])
      expect(await outcome(guard)).toBe("404");
  });

  it("signed out goes to the sign-in page", async () => {
    state.session = null;
    expect(await outcome(requireStaff)).toBe("redirect /login");
  });

  it("an active advisor passes the staff and advisor guards, but not the Administrator guard", async () => {
    const id = staffAccount("dana", "advisor");
    state.session = sessionOf(id, "staff");
    expect(await outcome(requireStaff)).toBe("allowed");
    expect(await outcome(requireAdvisorRole)).toBe("allowed");
    expect(await outcome(requireAdministrator)).toBe("404");
  });

  it("an Administrator who does not advise passes the Administrator guard, but not the advisor one", async () => {
    const id = staffAccount("pat", "administrator");
    state.session = sessionOf(id, "staff");
    expect(await outcome(requireAdministrator)).toBe("allowed");
    expect(await outcome(requireAdvisorRole)).toBe("404");
  });

  it("a pending advisor reaches only the waiting page", async () => {
    const id = staffAccount("new", "advisor", "pending");
    state.session = sessionOf(id, "staff");
    expect(await outcome(currentStaff)).toBe("allowed");
    expect(await outcome(requireStaff)).toBe("404");
    expect(await outcome(requireAdvisorRole)).toBe("404");
    expect(staffHome({ role: "advisor", status: "pending", advises: true })).toBe("/advising/pending");
  });

  it("a staff account that was never added to an institution gets a 404", async () => {
    const made = createStaffAccount(db, { username: "lost", email: "lost@x.test", passwordHash: "h", verified: true });
    if (!made.ok) throw new Error(made.message);
    state.session = sessionOf(made.accountId, "staff");
    expect(await outcome(currentStaff)).toBe("404");
  });

  it("an unconfirmed email goes to /verify-email", async () => {
    const id = staffAccount("dana", "advisor");
    state.session = { ...sessionOf(id, "staff"), emailVerified: false };
    expect(await outcome(requireStaff)).toBe("redirect /verify-email");
  });

  it("sends each role to its own home", () => {
    expect(staffHome({ role: "advisor", status: "active", advises: true })).toBe("/advising");
    expect(staffHome({ role: "administrator", status: "active", advises: false })).toBe("/institution");
  });
});

/** Every page, route and action under (staff) must call a staff guard, so a new one can't skip it. */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}

describe("route files", () => {
  const staffFiles = files("src/app/(staff)").filter((f) => /(page|route)\.tsx?$/.test(f));

  it("has staff pages to check", () => {
    expect(staffFiles.length).toBeGreaterThan(3);
  });

  for (const file of staffFiles) {
    it(`${path.relative("src/app", file).replaceAll("\\", "/")} calls a staff guard`, () => {
      expect(
        /\b(currentStaff|requireStaff|requireAdvisorRole|requireAdvisorOf|requireAdministrator)\(/.test(readFileSync(file, "utf8")),
      ).toBe(true);
    });
  }

  it("the staff layout never reads a student record", () => {
    const layout = readFileSync("src/app/(staff)/layout.tsx", "utf8");
    expect(layout).not.toMatch(/getCurrentStudent|requireStudent|\.studentId/);
  });

  it("no student page under (app) is reachable by staff: the student guard sends staff home", () => {
    const source = readFileSync("src/shared/data/courses.ts", "utf8");
    expect(source).toMatch(/session\.role === "staff"\) redirect\("\/staff"\)/);
  });
});

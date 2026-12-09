import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { accountProfiles, students, studentIntegrations, usageEvents } from "@/shared/db/schema";
import { parseProfile, profileCardOpen, saveProfile, skipProfile } from "@/features/home/lib/profile";
import { recordUse, usageDay } from "@/shared/usage/usage";
import { createAccount } from "./accounts";
import { listUsers, siteInsights } from "./admin-store";
import { createInvite } from "./invites";

vi.mock("server-only", () => ({}));

let db: Db;
const NOW = new Date("2026-12-07T12:00:00Z");

function add(name: string, access?: Parameters<typeof createAccount>[2]) {
  const r = createAccount(db, { username: name, email: `${name}@example.com`, passwordHash: "x" }, access);
  if (!r.ok) throw new Error(r.message);
  return r;
}

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  db = openDb(":memory:");
});

describe("recordUse", () => {
  it("keeps one row per student, feature and day, with a counter", () => {
    const a = add("ann");
    recordUse(db, a.studentId, "journal", NOW);
    recordUse(db, a.studentId, "journal", NOW);
    recordUse(db, a.studentId, "what-if", NOW);
    const rows = db.select().from(usageEvents).where(eq(usageEvents.studentId, a.studentId)).all();
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.feature === "journal")?.count).toBe(2);
    expect(rows[0].day).toBe(usageDay(NOW));
  });

  it("never throws, even for a student that doesn't exist", () => {
    expect(() => recordUse(db, "nobody", "journal", NOW)).not.toThrow();
  });

  it("is deleted with the student", () => {
    add("ann");
    const b = add("bob");
    recordUse(db, b.studentId, "journal", NOW);
    db.delete(students).where(eq(students.id, b.studentId)).run();
    expect(db.select().from(usageEvents).all()).toHaveLength(0);
  });
});

describe("profile answers", () => {
  it("cleans input and ignores values outside the lists", () => {
    const p = parseProfile(
      form({
        school: "  Babson   College ",
        classYear: "junior",
        major: "",
        heardFrom: "hacked",
        expectedGraduation: "May 2028",
      }),
    );
    expect(p).toMatchObject({ school: "Babson College", classYear: "junior", major: null, heardFrom: null });
  });

  it("stays open until answered or skipped, then closes for good", () => {
    const a = add("ann");
    const b = add("bob");
    expect(profileCardOpen(db, a.studentId)).toBe(true);
    saveProfile(db, a.studentId, parseProfile(form({ school: "Babson" })), NOW);
    skipProfile(db, b.studentId, NOW);
    expect(profileCardOpen(db, a.studentId)).toBe(false);
    expect(profileCardOpen(db, b.studentId)).toBe(false);
  });

  it("is deleted with the student", () => {
    const a = add("ann");
    saveProfile(db, a.studentId, parseProfile(form({ school: "Babson" })), NOW);
    db.delete(students).where(eq(students.id, a.studentId)).run();
    expect(db.select().from(accountProfiles).all()).toHaveLength(0);
  });
});

describe("listUsers and siteInsights", () => {
  function setup() {
    add("admin");
    const { code } = createInvite(db, { label: "Sam's friend", now: NOW });
    const sam = add("sam", { policy: "invite", inviteCode: code, now: NOW });
    const kim = add("kim");
    saveProfile(
      db,
      sam.studentId,
      parseProfile(form({ school: "Babson", classYear: "junior", heardFrom: "friend" })),
      NOW,
    );
    saveProfile(db, kim.studentId, parseProfile(form({ school: "babson", classYear: "senior" })), NOW);
    db.insert(studentIntegrations)
      .values({ studentId: sam.studentId, canvasBaseUrl: "https://x.instructure.com", geminiKeyEnc: "enc" })
      .run();
    db.update(students).set({ timezoneSet: true }).where(eq(students.id, sam.studentId)).run();
    recordUse(db, sam.studentId, "journal", NOW);
    recordUse(db, sam.studentId, "what-if", new Date(NOW.getTime() - 86_400_000));
    return { sam, kim };
  }

  it("shows setup progress, invite label, profile and usage per user", () => {
    setup();
    const sam = listUsers(db, {}, NOW).find((u) => u.username === "sam")!;
    expect(sam.setup).toEqual({ timezone: true, canvas: true, gemini: true, syllabus: false });
    expect(sam.setupDone).toBe(3);
    expect(sam.inviteLabel).toBe("Sam's friend");
    expect(sam.profile).toMatchObject({ school: "Babson", classYear: "junior", status: "answered" });
    expect(sam.activeDays30).toBe(2);
    expect(sam.lastUsed.journal).toBe(usageDay(NOW));
    const admin = listUsers(db, {}, NOW).find((u) => u.username === "admin")!;
    expect(admin.profile.status).toBe("pending");
    expect(admin.inviteLabel).toBeNull();
  });

  it("never exposes keys", () => {
    setup();
    expect(JSON.stringify(listUsers(db, {}, NOW))).not.toContain("enc");
  });

  it("filters by school (ignoring case), year and text", () => {
    setup();
    expect(
      listUsers(db, { school: "BABSON" }, NOW)
        .map((u) => u.username)
        .sort(),
    ).toEqual(["kim", "sam"]);
    expect(listUsers(db, { classYear: "senior" }, NOW).map((u) => u.username)).toEqual(["kim"]);
    expect(listUsers(db, { search: "friend" }, NOW).map((u) => u.username)).toEqual(["sam"]);
    expect(listUsers(db, "KIM", NOW).map((u) => u.username)).toEqual(["kim"]);
  });

  it("rolls up setup, schools and where people came from", () => {
    setup();
    const i = siteInsights(db, NOW);
    expect(i.setup).toEqual({ timezone: 1, canvas: 1, gemini: 1, syllabus: 0 });
    expect(i.schools).toEqual([{ name: "Babson", n: 2 }]);
    expect(i.weeklyUsers).toBe(1);
    expect(i.heardFrom).toEqual([{ name: "friend", n: 1 }]);
    expect(i.features.map((f) => f.feature).sort()).toEqual(["journal", "what-if"]);
  });
});

/**
 * Seeds a fake school for pitch demos: "Demo College" with an admin, an advisor and 18 invented students, in a
 * scratch database. Never run it against the live database; it refuses data/app.db.
 *   DATABASE_PATH=data/institution-demo.db npm run db:institution-demo
 * Passwords are random and printed once to the console (never saved).
 */

import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "./connection";
import { accounts, assignments, courses, institutions, studentSegments, students } from "./schema";
import { hashPassword } from "@/shared/auth/password";
import { createAccount, createStaffAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { setAdvisorView } from "@/shared/institution/advisor";
import { addStaff } from "@/shared/institution/staff";
import { createInstitution } from "@/shared/institution/institutions";
import { setSeatLimit } from "@/shared/institution/capacity";

const NAMES = [
  "Ava Chen",
  "Ben Okafor",
  "Cara Silva",
  "Dev Patel",
  "Ella Novak",
  "Finn Murphy",
  "Gia Rossi",
  "Hugo Lindqvist",
  "Iris Tanaka",
  "Jon Abara",
  "Kira Haddad",
  "Leo Brandt",
  "Mia Duarte",
  "Noah Kim",
  "Opal Reyes",
  "Pia Larsen",
  "Quinn Foster",
  "Rae Mbeki",
];
const COURSES = ["FIN 201", "ACC 100", "MKT 101", "CHEM 201", "QTM 200", "ECN 150"];
type Plan = { stage: string; signals: string[]; missing: number; drop: number; percent: number };

/** A spread of situations: a few struggling, a few cooling off, most fine. Deterministic by index. */
function planFor(i: number): Plan {
  if (i % 6 === 0) return { stage: "active", signals: ["below_target"], missing: 4, drop: 8, percent: 71 };
  if (i % 6 === 1) return { stage: "dormant", signals: [], missing: 3, drop: 0, percent: 78 };
  if (i % 6 === 2) return { stage: "active", signals: ["below_target"], missing: 1, drop: 6, percent: 74 };
  if (i % 6 === 3) return { stage: "cooling", signals: [], missing: 0, drop: 0, percent: 84 };
  return { stage: "active", signals: [], missing: 0, drop: 0, percent: 92 - (i % 7) };
}
const letter = (p: number) =>
  p >= 93
    ? "A"
    : p >= 90
      ? "A-"
      : p >= 87
        ? "B+"
        : p >= 83
          ? "B"
          : p >= 80
            ? "B-"
            : p >= 77
              ? "C+"
              : p >= 73
                ? "C"
                : "C-";

export async function seedInstitutionDemo(db: Db, now = new Date()) {
  const password = crypto.randomBytes(9).toString("base64url");
  const hash = await hashPassword(password);
  const school =
    createInstitution(db, "Demo College") ??
    db.select().from(institutions).where(eq(institutions.name, "Demo College")).get()!;
  setSeatLimit(db, school.id, 25);
  db.update(institutions).set({ emailDomains: "demo.example" }).where(eq(institutions.id, school.id)).run();
  setAdvisorView(db, school.id, true);

  const mk = (username: string, first: string, last: string, institutionId?: string) => {
    const code = institutionId ? createInvite(db, { label: "demo", institutionId, now }).code : undefined;
    const r = createAccount(
      db,
      { username, email: `${username}@demo.example`, passwordHash: hash, firstName: first, lastName: last },
      code ? { policy: "invite", inviteCode: code, now } : undefined,
    );
    if (!r.ok) throw new Error(r.message);
    db.update(accounts).set({ emailVerifiedAt: now }).where(eq(accounts.id, r.accountId)).run();
    // Skip the student setup wizard so the demo opens straight to the page being shown.
    db.update(students).set({ onboardingDoneAt: now }).where(eq(students.id, r.studentId)).run();
    return r;
  };
  const admin = mk("demo-admin", "Demo", "Admin");
  db.update(accounts).set({ isOwner: true }).where(eq(accounts.id, admin.accountId)).run();
  const dana = createStaffAccount(
    db,
    { username: "demo-advisor", email: "demo-advisor@demo.example", passwordHash: hash, verified: true },
    now,
  );
  if (!dana.ok) throw new Error(dana.message);
  addStaff(
    db,
    { institutionId: school.id, accountId: dana.accountId, role: "advisor", title: "Student Success Advisor" },
    now,
  );

  NAMES.forEach((full, i) => {
    const [first, last] = full.split(" ");
    const s = mk(`${first}.${last}`.toLowerCase(), first, last, school.id);
    const plan = planFor(i);
    const letters: Record<string, { letter: string | null; percent: number | null }> = {};
    const prev: typeof letters = {};
    [0, 1, 2].forEach((k) => {
      const code = COURSES[(i * 2 + k + Math.floor(i / 3)) % COURSES.length];
      const id = db
        .insert(courses)
        .values({ studentId: s.studentId, name: code, code, term: "Fall 2026", termStartDate: "2026-09-01" })
        .returning({ id: courses.id })
        .get().id;
      const pct = k === 0 ? plan.percent : plan.percent + 6;
      letters[id] = { letter: letter(pct), percent: pct };
      prev[id] = { letter: letter(pct + (k === 0 ? plan.drop : 0)), percent: pct + (k === 0 ? plan.drop : 0) };
      if (k === 0)
        for (let m = 0; m < plan.missing; m++)
          db.insert(assignments)
            .values({
              courseId: id,
              title: `Problem set ${m + 1}`,
              dueAt: new Date(now.getTime() - (m + 2) * 86_400_000),
              pointsPossible: 20,
              status: "missing",
            })
            .run();
    });
    db.insert(studentSegments)
      .values({
        studentId: s.studentId,
        stage: plan.stage,
        signals: plan.signals,
        engagement: plan.stage === "active" ? 70 : 20,
        letters,
        prevLetters: prev,
        computedAt: now,
      })
      .run();
  });
  return { school, password };
}

async function main() {
  const file = process.env.DATABASE_PATH ?? "data/app.db";
  if (/(^|[\\/])app\.db$/.test(file)) {
    console.error("Refusing to seed the real database. Set DATABASE_PATH to a scratch file, e.g. data/institution-demo.db");
    process.exitCode = 1;
    return;
  }
  const db = openDb();
  if (db.select({ id: students.id }).from(students).limit(1).get()) {
    console.error(`${file} already has data. Delete it first for a clean demo.`);
    process.exitCode = 1;
    return;
  }
  const { school, password } = await seedInstitutionDemo(db);
  console.log(`Seeded ${school.name}: 18 students, advisor view on.`);
  console.log(`Sign in as demo-admin (admin) or demo-advisor (advisor). Password (shown once): ${password}`);
}

if (process.argv[1]?.includes("institution-demo-cli")) void main();

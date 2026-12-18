import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount, createStaffAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { createInstitution } from "./institutions";
import { addStaff } from "./staff";
import { assignStudent } from "./assignments";
import { addTask, cancelTask, setTaskDone, tasksForAdvisor, tasksForStudent } from "./tasks";

let db: Db;
let inst: string;
let adv1: string;
let adv2: string;
let s1: string;
let s2: string;

function staff(name: string) {
  const r = createStaffAccount(db, { username: name, email: `${name}@x.edu`, passwordHash: "h", verified: true });
  if (!r.ok) throw new Error("setup");
  addStaff(db, { institutionId: inst, accountId: r.accountId, role: "advisor" });
  return r.accountId;
}
function student(name: string) {
  const code = createInvite(db, { label: "t", institutionId: inst }).code;
  const r = createAccount(
    db,
    { username: name, email: `${name}@x.edu`, passwordHash: "x" },
    { policy: "invite", inviteCode: code },
  );
  if (!r.ok) throw new Error("setup");
  return r.studentId;
}
const give = (advisor: string, studentId: string, title: string, dueOn?: string) =>
  addTask(db, { studentId, advisorAccountId: advisor, institutionId: inst, title, dueOn });

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "first", email: "first@x.edu", passwordHash: "x" });
  inst = createInstitution(db, "Tasks College")!.id;
  adv1 = staff("adv1");
  adv2 = staff("adv2");
  s1 = student("s1");
  s2 = student("s2");
  assignStudent(db, { studentId: s1, advisorAccountId: adv1, institutionId: inst });
  assignStudent(db, { studentId: s2, advisorAccountId: adv2, institutionId: inst });
});

describe("advisor tasks", () => {
  it("an advisor gives a task to their own student only", () => {
    expect(give(adv1, s1, "Book a meeting with the registrar", "2026-12-20")).toEqual({ ok: true });
    expect(give(adv1, s2, "Not mine")).toMatchObject({ ok: false });
    expect(tasksForStudent(db, s1).map((t) => t.title)).toEqual(["Book a meeting with the registrar"]);
    expect(tasksForStudent(db, s2)).toEqual([]);
  });

  it("refuses an empty, too long or badly dated task", () => {
    expect(give(adv1, s1, "   ")).toMatchObject({ ok: false });
    expect(give(adv1, s1, "x".repeat(201))).toMatchObject({ ok: false });
    expect(give(adv1, s1, "Fine", "next week")).toMatchObject({ ok: false });
    expect(give(adv1, s1, "Fine", "2026-13-45")).toMatchObject({ ok: false });
  });

  it("the student marks it done and takes it back; the advisor sees when", () => {
    give(adv1, s1, "Visit the writing center");
    const id = tasksForStudent(db, s1)[0].id;
    const now = new Date("2026-12-18T12:00:00Z");
    expect(setTaskDone(db, s1, id, true, now)).toBe(true);
    expect(tasksForAdvisor(db, adv1)[0].doneAt).toEqual(now);
    expect(setTaskDone(db, s1, id, false)).toBe(true);
    expect(tasksForAdvisor(db, adv1)[0].doneAt).toBeNull();
  });

  it("another student cannot mark someone else's task", () => {
    give(adv1, s1, "Mine");
    const id = tasksForStudent(db, s1)[0].id;
    expect(setTaskDone(db, s2, id, true)).toBe(false);
  });

  it("lists open tasks soonest due first, then finished ones", () => {
    give(adv1, s1, "later", "2026-12-30");
    give(adv1, s1, "sooner", "2026-12-19");
    give(adv1, s1, "done one");
    const done = tasksForStudent(db, s1).find((t) => t.title === "done one")!;
    setTaskDone(db, s1, done.id, true);
    expect(tasksForStudent(db, s1).map((t) => t.title)).toEqual(["sooner", "later", "done one"]);
  });

  it("an advisor sees tasks of their own students only, overdue first", () => {
    give(adv1, s1, "late", "2026-12-01");
    give(adv1, s1, "upcoming", "2026-12-30");
    give(adv2, s2, "someone else's");
    const rows = tasksForAdvisor(db, adv1, { today: "2026-12-18" });
    expect(rows.map((r) => [r.title, r.overdue])).toEqual([
      ["late", true],
      ["upcoming", false],
    ]);
  });

  it("a withdrawn task disappears for the student and the advisor; another advisor cannot withdraw it", () => {
    give(adv1, s1, "Withdraw me");
    const id = tasksForStudent(db, s1)[0].id;
    expect(cancelTask(db, adv2, id)).toBe(false);
    expect(cancelTask(db, adv1, id)).toBe(true);
    expect(tasksForStudent(db, s1)).toEqual([]);
    expect(tasksForAdvisor(db, adv1)).toEqual([]);
    expect(setTaskDone(db, s1, id, true)).toBe(false);
  });

  it("keeps the task when the advisor changes, showing a former advisor", () => {
    give(adv1, s1, "Stays");
    assignStudent(db, { studentId: s1, advisorAccountId: adv2, institutionId: inst });
    expect(tasksForAdvisor(db, adv1)).toEqual([]);
    expect(tasksForAdvisor(db, adv2).map((t) => t.title)).toEqual(["Stays"]);
  });
});

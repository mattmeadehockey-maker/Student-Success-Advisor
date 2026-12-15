import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { createInstitution } from "./institutions";
import { capacityOf, setSeatLimit, setupSteps } from "./capacity";

const NOW = new Date("2026-12-13T12:00:00Z");
let db: Db;
let school: string;

function join(name: string, code: string) {
  return createAccount(
    db,
    { username: name, email: `${name}@example.com`, passwordHash: "x" },
    { policy: "invite", inviteCode: code, now: NOW },
  );
}
const code = () => createInvite(db, { label: "t", institutionId: school, now: NOW }).code;

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
  school = createInstitution(db, "Seat College")!.id;
});

describe("seat capacity", () => {
  it("has no limit until one is set", () => {
    expect(capacityOf(db, school)).toMatchObject({ used: 0, limit: null, full: false });
    expect(join("a", code()).ok).toBe(true);
    expect(capacityOf(db, school).full).toBe(false);
  });

  it("stops sign-up with the institution's code once the seats are full, and the code is not spent", () => {
    setSeatLimit(db, school, 2);
    expect(join("a", code()).ok).toBe(true);
    expect(join("b", code()).ok).toBe(true);
    const c = code();
    const r = join("c", c);
    expect(r).toMatchObject({ ok: false, field: "invite" });
    setSeatLimit(db, school, 3);
    expect(join("c", c).ok).toBe(true);
  });

  it("warns at 80 percent", () => {
    setSeatLimit(db, school, 5);
    for (const n of ["a", "b", "c", "d"]) join(n, code());
    expect(capacityOf(db, school)).toMatchObject({ used: 4, nearLimit: true, full: false });
  });

  it("counts only its own institution's students", () => {
    const other = createInstitution(db, "Other")!.id;
    createInvite(db, { label: "t", institutionId: other, now: NOW });
    setSeatLimit(db, school, 1);
    expect(join("a", code()).ok).toBe(true);
    expect(capacityOf(db, other).used).toBe(0);
  });
});

describe("setup checklist", () => {
  it("starts with required steps open and optional ones marked", () => {
    const steps = setupSteps(db, school);
    expect(steps.find((s) => s.id === "capacity")?.done).toBe(false);
    expect(steps.find((s) => s.id === "workday")?.optional).toBe(true);
    setSeatLimit(db, school, 10);
    expect(setupSteps(db, school).find((s) => s.id === "capacity")?.done).toBe(false); // domains still missing
  });
});

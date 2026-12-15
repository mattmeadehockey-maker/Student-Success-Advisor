import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { currentDegreeReport } from "@/features/data/degree/store";
import { syncOfficialProgress } from "@/features/data/degree/official";
import { fakeProgress } from "@/features/data/degree/test-fixtures";
import { listInstitutions } from "../institutions";
import { sampleRecordSource } from "./sample";
import { RecordSourceError } from "./types";
import { workdayReportSource, type WorkdayReportConfig } from "./workday";

const NOW = new Date("2026-12-13T12:00:00Z");
const base: Omit<WorkdayReportConfig, "fetchImpl"> = {
  reportUrl: "https://wd.example.com/ccx/service/customreport2/t/o/progress",
  username: "isu_app",
  password: "pw-secret",
  studentParam: "Student",
  map: (j) => (j as { progress: unknown }).progress,
};
const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("workday report source", () => {
  it("only reads: one GET with basic auth, the student in the query, no redirects followed", async () => {
    const f = vi.fn(async () => ok({ progress: fakeProgress() }));
    const src = workdayReportSource({ ...base, fetchImpl: f as unknown as typeof fetch });
    const got = await src.readProgress({ institutionStudentId: "S-1" });
    expect(got.program).toBe("Business Administration - BS");
    const [url, init] = f.mock.calls[0] as unknown as [URL, RequestInit];
    expect(init.method).toBe("GET");
    expect(init.redirect).toBe("error");
    expect(String(url)).toContain("Student=S-1");
    expect(String(url)).toContain("format=json");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from("isu_app:pw-secret").toString("base64")}`,
    );
    expect(init.body).toBeUndefined();
  });

  it("refuses an http address and a missing user at setup", () => {
    expect(() => workdayReportSource({ ...base, reportUrl: "http://wd.example.com/x" })).toThrow(RecordSourceError);
    expect(() => workdayReportSource({ ...base, password: "" })).toThrow(RecordSourceError);
  });

  it("turns failures into safe messages that never contain the password", async () => {
    const cases: [() => Promise<Response>, string][] = [
      [async () => ok({}, 401), "refused"],
      [async () => ok({}, 500), "unreachable"],
      [async () => new Response("<html>", { status: 200 }), "bad-data"],
      [async () => ok({ progress: { nonsense: true } }), "bad-data"],
      [async () => Promise.reject(new Error("connect ECONNREFUSED pw-secret")), "unreachable"],
    ];
    for (const [impl, kind] of cases) {
      const src = workdayReportSource({ ...base, fetchImpl: impl as unknown as typeof fetch });
      const err = await src.readProgress({ institutionStudentId: "S-1" }).catch((e) => e);
      expect(err).toBeInstanceOf(RecordSourceError);
      expect(err.kind).toBe(kind);
      expect(err.message).not.toContain("pw-secret");
    }
  });
});

describe("saving an official reading", () => {
  let db: Db;
  let babsonStudent: string;
  let individual: string;
  beforeEach(() => {
    db = openDb(":memory:");
    createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
    const babson = listInstitutions(db).find((s) => s.name === "Babson College")!.id;
    const code = createInvite(db, { label: "t", institutionId: babson, now: NOW }).code;
    const a = createAccount(
      db,
      { username: "ann", email: "ann@example.com", passwordHash: "x" },
      { policy: "invite", inviteCode: code, now: NOW },
    );
    const b = createAccount(db, { username: "ivy", email: "ivy@example.com", passwordHash: "x" });
    if (!a.ok || !b.ok) throw new Error("setup");
    babsonStudent = a.studentId;
    individual = b.studentId;
  });

  it("saves it as the student's newest report, like a PDF reading", async () => {
    const r = await syncOfficialProgress(db, sampleRecordSource(), babsonStudent, { institutionStudentId: "S-1" });
    expect(r.ok).toBe(true);
    expect(currentDegreeReport(db, babsonStudent)?.progressJson?.program).toBe("Business Administration - BS");
  });

  it("is only for students an institution covers", async () => {
    const r = await syncOfficialProgress(db, sampleRecordSource(), individual, { institutionStudentId: "S-1" });
    expect(r.ok).toBe(false);
    expect(currentDegreeReport(db, individual)).toBeNull();
  });

  it("records a failure without a half-saved reading", async () => {
    const bad = {
      id: "bad",
      readProgress: async () => Promise.reject(new RecordSourceError("Workday could not be reached.", "unreachable")),
    };
    const r = await syncOfficialProgress(db, bad, babsonStudent, { institutionStudentId: "S-1" });
    expect(r).toEqual({ ok: false, message: "Workday could not be reached." });
    expect(currentDegreeReport(db, babsonStudent)).toBeNull();
  });
});

/**
 * Two students share one database. Every server action, route and id-based reader is called as student A with
 * student B's ids (and the other way round for a few), and nothing may be read or changed.
 *
 * The strongest check is a whole-database snapshot: a refused call must leave every row in every table exactly as
 * it was. "Controls" (the owner doing the same thing) prove the harness really reaches the code under test.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/shared/db/connection";

const h = vi.hoisted(() => {
  process.env.APP_ENCRYPTION_KEY = "isolation-test-key-0123456789";
  return {
    db: null as unknown as Db,
    current: "" as string,
    uploadRoot: "" as string,
    /** Cookies and request headers a signed-out visitor sends (the demo cookie, the server-action header). */
    cookies: {} as Record<string, string>,
    reqHeaders: {} as Record<string, string>,
  };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (k in h.cookies ? { value: h.cookies[k] } : undefined) }),
  headers: async () => ({ get: (k: string) => h.reqHeaders[k] ?? null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/shared/db/client", () => ({
  get db() {
    return h.db;
  },
}));
vi.mock("@/shared/auth/session", async () => {
  const { accounts: accountsTable } = await import("@/shared/db/schema");
  const { eq: equals } = await import("drizzle-orm");
  return {
    currentSession: async () => {
      if (!h.current) return null;
      const a = h.db.select().from(accountsTable).where(equals(accountsTable.studentId, h.current)).get();
      return a
        ? { accountId: a.id, studentId: h.current, username: a.username, emailVerified: true, isAdmin: a.isAdmin }
        : null;
    },
    currentSessionToken: async () => null,
    endSession: async () => {},
  };
});
// Never read a real transcript: the reading is a fixed fake one.
vi.mock("@/features/data/transcript/service", async () => {
  const fixtures = await import("@/features/data/transcript/test-fixtures");
  return { runTranscriptExtraction: async () => ({ extraction: fixtures.fakeExtraction(), model: "test-model" }) };
});
// Keep uploads in a temp folder instead of the project's data/.
vi.mock("@/features/courses/syllabus/uploads", async (orig) => {
  const m = await orig<typeof import("@/features/courses/syllabus/uploads")>();
  return {
    ...m,
    saveUpload: (s: string, d: string, b: Uint8Array) => m.saveUpload(s, d, b, h.uploadRoot),
    readUpload: (s: string, p: string) => m.readUpload(s, p, h.uploadRoot),
    deleteUpload: (s: string, p: string) => m.deleteUpload(s, p, h.uploadRoot),
    deleteStudentUploads: (s: string) => m.deleteStudentUploads(s, h.uploadRoot),
  };
});

import {
  hideSetupChecklist,
  saveGradeScale,
  savePriorGpa,
  updateAssignmentGrade,
  updateCourseSettings,
  updateDisplayName,
  updateGradeBreakdown,
  updateTimeZone,
} from "@/features/courses/actions";
import { getSetupChecklist } from "@/features/home/data/setup";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { studentScale } from "@/shared/data/gpa-store";
import { GET as getPdf } from "@/app/(app)/syllabus/[id]/pdf/route";
import { linkCanvasCourse, removeCanvasConnection, resolveReview, syncNow } from "@/features/data/canvas/actions";
import { setCanvasLink } from "@/features/data/canvas/links";
import { resolveReviewItem } from "@/features/data/canvas/review";
import { syncCanvas } from "@/features/data/canvas/sync";
import { getCourseBundles, getCourseDetail, getSemesterGroups } from "@/shared/data/courses";
import { getCanvasSettings, getOpenReviews } from "@/features/data/data/canvas";
import { getStatisticsContext } from "@/shared/data/statistics";
import { ALL_SEMESTERS } from "@/shared/stats/scope";
import { getSyllabusReview, getUploadFormData } from "@/features/courses/data/syllabus";
import { getTimelineView } from "@/features/planner/data/timeline";
import { openDb } from "@/shared/db/connection";
import {
  assignments,
  canvasCourses,
  courses,
  gradingCategories,
  keyDates,
  reviewItems,
  semesters,
  students,
  studentIntegrations,
  syllabusDocs,
  tasks,
  transcriptCourses,
  transcriptImports,
  pushSubscriptions,
  usageEvents,
  transcriptTerms,
} from "@/shared/db/schema";
import { saveCanvasConnection as storeCanvas } from "@/shared/integrations/canvas-store";
import { saveGeminiKey } from "@/shared/integrations/gemini-store";
import { createJournalEntry, deleteJournalEntry, updateJournalEntry } from "@/features/journal/lib/actions";
import { addJournalEntry, listJournal, listSavedHabits, saveHabitEntry } from "@/features/journal/lib/journal";
import { deleteChat, getConversationLists, openConversation, renameChat, setChatPinned } from "@/features/chat/actions";
import { addChatMessage, createConversation, listChat } from "@/features/chat/data/messages";
import { draftAdvisorBrief } from "@/features/advising/actions";
import { removeHabit, saveHabit } from "@/features/habits/actions";
import { POST as postChat } from "@/app/(app)/api/chat/route";
import { getTranscriptHistory, getTranscriptReview, getTranscriptSettings } from "@/features/data/data/transcript";
import {
  applyTranscript,
  discardTranscript,
  resolveTranscriptMismatch,
  startManualTranscript,
  updateTranscriptCourseName,
  uploadTranscript,
} from "@/features/data/transcript/actions";
import { extractionToDraft } from "@/features/data/transcript/draft";
import { linkTranscriptToApp } from "@/features/data/transcript/match";
import { fakeExtraction, fakeTranscriptPdf } from "@/features/data/transcript/test-fixtures";
import { removeDegreeReport } from "@/features/data/degree/actions";
import {
  currentDegreeReport,
  finishDegreeReport,
  listDegreeReports,
  startDegreeReport,
} from "@/features/data/degree/store";
import { EMPTY_PROGRESS } from "@/features/data/degree/test-fixtures";
import { clearPlan, movePlanCourse, removePlanCourse } from "@/features/data/degree/plan/actions";
import { getDegreePlan, saveDraftedPlan } from "@/features/data/degree/plan/store";
import type { DegreePlan } from "@/features/data/degree/plan/types";
import { createSemester, renameSemester, setSemesterOrder } from "@/shared/semesters/actions";
import { MAX_UPLOADS_PER_DAY } from "@/features/courses/syllabus/limits";
import { confirmSyllabus, discardSyllabus, retryExtraction, uploadSyllabus } from "@/features/courses/syllabus/actions";
import { deleteStudentUploads, readUpload, resolveUpload, saveUpload } from "@/features/courses/syllabus/uploads";
import { getSecretKey } from "@/shared/secrets/key";
import { accounts } from "@/shared/db/schema";
import { changePassword, deleteMyAccount, signOutEverywhere } from "@/shared/auth/account-actions";
import { createSession } from "@/shared/auth/accounts";
import { hashPassword, verifyPassword } from "@/shared/auth/password";
import { sessions } from "@/shared/db/schema";

const NOW = new Date();
const dayPlus = (n: number) => new Date(Date.now() + n * 86_400_000);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]); // "%PDF-1.4\n"

interface Who {
  studentId: string;
  semesterId: string;
  courseId: string;
  categoryId: string;
  assignmentId: string;
  taskId: string;
  keyDateId: string;
  docId: string;
  reviewId: string;
  canvasCourseRowId: string;
  transcriptImportId: string;
  transcriptTermId: string;
  transcriptCourseId: string;
  title: string; // a string only this student's data contains
}

function makeStudent(db: Db, label: string): Who {
  const student = db
    .insert(students)
    .values({ name: `Student ${label}`, timezone: "America/New_York" })
    .returning()
    .get();
  db.insert(accounts)
    .values({ studentId: student.id, username: `user${label}`, email: `${label}@x.test`, passwordHash: "x" })
    .run();
  const semester = db
    .insert(semesters)
    .values({ studentId: student.id, name: `Fall ${label}`, position: 0 })
    .returning()
    .get();
  const course = db
    .insert(courses)
    .values({
      studentId: student.id,
      semesterId: semester.id,
      name: `Secret Course ${label}`,
      code: "CHEM 201", // both students deliberately share a code and a Canvas course id
      term: "Fall",
      termStartDate: ymd(dayPlus(-60)),
      canvasCourseId: "501",
      gradingMode: "weighted",
    })
    .returning()
    .get();
  const cat = db
    .insert(gradingCategories)
    .values({ courseId: course.id, name: `Labs ${label}`, weight: 100, position: 0 })
    .returning()
    .get();
  const title = `Private Assignment ${label}`;
  const a = db
    .insert(assignments)
    .values({
      courseId: course.id,
      categoryId: cat.id,
      title,
      dueAt: dayPlus(2),
      pointsPossible: 100,
      status: "upcoming",
      estimatedHours: 3,
    })
    .returning()
    .get();
  const task = db
    .insert(tasks)
    .values({
      courseId: course.id,
      assignmentId: a.id,
      title: `Task ${label}`,
      scheduledFor: ymd(NOW),
      estimatedMinutes: 30,
    })
    .returning()
    .get();
  const key = db
    .insert(keyDates)
    .values({ courseId: course.id, title: `Exam ${label}`, date: ymd(dayPlus(1)), type: "exam" })
    .returning()
    .get();
  const doc = db
    .insert(syllabusDocs)
    .values({
      studentId: student.id,
      courseId: course.id,
      filePath: `data/uploads/${student.id}/doc-${label}.pdf`,
      originalName: `syllabus-${label}.pdf`,
      status: "ready",
      rawExtractionJson: {},
    })
    .returning()
    .get();
  const review = db
    .insert(reviewItems)
    .values({
      studentId: student.id,
      courseId: course.id,
      kind: "due",
      message: `Review ${label}`,
      targetKey: `assignment:${a.id}:due`,
      payload: { kind: "due", assignmentId: a.id, canvas: new Date(dayPlus(5)).toISOString(), mine: null },
    })
    .returning()
    .get();
  const cc = db
    .insert(canvasCourses)
    .values({ studentId: student.id, canvasCourseId: "501", name: `Canvas Chem ${label}`, lastSeenAt: NOW })
    .returning()
    .get();
  // A transcript with one past term and one course; both students deliberately share the term and the code.
  const tImport = db
    .insert(transcriptImports)
    .values({ studentId: student.id, fileName: `transcript-${label}.pdf`, status: "applied", rawExtractionJson: {} })
    .returning()
    .get();
  const tTerm = db
    .insert(transcriptTerms)
    .values({ studentId: student.id, importId: tImport.id, name: "Fall 2023", termKey: "2023-fall", sortKey: 20233 })
    .returning()
    .get();
  const tCourse = db
    .insert(transcriptCourses)
    .values({
      studentId: student.id,
      termId: tTerm.id,
      code: "ACC 1000",
      title: `Secret Transcript Course ${label}`,
      grade: "A",
      creditsAttempted: 4,
      creditsEarned: 4,
    })
    .returning()
    .get();
  return {
    transcriptImportId: tImport.id,
    transcriptTermId: tTerm.id,
    transcriptCourseId: tCourse.id,
    studentId: student.id,
    semesterId: semester.id,
    courseId: course.id,
    categoryId: cat.id,
    assignmentId: a.id,
    taskId: task.id,
    keyDateId: key.id,
    docId: doc.id,
    reviewId: review.id,
    canvasCourseRowId: cc.id,
    title,
  };
}

/** Every row of every table, as text. Equal before and after means nothing anywhere changed. */
function snapshot(db: Db): string {
  const raw = (db as unknown as { $client: Database.Database }).$client;
  const names = (
    raw
      .prepare(
        "select name from sqlite_master where type='table' and name not like '\\_\\_%' escape '\\' order by name",
      )
      .all() as { name: string }[]
  )
    .map((r) => r.name)
    .filter((n) => !n.startsWith("sqlite_") && !n.startsWith("knowledge_fts")); // the search index mirrors knowledge_chunks
  return JSON.stringify(
    names.map((n) => [n, raw.prepare(`select * from "${n}" order by rowid`).all()]),
    (_k, v) => (typeof v === "bigint" ? String(v) : v),
  );
}

/** The students made by makeStudent have a one-course transcript; GPA tests that are not about it remove it first. */
const withoutTranscripts = () => h.db.delete(transcriptImports).run();

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

let A: Who;
let B: Who;

beforeAll(() => {
  h.uploadRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ssa-iso-"));
});

beforeEach(() => {
  h.db = openDb(":memory:");
  A = makeStudent(h.db, "A");
  B = makeStudent(h.db, "B");
  h.current = A.studentId;
});

/** Runs `fn` as student A and asserts the database is byte-for-byte unchanged afterwards. */
async function expectNoChange<T>(fn: () => Promise<T> | T): Promise<T | Error> {
  const before = snapshot(h.db);
  let out: T | Error;
  try {
    out = await fn();
  } catch (e) {
    out = e as Error;
  }
  expect(snapshot(h.db)).toBe(before);
  return out;
}

describe("src/features/courses/actions.ts", () => {
  it("updateAssignmentGrade: A can't grade B's assignment", async () => {
    const r = await expectNoChange(() =>
      updateAssignmentGrade({ assignmentId: B.assignmentId, score: 100, status: "graded" }),
    );
    expect(r).toMatchObject({ ok: false });
  });
  it("updateAssignmentGrade control", async () => {
    expect(await updateAssignmentGrade({ assignmentId: A.assignmentId, score: 90, status: "graded" })).toMatchObject({
      ok: true,
    });
  });

  it("updateCourseSettings: A can't change B's course", async () => {
    const r = await expectNoChange(() =>
      updateCourseSettings(null, fd({ courseId: B.courseId, targetGrade: "B", termStartDate: "2020-01-01" })),
    );
    expect(r).toMatchObject({ ok: false });
  });
  it("updateCourseSettings control", async () => {
    const r = await updateCourseSettings(
      null,
      fd({ courseId: A.courseId, targetGrade: "B", termStartDate: "2020-01-01" }),
    );
    expect(r).toMatchObject({ ok: true });
    expect(h.db.select().from(courses).where(eq(courses.id, A.courseId)).get()!.targetGrade).toBe("B");
  });

  it("updateDisplayName: A can't rename B's course", async () => {
    const r = await expectNoChange(() =>
      updateDisplayName(null, fd({ courseId: B.courseId, displayName: "Mine now" })),
    );
    expect(r).toMatchObject({ ok: false });
    const reset = await expectNoChange(() => updateDisplayName(null, fd({ courseId: B.courseId, reset: "1" })));
    expect(reset).toMatchObject({ ok: false });
  });
  it("updateDisplayName control: sets, trims and resets the name on A's own course", async () => {
    const name = () => h.db.select().from(courses).where(eq(courses.id, A.courseId)).get()!.displayName;
    expect(
      await updateDisplayName(null, fd({ courseId: A.courseId, displayName: "  Security Valuation " })),
    ).toMatchObject({
      ok: true,
    });
    expect(name()).toBe("Security Valuation");
    // Too long: refused, nothing changes.
    expect(await updateDisplayName(null, fd({ courseId: A.courseId, displayName: "x".repeat(61) }))).toMatchObject({
      ok: false,
    });
    expect(name()).toBe("Security Valuation");
    // Only spaces clears it, and so does the reset button.
    expect(await updateDisplayName(null, fd({ courseId: A.courseId, displayName: "   " }))).toMatchObject({ ok: true });
    expect(name()).toBeNull();
    await updateDisplayName(null, fd({ courseId: A.courseId, displayName: "Again" }));
    await updateDisplayName(null, fd({ courseId: A.courseId, displayName: "ignored", reset: "1" }));
    expect(name()).toBeNull();
  });

  it("a display name shows on every screen's course data, with the official code kept beside it", async () => {
    const official = h.db.select().from(courses).where(eq(courses.id, A.courseId)).get()!.code;
    await updateDisplayName(null, fd({ courseId: A.courseId, displayName: "Security Valuation" }));
    const bundle = (await getCourseBundles(A.studentId)).find((c) => c.id === A.courseId)!;
    expect(bundle).toMatchObject({ code: "Security Valuation", officialCode: official });
    const detail = await getCourseDetail(A.courseId);
    expect(detail!.summary).toMatchObject({
      code: "Security Valuation",
      officialCode: official,
      displayName: "Security Valuation",
    });
    // B's course is untouched, so it still shows its official code.
    const other = (await getCourseBundles(B.studentId)).find((c) => c.id === B.courseId)!;
    expect(other.code).toBe(other.officialCode);
  });

  it("updateGradeBreakdown: A can't change B's categories, nor smuggle in B's category ids", async () => {
    expect(
      await expectNoChange(() =>
        updateGradeBreakdown(
          null,
          fd({ courseId: B.courseId, gradingMode: "points", [`weight:${B.categoryId}`]: "1", newName: "Hack" }),
        ),
      ),
    ).toMatchObject({ ok: false });
    // Own course, but with B's category id in the form: it is simply not one of A's categories, so it is ignored.
    const before = snapshotOf(B);
    const r = await updateGradeBreakdown(
      null,
      fd({
        courseId: A.courseId,
        gradingMode: "weighted",
        [`weight:${A.categoryId}`]: "100",
        [`weight:${B.categoryId}`]: "1",
        [`drop:${B.categoryId}`]: "5",
      }),
    );
    expect(r).toMatchObject({ ok: true });
    expect(snapshotOf(B)).toBe(before);
  });
});

describe("phone alert devices", () => {
  it("a student can add, change and remove only their own device, and bad input is refused", async () => {
    const { enablePush, disablePush, changePushKinds } = await import("@/features/notifications/actions");
    const dev = { endpoint: "https://push.example/a", p256dh: "p", auth: "a" };
    const rows = () =>
      h.db
        .select()
        .from(pushSubscriptions)
        .all()
        .map((r) => [r.studentId, r.kinds]);
    expect(await enablePush({ ...dev, endpoint: "http://insecure.example/x" }, ["grade"])).toEqual({ ok: false });
    expect(await enablePush(dev, ["transcript"])).toEqual({ ok: false });
    expect(await enablePush(dev, ["grade", "canvas"])).toEqual({ ok: true });
    expect(rows()).toEqual([[A.studentId, "grade,canvas"]]);
    h.current = B.studentId;
    await changePushKinds(dev.endpoint, ["deadline"]);
    await disablePush(dev.endpoint);
    expect(rows()).toEqual([[A.studentId, "grade,canvas"]]);
    h.current = A.studentId;
    await disablePush(dev.endpoint);
    expect(rows()).toEqual([]);
  });
});

describe("feature-use counts", () => {
  it("noteFeatureUse counts only the listed features, for the signed-in student only, and nothing signed out", async () => {
    const { noteFeatureUse } = await import("@/shared/usage/actions");
    const uses = (id: string) =>
      h.db
        .select()
        .from(usageEvents)
        .where(eq(usageEvents.studentId, id))
        .all()
        .map((r) => [r.feature, r.count]);
    await noteFeatureUse("gpa");
    await noteFeatureUse("gpa");
    await noteFeatureUse("chat"); // not one the browser may report
    await noteFeatureUse({ feature: "gpa" });
    expect(uses(A.studentId)).toEqual([["gpa", 2]]);
    expect(uses(B.studentId)).toEqual([]);
    h.current = "";
    await noteFeatureUse("gpa");
    expect(uses(A.studentId)).toEqual([["gpa", 2]]);
  });

  it("pinning a chat counts a saved-chat use for its owner only", async () => {
    const { setChatPinned } = await import("@/features/chat/actions");
    await setChatPinned("not-a-chat", true);
    expect(h.db.select().from(usageEvents).all()).toEqual([]);
  });
});

describe("read-only share links", () => {
  it("A can't end B's link, and a link only ever opens its own owner's grades", async () => {
    const { createShareLink, openShareLink, listLiveShareLinks } = await import("@/shared/share/links");
    const { stopGradesLink, createGradesLink } = await import("@/shared/share/actions");
    const b = createShareLink(h.db, B.studentId)!;
    const bLink = listLiveShareLinks(h.db, B.studentId)[0];
    await expectNoChange(() => stopGradesLink(fd({ id: bLink.id })));
    expect(openShareLink(h.db, b.token)?.studentId).toBe(B.studentId);
    // control: A's own link is made for A, and opens A's, never B's
    const made = await createGradesLink();
    expect(made?.ok).toBe(true);
    const token = (made as { url: string }).url.split("/share/")[1];
    expect(openShareLink(h.db, token)?.studentId).toBe(A.studentId);
    expect(listLiveShareLinks(h.db, B.studentId)).toHaveLength(1);
  });
});

describe("account recovery and deletion", () => {
  const accountOf = (who: Who) => h.db.select().from(accounts).where(eq(accounts.studentId, who.studentId)).get()!;
  const bobsRow = () => JSON.stringify(accountOf(B));
  beforeEach(async () => {
    h.db
      .update(accounts)
      .set({ passwordHash: await hashPassword("a-password") })
      .where(eq(accounts.studentId, A.studentId))
      .run();
    h.db
      .update(accounts)
      .set({ passwordHash: await hashPassword("b-password") })
      .where(eq(accounts.studentId, B.studentId))
      .run();
  });

  it("changePassword needs the current password, and only ever changes the signed-in account", async () => {
    const before = bobsRow();
    expect(
      await expectNoChange(() =>
        changePassword(null, fd({ currentPassword: "nope", newPassword: "new-password-1", confirm: "new-password-1" })),
      ),
    ).toMatchObject({ ok: false });
    expect(
      await changePassword(
        null,
        fd({ currentPassword: "a-password", newPassword: "new-password-1", confirm: "new-password-1" }),
      ),
    ).toMatchObject({ ok: true });
    expect(await verifyPassword("new-password-1", accountOf(A).passwordHash)).toBe(true);
    expect(bobsRow()).toBe(before);
  });

  it("signOutEverywhere ends only the signed-in account's sessions", async () => {
    createSession(h.db, accountOf(A).id);
    createSession(h.db, accountOf(B).id);
    await expect(signOutEverywhere()).rejects.toThrow("NEXT_REDIRECT /login");
    expect(
      h.db
        .select()
        .from(sessions)
        .where(eq(sessions.accountId, accountOf(A).id))
        .all(),
    ).toHaveLength(0);
    expect(
      h.db
        .select()
        .from(sessions)
        .where(eq(sessions.accountId, accountOf(B).id))
        .all(),
    ).toHaveLength(1);
  });

  it("deleteMyAccount: refuses without the password or the tick, then removes only A's account, data and PDFs", async () => {
    const rel = await saveUpload(A.studentId, "doc-A", PDF);
    await saveUpload(B.studentId, "doc-B", PDF);
    const everything = snapshot(h.db);
    expect(await deleteMyAccount(null, fd({ currentPassword: "a-password" }))).toMatchObject({ ok: false });
    expect(await deleteMyAccount(null, fd({ currentPassword: "wrong", understood: "yes" }))).toMatchObject({
      ok: false,
    });
    expect(snapshot(h.db)).toBe(everything);

    const before = snapshotOf(B);
    const bob = bobsRow();
    await expect(deleteMyAccount(null, fd({ currentPassword: "a-password", understood: "yes" }))).rejects.toThrow(
      "NEXT_REDIRECT /login",
    );
    expect(h.db.select().from(students).where(eq(students.id, A.studentId)).get()).toBeUndefined();
    expect(h.db.select().from(courses).where(eq(courses.studentId, A.studentId)).all()).toHaveLength(0);
    expect(
      h.db.select().from(transcriptImports).where(eq(transcriptImports.studentId, A.studentId)).all(),
    ).toHaveLength(0);
    expect(h.db.select().from(transcriptTerms).where(eq(transcriptTerms.studentId, A.studentId)).all()).toHaveLength(0);
    expect(
      h.db.select().from(transcriptCourses).where(eq(transcriptCourses.studentId, A.studentId)).all(),
    ).toHaveLength(0);
    expect(fs.existsSync(path.join(h.uploadRoot, rel))).toBe(false);
    expect(snapshotOf(B)).toBe(before);
    expect(bobsRow()).toBe(bob);
    expect(fs.existsSync(path.join(h.uploadRoot, "data/uploads", B.studentId, "doc-B.pdf"))).toBe(true);
  });
});

describe("first-run setup", () => {
  const me = () => h.db.select().from(students).where(eq(students.id, A.studentId)).get()!;
  const theirs = () => h.db.select().from(students).where(eq(students.id, B.studentId)).get()!;

  it("updateTimeZone changes only the signed-in student, and refuses unknown zones", async () => {
    const before = snapshotOf(B);
    expect(await expectNoChange(() => updateTimeZone(null, fd({ timezone: "Mars/Olympus" })))).toMatchObject({
      ok: false,
    });
    expect(await updateTimeZone(null, fd({ timezone: "america/chicago" }))).toMatchObject({ ok: true });
    expect(me()).toMatchObject({ timezone: "America/Chicago", timezoneSet: true });
    expect(snapshotOf(B)).toBe(before);
    expect(theirs().timezoneSet).toBe(false);
  });

  it("the checklist starts at 0 of 4 for a new student and follows what they do", async () => {
    // Nothing found on a school site counts as done.
    expect(getSetupChecklist(me())).toMatchObject({ doneCount: 1 });
    await updateTimeZone(null, fd({ timezone: "America/Chicago" }));
    saveGeminiKey(h.db, A.studentId, getSecretKey(), "AIzaSy-test-aaaaaaaaaaaaaaaaaaaaaaaa");
    h.db.update(syllabusDocs).set({ status: "confirmed" }).where(eq(syllabusDocs.id, A.docId)).run();
    const list = getSetupChecklist(me())!;
    expect(list.steps.map((s) => [s.key, s.done])).toEqual([
      ["timezone", true],
      ["canvas", false],
      ["found", true],
      ["syllabus", true],
    ]);
    storeCanvas(h.db, A.studentId, getSecretKey(), {
      icsUrl: "https://school.instructure.com/feeds/calendars/user_x.ics",
    });
    expect(getSetupChecklist(me())).toBeNull(); // all four done
  });

  it("hideSetupChecklist closes it for the signed-in student only", async () => {
    const before = snapshotOf(B);
    await hideSetupChecklist();
    expect(getSetupChecklist(me())).toBeNull();
    expect(me().setupHidden).toBe(true);
    expect(snapshotOf(B)).toBe(before);
    expect(getSetupChecklist(theirs())).not.toBeNull();
  });
});

describe("grade scale and credits", () => {
  const scaleJson = (rows: unknown) => fd({ scale: JSON.stringify(rows) });
  const custom = [
    { letter: "A", minPercent: 90, points: 4 },
    { letter: "B", minPercent: 80, points: 3 },
    { letter: "C", minPercent: 70, points: 2 },
    { letter: "F", minPercent: 0, points: 0 },
  ];
  const grade = (id: string) => h.db.select().from(courses).where(eq(courses.id, id)).get()!;

  it("saveGradeScale changes only the signed-in student's scale", async () => {
    const before = snapshotOf(B);
    expect(await saveGradeScale(null, scaleJson(custom))).toMatchObject({ ok: true });
    expect(snapshotOf(B)).toBe(before);
    expect(studentScale(h.db, A.studentId).map((r) => r.letter)).toEqual(["A", "B", "C", "F"]);
    expect(studentScale(h.db, B.studentId)).toHaveLength(12); // still the defaults
  });

  it("refuses bad scales and unreadable input without changing anything", async () => {
    expect(await expectNoChange(() => saveGradeScale(null, scaleJson([custom[0]])))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => saveGradeScale(null, fd({ scale: "not json" })))).toMatchObject({ ok: false });
  });

  it("won't drop a letter a course on this scale is aiming for", async () => {
    h.db.update(courses).set({ targetGrade: "B+" }).where(eq(courses.id, A.courseId)).run();
    const r = await expectNoChange(() => saveGradeScale(null, scaleJson(custom)));
    expect(r).toMatchObject({ ok: false });
    expect(String((r as { message: string }).message)).toContain("B+");
  });

  it("saving the default table again goes back to the defaults (no stored copy)", async () => {
    await saveGradeScale(null, scaleJson(custom));
    await saveGradeScale(null, scaleJson(DEFAULT_SCALE_ROWS));
    expect(h.db.select().from(students).where(eq(students.id, A.studentId)).get()!.gradeScale).toBeNull();
  });

  it("graded credits are saved per course, cleared for pass/fail, and refused when not a whole number", async () => {
    const base = { courseId: A.courseId, targetGrade: "A", termStartDate: "2026-08-24" };
    expect(await updateCourseSettings(null, fd({ ...base, gradedCredits: "4" }))).toMatchObject({ ok: true });
    expect(grade(A.courseId).gradedCredits).toBe(4);
    for (const bad of ["0", "13", "3.5", "abc"])
      expect(await expectNoChange(() => updateCourseSettings(null, fd({ ...base, gradedCredits: bad })))).toMatchObject(
        {
          ok: false,
        },
      );
    expect(await updateCourseSettings(null, fd({ ...base, targetGrade: "Pass", gradedCredits: "4" }))).toMatchObject({
      ok: true,
    });
    expect(grade(A.courseId).gradedCredits).toBeNull();
    expect(grade(B.courseId).gradedCredits).toBeNull();
  });

  it("savePriorGpa stores the earlier GPA for the signed-in student only, and clears it when emptied", async () => {
    const before = snapshotOf(B);
    expect(await savePriorGpa(null, fd({ priorGpa: "3.4", priorCredits: "60" }))).toMatchObject({ ok: true });
    const me = () => h.db.select().from(students).where(eq(students.id, A.studentId)).get()!;
    expect(me()).toMatchObject({ priorGpa: 3.4, priorCredits: 60 });
    expect(snapshotOf(B)).toBe(before);
    expect(await expectNoChange(() => savePriorGpa(null, fd({ priorGpa: "3.4", priorCredits: "" })))).toMatchObject({
      ok: false,
    });
    expect(await savePriorGpa(null, fd({ priorGpa: "", priorCredits: "" }))).toMatchObject({ ok: true });
    expect(me()).toMatchObject({ priorGpa: null, priorCredits: null });
  });

  it("the Dashboard's cumulative GPA includes the earlier GPA, the semester GPA doesn't", async () => {
    withoutTranscripts();
    h.db.update(assignments).set({ score: 100, status: "graded" }).where(eq(assignments.id, A.assignmentId)).run();
    h.db.update(courses).set({ gradedCredits: 4 }).where(eq(courses.id, A.courseId)).run();
    await savePriorGpa(null, fd({ priorGpa: "3", priorCredits: "36" }));
    const { gpa } = await getSemesterGroups();
    expect(gpa.latest?.result.gpa).toBe(4);
    expect(gpa.cumulative).toMatchObject({ gpa: 3.1, credits: 40, priorCredits: 36 }); // (3*36 + 4*4) / 40
  });

  it("the Dashboard's GPA counts only the signed-in student's courses", async () => {
    withoutTranscripts();
    h.db.update(courses).set({ gradedCredits: 4 }).where(eq(courses.id, B.courseId)).run();
    h.db.update(assignments).set({ score: 100, status: "graded" }).where(eq(assignments.id, A.assignmentId)).run();
    h.db.update(courses).set({ gradedCredits: 3 }).where(eq(courses.id, A.courseId)).run();
    const { gpa } = await getSemesterGroups();
    expect(gpa.latest).toMatchObject({ name: "Fall A", result: { gpa: 4, credits: 3, counted: 1 } });
    expect(gpa.cumulative).toMatchObject({ gpa: 4, credits: 3 });
  });
});

describe("Statistics page loader", () => {
  it("shows only the signed-in student's semester and courses", async () => {
    const own = await getStatisticsContext();
    expect(own.semesters.map((x) => x.id)).toEqual([A.semesterId]);
    expect(own.selected?.id).toBe(A.semesterId);
    expect(own.courses.map((c) => c.id)).toEqual([A.courseId]);
    const text = JSON.stringify(own);
    expect(text).toContain(A.title);
    expect(text).not.toContain(B.title);
  });

  it("All semesters shows only the signed-in student's own courses and career", async () => {
    const all = await getStatisticsContext(ALL_SEMESTERS);
    expect(all.scope).toBe("all");
    expect(all.courses.map((c) => c.id)).toEqual([A.courseId]);
    expect(all.career?.terms.map((t) => t.name)).toEqual(["Fall 2023", "Fall A"]);
    expect(all.career?.summary.creditsEarned).toBe(4); // A's transcript only
    const text = JSON.stringify(all);
    expect(text).not.toContain(B.title);
    expect(text).not.toContain("Fall B");
    expect((await getStatisticsContext()).scope).toBe("this");
    h.current = B.studentId;
    expect(JSON.stringify(await getStatisticsContext(ALL_SEMESTERS))).not.toContain("Fall A");
  });

  it("counts only the signed-in student's own exam dates, and lists no other student's semesters", async () => {
    const own = await getStatisticsContext();
    expect(own.examDates).toHaveLength(1); // A's exam; B has one too, on the same day
    expect(own.examKeyDates).toHaveLength(1);
    expect(own.examKeyDates.every((k) => k.courseId === A.courseId)).toBe(true);
    expect(own.otherSemesters).toEqual([]);
    expect(JSON.stringify(own.otherSemesters)).not.toContain(B.title);
    h.current = B.studentId;
    expect((await getStatisticsContext()).examDates).toHaveLength(1);
  });

  it("a transcript replaces the hand-entered earlier GPA and lifts the cumulative numbers, for its owner only", async () => {
    // A: the seeded transcript has ACC 1000, an A for 4 credits. A's current course is a 3-credit B (85%).
    h.db.update(courses).set({ gradedCredits: 3 }).where(eq(courses.id, A.courseId)).run();
    h.db.update(assignments).set({ score: 85, status: "graded" }).where(eq(assignments.id, A.assignmentId)).run();
    await savePriorGpa(null, fd({ priorGpa: "2", priorCredits: "36" })); // ignored once a transcript exists
    const dash = await getSemesterGroups();
    expect(dash.gpa.cumulative).toMatchObject({ credits: 7 }); // 4 transcript + 3 current, no hand-entered 36
    expect(dash.gpa.cumulative.gpa).toBeCloseTo((16 + 3 * 3) / 7, 2);
    expect(dash.gpa.creditsEarned).toBe(4);
    expect(dash.gpa.latest?.result.credits).toBe(3); // the semester GPA is the app's own
    const stats = await getStatisticsContext();
    expect(stats.cumulative).toMatchObject({ credits: 7 });
    // B has no part in it, and without a transcript the old numbers return.
    h.current = B.studentId;
    expect((await getSemesterGroups()).gpa.creditsEarned).toBe(4); // B's own seeded transcript, not A's
    withoutTranscripts();
    h.current = A.studentId;
    expect((await getSemesterGroups()).gpa).toMatchObject({ creditsEarned: null, cumulative: { credits: 39 } });
  });

  it("starts the GPA path from the signed-in student's own courses and earlier GPA only", async () => {
    withoutTranscripts();
    // B's course is graded and has credits too; none of it may reach A's numbers.
    h.db.update(courses).set({ gradedCredits: 4 }).where(eq(courses.id, B.courseId)).run();
    h.db.update(courses).set({ gradedCredits: 3 }).where(eq(courses.id, A.courseId)).run();
    h.db.update(assignments).set({ score: 100, status: "graded" }).where(eq(assignments.id, A.assignmentId)).run();
    await savePriorGpa(null, fd({ priorGpa: "3", priorCredits: "36" })); // saved for A only
    const own = await getStatisticsContext();
    expect(own.cumulative).toMatchObject({ gpa: 3.08, credits: 39 }); // (3*36 + 4*3) / 39
    expect(own.cumulative.qualityPoints).toBeCloseTo(120);
    h.current = B.studentId;
    const other = await getStatisticsContext();
    expect(other.cumulative.credits).not.toBe(39);
    expect(other.cumulative.credits).toBe(0); // B has no grade yet, and no earlier GPA
  });

  it("ignores another student's semester id and falls back to the signed-in student's own", async () => {
    const asked = await getStatisticsContext(B.semesterId);
    expect(asked.selected?.id).toBe(A.semesterId);
    expect(asked.courses.map((c) => c.id)).toEqual([A.courseId]);
    expect(JSON.stringify(asked)).not.toContain(B.title);
  });

  it("reads B the same way when B is signed in", async () => {
    h.current = B.studentId;
    const own = await getStatisticsContext();
    expect(own.courses.map((c) => c.id)).toEqual([B.courseId]);
    expect(JSON.stringify(own)).not.toContain(A.title);
  });
});

describe("src/features/journal/lib/actions.ts", () => {
  const entry = (note: string, courseIds: string[] = []) => ({
    note,
    tag: "Busy week",
    impact: null,
    courseIds,
    eventStart: null,
    eventEnd: null,
  });
  let bEntryId: string;
  beforeEach(() => {
    const made = addJournalEntry(h.db, B.studentId, { ...entry("B private note"), impact: null });
    if (!made.ok) throw new Error("fixture");
    bEntryId = made.id;
  });

  it("createJournalEntry writes only to the signed-in student, and can't attach B's course", async () => {
    expect(await expectNoChange(() => createJournalEntry(entry("sneaky", [B.courseId])))).toMatchObject({ ok: false });
    expect(await createJournalEntry(entry("mine", [A.courseId]))).toMatchObject({ ok: true });
    expect(listJournal(h.db, A.studentId).map((e) => e.note)).toEqual(["mine"]);
    expect(listJournal(h.db, B.studentId).map((e) => e.note)).toEqual(["B private note"]);
  });

  it("updateJournalEntry and deleteJournalEntry: B's entry is not found for A", async () => {
    expect(await expectNoChange(() => updateJournalEntry(bEntryId, entry("hacked")))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => deleteJournalEntry(bEntryId))).toMatchObject({ ok: false });
  });

  it("A can't point their own entry at B's course", async () => {
    await createJournalEntry(entry("mine"));
    const [mine] = listJournal(h.db, A.studentId);
    expect(await expectNoChange(() => updateJournalEntry(mine.id, entry("mine", [B.courseId])))).toMatchObject({
      ok: false,
    });
  });

  it("control: the owner edits and deletes their own entry", async () => {
    await createJournalEntry(entry("mine"));
    const [mine] = listJournal(h.db, A.studentId);
    expect(await updateJournalEntry(mine.id, entry("edited"))).toMatchObject({ ok: true });
    expect(listJournal(h.db, A.studentId)[0].note).toBe("edited");
    expect(await deleteJournalEntry(mine.id)).toMatchObject({ ok: true });
    expect(listJournal(h.db, A.studentId)).toEqual([]);
  });

  it("the Statistics page loads only the signed-in student's journal", async () => {
    await createJournalEntry(entry("A's own"));
    const ctx = await getStatisticsContext();
    expect(ctx.journal.map((e) => e.note)).toEqual(["A's own"]);
    expect(JSON.stringify(ctx)).not.toContain("B private note");
    h.current = B.studentId;
    expect((await getStatisticsContext()).journal.map((e) => e.note)).toEqual(["B private note"]);
  });

  it("signed out, every journal action redirects to sign-in", async () => {
    h.current = "";
    await expect(createJournalEntry(entry("x"))).rejects.toThrow("NEXT_REDIRECT");
    await expect(updateJournalEntry(bEntryId, entry("x"))).rejects.toThrow("NEXT_REDIRECT");
    await expect(deleteJournalEntry(bEntryId)).rejects.toThrow("NEXT_REDIRECT");
  });
});

describe("src/features/chat/actions.ts and the chat route", () => {
  let bChat: string;
  beforeEach(() => {
    bChat = createConversation(h.db, B.studentId, { question: "B private question" });
    addChatMessage(h.db, B.studentId, bChat, "user", "B private question");
    addChatMessage(h.db, B.studentId, bChat, "assistant", "B private answer");
  });

  it("draftAdvisorBrief: A can't draft a brief from B's chat answer", async () => {
    const answer = h.db.$client
      .prepare("select id from chat_messages where student_id = ? and role = 'assistant'")
      .get(B.studentId) as { id: string };
    const r = await expectNoChange(() => draftAdvisorBrief({ messageId: answer.id, topic: "x" }));
    expect(r).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toContain("B private");
  });
  it("A can't open, pin, rename or delete B's chat", async () => {
    expect(await expectNoChange(() => openConversation(bChat))).toBeNull();
    expect(await expectNoChange(() => setChatPinned(bChat, true))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => setChatPinned(bChat, false))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => renameChat(bChat, "hacked"))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => deleteChat(bChat))).toMatchObject({ ok: false });
    const lists = await getConversationLists();
    expect([...lists.pinned, ...lists.recent, ...lists.archived]).toEqual([]);
  });

  it("A can't ask a question in B's chat", async () => {
    saveGeminiKey(h.db, A.studentId, getSecretKey(), "AIzaSy-test-aaaaaaaaaaaaaaaaaaaaaaaa");
    const post = () =>
      postChat(
        new Request("http://app.test/api/chat", {
          method: "POST",
          headers: { origin: "http://app.test", host: "app.test", "content-type": "application/json" },
          body: JSON.stringify({ question: "sneaky", conversationId: bChat }),
        }),
      );
    const res = await expectNoChange(post);
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(404);
    expect(listChat(h.db, B.studentId, bChat).map((m) => m.content)).toHaveLength(2);
  });

  it("control: the owner opens, pins, renames and deletes their own chat", async () => {
    const mine = createConversation(h.db, A.studentId, { question: "mine" });
    addChatMessage(h.db, A.studentId, mine, "user", "mine");
    expect((await openConversation(mine))?.messages.map((m) => m.content)).toEqual(["mine"]);
    expect(await setChatPinned(mine, true)).toEqual({ ok: true });
    expect((await getConversationLists()).pinned.map((c) => c.id)).toEqual([mine]);
    expect(await renameChat(mine, "Renamed")).toEqual({ ok: true });
    expect(await deleteChat(mine)).toEqual({ ok: true });
    expect(await openConversation(mine)).toBeNull();
  });
});

describe("src/features/habits/actions.ts", () => {
  it("saveHabit writes only to the signed-in student, and only a real habit", async () => {
    expect(await saveHabit("test-yourself")).toMatchObject({ ok: true });
    expect(listSavedHabits(h.db, A.studentId).map((x) => x.habitId)).toEqual(["test-yourself"]);
    expect(listSavedHabits(h.db, B.studentId)).toEqual([]);
    expect(await expectNoChange(() => saveHabit("made-up-habit"))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => saveHabit("personal-made-up"))).toMatchObject({ ok: false });
  });

  it("removeHabit: B's habit is not found for A", async () => {
    const made = saveHabitEntry(h.db, B.studentId, { id: "phone-away", title: "Phone away", why: "Focus." });
    if (!made.ok) throw new Error("fixture");
    expect(await expectNoChange(() => removeHabit(made.id))).toMatchObject({ ok: false });
    h.current = B.studentId;
    expect(await removeHabit(made.id)).toMatchObject({ ok: true });
  });
});

describe("src/shared/semesters/actions.ts", () => {
  it("renameSemester: A can't rename B's semester", async () => {
    expect(await expectNoChange(() => renameSemester(B.semesterId, "Pwned"))).toMatchObject({ ok: false });
  });
  it("setSemesterOrder: B's semester id in A's order list is refused", async () => {
    const a2 = h.db.insert(semesters).values({ studentId: A.studentId, name: "A2", position: 1 }).returning().get();
    const r = await expectNoChange(() => setSemesterOrder([a2.id, A.semesterId, B.semesterId]));
    expect(r).toMatchObject({ ok: false });
    expect(await expectNoChange(() => setSemesterOrder([B.semesterId]))).toMatchObject({ ok: false });
  });
  it("createSemester only adds to the signed-in student", async () => {
    const before = snapshotOf(B);
    expect(await createSemester(null, fd({ name: "Spring Z" }))).toMatchObject({ ok: true });
    expect(snapshotOf(B)).toBe(before);
    expect(
      h.db
        .select()
        .from(semesters)
        .where(eq(semesters.studentId, A.studentId))
        .all()
        .map((s) => s.name),
    ).toContain("Spring Z");
  });
});

describe("src/features/courses/syllabus/actions.ts", () => {
  beforeEach(() => {
    saveGeminiKey(h.db, A.studentId, getSecretKey(), "AIzaSy-test-aaaaaaaaaaaaaaaaaaaaaaaa");
  });
  const upload = (extra: Record<string, string>) => {
    const f = fd(extra);
    f.set("file", new File([PDF], "x.pdf", { type: "application/pdf" }));
    return f;
  };

  it("uploadSyllabus: A can't attach a PDF to B's course or B's semester", async () => {
    expect(await expectNoChange(() => uploadSyllabus(null, upload({ courseId: B.courseId })))).toMatchObject({
      ok: false,
    });
    expect(await expectNoChange(() => uploadSyllabus(null, upload({ semesterId: B.semesterId })))).toMatchObject({
      ok: false,
    });
    expect(fs.existsSync(path.join(h.uploadRoot, "data", "uploads", B.studentId))).toBe(false);
  });
  it("uploadSyllabus: A at the daily limit is refused and nothing is saved", async () => {
    for (let i = 0; i < MAX_UPLOADS_PER_DAY; i++)
      h.db
        .insert(syllabusDocs)
        .values({ studentId: A.studentId, filePath: `x/${i}.pdf` })
        .run();
    expect(await expectNoChange(() => uploadSyllabus(null, upload({})))).toMatchObject({ ok: false });
    expect(fs.existsSync(path.join(h.uploadRoot, "data", "uploads", A.studentId))).toBe(false);
  });
  it("retryExtraction / discardSyllabus / confirmSyllabus: B's upload is not found", async () => {
    expect(await expectNoChange(() => retryExtraction(B.docId))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => discardSyllabus(B.docId))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => confirmSyllabus(B.docId, {}))).toMatchObject({ ok: false });
  });
  it("discardSyllabus control: the owner deletes their own row and file", async () => {
    const rel = await saveUpload(A.studentId, "doc-A", PDF);
    h.db.update(syllabusDocs).set({ filePath: rel }).where(eq(syllabusDocs.id, A.docId)).run();
    await expect(discardSyllabus(A.docId)).rejects.toThrow("NEXT_REDIRECT");
    expect(h.db.select().from(syllabusDocs).where(eq(syllabusDocs.id, A.docId)).get()).toBeUndefined();
    expect(fs.existsSync(path.join(h.uploadRoot, rel))).toBe(false);
  });
});

describe("src/features/data/transcript/actions.ts", () => {
  beforeEach(() => {
    saveGeminiKey(h.db, A.studentId, getSecretKey(), "AIzaSy-test-aaaaaaaaaaaaaaaaaaaaaaaa");
  });
  const upload = () => {
    const f = new FormData();
    f.set("file", new File([fakeTranscriptPdf() as BlobPart], "t.pdf", { type: "application/pdf" }));
    return f;
  };
  const importsOf = (who: Who) =>
    h.db.select().from(transcriptImports).where(eq(transcriptImports.studentId, who.studentId)).all();

  it("discardTranscript / applyTranscript: B's import is not found", async () => {
    expect(await expectNoChange(() => discardTranscript(B.transcriptImportId))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => applyTranscript(B.transcriptImportId, {}))).toMatchObject({ ok: false });
  });
  it("updateTranscriptCourseName: A can't rename B's past course", async () => {
    const fdata = new FormData();
    fdata.set("transcriptCourseId", B.transcriptCourseId);
    fdata.set("displayName", "Mine now");
    expect(await expectNoChange(() => updateTranscriptCourseName(null, fdata))).toMatchObject({ ok: false });
    const reset = new FormData();
    reset.set("transcriptCourseId", B.transcriptCourseId);
    reset.set("reset", "1");
    expect(await expectNoChange(() => updateTranscriptCourseName(null, reset))).toMatchObject({ ok: false });
  });
  it("updateTranscriptCourseName control: the owner sets and resets a name", async () => {
    const name = () =>
      h.db.select().from(transcriptCourses).where(eq(transcriptCourses.id, A.transcriptCourseId)).get()!.displayName;
    const set = new FormData();
    set.set("transcriptCourseId", A.transcriptCourseId);
    set.set("displayName", "  Accounting ");
    expect(await updateTranscriptCourseName(null, set)).toMatchObject({ ok: true });
    expect(name()).toBe("Accounting");
    const tooLong = new FormData();
    tooLong.set("transcriptCourseId", A.transcriptCourseId);
    tooLong.set("displayName", "x".repeat(61));
    expect(await updateTranscriptCourseName(null, tooLong)).toMatchObject({ ok: false });
    expect(name()).toBe("Accounting");
    const reset = new FormData();
    reset.set("transcriptCourseId", A.transcriptCourseId);
    reset.set("reset", "1");
    expect(await updateTranscriptCourseName(null, reset)).toMatchObject({ ok: true });
    expect(name()).toBeNull();
  });

  describe("cross-check decisions", () => {
    /** A's transcript row now matches A's course, which stands at an A (95%) with 3 credits; the transcript says B, 4 credits. */
    function lineUp() {
      h.db.update(transcriptCourses).set({ code: "CHEM 201", grade: "B", creditsAttempted: 4, creditsEarned: 4 }).run();
      h.db.update(courses).set({ term: "Fall 2023", gradedCredits: 3 }).run();
      for (const who of [A, B])
        h.db
          .insert(assignments)
          .values({
            courseId: who.courseId,
            categoryId: who.categoryId,
            title: "Final",
            pointsPossible: 100,
            score: 95,
            status: "graded",
          })
          .run();
      linkTranscriptToApp(h.db, A.studentId);
      linkTranscriptToApp(h.db, B.studentId);
    }
    const form = (id: string, field: string, choice: string) => {
      const f = new FormData();
      f.set("transcriptCourseId", id);
      f.set("field", field);
      f.set("choice", choice);
      return f;
    };
    const rowA = () =>
      h.db.select().from(transcriptCourses).where(eq(transcriptCourses.id, A.transcriptCourseId)).get()!;

    it("A can't decide about B's row, and a row with no matching course can't be decided", async () => {
      lineUp();
      expect(
        await expectNoChange(() => resolveTranscriptMismatch(null, form(B.transcriptCourseId, "grade", "app"))),
      ).toMatchObject({ ok: false });
      h.db
        .update(transcriptCourses)
        .set({ matchedCourseId: null })
        .where(eq(transcriptCourses.id, A.transcriptCourseId))
        .run();
      expect(
        await expectNoChange(() => resolveTranscriptMismatch(null, form(A.transcriptCourseId, "grade", "app"))),
      ).toMatchObject({ ok: false });
    });

    it("the owner keeps the app's value (saved with that value), keeps the transcript's, or takes it back", async () => {
      lineUp();
      expect(await resolveTranscriptMismatch(null, form(A.transcriptCourseId, "grade", "app"))).toMatchObject({
        ok: true,
      });
      expect(rowA()).toMatchObject({ gradeChoice: "app", gradeOverride: "A", grade: "B" });
      expect(await resolveTranscriptMismatch(null, form(A.transcriptCourseId, "credits", "transcript"))).toMatchObject({
        ok: true,
      });
      expect(rowA()).toMatchObject({ creditsChoice: "transcript", creditsOverride: null });
      expect((await getTranscriptHistory()).overridden).toBe(1);
      expect((await getTranscriptHistory()).openMismatches).toBe(0);
      expect(await resolveTranscriptMismatch(null, form(A.transcriptCourseId, "grade", "clear"))).toMatchObject({
        ok: true,
      });
      expect(rowA()).toMatchObject({ gradeChoice: null, gradeOverride: null });
      expect((await getTranscriptHistory()).openMismatches).toBe(1);
      // Nonsense is refused.
      expect(await resolveTranscriptMismatch(null, form(A.transcriptCourseId, "name", "app"))).toMatchObject({
        ok: false,
      });
      expect(await resolveTranscriptMismatch(null, form(A.transcriptCourseId, "grade", "both"))).toMatchObject({
        ok: false,
      });
    });

    it("refuses a decision when the transcript and the app agree", async () => {
      lineUp();
      h.db
        .update(transcriptCourses)
        .set({ grade: "A", creditsAttempted: 3, creditsEarned: 3 })
        .where(eq(transcriptCourses.id, A.transcriptCourseId))
        .run();
      expect(
        await expectNoChange(() => resolveTranscriptMismatch(null, form(A.transcriptCourseId, "grade", "app"))),
      ).toMatchObject({ ok: false });
    });
  });

  it("readers only show the signed-in student's transcript", async () => {
    expect(await getTranscriptReview(B.transcriptImportId)).toBeNull();
    const history = await getTranscriptHistory();
    expect(history.terms.map((t) => t.id)).toEqual([A.transcriptTermId]);
    expect(JSON.stringify(history)).not.toContain("Secret Transcript Course B");
    expect(JSON.stringify(history)).toContain("Secret Transcript Course A");
    expect((await getTranscriptSettings()).applied?.id).toBe(A.transcriptImportId);
  });

  it("upload, review and apply touch only A's rows, and never save the PDF", async () => {
    const before = snapshotOf(B);
    const bobsFiles = fs.existsSync(path.join(h.uploadRoot, "data", "uploads", B.studentId));
    await expect(uploadTranscript(null, upload())).rejects.toThrow("NEXT_REDIRECT /transcript/");
    const draftRow = importsOf(A).find((i) => i.status === "ready")!;
    expect(draftRow.model).toBe("test-model");
    expect(JSON.stringify(draftRow.rawExtractionJson)).not.toContain("00123456");
    expect(await getTranscriptReview(draftRow.id)).toMatchObject({ status: "ready" });

    await expect(applyTranscript(draftRow.id, extractionToDraft(fakeExtraction()))).rejects.toThrow(
      "NEXT_REDIRECT /settings/uploads?applied=1",
    );
    // The new transcript replaced A's old one; B's is untouched.
    expect(importsOf(A).filter((i) => i.status === "applied")).toHaveLength(1);
    expect(
      h.db.select().from(transcriptCourses).where(eq(transcriptCourses.studentId, A.studentId)).all(),
    ).toHaveLength(16);
    expect(snapshotOf(B)).toBe(before);
    expect(fs.existsSync(path.join(h.uploadRoot, "data", "uploads", A.studentId))).toBe(false);
    expect(fs.existsSync(path.join(h.uploadRoot, "data", "uploads", B.studentId))).toBe(bobsFiles);
  });

  it("applyTranscript refuses a draft with problems and leaves everything as it was", async () => {
    await expect(uploadTranscript(null, upload())).rejects.toThrow("NEXT_REDIRECT");
    const draftRow = importsOf(A).find((i) => i.status === "ready")!;
    const bad = extractionToDraft(fakeExtraction());
    bad.terms[0].courses[0].grade = "Z";
    expect(await expectNoChange(() => applyTranscript(draftRow.id, bad))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => applyTranscript(draftRow.id, { nonsense: true }))).toMatchObject({ ok: false });
  });

  it("uploadTranscript needs the student's own Gemini key; start-by-hand works without one", async () => {
    h.current = B.studentId; // B has no key
    expect(await expectNoChange(() => uploadTranscript(null, upload()))).toMatchObject({ ok: false });
    await expect(startManualTranscript()).rejects.toThrow("NEXT_REDIRECT /transcript/");
    expect(importsOf(B).filter((i) => i.fileName === "Entered by hand")).toHaveLength(1);
    expect(importsOf(A).filter((i) => i.fileName === "Entered by hand")).toHaveLength(0);
  });
});

describe("GET /syllabus/[id]/pdf", () => {
  const get = (id: string) => getPdf(new Request("http://x"), { params: Promise.resolve({ id }) } as never);

  it("serves the owner's PDF and 404s for anyone else", async () => {
    const rel = await saveUpload(B.studentId, "doc-B", PDF);
    h.db.update(syllabusDocs).set({ filePath: rel }).where(eq(syllabusDocs.id, B.docId)).run();

    h.current = B.studentId;
    expect((await get(B.docId)).status).toBe(200);

    h.current = A.studentId;
    expect((await get(B.docId)).status).toBe(404);
    expect((await get("../../etc/passwd")).status).toBe(404);

    h.current = ""; // signed out
    await expect(get(B.docId)).rejects.toThrow("NEXT_REDIRECT /login");
  });
  it("a doc row pointing into another student's folder can't be read", async () => {
    const rel = await saveUpload(B.studentId, "doc-B", PDF);
    h.db.update(syllabusDocs).set({ filePath: rel }).where(eq(syllabusDocs.id, A.docId)).run(); // A's row, B's file
    expect((await getPdf(new Request("http://x"), { params: Promise.resolve({ id: A.docId }) } as never)).status).toBe(
      404,
    );
  });
});

describe("uploads folder", () => {
  it("keeps each student inside their own folder", async () => {
    const root = h.uploadRoot;
    const rel = `data/uploads/${A.studentId}/x.pdf`;
    expect(resolveUpload(A.studentId, rel, root)).toContain(A.studentId);
    expect(() => resolveUpload(B.studentId, rel, root)).toThrow("Invalid upload path.");
    expect(() => resolveUpload(A.studentId, `data/uploads/${A.studentId}/../${B.studentId}/x.pdf`, root)).toThrow();
    expect(() => resolveUpload(A.studentId, "../../secret.txt", root)).toThrow();
    expect(() => resolveUpload(A.studentId, "data/app.db", root)).toThrow();
    expect(() => resolveUpload("../x", rel, root)).toThrow();
    await expect(readUpload(A.studentId, `data/uploads/${B.studentId}/doc-B.pdf`, root)).rejects.toThrow(
      "Invalid upload path.",
    );
  });
  it("account deletion can remove just one student's PDFs", async () => {
    const root = h.uploadRoot;
    await saveUpload(A.studentId, "one", PDF, root);
    await saveUpload(B.studentId, "two", PDF, root);
    await deleteStudentUploads(A.studentId, root);
    expect(fs.existsSync(path.join(root, "data/uploads", A.studentId))).toBe(false);
    expect(fs.existsSync(path.join(root, "data/uploads", B.studentId, "two.pdf"))).toBe(true);
  });
});

describe("src/features/data/canvas/actions.ts and sync", () => {
  it("resolveReview: A can't resolve B's review item", async () => {
    expect(await expectNoChange(() => resolveReview(B.reviewId, "canvas"))).toMatchObject({ ok: false });
    expect(resolveReviewItem(h.db, { studentId: A.studentId, reviewId: B.reviewId, choice: "canvas" })).toBe(false);
  });

  it("linkCanvasCourse: A can't link to B's course, or to a Canvas course only B has", async () => {
    expect(await expectNoChange(() => linkCanvasCourse("501", B.courseId))).toMatchObject({ ok: false });
    h.db
      .insert(canvasCourses)
      .values({ studentId: B.studentId, canvasCourseId: "777", name: "B only", lastSeenAt: NOW })
      .run();
    expect(await expectNoChange(() => linkCanvasCourse("777", A.courseId))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => linkCanvasCourse("777", "ignore"))).toMatchObject({ ok: false });
  });

  it("both students link the SAME Canvas course id: A's unlink/ignore/relink never touches B's", async () => {
    const before = snapshotOf(B);
    expect(await linkCanvasCourse("501", "none")).toMatchObject({ ok: true }); // A unlinks 501
    expect(h.db.select().from(courses).where(eq(courses.id, A.courseId)).get()!.canvasCourseId).toBeNull();
    expect(await linkCanvasCourse("501", "ignore")).toMatchObject({ ok: true });
    expect(snapshotOf(B)).toBe(before);
    expect(h.db.select().from(courses).where(eq(courses.id, B.courseId)).get()!.canvasCourseId).toBe("501");
    expect(h.db.select().from(canvasCourses).where(eq(canvasCourses.id, B.canvasCourseRowId)).get()!.ignored).toBe(
      false,
    );

    expect(() =>
      setCanvasLink(h.db, {
        studentId: A.studentId,
        canvasCourseId: "501",
        target: { kind: "course", courseId: B.courseId },
      }),
    ).toThrow();
    expect(snapshotOf(B)).toBe(before);
  });

  it("syncCanvas as A (same Canvas course id as B) writes only A's course", async () => {
    const before = snapshotOf(B);
    const json = (d: unknown) =>
      new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } });
    const fakeFetch = (async (url: string | URL | Request) => {
      const u = new URL(String(url));
      if (u.pathname === "/api/v1/courses")
        return json([
          {
            id: 501,
            name: "Chem",
            course_code: "CHEM 201",
            enrollments: [{ type: "student", computed_current_score: 77 }],
          },
        ]);
      if (u.pathname === "/api/v1/courses/501/assignment_groups")
        return json([
          {
            id: 1,
            name: "Brand New Group",
            position: 1,
            group_weight: 100,
            rules: {},
            assignments: [
              {
                id: 42,
                name: "Canvas HW",
                due_at: dayPlus(3).toISOString(),
                points_possible: 10,
                assignment_group_id: 1,
                published: true,
                submission: { workflow_state: "unsubmitted" },
              },
            ],
          },
        ]);
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const r = await syncCanvas(h.db, {
      studentId: A.studentId,
      timezone: "America/New_York",
      config: { baseUrl: "https://school.instructure.com", token: "tok" },
      fetch: fakeFetch,
      now: NOW,
    });
    expect(r.coursesSynced).toBe(1);
    expect(
      h.db
        .select()
        .from(assignments)
        .where(eq(assignments.courseId, A.courseId))
        .all()
        .map((a) => a.title),
    ).toContain("Canvas HW");
    expect(snapshotOf(B)).toBe(before);
    expect(h.db.select().from(courses).where(eq(courses.id, B.courseId)).get()!.canvasCurrentScore).toBeNull();
  });

  it("syncNow for a student without a connection does nothing to anyone else", async () => {
    storeCanvas(h.db, B.studentId, getSecretKey(), {
      icsUrl: "https://school.instructure.com/feeds/calendars/user_x.ics",
    });
    const before = snapshotOf(B);
    await syncNow(); // A has no connection (and isn't the setup owner)
    expect(snapshotOf(B)).toBe(before);
  });

  it("removeCanvasConnection only touches the signed-in student's secrets", async () => {
    storeCanvas(h.db, B.studentId, getSecretKey(), { baseUrl: "https://b.instructure.com", token: "btoken" });
    const row = () =>
      h.db.select().from(studentIntegrations).where(eq(studentIntegrations.studentId, B.studentId)).get();
    const before = JSON.stringify(row());

    await removeCanvasConnection("all");
    expect(JSON.stringify(row())).toBe(before);

    // And A's page data never shows B's connection.
    const view = await getCanvasSettings(A.studentId);
    expect(JSON.stringify(view)).not.toContain("b.instructure.com");
  });
});

describe("timeline", () => {
  it("the Calendar's timeline for A never mentions B", async () => {
    const text = JSON.stringify(await getTimelineView());
    expect(text).toContain("Private Assignment A");
    expect(text).not.toContain("Private Assignment B");
    expect(text).not.toContain("Secret Course B");
    expect(text).not.toContain("Exam B");
  });
});

describe("readers that take an id", () => {
  it("getCourseDetail: B's course is not found for A (and is for B)", async () => {
    expect(await getCourseDetail(B.courseId)).toBeNull();
    expect(await getCourseDetail(A.courseId)).not.toBeNull();
    h.current = B.studentId;
    expect(await getCourseDetail(B.courseId)).not.toBeNull();
    expect(await getCourseDetail(A.courseId)).toBeNull();
  });
  it("getSyllabusReview: B's upload is not found for A", async () => {
    expect(await getSyllabusReview(B.docId)).toBeNull();
    expect(await getSyllabusReview(A.docId)).not.toBeNull();
  });
  it("lists contain only the signed-in student's rows", async () => {
    const bundles = await getCourseBundles(A.studentId);
    expect(bundles.map((b) => b.id)).toEqual([A.courseId]);
    const groups = await getSemesterGroups();
    expect(JSON.stringify(groups)).not.toContain("Secret Course B");
    const form = await getUploadFormData();
    expect(JSON.stringify(form)).not.toContain(B.courseId);
    expect(JSON.stringify(form)).not.toContain(B.semesterId);
    expect(JSON.stringify(await getOpenReviews(A.studentId))).not.toContain("Review B");
  });
});

describe("src/features/data/degree/actions.ts", () => {
  const report = (who: Who) => startDegreeReport(h.db, who.studentId, `${who.title} progress.pdf`);

  it("removeDegreeReport: A can't remove B's report, and B's degree progress is unchanged", async () => {
    const theirs = report(B);
    const before = snapshotOf(B);
    expect(await expectNoChange(() => removeDegreeReport(theirs.id))).toMatchObject({ ok: false });
    expect(snapshotOf(B)).toBe(before);
  });
  it("removeDegreeReport: control, A removes their own", async () => {
    const mine = report(A);
    expect(await removeDegreeReport(mine.id)).toMatchObject({ ok: true });
    expect(listDegreeReports(h.db, A.studentId)).toHaveLength(0);
  });
  it("currentDegreeReport never returns another student's report", () => {
    const theirs = report(B);
    finishDegreeReport(h.db, B.studentId, theirs.id, { ...EMPTY_PROGRESS, program: B.title }, "test-model");
    expect(currentDegreeReport(h.db, A.studentId)).toBeNull();
    // Finishing with the wrong student leaves the row as it was.
    finishDegreeReport(h.db, A.studentId, theirs.id, { ...EMPTY_PROGRESS, program: A.title }, "test-model");
    expect(currentDegreeReport(h.db, B.studentId)?.progressJson.program).toBe(B.title);
  });
});

describe("src/features/data/degree/plan/actions.ts", () => {
  const planFor = (who: Who, courseId: string): DegreePlan => ({
    gradTerm: "Spring 2028",
    creditsPerTerm: 16,
    draftedAt: "2026-12-12T00:00:00.000Z",
    reportId: "r",
    model: "test-model",
    terms: [
      {
        term: "Fall 2027",
        courses: [
          { id: courseId, code: "FIN 3520", title: who.title, credits: 4, fills: [], why: null, addedBy: "ai" },
        ],
      },
      { term: "Spring 2028", courses: [] },
    ],
    uncovered: [],
    notes: [],
  });

  it("removePlanCourse and movePlanCourse: A can't edit B's plan", async () => {
    saveDraftedPlan(h.db, B.studentId, planFor(B, "b-course"));
    saveDraftedPlan(h.db, A.studentId, planFor(A, "a-course"));
    const before = snapshotOf(B);
    expect(await expectNoChange(() => removePlanCourse("b-course"))).toMatchObject({ ok: false });
    expect(await expectNoChange(() => movePlanCourse("b-course", "Spring 2028"))).toMatchObject({ ok: false });
    expect(snapshotOf(B)).toBe(before);
  });
  it("removePlanCourse: control, A removes from their own plan", async () => {
    saveDraftedPlan(h.db, A.studentId, planFor(A, "a-course"));
    expect(await removePlanCourse("a-course")).toMatchObject({ ok: true });
    expect(getDegreePlan(h.db, A.studentId)?.terms[0].courses).toHaveLength(0);
  });
  it("clearPlan only deletes the signed-in student's plan", async () => {
    saveDraftedPlan(h.db, B.studentId, planFor(B, "b-course"));
    const before = snapshotOf(B);
    await clearPlan();
    expect(snapshotOf(B)).toBe(before);
    expect(getDegreePlan(h.db, B.studentId)).not.toBeNull();
  });
});

describe("signed out", () => {
  it("every action redirects to sign-in instead of acting", async () => {
    h.current = "";
    const before = snapshot(h.db);
    await expect(updateAssignmentGrade({ assignmentId: A.assignmentId, score: 1, status: "graded" })).rejects.toThrow(
      "NEXT_REDIRECT /login",
    );
    await expect(renameSemester(A.semesterId, "x")).rejects.toThrow("NEXT_REDIRECT");
    await expect(discardSyllabus(A.docId)).rejects.toThrow("NEXT_REDIRECT");
    await expect(linkCanvasCourse("501", "none")).rejects.toThrow("NEXT_REDIRECT");
    await expect(resolveReview(A.reviewId, "canvas")).rejects.toThrow("NEXT_REDIRECT");
    expect(snapshot(h.db)).toBe(before);
  });
});

describe("demo visitor (signed out, holding a demo cookie)", () => {
  let demoId: string;
  beforeEach(async () => {
    const { createVisitorDemo } = await import("@/shared/data/demo-store");
    const { VISITOR_DEMO_COOKIE } = await import("@/shared/auth/constants");
    demoId = createVisitorDemo(h.db, "America/New_York");
    h.current = "";
    h.cookies = { [VISITOR_DEMO_COOKIE]: demoId };
    h.reqHeaders = {};
  });
  afterAll(() => {
    h.cookies = {};
    h.reqHeaders = {};
  });

  it("reads see only the demo student, never a real one", async () => {
    const { getCurrentStudent } = await import("@/shared/data/courses");
    const me = await getCurrentStudent();
    expect(me.id).toBe(demoId);
    expect([A.studentId, B.studentId]).not.toContain(me.id);
  });

  it("every action is sent to the demo notice and nothing changes", async () => {
    h.reqHeaders = { "next-action": "abc" }; // what a server action's request carries
    const before = snapshot(h.db);
    // Grades are sandboxed (a demo student may edit its own), but never another student's: nothing changes.
    await Promise.resolve(updateAssignmentGrade({ assignmentId: A.assignmentId, score: 1, status: "graded" })).catch(
      (e: Error) => expect(e.message).not.toContain("NEXT_REDIRECT"),
    );
    // Semesters are sandboxed too, and equally unable to reach someone else's.
    expect(await renameSemester(A.semesterId, "x")).toMatchObject({ ok: false });
    await expect(discardSyllabus(A.docId)).rejects.toThrow("NEXT_REDIRECT /demo/read-only");
    await expect(linkCanvasCourse("501", "none")).rejects.toThrow("NEXT_REDIRECT /demo/read-only");
    expect(snapshot(h.db)).toBe(before);
  });
});

describe("destructive scripts are not reachable from the web", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.ts$/.test(e.name)) files.push(p);
    }
  };
  walk(path.resolve(process.cwd(), "src"));
  const rel = (f: string) => path.relative(process.cwd(), f).split(path.sep).join("/");

  it("nothing imports the seed/reset script", () => {
    const importers = files
      .filter((f) => rel(f) !== "src/shared/db/seed.ts")
      .filter((f) =>
        /from\s+["'](@\/shared\/db\/seed|\.\/seed|(\.\.\/)+(shared\/)?db\/seed)["']/.test(fs.readFileSync(f, "utf8")),
      )
      .map(rel);
    expect(importers).toEqual([]);
  });

  it("only the seed script deletes whole student tables", () => {
    const offenders = files
      .filter((f) => rel(f) !== "src/shared/db/seed.ts")
      .filter((f) => /\.delete\(\s*(s\.)?students\s*\)\s*\.run\(\)/.test(fs.readFileSync(f, "utf8")))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});

/** All rows belonging to one student (through their courses), for "B is unchanged" checks. */
function snapshotOf(who: Who): string {
  const raw = (h.db as unknown as { $client: Database.Database }).$client;
  const rows = (sql: string) => raw.prepare(sql).all(who.studentId);
  return JSON.stringify([
    rows("select * from students where id = ?"),
    rows("select * from semesters where student_id = ?"),
    rows("select * from courses where student_id = ?"),
    rows("select * from grading_categories where course_id in (select id from courses where student_id = ?)"),
    rows("select * from grade_scale_entries where course_id in (select id from courses where student_id = ?)"),
    rows("select * from assignments where course_id in (select id from courses where student_id = ?)"),
    rows("select * from tasks where course_id in (select id from courses where student_id = ?)"),
    rows("select * from key_dates where course_id in (select id from courses where student_id = ?)"),
    rows("select * from grade_rules where course_id in (select id from courses where student_id = ?)"),
    rows("select * from syllabus_docs where student_id = ?"),
    rows("select * from review_items where student_id = ?"),
    rows("select * from journal_entries where student_id = ?"),
    rows("select * from personal_events where student_id = ?"),
    rows("select * from plan_snapshots where student_id = ?"),
    rows("select * from plan_feedback where student_id = ?"),
    rows("select * from canvas_courses where student_id = ?"),
    rows("select * from student_integrations where student_id = ?"),
    rows("select * from sync_state where student_id = ?"),
    rows("select * from transcript_imports where student_id = ?"),
    rows("select * from transcript_terms where student_id = ?"),
    rows("select * from transcript_courses where student_id = ?"),
    rows("select * from degree_reports where student_id = ?"),
    rows("select * from degree_plans where student_id = ?"),
  ]);
}

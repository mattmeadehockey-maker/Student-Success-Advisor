import { describe, expect, it, vi } from "vitest";
import { instantInTz } from "@/shared/lib/dates";
import { createCanvasClient, nextLink } from "./client";
import { fetchIcsFeed, parseIcs } from "./ics";
import {
  reconcileCourse,
  remoteFromApi,
  remoteFromIcs,
  type LocalAssignment,
  type LocalCourse,
  type RemoteAssignment,
  type RemoteCourse,
} from "./reconcile";
import { CanvasAssignmentGroupSchema, CanvasCourseSchema } from "./types";
import { CanvasError } from "@/features/data/canvas/errors";

const NY = "America/New_York";
const NOW = new Date("2026-12-02T17:00:00Z");
const BASE = "https://school.instructure.com";

function jsonResponse(data: unknown, link?: string, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...(link ? { link } : {}) },
  });
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

describe("Canvas client", () => {
  it("follows pagination and sends the token only as a header", async () => {
    const calls: { url: string; auth: string | null }[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      calls.push({ url: u, auth: new Headers(init?.headers).get("authorization") });
      if (u.includes("page=2")) return jsonResponse([{ id: 2, name: "Bio", course_code: "BIO 1" }]);
      return jsonResponse(
        [
          {
            id: 1,
            name: "Chem",
            course_code: "CHEM-201-01",
            enrollments: [{ type: "student", computed_current_score: 81.5 }],
          },
          { id: 3, access_restricted_by_date: true },
        ],
        `<${BASE}/api/v1/courses?page=2&per_page=100>; rel="next", <${BASE}/api/v1/courses?page=1>; rel="first"`,
      );
    });
    const client = createCanvasClient({ baseUrl: `${BASE}/`, token: "secret-token", fetch: fetchMock as typeof fetch });
    const courses = await client.listCourses();

    expect(courses.map((c) => c.id)).toEqual(["1", "2"]); // restricted course dropped, ids as strings
    expect(courses[0].enrollments[0].computed_current_score).toBe(81.5);
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toContain("include[]=total_scores");
    expect(calls[0].url).toContain("per_page=100");
    expect(calls.every((c) => c.auth === "Bearer secret-token")).toBe(true);
    expect(calls.every((c) => !c.url.includes("secret-token"))).toBe(true);
  });

  it("refuses pagination links to another site", async () => {
    const fetchMock = vi.fn(async () => jsonResponse([], `<https://evil.example/api/v1/courses?page=2>; rel="next"`));
    const client = createCanvasClient({ baseUrl: BASE, token: "t", fetch: fetchMock as unknown as typeof fetch });
    await expect(client.listCourses()).rejects.toThrow("another site");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps HTTP errors to messages without secrets", async () => {
    for (const [status, body, msg] of [
      [401, "", "turned down your Canvas key"],
      [403, "403 Forbidden (Rate Limit Exceeded)", "rate limit"],
      [500, "", "temporary problem"],
    ] as const) {
      const client = createCanvasClient({
        baseUrl: BASE,
        token: "secret-token",
        fetch: (async () => new Response(body, { status })) as typeof fetch,
      });
      const e = await client.listCourses().catch((x) => x);
      expect(e).toBeInstanceOf(CanvasError);
      expect(e.message).toContain(msg);
      expect(e.message).not.toContain("secret");
    }
  });

  it("requires https except for a local server", () => {
    expect(() => createCanvasClient({ baseUrl: "http://school.instructure.com", token: "t" })).toThrow("https");
    expect(() => createCanvasClient({ baseUrl: "http://127.0.0.1:4020", token: "t" })).not.toThrow();
    expect(() => createCanvasClient({ baseUrl: "not a url", token: "t" })).toThrow("valid link");
  });

  it("parses Link headers", () => {
    expect(nextLink('<https://a/x?page=3>; rel="next"')).toBe("https://a/x?page=3");
    expect(nextLink('<https://a/x?page=1>; rel="first"')).toBeNull();
    expect(nextLink(null)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Calendar feed
// ---------------------------------------------------------------------------

const ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "DTSTART:20261210T045900Z",
  "SUMMARY:Research paper [PSYC-101-01 Fall 2026]",
  "URL;VALUE=URI:https://school.instructure.com/calendar?include_contexts=course_555&month=12&year=2026#assignment_9001",
  "UID:event-assignment-9001",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;VALUE=DATE:20261203",
  "SUMMARY:Quiz 10 \\, short [PSYC-101-01 Fall 2026]",
  "URL;VALUE=URI:https://school.instructure.com/calendar?include_contexts=course_555&month=12&year=2026#a",
  " ssignment_9002",
  "UID:event-assignment-9002",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "DTSTART;TZID=America/New_York:20261211T140000",
  "SUMMARY:Review session [PSYC-101-01 Fall 2026]",
  "URL;VALUE=URI:https://school.instructure.com/calendar?include_contexts=course_555#calendar_event_77",
  "UID:event-calendar-event-77",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "SUMMARY:No date",
  "UID:event-assignment-1",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("calendar feed", () => {
  it("parses assignments, all-day dates, folded lines and events", () => {
    const events = parseIcs(ICS, NY);
    expect(events).toHaveLength(3);
    const [paper, quiz, review] = events;
    expect(paper).toMatchObject({
      kind: "assignment",
      title: "Research paper",
      contextLabel: "PSYC-101-01 Fall 2026",
      canvasCourseId: "555",
      canvasAssignmentId: "9001",
    });
    expect(paper.start).toEqual({ kind: "instant", at: new Date("2026-12-10T04:59:00Z") });
    expect(quiz).toMatchObject({
      title: "Quiz 10 , short",
      canvasAssignmentId: "9002",
      start: { kind: "date", ymd: "2026-12-03" },
    });
    expect(review).toMatchObject({ kind: "event", canvasAssignmentId: null });
    expect(review.start).toEqual({ kind: "instant", at: new Date("2026-12-11T19:00:00Z") });
  });

  it("turns one course's feed assignments into remote data", () => {
    const remote = remoteFromIcs(parseIcs(ICS, NY), "555", (ymd) => instantInTz(ymd, "23:59", NY));
    expect(remote.assignments.map((a) => [a.canvasId, a.dueAt?.toISOString()])).toEqual([
      ["9001", "2026-12-10T04:59:00.000Z"],
      ["9002", "2026-12-04T04:59:00.000Z"],
    ]);
    expect(remote.assignments[0].grade).toBeNull();
  });

  it("fetches without leaking the URL in errors", async () => {
    const secretUrl = "https://school.instructure.com/feeds/calendars/user_SECRET.ics";
    await expect(
      fetchIcsFeed(secretUrl, (async () => new Response("", { status: 404 })) as typeof fetch),
    ).rejects.toThrow(/wasn't accepted/);
    const e = await fetchIcsFeed(secretUrl, (async () => {
      throw new Error(`fetch failed ${secretUrl}`);
    }) as typeof fetch).catch((x) => x);
    expect(e.message).not.toContain("SECRET");
    expect(
      await fetchIcsFeed(secretUrl.replace("https:", "webcal:"), (async () => new Response(ICS)) as typeof fetch),
    ).toContain("VEVENT");
  });
});

// ---------------------------------------------------------------------------
// Reconciliation
// ---------------------------------------------------------------------------

const course = CanvasCourseSchema.parse({
  id: 555,
  name: "Intro Psych",
  course_code: "PSYC-101-01",
  apply_assignment_group_weights: true,
  enrollments: [{ type: "student", computed_current_score: 88.2 }],
});
const groups = [
  {
    id: 10,
    name: "Quizzes",
    position: 1,
    group_weight: 20,
    rules: { drop_lowest: 2, never_drop: [9003] },
    assignments: [
      {
        id: 9002,
        name: "Quiz 10",
        due_at: "2026-12-04T04:59:00Z",
        points_possible: 10,
        assignment_group_id: 10,
        submission: { score: null, workflow_state: "unsubmitted" },
      },
      {
        id: 9003,
        name: "Quiz 1",
        due_at: "2026-09-04T03:59:00Z",
        points_possible: 10,
        assignment_group_id: 10,
        submission: { score: 9, workflow_state: "graded", graded_at: "2026-09-06T12:00:00Z" },
      },
      {
        id: 9004,
        name: "Survey",
        due_at: null,
        points_possible: 0,
        grading_type: "not_graded",
        assignment_group_id: 10,
      },
    ],
  },
  {
    id: 11,
    name: "Exams",
    position: 0,
    group_weight: 45,
    rules: { drop_highest: 1 },
    assignments: [
      {
        id: 9010,
        name: "Midterm Exam",
        due_at: "2026-10-15T13:00:00Z",
        points_possible: 100,
        assignment_group_id: 11,
        submission: { score: 84, workflow_state: "graded", graded_at: "2026-10-20T12:00:00Z" },
      },
      {
        id: 9011,
        name: "Make-up",
        due_at: null,
        points_possible: 50,
        assignment_group_id: 11,
        submission: { excused: true, workflow_state: "graded" },
      },
    ],
  },
].map((g) => CanvasAssignmentGroupSchema.parse(g));
const apiRemote = () => remoteFromApi({ course, groups });

function localAssignment(p: Partial<LocalAssignment> & { id: string; title: string }): LocalAssignment {
  return {
    categoryId: null,
    dueAt: null,
    pointsPossible: 100,
    score: null,
    status: "upcoming",
    neverDrop: false,
    canvasAssignmentId: null,
    canvasSnapshot: null,
    ...p,
  };
}

describe("remoteFromApi", () => {
  it("normalizes submissions, skips ungraded items and reads weights and rules", () => {
    const r = apiRemote();
    expect(r.currentScore).toBe(88.2);
    expect(r.skipped).toBe(1);
    expect(r.groups!.map((g) => [g.name, g.weight, g.dropLowest, g.dropHighest])).toEqual([
      ["Quizzes", 20, 2, 0],
      ["Exams", 45, 0, 1],
    ]);
    const byId = new Map(r.assignments.map((a) => [a.canvasId, a]));
    expect(byId.get("9002")!.grade).toEqual({ score: null, status: "upcoming", gradedAt: null });
    expect(byId.get("9003")!.grade).toMatchObject({ score: 9, status: "graded" });
    expect(byId.get("9003")!.neverDrop).toBe(true);
    expect(byId.get("9011")!.grade!.status).toBe("excused");
  });
});

describe("reconcileCourse", () => {
  const opts = { timezone: NY, now: NOW };

  it("creates categories and assignments for a course made from Canvas", () => {
    const local: LocalCourse = {
      id: "c1",
      gradingMode: "points",
      categories: [],
      assignments: [],
      ruleDescriptions: [],
    };
    const plan = reconcileCourse(local, apiRemote(), opts);
    expect(plan.course).toEqual({ canvasCurrentScore: 88.2, gradingMode: "weighted" });
    expect(plan.categoryInserts.map((c) => [c.name, c.weight, c.position])).toEqual([
      ["Exams", 45, 0],
      ["Quizzes", 20, 1],
    ]);
    expect(plan.assignmentInserts).toHaveLength(4);
    const mid = plan.assignmentInserts.find((a) => a.title === "Midterm Exam")!;
    expect(mid).toMatchObject({
      categoryCanvasGroupId: "11",
      score: 84,
      status: "graded",
      source: "canvas",
      pointsPossible: 100,
    });
    expect(mid.gradedAt?.toISOString()).toBe("2026-10-20T12:00:00.000Z");
    expect(plan.rulesToAdd).toEqual(["Canvas drops the highest score in “Exams”. The grades here don't."]);
    expect(plan.reviews).toEqual([]);
    expect(plan.stats).toMatchObject({ added: 6, conflicts: 0, skipped: 1 });
  });

  it("links syllabus items by title, fills blanks and flags real disagreements on first sync", () => {
    const local: LocalCourse = {
      id: "c1",
      gradingMode: "weighted",
      categories: [
        { id: "cat-ex", name: "exams", weight: 45, dropLowest: 0, canvasGroupId: null, canvasSnapshot: null },
        { id: "cat-q", name: "Quizzes", weight: 25, dropLowest: 2, canvasGroupId: null, canvasSnapshot: null },
      ],
      assignments: [
        // Same day, different time: take Canvas's time.
        localAssignment({
          id: "a-q10",
          title: "Quiz 10",
          categoryId: "cat-q",
          dueAt: new Date("2026-12-04T03:00:00Z"),
        }),
        // Different day: review.
        localAssignment({
          id: "a-mid",
          title: "Midterm exam!",
          categoryId: "cat-ex",
          dueAt: new Date("2026-10-14T13:00:00Z"),
        }),
        // Local score differs from Canvas: review.
        localAssignment({
          id: "a-q1",
          title: "Quiz 1",
          categoryId: "cat-q",
          pointsPossible: 10,
          score: 10,
          status: "graded",
        }),
        // Not on Canvas at all: left alone.
        localAssignment({ id: "a-part", title: "Participation" }),
      ],
      ruleDescriptions: ["Canvas drops the highest score in “Exams”. The grades here don't."],
    };
    const plan = reconcileCourse(local, apiRemote(), opts);

    expect(plan.categoryInserts).toEqual([]);
    expect(plan.rulesToAdd).toEqual([]);
    expect(plan.categoryUpdates.find((u) => u.id === "cat-ex")!.set).toMatchObject({
      canvasGroupId: "11",
      canvasSnapshot: { weight: 45, dropLowest: 0 },
    });
    const reviewKinds = plan.reviews.map((r) => r.targetKey).sort();
    expect(reviewKinds).toEqual(["assignment:a-mid:due", "assignment:a-q1:score", "category:cat-q"]);
    expect(plan.reviews.find((r) => r.kind === "due")!.message).toBe(
      "“Midterm exam!”: Canvas says due Thu, Oct 15, you have Wed, Oct 14.",
    );
    expect(plan.reviews.find((r) => r.kind === "category")!.message).toContain("weight 20% on Canvas, 25% here");

    const q10 = plan.assignmentUpdates.find((u) => u.id === "a-q10")!.set;
    expect(q10).toMatchObject({
      canvasAssignmentId: "9002",
      dueAt: new Date("2026-12-04T04:59:00Z"),
      pointsPossible: 10,
    });
    const mid = plan.assignmentUpdates.find((u) => u.id === "a-mid")!.set;
    expect(mid).toMatchObject({ canvasAssignmentId: "9010", score: 84, status: "graded" });
    expect(mid.dueAt).toBeUndefined();
    expect(mid.canvasSnapshot!.dueAt).toBeNull(); // unresolved conflict keeps no base
    expect(plan.assignmentInserts.map((a) => a.title)).toEqual(["Make-up"]);
    expect(plan.assignmentUpdates.find((u) => u.id === "a-part")).toBeUndefined();
  });

  it("merges later syncs three ways against the snapshot", () => {
    const snap = {
      dueAt: Date.parse("2026-12-04T04:59:00Z"),
      pointsPossible: 10,
      score: null,
      status: "upcoming" as const,
    };
    const base = localAssignment({
      id: "a",
      title: "Quiz 10",
      canvasAssignmentId: "9002",
      pointsPossible: 10,
      dueAt: new Date(snap.dueAt),
      canvasSnapshot: snap,
    });
    const remote = (p: Partial<RemoteAssignment>): RemoteCourse => ({
      source: "api",
      weighted: null,
      groups: [],
      currentScore: null,
      skipped: 0,
      assignments: [
        {
          canvasId: "9002",
          title: "Quiz 10",
          groupCanvasId: null,
          dueAt: new Date(snap.dueAt),
          pointsPossible: 10,
          grade: { score: null, status: "upcoming", gradedAt: null },
          neverDrop: false,
          ...p,
        },
      ],
    });
    const run = (a: LocalAssignment, r: RemoteCourse) =>
      reconcileCourse(
        { id: "c", gradingMode: "weighted", categories: [], assignments: [a], ruleDescriptions: [] },
        r,
        opts,
      );

    // Canvas moved the date; local untouched → take it.
    const moved = new Date("2026-12-05T04:59:00Z");
    expect(run(base, remote({ dueAt: moved })).assignmentUpdates[0].set).toMatchObject({
      dueAt: moved,
      canvasSnapshot: { dueAt: moved.getTime() },
    });
    // Student moved it; Canvas unchanged → keep, no review.
    const mine = run({ ...base, dueAt: new Date("2026-12-03T15:00:00Z") }, remote({}));
    expect(mine.reviews).toEqual([]);
    expect(mine.assignmentUpdates).toEqual([]);
    // Both moved → review.
    expect(run({ ...base, dueAt: new Date("2026-12-03T15:00:00Z") }, remote({ dueAt: moved })).reviews[0].kind).toBe(
      "due",
    );
    // Canvas posts a grade → take it, with gradedAt.
    const graded = run(base, remote({ grade: { score: 8, status: "graded", gradedAt: null } })).assignmentUpdates[0]
      .set;
    expect(graded).toMatchObject({ score: 8, status: "graded", gradedAt: NOW });
    expect(run(base, remote({})).clearedTargets).toContain("assignment:a:due");
  });

  it("flags linked assignments Canvas no longer lists", () => {
    const a = localAssignment({ id: "gone", title: "Old quiz", canvasAssignmentId: "1234" });
    const plan = reconcileCourse(
      { id: "c", gradingMode: "weighted", categories: [], assignments: [a], ruleDescriptions: [] },
      apiRemote(),
      opts,
    );
    expect(plan.reviews.find((r) => r.kind === "removed")!.message).toContain("no longer on Canvas");
  });

  it("from the calendar feed, only adds deadlines and dates", () => {
    const ics = remoteFromIcs(parseIcs(ICS, NY), "555", (ymd) => instantInTz(ymd, "23:59", NY));
    const local: LocalCourse = {
      id: "c",
      gradingMode: "weighted",
      categories: [],
      assignments: [
        localAssignment({ id: "p", title: "Research Paper", dueAt: new Date("2026-12-10T04:59:00Z"), score: null }),
      ],
      ruleDescriptions: [],
    };
    const plan = reconcileCourse(local, ics, opts);
    expect(plan.course).toEqual({});
    expect(plan.assignmentUpdates[0].set).toMatchObject({ canvasAssignmentId: "9001" });
    expect(plan.assignmentUpdates[0].set.pointsPossible).toBeUndefined();
    expect(plan.assignmentInserts).toEqual([
      expect.objectContaining({
        title: "Quiz 10 , short",
        source: "ics",
        pointsPossible: 0,
        categoryId: null,
        status: "upcoming",
      }),
    ]);
  });
});

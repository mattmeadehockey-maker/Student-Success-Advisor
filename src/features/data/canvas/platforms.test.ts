import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { assignments, canvasCourses, courses, students } from "@/shared/db/schema";
import { readCanvasConnection, saveCanvasConnection } from "@/shared/integrations/canvas-store";
import { fetchIcsFeed, feedCourseKey, parseIcs } from "./ics";
import { setCanvasLink } from "./links";
import { checkFeedPaste, parseFeedLink } from "./paste";
import { PLATFORMS, platformName, platformOf } from "./platforms";
import { syncCanvas } from "./sync";

const NY = "America/New_York";

// Shapes follow each product's documented calendar export. Real feeds should be added here when available.
const MOODLE = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "UID:1181@moodle.school.edu",
  "SUMMARY:Essay 2 is due",
  "DESCRIPTION:Write about cells.",
  "CATEGORIES:BIO-101",
  "DTSTART:20261210T045900Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:1182@moodle.school.edu",
  "SUMMARY:Quiz 4 opens",
  "CATEGORIES:BIO-101",
  "DTSTART:20261205T150000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:1183@moodle.school.edu",
  "SUMMARY:Quiz 4 closes",
  "CATEGORIES:BIO-101",
  "DTSTART:20261207T150000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:2001@moodle.school.edu",
  "SUMMARY:Lab report 1 is due",
  "CATEGORIES:CHEM-201",
  "DTSTART:20261211T045900Z",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

const BRACKETED = [
  "BEGIN:VCALENDAR",
  "BEGIN:VEVENT",
  "UID:bb-1",
  "SUMMARY:Homework 3 [PSYC-101-01]",
  "DTSTART;VALUE=DATE:20261203",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:bb-2",
  "SUMMARY:Final exam (PSYC 101)",
  "DTSTART;VALUE=DATE:20261215",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:bb-3",
  "SUMMARY:Winter break",
  "DTSTART;VALUE=DATE:20261224",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:bb-4",
  "SUMMARY:Reading response",
  "DESCRIPTION:Course: Intro to Psychology\\nIs due Friday",
  "DTSTART;VALUE=DATE:20261204",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("parseFeedLink", () => {
  it("accepts the feed links of each supported site", () => {
    for (const link of [
      "https://school.instructure.com/feeds/calendars/user_Ab12.ics",
      "https://moodle.school.edu/calendar/export_execute.php?userid=7&authtoken=abc&preset_what=all&preset_time=custom",
      "https://learn.school.edu/webapps/calendar/calendarFeed/abc123/learn.ics",
      "https://school.brightspace.com/d2l/le/calendar/feed/user/feed.ics?token=xyz",
      "https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc/basic.ics",
      "webcal://school.example.edu/cal/me.ics",
    ]) {
      expect(parseFeedLink(link), link).toMatchObject({ ok: true });
    }
    expect(parseFeedLink("webcal://school.example.edu/cal/me.ics")).toEqual({
      ok: true,
      url: "https://school.example.edu/cal/me.ics",
    });
  });

  it("refuses ordinary web pages, internal hosts and odd links", () => {
    for (const bad of [
      "",
      "not a link",
      "https://school.example.edu/courses",
      "http://school.example.edu/cal.ics",
      "https://user:pw@school.example.edu/cal.ics",
      "https://school.example.edu:8443/cal.ics",
      "https://localhost/cal.ics",
      "https://127.0.0.1/cal.ics",
      "https://169.254.169.254/latest/meta-data.ics",
      "https://printer.local/cal.ics",
    ]) {
      expect(parseFeedLink(bad), bad).toMatchObject({ ok: false });
    }
  });

  it("explains a normal page in plain words", () => {
    const r = checkFeedPaste("https://school.example.edu/courses");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("normal web page");
  });
});

describe("generic feeds (non-Canvas)", () => {
  it("groups a Moodle feed by course, cleans titles and ignores 'opens' items", () => {
    const events = parseIcs(MOODLE, NY, { generic: true });
    const essay = events.find((e) => e.uid === "1181@moodle.school.edu")!;
    expect(essay).toMatchObject({
      kind: "assignment",
      title: "Essay 2",
      contextLabel: "BIO-101",
      canvasCourseId: "feed:bio-101",
      canvasAssignmentId: "uid:1181@moodle.school.edu",
    });
    expect(events.find((e) => e.uid === "1182@moodle.school.edu")).toMatchObject({ kind: "event" });
    expect(events.find((e) => e.uid === "1183@moodle.school.edu")).toMatchObject({
      kind: "assignment",
      title: "Quiz 4",
    });
    expect(events.find((e) => e.uid === "2001@moodle.school.edu")).toMatchObject({ canvasCourseId: "feed:chem-201" });
  });

  it("finds the course in a bracket, a trailing parenthesis or a Course: line, and keeps breaks as events", () => {
    const events = parseIcs(BRACKETED, NY, { generic: true });
    expect(events[0]).toMatchObject({ title: "Homework 3", canvasCourseId: "feed:psyc-101-01", kind: "assignment" });
    expect(events[1]).toMatchObject({ title: "Final exam", canvasCourseId: "feed:psyc-101", kind: "assignment" });
    expect(events[2]).toMatchObject({ title: "Winter break", kind: "event", canvasCourseId: "feed:calendar" });
    expect(events[3]).toMatchObject({ canvasCourseId: "feed:intro-to-psychology", kind: "assignment" });
  });

  it("does not change how a Canvas feed is read", () => {
    const canvas = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:event-assignment-9001",
      "SUMMARY:Paper [PSYC-101-01]",
      "URL:https://school.instructure.com/calendar?include_contexts=course_555#assignment_9001",
      "DTSTART:20261210T045900Z",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    expect(parseIcs(canvas, NY)[0]).toMatchObject({ canvasCourseId: "555", canvasAssignmentId: "9001" });
    expect(parseIcs(canvas, NY, { generic: true })[0].canvasCourseId).toBe("feed:psyc-101-01");
  });

  it("makes stable, bounded course keys", () => {
    expect(feedCourseKey("Intro to Bio (BIO 101)")).toBe("feed:intro-to-bio-bio-101");
    expect(feedCourseKey("***")).toBe("feed:calendar");
    expect(feedCourseKey("x".repeat(200)).length).toBeLessThanOrEqual(65);
  });

  it("names the site in feed errors without leaking the link", async () => {
    const url = "https://moodle.school.edu/calendar/export_execute.php?authtoken=SECRET";
    const e = await fetchIcsFeed(url, (async () => new Response("", { status: 404 })) as typeof fetch, "Moodle").catch(
      (x) => x,
    );
    expect(e.message).toContain("Moodle");
    expect(e.message).not.toContain("SECRET");
    const notCal = await fetchIcsFeed(url, (async () => new Response("<html>")) as typeof fetch, "Moodle").catch(
      (x) => x,
    );
    expect(notCal.message).toContain("didn't return a calendar feed");
  });
});

describe("syncing a non-Canvas feed end to end", () => {
  it("records courses, lets one be linked, and files due dates as assignments", async () => {
    const db = openDb(":memory:");
    const studentId = db.insert(students).values({ name: "T", timezone: NY }).returning({ id: students.id }).get().id;
    const fetchImpl = (async () => new Response(MOODLE)) as typeof fetch;
    const config = {
      icsUrl: "https://moodle.school.edu/calendar/export_execute.php?authtoken=x",
      platform: "moodle" as const,
    };
    const now = new Date("2026-12-02T17:00:00Z");

    const first = await syncCanvas(db, { studentId, timezone: NY, config, fetch: fetchImpl, now });
    expect(first.ok).toBe(true);
    const seen = db.select().from(canvasCourses).where(eq(canvasCourses.studentId, studentId)).all();
    expect(seen.map((c) => c.canvasCourseId).sort()).toEqual(["feed:bio-101", "feed:chem-201"]);
    expect(first.unlinked).toBe(2);

    setCanvasLink(db, { studentId, canvasCourseId: "feed:bio-101", target: { kind: "new" }, now });
    const again = await syncCanvas(db, { studentId, timezone: NY, config, fetch: fetchImpl, now });
    expect(again.coursesSynced).toBe(1);
    const course = db.select().from(courses).where(eq(courses.studentId, studentId)).get()!;
    const rows = db.select().from(assignments).where(eq(assignments.courseId, course.id)).all();
    expect(rows.map((r) => r.title).sort()).toEqual(["Essay 2", "Quiz 4"]);
    expect(rows.every((r) => r.canvasAssignmentId?.startsWith("uid:"))).toBe(true);

    // The same feed again changes nothing.
    const third = await syncCanvas(db, { studentId, timezone: NY, config, fetch: fetchImpl, now });
    expect(third.added).toBe(0);
    expect(
      db
        .select()
        .from(assignments)
        .where(and(eq(assignments.courseId, course.id)))
        .all(),
    ).toHaveLength(2);
  });
});

describe("platform choice", () => {
  it("treats anything missing or unknown as Canvas and names each site", () => {
    expect(platformOf(null)).toBe("canvas");
    expect(platformOf("nonsense")).toBe("canvas");
    expect(platformOf("moodle")).toBe("moodle");
    expect(platformName("moodle")).toBe("Moodle");
    expect(platformName("google")).toBe("your calendar");
    expect(PLATFORMS.every((p) => p.steps.length >= 3 && p.example && p.label)).toBe(true);
  });

  it("is saved with the connection and left alone when not given", () => {
    const db = openDb(":memory:");
    const a = db.insert(students).values({ name: "A" }).returning({ id: students.id }).get().id;
    const key = randomBytes(32);
    saveCanvasConnection(db, a, key, { icsUrl: "https://x.example.edu/a.ics", platform: "moodle" });
    expect(readCanvasConnection(db, a, key)).toMatchObject({ platform: "moodle" });
    saveCanvasConnection(db, a, key, { icsUrl: "https://x.example.edu/b.ics" });
    expect(readCanvasConnection(db, a, key)).toMatchObject({ platform: "moodle" });
    saveCanvasConnection(db, a, key, { platform: "canvas" });
    expect(readCanvasConnection(db, a, key)).toMatchObject({ platform: "canvas" });
  });
});

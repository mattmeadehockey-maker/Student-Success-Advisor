import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import * as s from "@/shared/db/schema";
import { addSemester, semesterLabel } from "@/shared/semesters/semesters";
import { applySyllabusDraft, loadExistingCourse, nextCourseColor } from "./apply";
import { buildDraft, checkDraft, dateNote, normalizeTitle, withTermStart, type SyllabusDraft } from "./draft";
import { SyllabusDraftSchema } from "./draft-schema";
import { GeminiApiError, type GeminiClient } from "@/shared/gemini/client";
import { extractSyllabus, SyllabusExtractionError } from "./extract";
import type { SyllabusExtraction } from "./extraction-schema";

const NY = "America/New_York";
const PDF = new TextEncoder().encode("%PDF-1.4\n% test\n");

const date = (d: string | null, extra: Partial<SyllabusExtraction["assignments"][number]["due"]> = {}) => ({
  date: d,
  time: null,
  week: null,
  weekday: null,
  text: d,
  ...extra,
});

const EXTRACTION: SyllabusExtraction = {
  course: {
    code: "BIO 150",
    name: "Cell Biology",
    instructor: "Dr. Kim",
    term: "Spring 2027",
    termStartDate: "2027-01-20",
  },
  gradingMode: "weighted",
  categories: [
    {
      name: "Exams",
      weightPercent: 50,
      dropLowest: 0,
      sourceQuote: "Exams 50%",
    },
    {
      name: "Quizzes",
      weightPercent: 20,
      dropLowest: 1,
      sourceQuote: "lowest quiz dropped",
    },
    { name: "Labs", weightPercent: 30, dropLowest: 0, sourceQuote: null },
  ],
  gradeScale: [
    { letter: "B", minPercent: 80 },
    { letter: "A", minPercent: 90 },
    { letter: "C", minPercent: 70 },
    { letter: "F", minPercent: 0 },
  ],
  assignments: [
    {
      title: "Midterm",
      category: "exams",
      due: date("2027-03-04", { time: "10:00" }),
      pointsPossible: 100,
      isExtraCredit: false,
      sourceQuote: null,
    },
    {
      title: "Quiz 1",
      category: "Quizzes",
      due: date(null, { week: 2, weekday: "thu", text: "Week 2 Thu" }),
      pointsPossible: 10,
      isExtraCredit: false,
      sourceQuote: null,
    },
    {
      title: "Lab 1",
      category: "Labs",
      due: date(null, { week: 3, text: "Week 3" }),
      pointsPossible: null,
      isExtraCredit: false,
      sourceQuote: null,
    },
    {
      title: "Bonus essay",
      category: null,
      due: date(null),
      pointsPossible: 5,
      isExtraCredit: true,
      sourceQuote: null,
    },
  ],
  keyDates: [
    {
      title: "Spring break (Mar 15–19)",
      type: "no-class",
      date: date("2027-03-15"),
      sourceQuote: null,
    },
    {
      title: "Last day to drop",
      type: "other",
      date: date("2027-02-30"),
      sourceQuote: null,
    }, // invalid date
  ],
  rules: [
    {
      description: "The final exam score replaces the lowest midterm if higher.",
      sourceQuote: "final replaces",
    },
  ],
  warnings: ["Lab weights are listed twice."],
};

// ---------------------------------------------------------------------------

describe("extractSyllabus", () => {
  const ctx = { today: "2027-01-10", timezone: NY, fileName: "bio.pdf" };

  function stubClient(result: unknown): {
    client: GeminiClient;
    generateJson: ReturnType<typeof vi.fn>;
  } {
    const generateJson = vi
      .fn()
      .mockImplementation(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
    return { client: { generateJson }, generateJson };
  }

  const ok = (value: unknown) => ({ text: JSON.stringify(value), finishReason: "STOP", blocked: false });

  it("sends the PDF with the configured model and returns the parsed output", async () => {
    const { client, generateJson } = stubClient(ok(EXTRACTION));
    const out = await extractSyllabus(
      PDF,
      {
        ...ctx,
        course: {
          code: "BIO 150",
          name: "Cell Biology",
          term: "Spring 2027",
          termStartDate: "2027-01-20",
        },
      },
      { client, model: "test-model" },
    );
    expect(out).toEqual(EXTRACTION);

    const [req] = generateJson.mock.calls[0];
    expect(req.model).toBe("test-model");
    expect(req.schema).toMatchObject({ type: "object" });
    expect(req.schema).not.toHaveProperty("$schema");
    expect(Buffer.from(req.pdf).toString()).toContain("%PDF-1.4");
    expect(req.userText).toContain("Today is 2027-01-10");
    expect(req.userText).toContain("BIO 150");
  });

  it("rejects non-PDF bytes before calling the API", async () => {
    const { client, generateJson } = stubClient({});
    await expect(
      extractSyllabus(new TextEncoder().encode("hello"), ctx, {
        client,
        model: "m",
      }),
    ).rejects.toThrow("isn't a PDF");
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("maps truncated, refused and unparsed responses to readable errors", async () => {
    for (const [result, msg] of [
      [{ text: "{}", finishReason: "MAX_TOKENS", blocked: false }, "too long"],
      [{ text: null, finishReason: "SAFETY", blocked: false }, "declined"],
      [{ text: null, finishReason: null, blocked: true }, "declined"],
      [{ text: null, finishReason: "STOP", blocked: false }, "couldn't be read"],
      [{ text: "not json", finishReason: "STOP", blocked: false }, "couldn't be read"],
      [ok({ nope: true }), "expected shape"],
    ] as const) {
      const { client } = stubClient(result);
      await expect(extractSyllabus(PDF, ctx, { client, model: "m" })).rejects.toThrow(msg);
    }
  });

  it("maps API errors without echoing their details", async () => {
    for (const [status, msg] of [
      [403, "turned down your AI key"],
      [429, "free-tier limit"],
      [503, "Google is busy"],
      [-1, "timed out"],
    ] as const) {
      const { client } = stubClient(new GeminiApiError("secret AIzaSyDetails", status));
      const e = await extractSyllabus(PDF, ctx, { client, model: "m" }).catch((x) => x);
      expect(e).toBeInstanceOf(SyllabusExtractionError);
      expect(e.message).toContain(msg);
      expect(e.message).not.toContain("AIza");
    }
  });
});

// ---------------------------------------------------------------------------

describe("buildDraft", () => {
  it("resolves categories, dates and the grade scale for a new course", () => {
    const d = buildDraft(EXTRACTION, null);
    expect(d.courseId).toBeNull();
    expect(d.course).toMatchObject({
      code: "BIO 150",
      termStartDate: "2027-01-20",
      // The student chooses a goal; nothing is assumed for a new course.
      targetGrade: "",
    });
    expect(d.gradeScale.map((x) => x.letter)).toEqual(["A", "B", "C", "F"]);
    expect(d.useScale).toBe(true);

    const [mid, quiz, lab, bonus] = d.assignments;
    expect(mid.categoryKey).toBe(d.categories[0].key); // case-insensitive match
    expect(mid.due).toMatchObject({
      date: "2027-03-04",
      time: "10:00",
      relative: null,
    });
    // Term starts Wed Jan 20 2027 → week 1 is Jan 18–24.
    expect(quiz.due.date).toBe("2027-01-28");
    expect(lab.due.date).toBe("2027-02-05"); // assumed Friday
    expect(dateNote(lab.due)).toContain("assumed Friday");
    expect(dateNote(quiz.due)).toBe("From “Week 2 Thu”");
    expect(bonus).toMatchObject({
      categoryKey: null,
      isExtraCredit: true,
      include: true,
    });

    expect(d.keyDates[1].date.date).toBeNull(); // Feb 30 dropped
    expect(d.rules[0].include).toBe(true);
  });

  it("follows a new semester start only for dates that weren't hand-edited", () => {
    const d = buildDraft(EXTRACTION, null);
    d.assignments[2] = {
      ...d.assignments[2],
      due: { ...d.assignments[2].due, date: "2027-02-10", edited: true },
    };
    const moved = withTermStart(d, "2027-01-27");
    expect(moved.assignments[1].due.date).toBe("2027-02-04");
    expect(moved.assignments[2].due.date).toBe("2027-02-10");
    expect(moved.assignments[0].due.date).toBe("2027-03-04");
  });

  it("matches what an existing course already has", () => {
    const d = buildDraft(EXTRACTION, {
      id: "c1",
      code: "BIO 150",
      name: "Cell Bio",
      instructor: null,
      term: "Spring 2027",
      termStartDate: "2027-01-18",
      targetGrade: "B",
      passingPercent: null,
      gradingMode: "weighted",
      categories: [{ id: "cat-exams", name: "EXAMS" }],
      assignments: [
        {
          id: "a-mid",
          title: "midterm!",
          categoryId: null,
          pointsPossible: 100,
          score: null,
          fromCanvas: false,
        },
      ],
      keyDates: [{ title: "Spring break (Mar 15-19)", date: "2027-03-15" }],
      rules: [],
    });
    expect(d.courseId).toBe("c1");
    expect(d.course).toMatchObject({
      name: "Cell Bio",
      instructor: "Dr. Kim",
      termStartDate: "2027-01-18",
      targetGrade: "B",
    });
    expect(d.categories[0].existingId).toBe("cat-exams");
    expect(d.assignments[0]).toMatchObject({
      existingId: "a-mid",
      include: false,
    });
    expect(d.keyDates[0]).toMatchObject({ existing: true, include: false });
    // Week dates resolve from the course's own term start.
    expect(d.assignments[1].due.date).toBe("2027-01-28");
  });

  it("normalizes titles for matching", () => {
    expect(normalizeTitle("  Quiz #3 — Cells ")).toBe("quiz 3 cells");
  });
});

describe("checkDraft", () => {
  it("passes a complete draft with warnings for gaps", () => {
    const d = buildDraft(EXTRACTION, null);
    d.keyDates[1].include = false;
    d.course.targetGrade = "A";
    const { errors, warnings } = checkDraft(d);
    expect(errors).toEqual([]);
    expect(warnings.join(" ")).toContain("1 assignment has no due date");
    expect(warnings.join(" ")).toContain("1 assignment has no category");
    expect(warnings.join(" ")).toContain("Friday was assumed");
  });

  it("blocks missing basics, bad dates and points-mode items without points", () => {
    const d = buildDraft(EXTRACTION, null);
    const bad: SyllabusDraft = {
      ...d,
      gradingMode: "points",
      course: { ...d.course, code: "", termStartDate: "", targetGrade: "A+" },
    };
    bad.assignments[0] = {
      ...bad.assignments[0],
      due: { ...bad.assignments[0].due, time: "25:00" },
    };
    const { errors } = checkDraft(bad);
    expect(errors).toContain("Enter a course code.");
    expect(errors).toContain("Enter the semester start date.");
    expect(errors).toContain("Choose a goal grade for this course (a letter from the scale, or Pass / Fail).");
    expect(errors).toContain("Some due times aren't valid (use HH:MM).");
    expect(errors.join(" ")).toContain("Enter points for 1 assignment");
    expect(errors).toContain("Every included key date needs a date.");
  });

  it("accepts a Pass / Fail target and checks the passing line", () => {
    const d = buildDraft(EXTRACTION, null);
    d.course.code = "BIO 150";
    d.course.name = "Cell Bio";
    const pass: SyllabusDraft = {
      ...d,
      course: { ...d.course, targetGrade: "Pass", passingPercent: 70 },
    };
    expect(checkDraft(pass).errors).not.toContain("Pick a goal grade from the scale, or Pass / Fail.");
    expect(checkDraft(pass).errors.join(" ")).not.toContain("Passing grade");
    const bad: SyllabusDraft = {
      ...pass,
      course: { ...pass.course, passingPercent: 140 },
    };
    expect(checkDraft(bad).errors).toContain("Passing grade must be a percent from 0 to 100.");
  });

  it("flags weights that don't add to 100", () => {
    const d = buildDraft(EXTRACTION, null);
    d.categories[2].include = false;
    expect(checkDraft(d).warnings.join(" ")).toContain("add up to 70%");
  });

  it("round-trips through the confirm schema", () => {
    const d = buildDraft(EXTRACTION, null);
    expect(SyllabusDraftSchema.parse(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
});

// ---------------------------------------------------------------------------

describe("applySyllabusDraft", () => {
  let db: Db;
  let studentId: string;
  const NOW = new Date("2027-01-10T15:00:00Z");

  function addDoc(courseId: string | null) {
    return db
      .insert(s.syllabusDocs)
      .values({
        studentId,
        courseId,
        filePath: "data/uploads/x.pdf",
        status: "ready",
      })
      .returning()
      .get().id;
  }

  beforeEach(() => {
    db = openDb(":memory:");
    studentId = db.insert(s.students).values({ name: "Test", timezone: NY }).returning().get().id;
    db.insert(s.courses)
      .values({
        studentId,
        name: "Other",
        code: "OTH 1",
        term: "Spring 2027",
        termStartDate: "2027-01-18",
        color: "#a7463c",
      })
      .run();
  });

  it("files a new course under the semester it was uploaded in, else under its term", () => {
    const chosen = addSemester(db, studentId, "Fall 2027");
    const draft = buildDraft(EXTRACTION, null);
    const inChosen = applySyllabusDraft(db, {
      studentId,
      docId: addDoc(null),
      draft,
      timezone: NY,
      now: NOW,
      semesterId: chosen,
    });
    expect(db.select().from(s.courses).where(eq(s.courses.id, inChosen.courseId)).get()?.semesterId).toBe(chosen);

    // No semester given: filed by the term the syllabus names (made if needed).
    const byTerm = applySyllabusDraft(db, { studentId, docId: addDoc(null), draft, timezone: NY, now: NOW });
    const row = db.select().from(s.courses).where(eq(s.courses.id, byTerm.courseId)).get()!;
    const sem = db.select().from(s.semesters).where(eq(s.semesters.id, row.semesterId!)).get();
    expect(sem?.name).toBe(semesterLabel(row.term, row.termStartDate));

    // Someone else's semester id is ignored.
    const otherStudent = db.insert(s.students).values({ name: "Other" }).returning().get().id;
    const foreign = addSemester(db, otherStudent, "Theirs");
    const r = applySyllabusDraft(db, {
      studentId,
      docId: addDoc(null),
      draft,
      timezone: NY,
      now: NOW,
      semesterId: foreign,
    });
    expect(db.select().from(s.courses).where(eq(s.courses.id, r.courseId)).get()?.semesterId).not.toBe(foreign);
  });

  it("creates a course with everything the student kept", () => {
    const docId = addDoc(null);
    const draft = buildDraft(EXTRACTION, null);
    draft.keyDates[1].include = false;
    draft.assignments[3].include = false;

    const r = applySyllabusDraft(db, {
      studentId,
      docId,
      draft,
      timezone: NY,
      now: NOW,
    });
    expect(r).toMatchObject({
      created: true,
      counts: { categories: 3, assignments: 3, keyDates: 1, rules: 1 },
    });

    const course = db.query.courses
      .findFirst({
        where: eq(s.courses.id, r.courseId),
        with: {
          categories: true,
          assignments: true,
          scale: true,
          keyDates: true,
          gradeRules: true,
        },
      })
      .sync()!;
    expect(course).toMatchObject({
      code: "BIO 150",
      instructor: "Dr. Kim",
      gradingMode: "weighted",
      color: "#3c5aa1",
    });
    expect(course.scale).toHaveLength(4);
    expect(course.categories.find((c) => c.name === "Quizzes")).toMatchObject({
      weight: 20,
      dropLowest: 1,
    });

    const mid = course.assignments.find((a) => a.title === "Midterm")!;
    expect(mid.dueAt?.toISOString()).toBe("2027-03-04T15:00:00.000Z"); // 10:00 EST
    expect(mid).toMatchObject({
      source: "syllabus",
      status: "upcoming",
      pointsPossible: 100,
    });
    const lab = course.assignments.find((a) => a.title === "Lab 1")!;
    expect(lab.dueAt?.toISOString()).toBe("2027-02-06T04:59:00.000Z"); // Fri 23:59 EST
    expect(lab.pointsPossible).toBe(100); // weighted default
    expect(lab.categoryId).toBe(course.categories.find((c) => c.name === "Labs")!.id);

    expect(course.gradeRules[0]).toMatchObject({
      source: "syllabus",
      sourceQuote: "final replaces",
    });
    const doc = db.select().from(s.syllabusDocs).where(eq(s.syllabusDocs.id, docId)).get()!;
    expect(doc).toMatchObject({ courseId: r.courseId, status: "confirmed" });
    expect(doc.confirmedAt?.getTime()).toBe(NOW.getTime());
  });

  it("updates an existing course without deleting or duplicating", () => {
    const course = db
      .insert(s.courses)
      .values({
        studentId,
        name: "Cell Bio",
        code: "BIO 150",
        term: "Spring 2027",
        termStartDate: "2027-01-18",
      })
      .returning()
      .get();
    const exams = db
      .insert(s.gradingCategories)
      .values({ courseId: course.id, name: "Exams", weight: 40 })
      .returning()
      .get();
    const keep = db
      .insert(s.gradingCategories)
      .values({
        courseId: course.id,
        name: "Participation",
        weight: 10,
        position: 1,
      })
      .returning()
      .get();
    db.insert(s.assignments)
      .values({
        courseId: course.id,
        categoryId: exams.id,
        title: "Midterm",
        pointsPossible: 50,
        score: 45,
        status: "graded",
      })
      .run();

    const docId = addDoc(course.id);
    const draft = buildDraft(EXTRACTION, loadExistingCourse(db, studentId, course.id));
    draft.keyDates[1].include = false;
    const r = applySyllabusDraft(db, {
      studentId,
      docId,
      draft,
      timezone: NY,
      now: NOW,
    });
    expect(r).toMatchObject({
      courseId: course.id,
      created: false,
      counts: { assignments: 3 },
    });

    const cats = db.select().from(s.gradingCategories).where(eq(s.gradingCategories.courseId, course.id)).all();
    expect(cats.map((c) => c.name).sort()).toEqual(["Exams", "Labs", "Participation", "Quizzes"]);
    expect(cats.find((c) => c.id === exams.id)!.weight).toBe(50);
    expect(cats.find((c) => c.id === keep.id)!.weight).toBe(10);
    expect(Math.max(...cats.map((c) => c.position))).toBe(3);

    const mids = db.select().from(s.assignments).where(eq(s.assignments.title, "Midterm")).all();
    expect(mids).toHaveLength(1);
    expect(mids[0]).toMatchObject({ score: 45, pointsPossible: 50 });
  });

  it("keeps the student's display name when a syllabus is imported again", () => {
    const course = db
      .insert(s.courses)
      .values({
        studentId,
        name: "Cell Bio",
        code: "BIO 150",
        displayName: "Cells",
        term: "Spring 2027",
        termStartDate: "2027-01-18",
      })
      .returning()
      .get();
    const draft = buildDraft(EXTRACTION, loadExistingCourse(db, studentId, course.id));
    // The syllabus calls the course something else; the import must not rename what the student typed.
    draft.course.name = "Cell Biology and Genetics";
    applySyllabusDraft(db, { studentId, docId: addDoc(course.id), draft, timezone: NY, now: NOW });
    const after = db.select().from(s.courses).where(eq(s.courses.id, course.id)).get()!;
    expect(after.displayName).toBe("Cells");
    expect(after.code).toBe("BIO 150"); // and the official code is what matches the syllabus to the course
  });

  describe("a course Canvas already filled in", () => {
    /** Canvas's own groups (weight 0) holding graded work, like a course synced from Canvas. */
    function canvasCourse() {
      const course = db
        .insert(s.courses)
        .values({
          studentId,
          name: "Cell Bio",
          code: "BIO 150",
          term: "Spring 2027",
          termStartDate: "2027-01-18",
        })
        .returning()
        .get();
      const group = (name: string, position: number) =>
        db
          .insert(s.gradingCategories)
          .values({
            courseId: course.id,
            name,
            weight: 0,
            position,
            canvasGroupId: `g-${name}`,
          })
          .returning()
          .get();
      const quizGroup = group("Quiz Group", 0);
      const labGroup = group("Lab Work", 1);
      const miscGroup = group("Misc", 2);
      const work = (title: string, categoryId: string, score: number | null) =>
        db
          .insert(s.assignments)
          .values({
            courseId: course.id,
            categoryId,
            title,
            pointsPossible: 10,
            score,
            status: score == null ? "upcoming" : "graded",
            source: "canvas",
            canvasAssignmentId: `c-${title}`,
          })
          .returning()
          .get();
      return {
        course,
        quiz4: work("Quiz 4", quizGroup.id, 9),
        lab2: work("Lab report 2", labGroup.id, 7),
        reading: work("Reading response", miscGroup.id, 10),
      };
    }

    it("suggests where each item belongs and ticks syllabus work Canvas doesn't have yet", () => {
      const { course, quiz4, lab2, reading } = canvasCourse();
      const d = buildDraft(EXTRACTION, loadExistingCourse(db, studentId, course.id));
      const keyOf = (name: string) => d.categories.find((c) => c.name === name)!.key;
      const filed = (id: string) => d.refile.find((r) => r.assignmentId === id)!;

      expect(filed(quiz4.id)).toMatchObject({
        fromCategory: "Quiz Group",
        categoryKey: keyOf("Quizzes"),
        score: 9,
      });
      expect(filed(lab2.id).categoryKey).toBe(keyOf("Labs"));
      expect(filed(reading.id).categoryKey).toBeNull(); // nothing fits: leave it
      // Canvas already fills Quizzes and Labs, so those lines stay unchecked; Exams has nothing yet, so the
      // midterm is work still to come.
      const included = (title: string) => d.assignments.find((a) => a.title === title)!.include;
      expect(included("Midterm")).toBe(true);
      expect(included("Quiz 1")).toBe(false);
      expect(included("Lab 1")).toBe(false);
      expect(d.warnings[0]).toContain("Canvas already lists some");
    });

    it("takes over a Canvas group written differently instead of adding a second one", () => {
      const course = db
        .insert(s.courses)
        .values({
          studentId,
          name: "Securities",
          code: "FIN 1",
          term: "Fall 2026",
          termStartDate: "2026-08-31",
        })
        .returning()
        .get();
      const group = (name: string, weight: number, position: number, canvasGroupId: string) =>
        db
          .insert(s.gradingCategories)
          .values({
            courseId: course.id,
            name,
            weight,
            position,
            canvasGroupId,
          })
          .returning()
          .get();
      const ipr = group("Investor Process Review (IPR)", 5, 0, "g1");
      const survey = group("Pre-course Survey", 2, 1, "g2");
      const work = (title: string, categoryId: string, score: number | null) =>
        db
          .insert(s.assignments)
          .values({
            courseId: course.id,
            categoryId,
            title,
            pointsPossible: 100,
            score,
            status: score == null ? "upcoming" : "graded",
            source: "canvas",
            canvasAssignmentId: `c-${title}`,
          })
          .returning()
          .get();
      const iprWork = work("IPR", ipr.id, 89);
      const surveyWork = work("Pre-course Survey", survey.id, 100);

      const extraction: SyllabusExtraction = {
        ...EXTRACTION,
        categories: [
          { name: "Admin", weightPercent: 5, dropLowest: 0, sourceQuote: null },
          {
            name: "Investor Process Review",
            weightPercent: 5,
            dropLowest: 0,
            sourceQuote: null,
          },
        ],
        assignments: [
          {
            ...EXTRACTION.assignments[0],
            title: "Pre-course survey",
            category: "Admin",
          },
          {
            ...EXTRACTION.assignments[0],
            title: "Investor Process Review",
            category: "Investor Process Review",
          },
        ],
      };
      const draft = buildDraft(extraction, loadExistingCourse(db, studentId, course.id));
      expect(draft.categories.find((c) => c.name === "Investor Process Review")!.existingId).toBe(ipr.id);
      // "IPR" is the syllabus's Investor Process Review: not added again.
      expect(draft.assignments.find((a) => a.title === "Investor Process Review")!.include).toBe(false);

      applySyllabusDraft(db, {
        studentId,
        docId: addDoc(course.id),
        draft,
        timezone: NY,
        now: NOW,
      });
      const cats = db.select().from(s.gradingCategories).where(eq(s.gradingCategories.courseId, course.id)).all();
      expect(cats.filter((c) => /investor/i.test(c.name))).toHaveLength(1);
      // Canvas's "Pre-course Survey" group no longer carries weight next to the syllabus's Admin.
      expect(cats.find((c) => c.name === "Pre-course Survey")!.weight).toBe(0);
      expect(cats.reduce((sum, c) => sum + c.weight, 0)).toBe(10);
      const after = (id: string) => db.select().from(s.assignments).where(eq(s.assignments.id, id)).get()!;
      expect(after(iprWork.id)).toMatchObject({
        score: 89,
        categoryId: ipr.id,
      });
      expect(after(surveyWork.id).categoryId).toBe(cats.find((c) => c.name === "Admin")!.id);
    });

    it("files existing work into the syllabus's categories and leaves scores alone", () => {
      const { course, quiz4, lab2, reading } = canvasCourse();
      const docId = addDoc(course.id);
      const draft = buildDraft(EXTRACTION, loadExistingCourse(db, studentId, course.id));
      draft.keyDates[1].include = false;

      const r = applySyllabusDraft(db, {
        studentId,
        docId,
        draft,
        timezone: NY,
        now: NOW,
      });
      expect(r.counts.assignments).toBe(2); // only lines for categories Canvas had nothing in; no duplicates

      const cats = db.select().from(s.gradingCategories).where(eq(s.gradingCategories.courseId, course.id)).all();
      const idOf = (name: string) => cats.find((c) => c.name === name)!.id;
      const after = (id: string) => db.select().from(s.assignments).where(eq(s.assignments.id, id)).get()!;

      expect(after(quiz4.id)).toMatchObject({
        categoryId: idOf("Quizzes"),
        score: 9,
        status: "graded",
        pointsPossible: 10,
      });
      expect(after(lab2.id)).toMatchObject({
        categoryId: idOf("Labs"),
        score: 7,
      });
      expect(after(reading.id).categoryId).toBe(idOf("Misc")); // untouched
      expect(db.select().from(s.assignments).where(eq(s.assignments.courseId, course.id)).all()).toHaveLength(5);
    });

    it("honours a category the student picked on the review screen", () => {
      const { course, lab2 } = canvasCourse();
      const docId = addDoc(course.id);
      const draft = buildDraft(EXTRACTION, loadExistingCourse(db, studentId, course.id));
      draft.keyDates[1].include = false;
      draft.refile.find((x) => x.assignmentId === lab2.id)!.categoryKey = draft.categories.find(
        (c) => c.name === "Exams",
      )!.key;
      applySyllabusDraft(db, {
        studentId,
        docId,
        draft,
        timezone: NY,
        now: NOW,
      });
      const exams = db
        .select()
        .from(s.gradingCategories)
        .where(and(eq(s.gradingCategories.courseId, course.id), eq(s.gradingCategories.name, "Exams")))
        .get()!;
      expect(db.select().from(s.assignments).where(eq(s.assignments.id, lab2.id)).get()!.categoryId).toBe(exams.id);
    });
  });

  it("picks the next unused course color", () => {
    expect(nextCourseColor(["#A7463C", "#3c5aa1"])).toBe("#b48226");
  });
});

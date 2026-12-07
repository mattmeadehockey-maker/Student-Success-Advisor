import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { students, transcriptCourses, transcriptImports, transcriptTerms } from "@/shared/db/schema";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { applyTranscriptDraft, MAX_TRANSCRIPT_UPLOADS_PER_DAY, transcriptAllowance } from "./apply";
import { checkTranscriptDraft, extractionToDraft, sortTerms, TranscriptDraftSchema } from "./draft";
import type { GenerateJsonRequest, GenerateJsonResult, GeminiClient } from "@/shared/gemini/client";
import { extractTranscript, TranscriptExtractionError } from "./extract";
import { TranscriptExtractionSchema } from "./extraction-schema";
import { normalizeCode, scrubPersonal, termKeyOf, titleCase } from "./terms";
import {
  FAKE_BIRTH_DATE,
  FAKE_STUDENT_ID,
  fakeExtraction,
  fakeTranscriptLines,
  fakeTranscriptPdf,
} from "./test-fixtures";

const scale = DEFAULT_SCALE_ROWS;

describe("semester names and codes", () => {
  it("reads a season and year and orders semesters oldest first", () => {
    expect(termKeyOf("Fall 2024")).toEqual({ key: "2024-fall", sort: 20243 });
    expect(termKeyOf("2024 Summer Session")?.key).toBe("2024-summer");
    expect(termKeyOf("Autumn 2023")?.key).toBe("2023-fall");
    expect(termKeyOf("Transfer Credit")).toBeNull();
    expect(termKeyOf("Spring 2025")!.sort).toBeGreaterThan(termKeyOf("Fall 2024")!.sort);
  });
  it("normalizes course codes", () => {
    expect(normalizeCode("fin-3520")).toBe("FIN3520");
    expect(normalizeCode("FIN 3520")).toBe("FIN3520");
  });
  it("turns capital titles into title case and leaves mixed case alone", () => {
    expect(titleCase("INTRODUCTION TO FINANCIAL ACCOUNTING")).toBe("Introduction to Financial Accounting");
    expect(titleCase("CALCULUS II")).toBe("Calculus II");
    expect(titleCase("Already Fine")).toBe("Already Fine");
  });
  it("scrubs ids and dates", () => {
    expect(scrubPersonal(`ID ${FAKE_STUDENT_ID} born ${FAKE_BIRTH_DATE} ACC 1000`)).toBe("ID born ACC 1000");
    expect(scrubPersonal("Born Jan 2, 2003")).toBe("Born");
  });
});

describe("the fake transcript", () => {
  it("has the header and the watermark a real one has, so tests can check they never get stored", () => {
    const text = fakeTranscriptLines().join("\n");
    expect(text).toContain(FAKE_STUDENT_ID);
    expect(text).toContain("UNOFFICIAL TRANSCRIPT");
    expect(new TextDecoder().decode(fakeTranscriptPdf().slice(0, 5))).toBe("%PDF-");
  });
});

describe("extractionToDraft and the totals self-check", () => {
  const draft = extractionToDraft(fakeExtraction());

  it("title-cases titles, keeps semesters oldest first and drops the grade of an in-progress course", () => {
    expect(draft.terms.map((t) => t.name)).toEqual([
      "Spring 2024",
      "Summer 2024",
      "Fall 2024",
      "Spring 2025",
      "Fall 2026",
    ]);
    expect(draft.terms[0].courses[0].title).toBe("Foundations of Accounting");
    const current = draft.terms[4].courses[0];
    expect(current).toMatchObject({ gradeType: "in-progress", grade: null, creditsEarned: 0 });
  });

  it("gives a pass credits but no GPA, so the printed totals match", () => {
    const pass = draft.terms[3].courses[4];
    expect(pass).toMatchObject({ gradeType: "pass-fail", creditsAttempted: 2, creditsEarned: 2 });
  });

  it("matches every printed total on the sample and reproduces its official 3.76", () => {
    const check = checkTranscriptDraft(draft, scale);
    expect(check.errors).toEqual([]);
    expect(check.terms.flatMap((t) => t.differences)).toEqual([]);
    expect(check.terms[3].cumulative.gpa).toBe(3.76);
    expect(check.terms[3].cumulative).toMatchObject({ creditsEarned: 50, gpaCredits: 48, gradePoints: 180.7 });
    // The current term adds nothing.
    expect(check.terms[4].cumulative.gpa).toBe(3.76);
  });

  it("flags a semester whose rows no longer add up to what the transcript printed", () => {
    const bad = structuredClone(draft);
    bad.terms[2].courses[1].grade = "A"; // B+ became A: grade points and GPA no longer match
    const flagged = checkTranscriptDraft(bad, scale);
    expect(flagged.errors).toEqual([]); // flagged, not blocked
    const d = flagged.terms[2].differences;
    expect(d.some((x) => x.startsWith("Semester grade points"))).toBe(true);
    expect(d.some((x) => x.startsWith("Running total GPA"))).toBe(true);
    expect(flagged.terms[0].differences).toEqual([]);
  });

  it("says nothing was compared when the transcript printed no totals", () => {
    const bare = structuredClone(draft);
    for (const t of bare.terms) {
      t.statedPeriod = null;
      t.statedCumulative = null;
    }
    expect(checkTranscriptDraft(bare, scale).terms.every((t) => !t.compared && t.differences.length === 0)).toBe(true);
  });

  it("refuses a draft with no semesters, a letter that isn't on the scale, or more credits earned than attempted", () => {
    expect(checkTranscriptDraft({ program: null, terms: [] }, scale).errors).toContain("Add at least one semester.");
    const odd = structuredClone(draft);
    odd.terms[0].courses[0].grade = "Z";
    odd.terms[0].courses[1].creditsEarned = 9;
    const errors = checkTranscriptDraft(odd, scale).errors;
    expect(errors.some((e) => e.includes('"Z"'))).toBe(true);
    expect(errors.some((e) => e.includes("more than credits attempted"))).toBe(true);
  });

  it("refuses the same semester twice, and suggests a repeat when a course shows up twice", () => {
    const twice = structuredClone(draft);
    twice.terms.push({ ...twice.terms[0] });
    expect(checkTranscriptDraft(twice, scale).errors.some((e) => e.includes("listed twice"))).toBe(true);

    const retake = structuredClone(draft);
    retake.terms[3].courses[0].code = "acc 1000";
    expect(checkTranscriptDraft(retake, scale).repeats).toEqual([
      { code: "ACC 1000", terms: ["Spring 2024", "Spring 2025"] },
    ]);
    retake.terms[0].courses[0].gradeType = "repeated";
    expect(checkTranscriptDraft(retake, scale).repeats).toEqual([]);
  });

  it("handles odd rows: an unreadable grade type, fractional credits and a block with no season", () => {
    const e = fakeExtraction();
    e.terms.unshift({
      name: "Transfer Credit",
      courses: [
        {
          code: "XFR 100",
          title: "TRANSFERRED",
          grade: "TR",
          gradeType: "letter",
          credits: 2.5,
          gradePoints: null,
          sourceLine: "x",
        },
      ],
      periodTotals: null,
      cumulativeTotals: null,
    });
    const d = extractionToDraft(e);
    expect(d.terms[0].name).toBe("Transfer Credit");
    expect(d.terms[0].courses[0]).toMatchObject({ gradeType: "transfer", creditsAttempted: 2.5, creditsEarned: 2.5 });
    expect(sortTerms([{ name: "Fall 2024" }, { name: "Mystery" }]).map((t) => t.name)).toEqual([
      "Mystery",
      "Fall 2024",
    ]);
    expect(checkTranscriptDraft(d, scale).notes.some((n) => n.includes("Transfer Credit"))).toBe(true);
  });

  it("never carries the student ID or birth date into the stored draft", () => {
    const e = fakeExtraction();
    e.terms[0].courses[0].sourceLine = `ACC 1000 ${FAKE_STUDENT_ID} ${FAKE_BIRTH_DATE} A 4.00`;
    e.program = `Undergraduate ${FAKE_STUDENT_ID}`;
    const json = JSON.stringify(extractionToDraft(e));
    expect(json).not.toContain(FAKE_STUDENT_ID);
    expect(json).not.toContain(FAKE_BIRTH_DATE);
  });

  it("validates a draft's shape", () => {
    expect(TranscriptDraftSchema.safeParse(draft).success).toBe(true);
    const wide = structuredClone(draft);
    wide.terms[0].courses[0].creditsAttempted = 99;
    expect(TranscriptDraftSchema.safeParse(wide).success).toBe(false);
    const empty = structuredClone(draft);
    empty.terms[0].courses[0].code = "  ";
    expect(TranscriptDraftSchema.safeParse(empty).success).toBe(false);
  });
});

describe("extractTranscript", () => {
  const stub = (result: unknown) => {
    const seen: GenerateJsonRequest[] = [];
    const client: GeminiClient = {
      generateJson: async (req) => {
        seen.push(req);
        if (result instanceof Error) throw result;
        return result as GenerateJsonResult;
      },
    };
    return { seen, client };
  };
  const ok = (value: unknown) => ({ text: JSON.stringify(value), finishReason: "STOP", blocked: false });

  it("sends the PDF, with the rules, and returns the parsed reading", async () => {
    const s = stub(ok(fakeExtraction()));
    const out = await extractTranscript(fakeTranscriptPdf(), { fileName: "t.pdf" }, { client: s.client, model: "m" });
    expect(out.terms).toHaveLength(5);
    const req = s.seen[0];
    expect(Buffer.from(req.pdf!).toString("latin1")).toContain("%PDF");
    expect(req.system).toContain("watermark");
    expect(req.system).toContain("Never copy them");
    expect(TranscriptExtractionSchema.safeParse(out).success).toBe(true);
  });

  it("refuses a non-PDF and reports a refusal, a cut-off and an empty answer in plain words", async () => {
    const deps = (r: unknown) => ({ client: stub(r).client, model: "m" });
    await expect(extractTranscript(new Uint8Array([1, 2, 3, 4, 5]), { fileName: "x" }, deps({}))).rejects.toThrow(
      "isn't a PDF",
    );
    const pdf = fakeTranscriptPdf();
    await expect(
      extractTranscript(pdf, { fileName: "x" }, deps({ text: null, finishReason: "SAFETY", blocked: false })),
    ).rejects.toThrow("declined");
    await expect(
      extractTranscript(pdf, { fileName: "x" }, deps({ text: "{}", finishReason: "MAX_TOKENS", blocked: false })),
    ).rejects.toThrow("too long");
    await expect(
      extractTranscript(pdf, { fileName: "x" }, deps({ text: null, finishReason: "STOP", blocked: false })),
    ).rejects.toBeInstanceOf(TranscriptExtractionError);
  });

  it("turns an unexpected failure into a safe message that carries none of the document", async () => {
    const client = stub(new Error(`boom ${FAKE_STUDENT_ID}`)).client;
    const err = await extractTranscript(fakeTranscriptPdf(), { fileName: "x" }, { client, model: "m" }).catch((e) => e);
    expect(err).toBeInstanceOf(TranscriptExtractionError);
    expect(String(err.message)).not.toContain(FAKE_STUDENT_ID);
  });
});

describe("applyTranscriptDraft", () => {
  function setup() {
    const db = openDb(":memory:");
    const s = db.insert(students).values({ name: "S" }).returning().get();
    const imp = () => db.insert(transcriptImports).values({ studentId: s.id, status: "ready" }).returning().get();
    return { db, studentId: s.id, imp };
  }
  const draft = () => extractionToDraft(fakeExtraction());

  it("writes the semesters and courses oldest first and marks the import applied", () => {
    const { db, studentId, imp } = setup();
    const row = imp();
    expect(applyTranscriptDraft(db, { studentId, importId: row.id, draft: draft() })).toEqual({
      terms: 5,
      courses: 16,
    });
    const terms = db.select().from(transcriptTerms).where(eq(transcriptTerms.studentId, studentId)).all();
    expect(terms.map((t) => t.termKey)).toEqual([
      "2024-spring",
      "2024-summer",
      "2024-fall",
      "2025-spring",
      "2026-fall",
    ]);
    expect(terms[0].statedCumulative).toMatchObject({ gpa: 3.71 });
    expect(db.select().from(transcriptImports).where(eq(transcriptImports.id, row.id)).get()).toMatchObject({
      status: "applied",
      program: "Undergraduate",
    });
  });

  it("replaces the old transcript but keeps display names and choices for rows that are still there", () => {
    const { db, studentId, imp } = setup();
    applyTranscriptDraft(db, { studentId, importId: imp().id, draft: draft() });
    db.update(transcriptCourses)
      .set({ displayName: "Accounting", gradeChoice: "app", gradeOverride: "B" })
      .where(eq(transcriptCourses.code, "ACC 1000"))
      .run();
    const next = draft();
    next.terms[0].courses = next.terms[0].courses.filter((c) => c.code !== "ECN 1001");
    applyTranscriptDraft(db, { studentId, importId: imp().id, draft: next });

    expect(db.select().from(transcriptImports).where(eq(transcriptImports.status, "applied")).all()).toHaveLength(1);
    const rows = db.select().from(transcriptCourses).where(eq(transcriptCourses.studentId, studentId)).all();
    expect(rows).toHaveLength(15);
    expect(rows.find((r) => r.code === "ACC 1000")).toMatchObject({
      displayName: "Accounting",
      gradeChoice: "app",
      gradeOverride: "B",
    });
    expect(rows.find((r) => r.code === "ACC 2000")?.displayName).toBeNull();
  });

  it("limits how many drafts a student can make in a day", () => {
    const { db, studentId, imp } = setup();
    expect(transcriptAllowance(db, studentId)).toEqual({ ok: true });
    for (let i = 0; i < MAX_TRANSCRIPT_UPLOADS_PER_DAY; i++) imp();
    expect(transcriptAllowance(db, studentId).ok).toBe(false);
  });
});

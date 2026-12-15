import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/shared/db/connection";
import { libraryDocs } from "@/shared/db/schema";
import { createInstitution, listInstitutions } from "@/shared/institution/institutions";
import { addLibraryDoc, deleteLibraryDoc, replaceLibraryText, staleWebDocs } from "./library";
import { readSchoolDates, replaceSchoolDates, upcomingSchoolDates } from "./school-dates";

vi.mock("server-only", () => ({}));

const reply = (dates: unknown[]) => async () => JSON.stringify({ dates });

describe("readSchoolDates", () => {
  it("keeps real days, drops made-up formats, empty titles and repeats", async () => {
    const dates = await readSchoolDates(
      "calendar text",
      reply([
        { date: "2027-01-20", endDate: null, title: "Spring classes begin", kind: "term" },
        { date: "2027-01-20", endDate: null, title: "spring classes begin", kind: "term" },
        { date: "Jan 27", endDate: null, title: "Add/drop ends", kind: "add-drop" },
        { date: "2027-02-30", endDate: null, title: "Not a day", kind: "other" },
        { date: "2027-03-13", endDate: "2027-03-21", title: "Spring break", kind: "break" },
        { date: "2027-04-01", endDate: "2027-03-01", title: "Backwards range", kind: "other" },
        { date: "2027-04-05", endDate: null, title: "  ", kind: "other" },
      ]),
    );
    expect(dates.map((d) => d.title)).toEqual(["Spring classes begin", "Spring break", "Backwards range"]);
    expect(dates[1].endDate).toBe("2027-03-21");
    expect(dates[2].endDate).toBeNull();
  });

  it("returns nothing when Gemini gives nothing", async () => {
    expect(await readSchoolDates("x", async () => null)).toEqual([]);
  });
});

describe("school dates in the database", () => {
  it("shows a school's upcoming dates (and ones under way) to its students only", () => {
    const db = openDb(":memory:");
    const babson = addLibraryDoc(db, { title: "Calendar", kind: "calendar", school: "Babson College", text: "x y z" })!;
    const other = addLibraryDoc(db, { title: "Calendar", kind: "calendar", school: "Bentley", text: "x y z" })!;
    replaceSchoolDates(db, babson, { school: "Babson College", institutionId: null }, [
      { date: "2026-11-01", endDate: null, title: "Past", kind: "other" },
      { date: "2026-12-05", endDate: "2026-12-15", title: "Finals", kind: "exams" },
      { date: "2027-01-20", endDate: null, title: "Classes begin", kind: "term" },
      { date: "2027-06-01", endDate: null, title: "Too far", kind: "other" },
    ]);
    replaceSchoolDates(db, other, { school: "Bentley", institutionId: null }, [
      { date: "2027-01-10", endDate: null, title: "Bentley", kind: "term" },
    ]);
    const titles = upcomingSchoolDates(db, { school: "Babson", institutionId: null }, "2026-12-10").map((d) => d.title);
    expect(titles).toEqual(["Finals", "Classes begin"]);
    expect(upcomingSchoolDates(db, { school: null, institutionId: null }, "2026-12-10")).toEqual([]);
    // Replacing and deleting the document take its dates with it.
    replaceSchoolDates(db, babson, { school: "Babson College", institutionId: null }, []);
    expect(upcomingSchoolDates(db, { school: "Babson", institutionId: null }, "2026-12-10")).toEqual([]);
    expect(deleteLibraryDoc(db, other)).toBe(true);
    expect(upcomingSchoolDates(db, { school: "Bentley", institutionId: null }, "2026-12-10")).toEqual([]);
  });
});

describe("re-reading web documents", () => {
  it("lists month-old web documents and rewrites passages only when the text changed", () => {
    const db = openDb(":memory:");
    const now = new Date("2026-12-10T00:00:00Z");
    const old = new Date("2026-10-01T00:00:00Z");
    const web = addLibraryDoc(db, {
      title: "Policies",
      kind: "policy",
      sourceUrl: "https://example.edu/policies",
      text: "Pass/fail deadline is week 8.",
      followLinks: true,
      fetchedAt: old,
    })!;
    addLibraryDoc(db, { title: "Pasted", kind: "policy", text: "No web address." });
    expect(staleWebDocs(db, now).map((d) => d.id)).toEqual([web]);
    expect(replaceLibraryText(db, web, "Pass/fail deadline is week 8.", now)).toBe(false);
    expect(staleWebDocs(db, now)).toEqual([]);
    expect(replaceLibraryText(db, web, "Pass/fail deadline is week 9.", now)).toBe(true);
    expect(replaceLibraryText(db, web, "   ", now)).toBe(false);
  });
});

describe("institution documents match by id", () => {
  it("shows a calendar to its institution's students by id, whatever school name is typed, and to no other", () => {
    const db = openDb(":memory:");
    // Babson College is already there (seeded by the migration).
    const babson = listInstitutions(db).find((i) => i.name === "Babson College")!;
    const bentley = createInstitution(db, "Bentley University")!;
    // "Babson" means the customer Babson College, so the document is stored under its id.
    const docId = addLibraryDoc(db, { title: "Calendar", kind: "calendar", school: "Babson", text: "x y z" })!;
    const dates = [{ date: "2026-12-12", endDate: null, title: "Finals begin", kind: "exams" as const }];
    const doc = db.select().from(libraryDocs).where(eq(libraryDocs.id, docId)).get()!;
    expect(doc.institutionId).toBe(babson.id);
    expect(doc.school).toBe("Babson College");
    replaceSchoolDates(db, docId, { school: doc.school, institutionId: doc.institutionId }, dates);
    const titles = (aud: { institutionId: string | null; school: string | null }) =>
      upcomingSchoolDates(db, aud, "2026-12-10").map((d) => d.title);
    expect(titles({ institutionId: babson.id, school: "a typo" })).toEqual(["Finals begin"]);
    expect(titles({ institutionId: bentley.id, school: "Babson College" })).toEqual([]);
    expect(titles({ institutionId: null, school: null })).toEqual([]);
  });
});

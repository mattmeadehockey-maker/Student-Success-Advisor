import { describe, expect, it } from "vitest";
import { cumulativeGpa, DEFAULT_SCALE_ROWS, summarizeHistory, type GpaCourse, type HistoryRow } from "@/shared/gpa";
import { extractionToDraft } from "@/features/data/transcript/draft";
import { termKeyOf } from "@/features/data/transcript/terms";
import { fakeExtraction } from "@/features/data/transcript/test-fixtures";
import { careerSummary, careerTerms, type AppTermInput, type HistoryTermInput } from "./history";

const scale = DEFAULT_SCALE_ROWS;

function historyTerms(matched: Record<string, string> = {}): HistoryTermInput[] {
  return extractionToDraft(fakeExtraction()).terms.map((t, i) => ({
    id: `t${i}`,
    name: t.name,
    termKey: termKeyOf(t.name)?.key ?? null,
    sortKey: termKeyOf(t.name)?.sort ?? 0,
    rows: t.courses.map((c): HistoryRow => ({
      ...c,
      matchedCourseId: matched[c.code] ?? null,
      gradeChoice: null,
      gradeOverride: null,
      creditsChoice: null,
      creditsOverride: null,
    })),
  }));
}
const app = (id: string, name: string, courses: Partial<GpaCourse & { term: string }>[]): AppTermInput => ({
  id,
  name,
  courses: courses.map((c, i) => ({
    id: `${id}-${i}`,
    code: `C${i}`,
    targetGrade: "A",
    gradedCredits: 4,
    letter: "A",
    ...c,
  })),
});
const build = (history: HistoryTermInput[], semesters: AppTermInput[]) =>
  careerTerms({
    history,
    app: semesters,
    scale,
    summary: summarizeHistory(
      history.flatMap((t) => t.rows),
      scale,
    ),
  });

describe("careerTerms", () => {
  it("lines the transcript's completed semesters up oldest first, with a running GPA that ends at the transcript's 3.76", () => {
    const terms = build(historyTerms(), []);
    expect(terms.map((t) => [t.name, t.gpa, t.creditsEarned])).toEqual([
      ["Spring 2024", 3.71, 14],
      ["Summer 2024", 3.67, 4],
      ["Fall 2024", 3.75, 16],
      ["Spring 2025", 3.86, 16],
    ]);
    expect(terms.map((t) => t.cumulativeGpa)).toEqual([3.71, 3.7, 3.73, 3.76]);
    expect(terms.every((t) => t.source === "transcript" && !t.inProgress)).toBe(true);
  });

  it("adds a semester that is only in the app at today's standings, marked as not final", () => {
    const terms = build(historyTerms(), [app("s", "Fall 2026", [{ letter: "B" }, { letter: "B" }])]);
    const now = terms.at(-1)!;
    expect(now).toMatchObject({ name: "Fall 2026", source: "app", inProgress: true, gpa: 3, gpaCredits: 8 });
    // 180.70 + 24 quality points over 48 + 8 credits
    expect(now.cumulativeGpa).toBe(3.66); // 204.7 / 56
  });

  it("counts a semester that is also on the transcript once: matched courses through the transcript, others still counted", () => {
    const history = historyTerms({ "ACC 2000": "s-0" });
    const same = app("s", "Spring 2025", [{ letter: "B" }, { letter: "A" }]); // s-0 is the transcript's ACC 2000; s-1 is not listed
    const terms = build(history, [same]);
    const spring = terms.find((t) => t.name === "Spring 2025")!;
    expect(terms.filter((t) => t.name === "Spring 2025")).toHaveLength(1);
    expect(spring.source).toBe("transcript");
    expect(spring.courseCount).toBe(6); // 5 transcript rows + the 1 unlisted app course
    expect(spring.gpaCredits).toBe(18); // 14 + 4
  });

  it("agrees with the Dashboard's cumulative GPA", () => {
    const history = historyTerms({ "ACC 2000": "s-0" });
    const sem = [
      app("s", "Spring 2025", [{ letter: "B" }, { letter: "A" }]),
      app("n", "Fall 2026", [{ letter: "B+" }]),
    ];
    const terms = build(history, sem);
    const summary = summarizeHistory(
      history.flatMap((t) => t.rows),
      scale,
    );
    const dashboard = cumulativeGpa(
      sem.flatMap((s) => s.courses),
      scale,
      null,
      summary,
    );
    expect(terms.at(-1)!.cumulativeGpa).toBe(dashboard.gpa);
    expect(terms.at(-1)!.cumulativeCredits).toBe(dashboard.credits);
  });

  it("works with no transcript at all, from the app's semesters alone", () => {
    const terms = careerTerms({
      history: [],
      app: [app("a", "Fall 2025", [{ letter: "A" }]), app("b", "Spring 2026", [{ letter: "B" }])],
      scale,
      summary: null,
    });
    expect(terms.map((t) => [t.name, t.gpa, t.cumulativeGpa])).toEqual([
      ["Fall 2025", 4, 4],
      ["Spring 2026", 3, 3.5],
    ]);
  });

  it("takes a semester's season and year from its courses when the semester's name has neither", () => {
    const t = careerTerms({
      history: historyTerms(),
      app: [app("x", "My semester", [{ term: "Fall 2024" } as never])],
      scale,
      summary: null,
    });
    expect(t.filter((x) => x.name === "Fall 2024" || x.name === "My semester")).toHaveLength(1);
  });

  it("returns nothing for nothing", () => {
    expect(careerTerms({ history: [], app: [], scale, summary: null })).toEqual([]);
  });
});

describe("careerSummary", () => {
  const history = historyTerms();
  const rows = history.flatMap((t) => t.rows);
  const terms = build(history, []);
  const s = careerSummary(terms, rows, scale);

  it("reports the cumulative GPA, credits earned, best and weakest semesters and the trend in plain words", () => {
    expect(s).toMatchObject({ terms: 4, cumulativeGpa: 3.76, creditsEarned: 50 });
    expect(s.best).toEqual({ name: "Spring 2025", gpa: 3.86 });
    expect(s.worst).toEqual({ name: "Summer 2024", gpa: 3.67 });
    expect(s.takeaway).toContain("Your best semester was Spring 2025 (3.86) and your lowest was Summer 2024 (3.67).");
    expect(s.takeaway).toContain("moved from 3.71 in Spring 2024 to 3.86 in Spring 2025");
  });

  it("counts each final letter, best first, and the odd rows", () => {
    expect(s.letters.slice(0, 3)).toEqual([
      { letter: "A", count: 6 },
      { letter: "A-", count: 5 },
      { letter: "B+", count: 2 },
    ]);
    const odd = rows.map((r, i) =>
      i === 0 ? { ...r, gradeType: "withdrawal" as const, grade: "W", creditsEarned: 0 } : r,
    );
    expect(careerSummary(terms, odd, scale).withdrawals).toBe(1);
  });

  it("says nothing about a trend with fewer than two semesters, and has no credits without a transcript", () => {
    const one = careerSummary(build([historyTerms()[0]], []), historyTerms()[0].rows.slice(), scale);
    expect(one.takeaway).toBeNull();
    expect(careerSummary([], [], scale)).toMatchObject({ cumulativeGpa: null, creditsEarned: null, terms: 0 });
  });
});

import { describe, expect, it } from "vitest";
import { gradebookAudit } from "./audit";
import {
  at,
  buildEmptySemester,
  buildSemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
  type ItemSpec,
} from "@/shared/stats/test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };

/** One category of homework: `n - 1` scores of 90 and a last one at `last`. */
function withOutlier(id: string, n: number, last: number, status?: "missing") {
  const items: ItemSpec[] = Array.from({ length: n }, (_, i) => ({
    title: `Work ${i + 1}`,
    category: "Homework",
    percent: i === n - 1 ? last : 90,
    week: i + 1,
    status: i === n - 1 ? status : undefined,
  }));
  return course(id, id.toUpperCase(), "#000", { credits: 3, categories: [{ name: "Homework", weight: 100 }], items });
}

function weighted(canvasWeights: Record<string, number>, weights: [string, number][]) {
  return course("w", "W 100", "#000", {
    credits: 3,
    categories: weights.map(([name, weight]) => ({ name, weight })),
    items: [{ title: "H1", category: weights[0][0], percent: 90, week: 1 }],
    canvasWeights,
  });
}

describe("weights check", () => {
  it("flags a category that weighs something different than Canvas reports", () => {
    const audit = gradebookAudit(
      [
        weighted({ Homework: 20, Exams: 80 }, [
          ["Homework", 30],
          ["Exams", 70],
        ]),
      ],
      ctx,
    );
    const found = audit.findings.filter((f) => f.check === "weights");
    expect(found).toHaveLength(2);
    expect(found.every((f) => f.severity === "high")).toBe(true); // 10 points apart
    expect(found[0].detail).toContain("Canvas weights it");
    expect(found[0].link.href).toBe("/courses/w?tab=breakdown");
  });

  it("grades severity by how far apart the weights are", () => {
    const severityOf = (canvas: number, local: number) =>
      gradebookAudit(
        [
          weighted({ Homework: canvas, Exams: 100 - canvas }, [
            ["Homework", local],
            ["Exams", 100 - local],
          ]),
        ],
        ctx,
      ).findings[0]?.severity;
    expect(severityOf(20, 29)).toBe("medium"); // 9 apart
    expect(severityOf(20, 24)).toBe("medium"); // 4 apart
    expect(severityOf(20, 22)).toBe("low"); // 2 apart
    expect(severityOf(20, 20.3)).toBeUndefined(); // within rounding
  });

  it("skips an empty Canvas group that weighs 0 here (the syllabus replaced it)", () => {
    const audit = gradebookAudit(
      [
        weighted({ Homework: 30, Exams: 70, "Case Studies": 25 }, [
          ["Homework", 30],
          ["Exams", 70],
          ["Case Studies", 0],
        ]),
      ],
      ctx,
    );
    expect(audit.findings).toEqual([]);
    expect(audit.checks.find((c) => c.id === "weights")!.ran).toBe(true);
  });

  it("does not run when Canvas reports no weights, or none were ever reported", () => {
    const zero = gradebookAudit(
      [
        weighted({ Homework: 0, Exams: 0 }, [
          ["Homework", 30],
          ["Exams", 70],
        ]),
      ],
      ctx,
    );
    expect(zero.findings).toEqual([]);
    expect(zero.checks.find((c) => c.id === "weights")!.ran).toBe(false);
    const never = gradebookAudit(buildSemester(), ctx);
    expect(never.checks.find((c) => c.id === "weights")!.ran).toBe(false);
  });

  it("matching weights give no finding", () => {
    const ok = gradebookAudit(
      [
        weighted({ Homework: 30, Exams: 70 }, [
          ["Homework", 30],
          ["Exams", 70],
        ]),
      ],
      ctx,
    );
    expect(ok.findings.filter((f) => f.check === "weights")).toEqual([]);
    expect(ok.checks.find((c) => c.id === "weights")).toMatchObject({ ran: true, findings: 0 });
  });
});

describe("low outlier check", () => {
  const only = (c: ReturnType<typeof withOutlier>) =>
    gradebookAudit([c], ctx).findings.filter((f) => f.check === "outlier");

  it("flags a score more than 2 standard deviations below the course average", () => {
    const found = only(withOutlier("a", 7, 40));
    expect(found).toHaveLength(1);
    expect(found[0].title).toBe("Work 7 is far below your usual");
    expect(found[0].detail).toContain("You scored 40.00% on this");
    expect(found[0].detail).toMatch(/your other scores in .* average 90\.00%/); // the rest of the scores, without this one
    expect(found[0].link.href).toBe("/courses/a?tab=assignments");
  });

  it("raises the severity as the score falls further out", () => {
    expect(only(withOutlier("a", 7, 40))[0].severity).toBe("low"); // z about 2.3
    expect(only(withOutlier("a", 10, 30))[0].severity).toBe("medium"); // z about 2.8
    expect(only(withOutlier("a", 14, 20))[0].severity).toBe("high"); // z about 3.5
  });

  it("does not flag a normal spread, high scores or too few scores", () => {
    expect(only(withOutlier("a", 7, 80))).toEqual([]);
    expect(only(withOutlier("a", 7, 100))).toEqual([]); // above average is not an error
    expect(only(withOutlier("a", 4, 10))).toEqual([]); // under 5 scores
    expect(gradebookAudit([withOutlier("a", 7, 90)], ctx).checks.find((c) => c.id === "outlier")!.ran).toBe(false); // no spread
  });

  it("ignores a small drop even when the spread is tiny", () => {
    expect(only(withOutlier("a", 7, 88))).toEqual([]); // 2 points under a flat 90
    expect(only(withOutlier("a", 7, 82))).toEqual([]); // 8 points: still under 10
  });

  it("tells a missing-marked zero apart", () => {
    const found = only(withOutlier("a", 7, 0, "missing"));
    expect(found[0].detail).toContain("marked missing");
  });
});

describe("gradebookAudit", () => {
  it("lists the worst findings first", () => {
    const audit = gradebookAudit(
      [
        withOutlier("a", 7, 40),
        weighted({ Homework: 20, Exams: 80 }, [
          ["Homework", 30],
          ["Exams", 70],
        ]),
      ],
      ctx,
    );
    expect(audit.findings.map((f) => f.severity)).toEqual(["high", "high", "low"]);
    expect(audit.takeaway).toBe("3 things worth a second look, 2 of them High.");
  });

  it("says nothing looks off when the checks that ran found nothing", () => {
    const audit = gradebookAudit([withOutlier("a", 7, 88)], ctx);
    expect(audit.findings).toEqual([]);
    expect(audit.takeaway).toBe("Nothing looks off in the checks we can run.");
  });

  it("has no takeaway when no check could run", () => {
    expect(gradebookAudit(buildEmptySemester(), ctx)).toMatchObject({ findings: [], takeaway: null });
  });

  it("explains why a check did not run", () => {
    const audit = gradebookAudit(buildEmptySemester(), ctx);
    expect(audit.checks.map((c) => [c.id, c.ran])).toEqual([
      ["weights", false],
      ["outlier", false],
      ["late-penalty", false],
      ["ungraded", false],
    ]);
    expect(audit.checks[0].note).toContain("nothing to compare");
  });
});

describe("late penalties and work waiting for a score (Canvas submission times)", () => {
  const base = (items: ItemSpec[]) =>
    course("s", "S 100", "#000", { credits: 3, categories: [{ name: "Homework", weight: 100 }], items });
  const NOW = new Date(at(14, 0));
  const find = (audit: ReturnType<typeof gradebookAudit>, id: string) => audit.checks.find((c) => c.id === id)!;

  it("flags a late penalty on work handed in before the deadline, but not on really late work", () => {
    const audit = gradebookAudit(
      [
        base([
          { title: "Early", category: "Homework", percent: 85, week: 1, daysEarly: 2, pointsDeducted: 10 },
          { title: "Really late", category: "Homework", percent: 70, week: 2, daysEarly: -2, pointsDeducted: 10 },
          { title: "No penalty", category: "Homework", percent: 90, week: 3, daysEarly: 1 },
        ]),
      ],
      { ...ctx, now: NOW },
    );
    const late = audit.findings.filter((f) => f.check === "late-penalty");
    expect(late).toHaveLength(1);
    expect(late[0]).toMatchObject({ severity: "high", title: expect.stringContaining("Early") });
    expect(late[0].detail).toContain("10 points");
    expect(late[0].detail).toContain("48 hours before");
    expect(find(audit, "late-penalty")).toMatchObject({ ran: true, findings: 1 });
  });

  it("flags submitted work worth points that has no grade after 14 days", () => {
    const audit = gradebookAudit(
      [
        base([
          // handed in in week 8 (6 weeks before NOW): flagged
          { title: "Old", category: "Homework", percent: null, status: "submitted", week: 8, daysEarly: 0 },
          // handed in 3 days before NOW: too soon
          { title: "Fresh", category: "Homework", percent: null, status: "submitted", week: 13, daysEarly: 0 },
          // submitted, but worth no points
          {
            title: "Ungraded form",
            category: "Homework",
            percent: null,
            status: "submitted",
            week: 5,
            daysEarly: 0,
            possible: 0,
          },
          // graded: fine
          { title: "Done", category: "Homework", percent: 90, week: 3, daysEarly: 0 },
        ]),
      ],
      { ...ctx, now: NOW },
    );
    const stale = audit.findings.filter((f) => f.check === "ungraded");
    expect(stale.map((f) => f.title)).toEqual(["Old is still waiting for a score"]);
    expect(stale[0].severity).toBe("high");
    expect(find(audit, "ungraded")).toMatchObject({ ran: true, findings: 1 });
  });

  it("grades the severity of an item waiting for a score by how long it has waited", () => {
    const audit = gradebookAudit(
      [
        base([
          { title: "Two weeks", category: "Homework", percent: null, status: "submitted", week: 12, daysEarly: 0 },
          { title: "Three weeks", category: "Homework", percent: null, status: "submitted", week: 11, daysEarly: 0 },
        ]),
      ],
      { ...ctx, now: NOW },
    );
    const by = (t: string) => audit.findings.find((f) => f.title.startsWith(t))!;
    // week 12 day 3 -> NOW (week 14 day 0) = 11 days: not flagged; week 11 day 3 = 18 days: Low
    expect(audit.findings.find((f) => f.title.startsWith("Two weeks"))).toBeUndefined();
    expect(by("Three weeks").severity).toBe("low");
  });

  it("does not run either check without submission times, and says why", () => {
    const audit = gradebookAudit([base([{ title: "A", category: "Homework", percent: 90, week: 1 }])], {
      ...ctx,
      now: NOW,
    });
    expect(find(audit, "late-penalty")).toMatchObject({ ran: false });
    expect(find(audit, "ungraded")).toMatchObject({ ran: false });
    expect(find(audit, "ungraded").note).toMatch(/submission times/);
  });

  it("skips the waiting-for-a-score check when it isn't told today's date", () => {
    const audit = gradebookAudit(
      [base([{ title: "Old", category: "Homework", percent: null, status: "submitted", week: 1, daysEarly: 0 }])],
      ctx,
    );
    expect(find(audit, "ungraded").ran).toBe(false);
  });
});

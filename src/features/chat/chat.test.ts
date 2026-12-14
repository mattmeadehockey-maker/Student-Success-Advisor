import { describe, expect, it } from "vitest";
import { parseStreamChunk, splitSseEvents } from "@/shared/gemini/client";
import { DEFAULT_HONORS, DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { currentGrade, remainingItems, requiredAverage } from "@/shared/grades";
import { buildSemester, FIXTURE_START, FIXTURE_TIME_ZONE, at } from "@/shared/stats/test-fixtures";
import { buildBrief, lettersNeeded, type BriefInput } from "./lib/brief";
import { parseBlocks } from "./lib/markdown";
import { chatSystemPrompt, parseReply } from "./lib/prompt";
import { suggestCourseQuestions, suggestQuestions } from "./lib/suggestions";
import { toTurns } from "./lib/turns";

const courses = buildSemester();
const briefInput = (over: Partial<BriefInput> = {}): BriefInput => ({
  firstName: "Sam",
  now: at(8),
  timeZone: FIXTURE_TIME_ZONE,
  semesterName: "Fall 2026",
  courses,
  semesterStart: FIXTURE_START,
  examKeyDates: [],
  otherSemesters: [],
  transcript: [],
  cumulativeGpa: 3.42,
  cumulativeCredits: 40,
  honors: DEFAULT_HONORS,
  scaleRows: DEFAULT_SCALE_ROWS,
  gradesStale: null,
  ...over,
});

describe("buildBrief", () => {
  it("lists every course with its current grade from the grade engine", () => {
    const brief = buildBrief(briefInput());
    for (const c of courses) {
      expect(brief).toContain(`### ${c.code}:`);
      const p = currentGrade(c.input).percent;
      if (p !== null) expect(brief).toContain(`Current grade: ${p.toFixed(1)}%`);
    }
    expect(brief).toContain("Cumulative GPA including this semester at today's letters: 3.42");
    expect(brief).toContain("next is Magna cum laude, 0.08 GPA points away");
  });

  it("states what each letter needs, matching requiredAverage", () => {
    const c = courses.find((x) => remainingItems(x.input).length > 0)!;
    const lines = lettersNeeded(c);
    expect(lines.length).toBeGreaterThan(0);
    const achievable = (c.input.scale ?? []).find(
      (e) => requiredAverage(c.input, e.minPercent).status === "achievable",
    );
    if (achievable) {
      const need = requiredAverage(c.input, achievable.minPercent).requiredPercent!;
      expect(lines.join("\n")).toContain(`needs ${need.toFixed(1)}% average`);
    }
  });

  it("includes past terms and the stale-grades note when given", () => {
    const brief = buildBrief(
      briefInput({
        transcript: [{ name: "Spring 2025", rows: [{ code: "HIS 101", grade: "A-", credits: 4 }] }],
        gradesStale: "Canvas grades last synced Nov 2.",
      }),
    );
    expect(brief).toContain("## Transcript (earlier terms)");
    expect(brief).toContain("- HIS 101: A-, 4 credits");
    expect(brief).toContain("Note: Canvas grades last synced Nov 2.");
  });
});

describe("office suggestions", () => {
  const base = {
    courses: [],
    semesterStart: null,
    examKeyDates: [],
    cumulativeGpa: null,
    honors: [],
    now: new Date("2026-12-10T12:00:00Z"),
    timeZone: "UTC",
  };
  it("leads with requirements, classes, add/drop and pass/fail for a school's students", () => {
    expect(suggestQuestions({ ...base, office: true })).toEqual([
      "What do I still need to graduate?",
      "Which classes should I take next semester?",
      "What is the add/drop deadline?",
      "Can I take a class pass/fail?",
    ]);
  });
  it("keeps the grade starters for individual students", () => {
    expect(suggestQuestions(base).join(" ")).not.toMatch(/graduate|add\/drop/);
  });
});

describe("suggestQuestions", () => {
  it("gives four questions that name the student's own courses or honors", () => {
    const qs = suggestQuestions({
      courses,
      semesterStart: FIXTURE_START,
      examKeyDates: [],
      cumulativeGpa: 3.42,
      honors: DEFAULT_HONORS,
      now: at(8),
      timeZone: FIXTURE_TIME_ZONE,
    });
    expect(qs).toHaveLength(4);
    expect(new Set(qs).size).toBe(4);
    expect(qs).toContain("Am I on track for magna cum laude?");
  });
  it("still offers four with no courses", () => {
    const qs = suggestQuestions({
      courses: [],
      semesterStart: null,
      examKeyDates: [],
      cumulativeGpa: null,
      honors: DEFAULT_HONORS,
      now: at(8),
      timeZone: FIXTURE_TIME_ZONE,
    });
    expect(qs).toHaveLength(4);
    expect(new Set(qs).size).toBe(4);
  });
});

describe("suggestCourseQuestions", () => {
  const input = {
    courses,
    semesterStart: FIXTURE_START,
    examKeyDates: [],
    cumulativeGpa: 3.42,
    honors: DEFAULT_HONORS,
    now: at(8),
    timeZone: FIXTURE_TIME_ZONE,
  };
  it("asks four questions about the one course", () => {
    const c = courses[0];
    const qs = suggestCourseQuestions(input, c.id);
    expect(qs).toHaveLength(4);
    expect(qs.filter((q) => q.includes(c.code)).length).toBeGreaterThanOrEqual(2);
  });
  it("falls back to the general questions for an unknown course", () => {
    expect(suggestCourseQuestions(input, "nope")).toEqual(suggestQuestions(input));
  });
});

describe("buildBrief school facts", () => {
  it("says who the student is and which school dates are coming up", () => {
    const brief = buildBrief(
      briefInput({
        profile: {
          school: "Babson College",
          major: "Finance",
          classYear: null,
          expectedGraduation: "May 2028",
          creditsRequired: null,
        },
        schoolDates: [
          { date: "2027-01-27", endDate: null, title: "Add/drop ends" },
          { date: "2027-03-13", endDate: "2027-03-21", title: "Spring break" },
        ],
      }),
    );
    expect(brief).toContain("About the student: studies at Babson College; major or concentration: Finance;");
    expect(brief).toContain("## School dates coming up");
    expect(brief).toMatch(/Jan 27, 2027: Add\/drop ends/);
    expect(brief).toMatch(/Mar 13, 2027 to Mar 21: Spring break/);
  });

  it("leaves both out when there is nothing to say", () => {
    const brief = buildBrief(briefInput());
    expect(brief).not.toContain("About the student");
    expect(brief).not.toContain("School dates coming up");
  });
});

describe("buildBrief focus course", () => {
  it("says which course the student is looking at", () => {
    const c = courses[1];
    expect(buildBrief(briefInput({ focusCourseId: c.id }))).toContain(`The student is looking at ${c.code}`);
    expect(buildBrief(briefInput({ focusCourseId: "nope" }))).not.toContain("is looking at");
  });
});

describe("coach prompt and reply markers", () => {
  it("tells the model to derive answers and to offer the math", () => {
    const p = chatSystemPrompt("FACTS");
    expect(p).toContain("FACT SHEET");
    expect(p).toContain("[[math]]");
    expect(p).toContain("[[next]]");
  });
  it("points to the Files page when a school document is missing", () => {
    const p = chatSystemPrompt("FACTS");
    expect(p).toContain("Files page");
    expect(p).toContain("never fill a gap with what colleges usually do");
  });
  it("strips the markers and returns the math flag and follow-ups", () => {
    const r = parseReply("You need **84%**.\n[[math]]\n[[next]]\nWhat if I skip the quiz?\n- Study plan?\n");
    expect(r.text).toBe("You need **84%**.");
    expect(r.hasMath).toBe(true);
    expect(r.followUps).toEqual(["What if I skip the quiz?", "Study plan?"]);
  });
  it("hides a half-arrived marker while streaming", () => {
    expect(parseReply("Do the quiz first. [[ma").text).toBe("Do the quiz first.");
    expect(parseReply("Plain answer.").hasMath).toBe(false);
  });
  it("lists what is due soon across courses with hours", () => {
    const brief = buildBrief(briefInput({ now: at(8) }));
    expect(brief).toContain("## Due in the next 14 days");
    expect(brief).toContain("OVERDUE");
    expect(brief).toContain("Total estimated work in this window");
  });
});

describe("Gemini stream parsing", () => {
  it("splits complete events and keeps the unfinished rest", () => {
    const { events, rest } = splitSseEvents('data: {"a":1}\r\n\r\ndata: {"b":2}\n\ndata: {"c"');
    expect(events).toEqual(['{"a":1}', '{"b":2}']);
    expect(rest).toBe('data: {"c"');
  });
  it("reads text and finish reasons, skipping thought parts", () => {
    const chunk = parseStreamChunk(
      JSON.stringify({
        candidates: [{ finishReason: "STOP", content: { parts: [{ text: "hm", thought: true }, { text: "Hi" }] } }],
      }),
    );
    expect(chunk).toEqual({ text: "Hi", finishReason: "STOP", blocked: false });
    expect(parseStreamChunk("not json")).toBeNull();
    expect(parseStreamChunk(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }))?.blocked).toBe(true);
  });
});

describe("toTurns", () => {
  it("maps roles, joins back-to-back messages and starts with the student", () => {
    const turns = toTurns(
      [
        { role: "assistant", content: "stray" },
        { role: "user", content: "a" },
        { role: "user", content: "b" },
        { role: "assistant", content: "c" },
      ],
      "d",
    );
    expect(turns).toEqual([
      { role: "user", text: "a\n\nb" },
      { role: "model", text: "c" },
      { role: "user", text: "d" },
    ]);
  });
});

describe("parseBlocks", () => {
  it("reads paragraphs, lists and tables", () => {
    const blocks = parseBlocks(
      "You need **92%**.\n\n- Exam 2: 20%\n- Final: 30%\n\n1. First\n2. Second\n\n| Letter | Need |\n|---|---|\n| A | 95% |\n| B | 80% |",
    );
    expect(blocks).toEqual([
      { kind: "p", text: "You need **92%**." },
      { kind: "ul", items: ["Exam 2: 20%", "Final: 30%"] },
      { kind: "ol", items: ["First", "Second"] },
      {
        kind: "table",
        head: ["Letter", "Need"],
        rows: [
          ["A", "95%"],
          ["B", "80%"],
        ],
      },
    ]);
  });
  it("drops heading marks and never produces HTML", () => {
    expect(parseBlocks("## Title\n<b>x</b>")).toEqual([{ kind: "p", text: "Title <b>x</b>" }]);
  });
});

describe("care for a student in distress", () => {
  it("puts the support contacts in the fact sheet only when there are some", () => {
    expect(buildBrief(briefInput({ supportResources: "Call the counselling centre: 555-0100." }))).toContain(
      "## Support contacts",
    );
    expect(buildBrief(briefInput({ supportResources: "Call the counselling centre: 555-0100." }))).toContain(
      "555-0100",
    );
    expect(buildBrief(briefInput())).not.toContain("## Support contacts");
  });

  it("tells the model to put care before grades, without diagnosing, and to offer to keep helping", async () => {
    const { chatSystemPrompt } = await import("./lib/prompt");
    const prompt = chatSystemPrompt("sheet");
    expect(prompt).toContain("Care comes before grades");
    expect(prompt).toContain("do not diagnose");
    expect(prompt).toContain("988");
    expect(prompt).toContain("keep helping with their coursework");
  });
});

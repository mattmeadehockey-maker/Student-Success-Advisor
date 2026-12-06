import { beforeEach, describe, expect, it } from "vitest";
import { ymdInTz } from "@/shared/lib/dates";
import { openDb, type Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import type { MessagesClient } from "@/features/courses/syllabus/extract";
import { at, course, FIXTURE_START, FIXTURE_TIME_ZONE, type ItemSpec } from "@/shared/stats/test-fixtures";
import { generatePlan, isStale, loadSavedPlan, savePlan } from "./snapshots";
import type { PlanInputs } from "./signals";
import { latestSnapshot, saveSnapshot } from "./store";

let db: Db;
let a: string;
let b: string;

beforeEach(() => {
  db = openDb(":memory:");
  a = db.insert(students).values({ name: "A" }).returning().get().id;
  b = db.insert(students).values({ name: "B" }).returning().get().id;
});

/** Busy weeks cost points, so the engine has something to recommend. */
function inputs(extra: Partial<PlanInputs> = {}): PlanInputs {
  const now = at(10, 3);
  const items: ItemSpec[] = [
    ...[95, 96, 94, 97, 95, 96].map((percent, i): ItemSpec => ({
      title: `Homework ${i + 1}`,
      category: "Homework",
      percent,
      week: 2 + i,
    })),
    { title: "Exam A", category: "Exams", percent: 70, week: 8 },
    { title: "Exam B", category: "Exams", percent: 68, week: 8 },
    { title: "Exam C", category: "Exams", percent: 72, week: 9 },
    { title: "Exam D", category: "Exams", percent: 70, week: 9 },
    { title: "Exam E", category: "Exams", percent: null, week: 11 },
    { title: "Exam F", category: "Exams", percent: null, week: 11 },
    { title: "Report", category: "Homework", percent: null, week: 11 },
  ];
  return {
    now,
    today: ymdInTz(now, FIXTURE_TIME_ZONE),
    timeZone: FIXTURE_TIME_ZONE,
    courses: [
      course("c1", "ABC 100", "#111", {
        credits: 3,
        categories: [
          { name: "Homework", weight: 50 },
          { name: "Exams", weight: 50 },
        ],
        items,
      }),
    ],
    semesterStart: FIXTURE_START,
    scaleRows: [...DEFAULT_SCALE_ROWS],
    examDates: [],
    examKeyDates: [],
    journal: [],
    ...extra,
  };
}

/** A stand-in for Claude that rewrites every card with the given function. */
function claudeStub(rewrite: (ref: string, draft: { action: string; why: string }) => { action: string; why: string }) {
  const calls: unknown[] = [];
  const client = {
    messages: {
      parse: async (req: { messages: { content: string }[] }) => {
        calls.push(req);
        const text = req.messages[0].content;
        const json = JSON.parse(text.slice(text.indexOf("[\n")));
        return {
          stop_reason: "end_turn",
          parsed_output: {
            focus: "This week, get a head start.",
            cards: json.map((c: { ref: string; draft_action: string; draft_why: string }) => ({
              ref: c.ref,
              ...rewrite(c.ref, { action: c.draft_action, why: c.draft_why }),
            })),
          },
        };
      },
    },
  } as unknown as MessagesClient;
  return { client, calls };
}

const NONE = { skipKeys: new Set<string>() };

describe("generatePlan", () => {
  it("uses the template sentences without a Claude key", async () => {
    const r = await generatePlan(inputs(), NONE);
    expect(r.writer).toBe("template");
    expect(r.note).toBeNull();
    expect(r.plan.week.length).toBeGreaterThan(0);
  });

  it("uses Claude's wording when it passes the checks, and keeps everything else the same", async () => {
    const template = await generatePlan(inputs(), NONE);
    const { client, calls } = claudeStub((_ref, d) => ({ action: `Heads up: ${d.action}`, why: d.why }));
    const r = await generatePlan(inputs(), { ...NONE, claude: { client, model: "m" } });
    expect(calls).toHaveLength(1); // one request covers every card
    expect(r.writer).toBe("claude");
    expect(r.plan.week[0].text).toBe(`Heads up: ${template.plan.week[0].text}`);
    expect(r.plan.focus).toBe("This week, get a head start.");
    // Same cards, same order, same numbers, same dates: only the words differ.
    const strip = (cs: typeof template.plan.week) => cs.map((c) => ({ ...c, text: "", why: "" }));
    expect(strip(r.plan.week)).toEqual(strip(template.plan.week));
    expect(r.plan.examPrep).toEqual(template.plan.examPrep);
    expect(r.plan.classTargets).toEqual(template.plan.classTargets);
  });

  it("falls back to the template for a card whose wording invents a number", async () => {
    const template = await generatePlan(inputs(), NONE);
    const { client } = claudeStub((ref, d) =>
      ref === "c1" ? { action: d.action, why: "Busy weeks cost you 99 pts." } : d,
    );
    const r = await generatePlan(inputs(), { ...NONE, claude: { client, model: "m" } });
    expect(r.plan.week[0].why).toBe(template.plan.week[0].why);
    expect(r.writer).toBe("claude"); // the other cards were reworded
  });

  it("falls back to every template sentence when the call fails", async () => {
    const template = await generatePlan(inputs(), NONE);
    const client = {
      messages: {
        parse: async () => {
          throw new Error("network down sk-ant-SECRET");
        },
      },
    } as unknown as MessagesClient;
    const r = await generatePlan(inputs(), { ...NONE, claude: { client, model: "m" } });
    expect(r.plan).toEqual(template.plan);
    expect(r.writer).toBe("template");
    expect(r.note).not.toContain("SECRET");
  });

  it("leaves out recommendations marked not useful", async () => {
    const first = (await generatePlan(inputs(), NONE)).plan.week[0];
    const r = await generatePlan(inputs(), { skipKeys: new Set([first.key]) });
    expect(r.plan.week.map((c) => c.key)).not.toContain(first.key);
  });
});

describe("saving and loading", () => {
  it("saves one snapshot per time frame and reads the same plan back", async () => {
    const i = inputs();
    const g = await generatePlan(i, NONE);
    savePlan(db, a, i, g, "m", i.now);
    const saved = loadSavedPlan(db, a)!;
    expect(saved.plan).toEqual(JSON.parse(JSON.stringify(g.plan)));
    expect(saved.writer).toBe("template");
    expect(saved.generatedAt).toEqual(i.now);
    expect(latestSnapshot(db, a, "week")!.periodKey).toBe(saved.state!.week);
    expect(latestSnapshot(db, a, "semester")!.periodKey).toBe(FIXTURE_START);
  });

  it("records the model only when Claude's wording was used", async () => {
    const i = inputs();
    const { client } = claudeStub((_r, d) => d);
    savePlan(
      db,
      a,
      i,
      await generatePlan(i, { ...NONE, claude: { client, model: "claude-test" } }),
      "claude-test",
      i.now,
    );
    expect(latestSnapshot(db, a, "week")).toMatchObject({ writer: "claude", model: "claude-test" });
    savePlan(db, a, i, await generatePlan(i, NONE), "claude-test", new Date(i.now.getTime() + 1000));
    expect(latestSnapshot(db, a, "week")).toMatchObject({ writer: "template", model: null });
  });

  it("is null until all three time frames are saved, and when the saved shape isn't readable", async () => {
    expect(loadSavedPlan(db, a)).toBeNull();
    saveSnapshot(db, a, {
      timeFrame: "week",
      periodKey: "x",
      inputHash: "h",
      signals: {},
      candidates: [],
      recommendations: { cards: [] },
      writer: "template",
      model: null,
    });
    expect(loadSavedPlan(db, a)).toBeNull();
    const i = inputs();
    savePlan(db, a, i, await generatePlan(i, NONE), null);
    expect(loadSavedPlan(db, a)).not.toBeNull();
    saveSnapshot(
      db,
      a,
      {
        timeFrame: "month",
        periodKey: "x",
        inputHash: "h",
        signals: {},
        candidates: [],
        recommendations: "garbage",
        writer: "template",
        model: null,
      },
      new Date(Date.now() + 60_000),
    );
    expect(loadSavedPlan(db, a)).toBeNull();
  });

  it("never shows one student's plan to another", async () => {
    const i = inputs();
    savePlan(db, a, i, await generatePlan(i, NONE), null);
    expect(loadSavedPlan(db, b)).toBeNull();
  });
});

describe("isStale", () => {
  it("is true with no saved plan, false right after saving, true in a new week", async () => {
    const i = inputs();
    expect(isStale(null, i)).toBe(true);
    savePlan(db, a, i, await generatePlan(i, NONE), null, i.now);
    const saved = loadSavedPlan(db, a);
    expect(isStale(saved, i)).toBe(false);
    const nextWeek = inputs({ now: at(11, 1), today: ymdInTz(at(11, 1), FIXTURE_TIME_ZONE) });
    expect(isStale(saved, nextWeek)).toBe(true);
  });
});

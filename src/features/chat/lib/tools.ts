/**
 * Calculations the Advisor can ask for instead of doing arithmetic itself: the grade engine's own what-if, needed
 * average and best-possible-grade functions, exposed as Gemini tools. Pure: takes the semester's courses, returns text.
 */

import { gpaRange, projectSemester } from "@/features/progress/lib/gpa-range";
import { whatIfGpa } from "@/features/progress/lib/gpa-insight";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";
import type { GradeScaleRow } from "@/shared/gpa";
import { currentGrade, highestReachable, remainingItems, requiredAverage, whatIf } from "@/shared/grades";
import { paceProjection } from "@/shared/grades/insights";
import type { GradeScaleEntry } from "@/shared/grades";
import { formatDay, ymdInTz } from "@/shared/lib/dates";
import type { StatsCourse } from "@/shared/stats/types";

export interface ToolDeclaration {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, unknown>; required: string[] };
}

const COURSE = { type: "string", description: "The course code or name the student means, e.g. 'CHEM 201'." };

export const TOOLS: ToolDeclaration[] = [
  {
    name: "course_status",
    description:
      "Current grade, the highest letter still reachable, and how many items remain for one course. Use for 'where do I stand' or 'what is the best I can do'.",
    parameters: { type: "object", properties: { course: COURSE }, required: ["course"] },
  },
  {
    name: "required_average",
    description:
      "The average percent needed on ALL remaining work in a course to finish at a target letter or percent. Use for 'what do I need to get an A'.",
    parameters: {
      type: "object",
      properties: {
        course: COURSE,
        target: { type: "string", description: "A letter ('B+') or a percent ('90')." },
      },
      required: ["course", "target"],
    },
  },
  {
    name: "what_if",
    description:
      "The course grade if specific assignments score given percents. Other remaining work is assumed at the student's own pace unless rest_percent says otherwise. Use for 'what if I get 70 on the final'.",
    parameters: {
      type: "object",
      properties: {
        course: COURSE,
        scores: {
          type: "array",
          description: "Hypothetical scores.",
          items: {
            type: "object",
            properties: {
              item: { type: "string", description: "Part of the assignment's title, e.g. 'final'." },
              percent: { type: "number", description: "Score as a percent, 0 to 100." },
            },
            required: ["item", "percent"],
          },
        },
        rest_percent: { type: "number", description: "Optional percent for every other remaining item." },
      },
      required: ["course", "scores"],
    },
  },
  {
    name: "gpa_what_if",
    description:
      "The semester GPA if given courses finish at given letters (courses not mentioned count at their current letter). Use for 'what if I get a B in X' or 'what GPA if I get all As'.",
    parameters: {
      type: "object",
      properties: {
        letters: {
          type: "array",
          description: "Course and the letter it would finish at.",
          items: {
            type: "object",
            properties: { course: COURSE, letter: { type: "string", description: "A letter such as 'B+'." } },
            required: ["course", "letter"],
          },
        },
      },
      required: ["letters"],
    },
  },
  {
    name: "drop_effect",
    description:
      "Which items a course's drop-lowest rules drop right now, and how much that raises the current grade. Use for 'does the lowest quiz get dropped' or 'how much do drops help me'.",
    parameters: { type: "object", properties: { course: COURSE }, required: ["course"] },
  },
  {
    name: "next_due",
    description:
      "The next work due, soonest first, across all courses or for one course. Use for 'what is due next' or 'what is due this week'.",
    parameters: {
      type: "object",
      properties: {
        course: { type: "string", description: "Optional course code or name; leave out for all courses." },
        count: { type: "number", description: "How many items, 1 to 10 (default 5)." },
      },
      required: [],
    },
  },
  {
    name: "semester_projection",
    description:
      "Where this semester's GPA could end: a low, likely and high case, and the GPA if every goal letter is reached. Use for 'what will my GPA be' or 'how high or low could my GPA go'.",
    parameters: { type: "object", properties: {}, required: [] },
  },
];

/** What the semester-wide tools need besides the courses. */
export interface ToolContext {
  now: Date;
  timeZone: string;
  /** The student's letter cutoffs and GPA points. */
  scaleRows: readonly GradeScaleRow[];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const pct = (p: number | null | undefined) => (p === null || p === undefined ? "n/a" : `${p.toFixed(2)}%`);

function findCourse(courses: readonly StatsCourse[], ref: unknown): StatsCourse | string {
  const q = norm(String(ref ?? ""));
  if (!q) return "No course was named.";
  const hits = courses.filter((c) => norm(c.code).includes(q) || q.includes(norm(c.code)) || norm(c.name).includes(q));
  if (hits.length === 1) return hits[0];
  if (hits.length === 0)
    return `No course matches "${String(ref)}". Courses: ${courses.map((c) => c.code).join(", ")}.`;
  return `More than one course matches "${String(ref)}": ${hits.map((c) => c.code).join(", ")}. Ask which.`;
}

/** The assignment a name points at: an exact title first, then a partial match, preferring work not yet graded. */
function findItem(items: StatsCourse["items"], key: string) {
  if (!key) return undefined;
  const exact = items.filter((i) => norm(i.title) === key);
  const pool = exact.length ? exact : items.filter((i) => norm(i.title).includes(key));
  return pool.find((i) => i.score === null) ?? pool[0];
}

function targetPercent(
  scale: readonly GradeScaleEntry[],
  target: unknown,
): { percent: number; label: string } | string {
  const t = String(target ?? "").trim();
  const asNumber = Number(t.replace("%", ""));
  if (t && Number.isFinite(asNumber)) return { percent: asNumber, label: `${asNumber}%` };
  const row = scale.find((e) => e.letter.toLowerCase() === t.toLowerCase());
  return row
    ? { percent: row.minPercent, label: `${row.letter} (${row.minPercent}%+)` }
    : `"${t}" is not a letter on this course's scale.`;
}

const gpa = (n: number | null) => (n === null ? "n/a" : n.toFixed(2));

function gpaWhatIf(args: Record<string, unknown>, courses: readonly StatsCourse[], ctx: ToolContext): string {
  const picks = new Map<string, string>();
  const problems: string[] = [];
  const asked = Array.isArray(args.letters) ? (args.letters as { course?: unknown; letter?: unknown }[]) : [];
  for (const a of asked) {
    const c = findCourse(courses, a.course);
    const letter = String(a.letter ?? "").trim();
    if (typeof c === "string") problems.push(c);
    else if (!ctx.scaleRows.some((r) => r.letter.toLowerCase() === letter.toLowerCase()))
      problems.push(`"${letter}" is not a letter on the GPA scale`);
    else picks.set(c.id, ctx.scaleRows.find((r) => r.letter.toLowerCase() === letter.toLowerCase())!.letter);
  }
  if (picks.size === 0) return `Nothing to calculate${problems.length ? ` (${problems.join("; ")})` : ""}.`;
  const rows = courses.map((c) => ({
    credits: c.final?.gradeType === "letter" && c.final.grade ? c.final.credits : (c.gradedCredits ?? 0),
    letter: picks.get(c.id) ?? (c.final?.gradeType === "letter" ? c.final.grade : currentGrade(c.input).letter),
  }));
  const base = whatIfGpa(
    rows.map((r, i) => ({ ...r, letter: picks.has(courses[i].id) ? currentGrade(courses[i].input).letter : r.letter })),
    ctx.scaleRows,
    { credits: 0, qualityPoints: 0 },
  );
  const result = whatIfGpa(rows, ctx.scaleRows, { credits: 0, qualityPoints: 0 });
  const used = courses
    .filter((c) => picks.has(c.id))
    .map((c) => `${c.code} at ${picks.get(c.id)}`)
    .join(", ");
  return `Semester GPA if ${used} (other courses at their current letters): ${gpa(result.semester)}, against ${gpa(base.semester)} with every course at its current letter. Counts only courses with credits and a letter.${problems.length ? ` Not matched: ${problems.join("; ")}.` : ""}`;
}

function nextDue(args: Record<string, unknown>, courses: readonly StatsCourse[], ctx: ToolContext): string {
  let pool = courses;
  if (args.course !== undefined && String(args.course).trim()) {
    const c = findCourse(courses, args.course);
    if (typeof c === "string") return c;
    pool = [c];
  }
  const count = Math.max(1, Math.min(10, Math.round(Number(args.count) || 5)));
  const due = pool
    .flatMap((c) =>
      c.items
        .filter((i) => i.dueAt && i.dueAt >= ctx.now && i.score === null && i.status !== "excused")
        .map((i) => ({ course: c, item: i })),
    )
    .sort((a, b) => a.item.dueAt!.getTime() - b.item.dueAt!.getTime())
    .slice(0, count);
  if (due.length === 0) return "Nothing with a due date is coming up.";
  return (
    "Next due: " +
    due
      .map(({ course, item }) => `${course.code} ${item.title} (${formatDay(ymdInTz(item.dueAt!, ctx.timeZone))})`)
      .join("; ") +
    "."
  );
}

function dropEffect(course: StatsCourse): string {
  const withDrops = currentGrade(course.input);
  const rules = course.input.categories.filter((c) => c.dropLowest > 0);
  if (rules.length === 0) return `${course.code}: no category drops any items.`;
  const without = currentGrade({
    ...course.input,
    categories: course.input.categories.map((c) => ({ ...c, dropLowest: 0 })),
  });
  const title = (id: string) => course.items.find((i) => i.id === id)?.title ?? "an item";
  const parts = rules.map((r) => {
    const dropped = withDrops.categories.find((c) => c.categoryId === r.id)?.droppedItemIds ?? [];
    return `${r.name} drops its lowest ${r.dropLowest}${dropped.length ? ` (right now: ${dropped.map(title).join(", ")})` : " (nothing is dropped yet)"}`;
  });
  const gain = withDrops.percent !== null && without.percent !== null ? withDrops.percent - without.percent : null;
  return `${course.code}: ${parts.join("; ")}. Current grade ${pct(withDrops.percent)} with the drops, ${pct(without.percent)} without${gain === null ? "" : ` (the drops add ${gain.toFixed(1)} points)`}.`;
}

function semesterProjection(courses: readonly StatsCourse[], ctx: ToolContext): string {
  const range = gpaRange(projectSemester(courses, ctx.scaleRows));
  if (!range) return "No course has credits and a grade yet, so there is no GPA to project.";
  return `Semester GPA: low ${gpa(range.low)}, likely ${gpa(range.likely)}, high ${gpa(range.high)}${range.goal === null ? "" : `; ${gpa(range.goal)} if every goal is met`}. Likely = remaining work at the usual score for that kind of work; low = at the lowest score so far; high = 100%.`;
}

/** Runs one tool. Always returns text for the model, never throws. */
export function runTool(
  name: string,
  args: Record<string, unknown>,
  courses: readonly StatsCourse[],
  ctx: ToolContext = { now: new Date(), timeZone: "UTC", scaleRows: [] },
): string {
  try {
    if (name === "gpa_what_if") return gpaWhatIf(args, courses, ctx);
    if (name === "next_due") return nextDue(args, courses, ctx);
    if (name === "semester_projection") return semesterProjection(courses, ctx);
    const course = findCourse(courses, args.course);
    if (typeof course === "string") return course;
    const scale = course.input.scale ?? DEFAULT_GRADE_SCALE;

    if (name === "course_status") {
      const cur = currentGrade(course.input);
      const best = highestReachable(course.input);
      const left = remainingItems(course.input).length;
      return [
        `${course.code}: current grade ${pct(cur.percent)}${cur.letter ? ` (${cur.letter})` : ""}; ${left} item(s) not yet graded.`,
        best.letter
          ? `Best reachable final: ${best.letter} (ceiling ${pct(best.ceilingPercent)} if every remaining item is 100%)${best.requiredPercent ? `, needing ${pct(best.requiredPercent)} on the rest` : ""}.`
          : "No letter is reachable.",
      ].join(" ");
    }

    if (name === "drop_effect") return dropEffect(course);

    if (name === "required_average") {
      const t = targetPercent(scale, args.target);
      if (typeof t === "string") return t;
      const r = requiredAverage(course.input, t.percent);
      if (r.status === "locked") return `${course.code}: ${t.label} is already locked in.`;
      if (r.status === "impossible")
        return `${course.code}: ${t.label} is out of reach (best possible final ${pct(r.ceilingPercent)}).`;
      return `${course.code}: to finish at ${t.label} you need an average of ${pct(r.requiredPercent)} on the ${r.remainingItemIds.length} remaining item(s) (best possible final ${pct(r.ceilingPercent)}).`;
    }

    if (name === "what_if") {
      const overrides: Record<string, number> = {};
      const used: string[] = [];
      const problems: string[] = [];
      const scores = Array.isArray(args.scores) ? (args.scores as { item?: unknown; percent?: unknown }[]) : [];
      for (const s of scores) {
        const key = norm(String(s.item ?? ""));
        const percent = Number(s.percent);
        const item = findItem(course.items, key);
        if (!item || !Number.isFinite(percent)) {
          problems.push(`couldn't match "${String(s.item)}"`);
          continue;
        }
        overrides[item.id] = (percent / 100) * item.pointsPossible;
        used.push(`${item.title} at ${percent}%`);
      }
      const rest = args.rest_percent === undefined ? null : Number(args.rest_percent);
      let basis = "";
      if (rest !== null && Number.isFinite(rest)) {
        for (const item of remainingItems(course.input))
          if (!(item.id in overrides)) overrides[item.id] = (rest / 100) * item.pointsPossible;
        used.push(`all other remaining work at ${rest}%`);
      } else {
        // Work the student did not mention is assumed at their own pace for that kind of work, not at zero: a "what if
        // I get 90 on the final" answer that quietly counted every other open item as 0 would be far too low.
        const pace = paceProjection(course.input).assumedPercent;
        let filled = 0;
        let unfilled = 0;
        for (const item of remainingItems(course.input)) {
          if (item.id in overrides) continue;
          const p = pace[item.id];
          if (p === undefined) unfilled++;
          else {
            overrides[item.id] = (p / 100) * item.pointsPossible;
            filled++;
          }
        }
        if (filled > 0)
          basis = ` Other remaining work is assumed at the student's own pace for that kind of work (${filled} item(s)).`;
        if (unfilled > 0)
          basis += ` ${unfilled} remaining item(s) have no graded work to base a pace on and count as 0, so treat the result as a floor.`;
      }
      if (used.length === 0)
        return `${course.code}: nothing to calculate${problems.length ? ` (${problems.join("; ")})` : ""}.`;
      const r = whatIf(course.input, overrides);
      return `${course.code} if ${used.join(", ")}: final grade ${pct(r.final.percent)}${r.final.letter ? ` (${r.final.letter})` : ""}.${basis}${problems.length ? ` Not matched: ${problems.join("; ")}.` : ""}`;
    }
    return `Unknown tool ${name}.`;
  } catch {
    return "That calculation failed.";
  }
}

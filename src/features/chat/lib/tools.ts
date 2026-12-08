/**
 * Calculations the Advisor can ask for instead of doing arithmetic itself: the grade engine's own what-if, needed
 * average and best-possible-grade functions, exposed as Gemini tools. Pure: takes the semester's courses, returns text.
 */

import { DEFAULT_GRADE_SCALE } from "@/shared/config";
import { currentGrade, highestReachable, remainingItems, requiredAverage, whatIf } from "@/shared/grades";
import type { GradeScaleEntry } from "@/shared/grades";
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
      "The course grade if specific assignments score given percents (and optionally everything else remaining scores rest_percent). Use for 'what if I get 70 on the final'.",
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
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const pct = (p: number | null | undefined) => (p === null || p === undefined ? "n/a" : `${p.toFixed(1)}%`);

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

/** Runs one tool. Always returns text for the model, never throws. */
export function runTool(name: string, args: Record<string, unknown>, courses: readonly StatsCourse[]): string {
  try {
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
      if (rest !== null && Number.isFinite(rest)) {
        for (const item of remainingItems(course.input))
          if (!(item.id in overrides)) overrides[item.id] = (rest / 100) * item.pointsPossible;
        used.push(`all other remaining work at ${rest}%`);
      }
      if (used.length === 0)
        return `${course.code}: nothing to calculate${problems.length ? ` (${problems.join("; ")})` : ""}.`;
      const r = whatIf(course.input, overrides);
      return `${course.code} if ${used.join(", ")}: final grade ${pct(r.final.percent)}${r.final.letter ? ` (${r.final.letter})` : ""}. Unmentioned remaining items count as 0 in that final, so it is a floor unless "rest" was given.${problems.length ? ` Not matched: ${problems.join("; ")}.` : ""}`;
    }
    return `Unknown tool ${name}.`;
  } catch {
    return "That calculation failed.";
  }
}

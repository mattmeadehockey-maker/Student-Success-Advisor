/**
 * Everything the demo's "first minute" intro needs for the sample student, gathered on the server from the same
 * functions the course page, the GPA tab and the Advisor use. Nothing here works out a grade: the numbers the visitor
 * sees come from `buildHook`, `compareScenario` and `whatIfGpa` (run in the browser from this plain data), and the
 * answer comes from `demoAnswer`, which never calls Gemini.
 */

import "server-only";
import { chatContext } from "@/features/chat/data/context";
import { demoAnswer } from "@/features/chat/lib/demo-answer";
import { getCourseBundles, loadSemesterGroups, type SemesterCourseCard } from "@/shared/data/courses";
import { studentScale } from "@/shared/data/gpa-store";
import { db } from "@/shared/db/client";
import { toGradeInput } from "@/shared/db/mappers";
import type { Student } from "@/shared/db/schema";
import { pointsFor, type GradeScaleRow } from "@/shared/gpa";
import { currentGrade, isPassTarget, workingTarget, type CourseGradeInput } from "@/shared/grades";
import { buildHook, type HookCourse } from "../lib/hook";

/** The one tap-to-ask question. It must match a branch of `demoAnswer` (the "this week" one, built on next_due). */
export const INTRO_QUESTION = "What should I focus on this week?";

export interface IntroData {
  hook: { sentence: string; code: string; goal: string };
  slider: {
    itemId: string;
    itemTitle: string;
    live: CourseGradeInput;
    /** Where the slider starts: today's grade in the course, to the nearest percent. */
    start: number;
    courseHref: string;
  };
  gpa: {
    rows: GradeScaleRow[];
    /** The other courses of the semester, each at where it is likely to finish. */
    others: { credits: number; letter: string | null }[];
    /** This course's credits (null when not graded for credit, then the GPA is left out). */
    credits: number | null;
    before: { credits: number; qualityPoints: number };
  };
  /** Grading rules the grade can't calculate, as the course page lists them. */
  unmodeledRules: string[];
  question: string;
  answer: string;
}

export async function loadIntro(student: Student): Promise<IntroData | null> {
  const bundles = await getCourseBundles(student.id);
  const lives = bundles.map((b) => ({ bundle: b, live: toGradeInput(b) }));
  const hookCourses: HookCourse[] = lives.map(({ bundle, live }) => ({
    code: bundle.displayName ?? bundle.code,
    live,
    goal: bundle.targetGrade ? workingTarget(bundle.targetGrade, live.scale?.[0]?.letter) : null,
  }));
  const titles = new Map<string, string>();
  for (const { bundle, live } of lives) {
    const category = new Map(live.categories.map((c) => [c.id, c.name]));
    for (const a of bundle.assignments) titles.set(a.id, a.title);
    // A weighted category with no work yet stands in as one open score named for the category.
    for (const i of live.items)
      if (!titles.has(i.id)) titles.set(i.id, (i.categoryId && category.get(i.categoryId)) || "Score");
  }
  const hook = buildHook(hookCourses, titles);
  if (!hook) return null;
  const at = hookCourses.findIndex((c) => c.code === hook.code);
  const { bundle, live } = lives[at];

  // The GPA, set up the way the GPA tab's "Try different letters" is: the newest semester's courses at their likely
  // letters, on top of what is already finished.
  const { gpa, groups } = await loadSemesterGroups(student);
  const rows = studentScale(db, student.id);
  const newest = (groups.find((g) => g.semester.id === gpa.latest?.semesterId)?.cards ?? []) as SemesterCourseCard[];
  const others = newest
    .filter((c) => c.id !== bundle.id && !isPassTarget(c.targetGrade) && (c.gradedCredits ?? 0) > 0 && !c.final)
    .map((c) => ({ credits: c.gradedCredits as number, letter: c.pace.letter ?? c.current.letter }));
  const before = { credits: gpa.completed.credits, qualityPoints: gpa.completed.qualityPoints };
  for (const c of newest) {
    if (!c.final?.grade || isPassTarget(c.targetGrade)) continue;
    const p = pointsFor(rows, c.final.grade);
    if (p !== null && c.final.credits > 0) {
      before.credits += c.final.credits;
      before.qualityPoints += p * c.final.credits;
    }
  }
  const card = newest.find((c) => c.id === bundle.id);

  const { brief } = await chatContext(student, undefined);
  const start = currentGrade(live).percent;
  return {
    hook: { sentence: hook.sentence, code: hook.code, goal: hook.goal },
    slider: {
      itemId: hook.itemId,
      itemTitle: hook.itemTitle,
      live,
      start: Math.min(100, Math.max(0, Math.round(start ?? 80))),
      courseHref: `/courses/${bundle.id}`,
    },
    gpa: { rows, others, credits: card?.gradedCredits ?? null, before },
    unmodeledRules: bundle.gradeRules.map((r) => r.description),
    question: INTRO_QUESTION,
    answer: demoAnswer(INTRO_QUESTION, brief),
  };
}

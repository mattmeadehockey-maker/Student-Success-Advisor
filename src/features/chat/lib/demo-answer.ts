/**
 * The Advisor's answer in the demo, where there is no Gemini key: worked out from the demo student's own numbers with the
 * same calculators the real Advisor uses, so what it says is true of the sample data. Pure.
 */

import { runTool } from "./tools";
import type { BriefInput } from "./brief";
import type { StatsCourse } from "@/shared/stats/types";

const SIGN_OFF =
  "\n\n_This is a sample answer, worked out from the demo's made-up grades. With your own account the Advisor answers any question the same way, from your real grades and syllabi._";

function findCourseCode(question: string, courses: readonly StatsCourse[]): string | null {
  const q = question.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return courses.find((c) => q.includes(c.code.toLowerCase().replace(/[^a-z0-9]+/g, "")))?.code ?? null;
}

export function demoAnswer(
  question: string,
  brief: Pick<BriefInput, "courses" | "now" | "timeZone" | "scaleRows">,
): string {
  const ctx = { now: brief.now, timeZone: brief.timeZone, scaleRows: brief.scaleRows };
  const run = (name: string, args: Record<string, unknown> = {}) => runTool(name, args, brief.courses, ctx);
  const q = question.toLowerCase();
  const code = findCourseCode(question, brief.courses);

  // What students ask an advising office comes first: requirements, class choice, add/drop, pass/fail. These are
  // worked out from a made-up degree plan and handbook, and say so.
  if (/graduat|degree|requirement|concentration|still need|major/.test(q) && !/\bto get an? [a-f]/.test(q)) {
    return `**You have 14 of 20 requirements done, and six left: two concentration courses, one writing-intensive course and three electives.**

From your **degree plan (sample)**:

| Requirement | Done | Still needed |
| --- | --- | --- |
| Core | 8 of 10 | Statistics, Capstone |
| Concentration | 3 of 5 | Two concentration courses |
| Electives | 3 of 6 | Three electives, one writing-intensive |

That is 18 credits, so three more semesters at a normal load, or two with one summer course.

**Next step:** ask me which classes to take next semester and I will build a balanced list.${SIGN_OFF}`;
  }
  if (/next (semester|term)|which classes|what (classes|courses)|register|registration|schedule|take next/.test(q)) {
    return `**Take four classes next semester, 15 credits: one concentration course, Statistics, one elective and the writing-intensive course.**

- **Concentration:** the one that unlocks the other, so your last semester is not stuck waiting on it.
- **Statistics (core):** it is a prerequisite for the Capstone you need before you graduate.
- **Writing-intensive elective:** fills your writing requirement and one elective together.
- **One free elective:** lightens the load; you can swap it for anything that interests you.

This list comes from a made-up degree plan and course catalog. With your own account it uses your real requirements and what you have taken, and when a choice is hard to undo it sends you to your advising office.

**Next step:** open the Degree plan to see the same list by semester.${SIGN_OFF}`;
  }
  if (/add\s*\/?\s*drop|\bdrop\b|\badd\b.*class|withdraw/.test(q) && !/pass\s*\/?\s*fail/.test(q)) {
    return `**You can add or drop a class without a record until the end of the second week; after that a drop becomes a withdrawal on your transcript until the end of week ten.**

From **Student Handbook.pdf (sample)**: "Students may add a course through the end of the first week and drop a course without a W grade through the end of the second week. Withdrawals are allowed through the end of the tenth week with an advisor's approval."

Dropping below full-time can affect financial aid and your graduation timeline, so this is a good moment to talk to a person.

[[do:advisor|dropping a class]]

This answer comes from a made-up handbook. With your own account, your school's real handbook powers it and the Advisor names the file each time.${SIGN_OFF}`;
  }
  const need = q.match(/to get an? ([a-f][+-]?)/i);
  if (code && need) {
    const target = need[1].toUpperCase();
    return `Here is where **${code}** stands, and what it takes.\n\n- ${run("required_average", { course: code, target })}\n- ${run("course_status", { course: code })}\n\nTry the **What-if** panel on the course page to see how a particular score changes this.${SIGN_OFF}`;
  }
  if (code && /slip|going well|momentum|trend/.test(q)) {
    return `Here is **${code}** right now.\n\n- ${run("course_status", { course: code })}\n- ${run("drop_effect", { course: code })}${SIGN_OFF}`;
  }
  if (/pass\s*\/?\s*fail|withdraw|handbook|policy|appeal|\blate\b/.test(q)) {
    return `**Yes, with limits: the sample handbook allows one pass/fail course a semester, outside your concentration.**

From **Student Handbook.pdf (sample)**: "A student may elect pass/fail for one elective course per semester, by the end of the third week. Courses counting toward a concentration must be taken for a letter grade."

This answer comes from a made-up handbook. With your own account, drop your school's real handbook on the **Files** page and the Advisor answers from it, naming the file each time.

**Next step:** ask me about the add/drop deadline, or open Files to see where a handbook goes.${SIGN_OFF}`;
  }
  if (/first|this week|due|work on/.test(q)) {
    return `Here is what is coming up, soonest first.\n\n${run("next_due")}${SIGN_OFF}`;
  }
  if (/gpa|honor|track/.test(q)) {
    return `Here is where your GPA could end this semester.\n\n${run("semester_projection")}\n\nThe **GPA** tab in the Gradebook shows this with your goals.${SIGN_OFF}`;
  }
  const lines = brief.courses.map((c) => `- ${run("course_status", { course: c.code })}`).join("\n");
  return `Here is each course at a glance.\n\n${lines}${SIGN_OFF}`;
}

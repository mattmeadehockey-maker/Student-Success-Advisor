/**
 * The words of each engine email. Every function is pure: it takes the facts and a BuildCtx and returns the email
 * (or null when there is nothing worth saying). Voice: friendly, short, specific. No guilt, no fake urgency, no
 * exclamation marks, the student's first name in the greeting and never in the subject.
 */

import type { Digest } from "@/shared/digest/digest";
import { ceilHundredth } from "@/shared/lib/format";
import { neededText } from "@/features/notifications/due";
import type { DueInput } from "@/features/notifications/due";
import type { Block, Fact } from "@/shared/email/design/blocks";
import { clip, compose, monthDay, weekday } from "./compose";
import type { BuildCtx, BuiltEmail } from "./types";

const pct = (n: number) => `${n.toFixed(2)}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------------------------------------------------------------------------
// Weekly recap

export function recapTip(i: { due: Digest["due"]; belowTarget: { code: string; goal: string }[] }): string | null {
  if (i.due.length >= 4)
    return `A busy one: ${i.due.length} things due. Start with ${i.due[0].course} ${i.due[0].title}, which is due first.`;
  if (i.belowTarget.length > 0)
    return `${i.belowTarget[0].code} is a little under your ${i.belowTarget[0].goal} goal right now. The Advisor can show what it would take to get there.`;
  return null;
}

export function renderWeeklyRecap(ctx: BuildCtx, d: Digest, tip: string | null): BuiltEmail | null {
  if (d.empty) return null;
  const blocks: Block[] = [
    { t: "heading", text: "Your week" },
    { t: "p", text: `Hi ${ctx.firstName}, here's what the week looks like.` },
  ];
  if (d.due.length)
    blocks.push(
      { t: "section", text: "Due this week" },
      {
        t: "facts",
        max: 4,
        items: d.due.map((x): Fact => ({ label: x.course, detail: x.title, value: x.when })),
        moreText: `and ${Math.max(0, d.due.length - 4)} more in your Gradebook`,
      },
    );
  if (d.posted.length)
    blocks.push(
      { t: "section", text: "New scores" },
      {
        t: "facts",
        max: 3,
        items: d.posted.map((x): Fact => ({ label: x.course, detail: x.title, value: `${x.score} of ${x.outOf}` })),
      },
    );
  if (d.moves.length)
    blocks.push(
      { t: "section", text: "How your courses moved" },
      {
        t: "facts",
        max: 3,
        items: d.moves.map((x): Fact => ({
          label: x.course,
          detail: `${x.from === null ? "now" : `${pct(x.from)} to`} ${pct(x.to)}${x.letterChanged ? ", a new letter" : ""}`,
          value: x.letter ?? undefined,
        })),
      },
    );
  if (tip) blocks.push({ t: "p", text: `**Tip:** ${tip}` });
  blocks.push({ t: "button", label: "See your week", url: ctx.link("/gradebook") });

  const letterMove = d.moves.find((m) => m.letterChanged && m.letter);
  const parts = [
    d.due.length ? `${d.due.length} due` : null,
    letterMove
      ? `${letterMove.course} ${letterMove.from !== null && letterMove.to > letterMove.from ? "up" : "now"} ${letterMove.letter}`
      : null,
    !letterMove && d.posted.length ? plural(d.posted.length, "new score") : null,
  ].filter(Boolean);
  const subject = clip(`Your week: ${parts.join(", ")}`);
  return compose(ctx, {
    subject,
    preheader: "What's due, what posted, and how your courses moved.",
    blocks,
    reason: "You get this once a week because you turned on the weekly recap.",
  });
}

// ---------------------------------------------------------------------------
// Welcome and setup

export function renderWelcome(ctx: BuildCtx): BuiltEmail {
  return compose(ctx, {
    subject: "Welcome to Student Success Advisor",
    preheader: "The quickest way to get something out of it.",
    blocks: [
      { t: "heading", text: `Welcome, ${ctx.firstName}` },
      {
        t: "p",
        text: "Your email is confirmed. Student Success Advisor keeps your grades, deadlines and goals in one place, and the Advisor answers questions about them in plain language.",
      },
      {
        t: "facts",
        max: 3,
        items: [
          { label: "Connect your school site", detail: "Grades and due dates fill in on their own." },
          { label: "Add a syllabus", detail: "Weights and dropped scores are read for you." },
          { label: "Ask the Advisor", detail: "\u201CWhat do I need on the final to get a B?\u201D" },
        ],
      },
      { t: "button", label: "Open Student Success Advisor", url: ctx.link("/") },
    ],
    reason: "You're getting this once, because you just made an account.",
  });
}

const STEP_HINT: Record<string, string> = {
  "About you": "Tell us your school and year so the Advisor can be specific.",
  "School site": "Connect Canvas so grades and due dates fill in on their own.",
  Courses: "Check your courses and set a goal for each.",
  "Your files": "Drop your syllabi, transcript and school handbook so the Advisor can use them.",
};

export function renderSetupNudge(ctx: BuildCtx, d: { step: string; done: number; total: number }): BuiltEmail {
  return compose(ctx, {
    subject: clip(`One step left: ${d.step.toLowerCase()}`),
    preheader: "About two minutes, and it picks up where you stopped.",
    blocks: [
      { t: "heading", text: "Pick up where you left off" },
      {
        t: "p",
        text: `Hi ${ctx.firstName}, you're ${d.done} of ${d.total} steps into setting up. The next one takes about two minutes.`,
      },
      { t: "facts", items: [{ label: d.step, detail: STEP_HINT[d.step] ?? "The next step of setup." }] },
      { t: "button", label: "Continue setup", url: ctx.link("/") },
    ],
    reason: "You're getting this because setup isn't finished yet. We'll stop after two reminders.",
  });
}

export function renderSyllabusReview(ctx: BuildCtx, d: { docId: string; name: string }): BuiltEmail {
  return compose(ctx, {
    subject: "Your syllabus is read. Confirm the weights",
    preheader: "A quick check that the grading breakdown is right.",
    blocks: [
      { t: "heading", text: "Your syllabus is ready to review" },
      {
        t: "p",
        text: `Hi ${ctx.firstName}, we've read **${d.name}**. Look over the grading weights and dropped scores, and confirm them so your grade is worked out the way your instructor does it.`,
      },
      { t: "button", label: "Review and confirm", url: ctx.link(`/syllabus/${d.docId}`) },
    ],
    reason: "You're getting this because a syllabus you uploaded is waiting for you to confirm it.",
  });
}

// ---------------------------------------------------------------------------
// Service

export function renderCanvasBroken(ctx: BuildCtx, d: { since: Date | null; timeZone: string }): BuiltEmail {
  const when = d.since ? `since ${monthDay(d.since, d.timeZone)}` : "for a while";
  return compose(ctx, {
    subject: "Your grades stopped updating",
    preheader: "The Canvas connection needs a quick look.",
    blocks: [
      { t: "heading", text: "Your grades stopped updating" },
      {
        t: "p",
        text: `Hi ${ctx.firstName}, your grades haven't synced from Canvas ${when}, so the numbers you see may be out of date. This is usually an expired link and takes a minute to fix.`,
      },
      { t: "button", label: "Fix the connection", url: ctx.link("/settings/canvas") },
    ],
    reason: "You're getting this because the Canvas connection you set up stopped working.",
  });
}

// ---------------------------------------------------------------------------
// Academic

export type Deadline = DueInput["deadlines"][number];

export function renderDeadlineHeadsUp(ctx: BuildCtx, d: { items: Deadline[]; timeZone: string }): BuiltEmail | null {
  const [first] = d.items;
  if (!first) return null;
  const need = first.exam ? neededText(first.needed) : null;
  const short = (n: NonNullable<Deadline["needed"]>) =>
    n.kind === "needs" ? ` you need about ${ceilHundredth(n.percent).toFixed(2)}%` : "";
  const subject = first.exam
    ? clip(
        `${first.course} exam ${weekday(first.dueAt, d.timeZone)}${first.needed ? ` \u2014${short(first.needed) || " you're on track"}` : ""}`,
      )
    : clip(`${first.course}: ${first.title} is due ${weekday(first.dueAt, d.timeZone)}`);
  const blocks: Block[] = [
    { t: "heading", text: first.exam ? "An exam is coming up" : "A big one is due soon" },
    { t: "p", text: `Hi ${ctx.firstName}, here's what's coming up that counts most.` },
    {
      t: "facts",
      max: 3,
      items: d.items.map((x): Fact => ({
        label: x.course,
        detail: `${x.title}${x.share ? ` \u00B7 worth ${Math.round(x.share)}% of your grade` : ""}`,
        value: `${weekday(x.dueAt, d.timeZone)}, ${monthDay(x.dueAt, d.timeZone)}`,
      })),
    },
  ];
  if (need) blocks.push({ t: "p", text: need });
  blocks.push({ t: "button", label: `Open ${first.course}`, url: ctx.link(`/courses/${first.courseId}`) });
  return compose(ctx, {
    subject,
    preheader: "A quick look at what it's worth and what it takes.",
    blocks,
    reason: "You're getting this because a big exam or assignment is coming up.",
  });
}

export interface LetterMove {
  courseId: string;
  code: string;
  from: string;
  to: string;
  up: boolean;
}

export function renderGradeMoved(ctx: BuildCtx, d: { moves: LetterMove[] }): BuiltEmail | null {
  const [first] = d.moves;
  if (!first) return null;
  const subject =
    d.moves.length === 1
      ? clip(`${first.code} moved ${first.up ? "up" : "down"} to a ${first.to}`)
      : `${d.moves.length} of your courses changed letter`;
  const blocks: Block[] = [
    { t: "heading", text: first.up && d.moves.length === 1 ? "Nice, your grade moved up" : "A grade changed" },
    {
      t: "p",
      text:
        d.moves.length === 1 && !first.up
          ? `Hi ${ctx.firstName}, ${first.code} slipped from a ${first.from} to a ${first.to}. The Advisor can show what it would take to get it back.`
          : `Hi ${ctx.firstName}, here's what changed.`,
    },
    {
      t: "facts",
      max: 3,
      items: d.moves.map((m): Fact => ({ label: m.code, detail: `${m.from} to ${m.to}`, value: m.to })),
    },
    {
      t: "button",
      label: d.moves.length === 1 ? `Open ${first.code}` : "See your courses",
      url: ctx.link(d.moves.length === 1 ? `/courses/${first.courseId}` : "/gradebook"),
    },
  ];
  return compose(ctx, {
    subject,
    preheader: "Here's where you stand now.",
    blocks,
    reason: "You're getting this because a course's letter grade changed.",
  });
}

// ---------------------------------------------------------------------------
// Check-ins

export function renderWinback(ctx: BuildCtx, d: { digest: Digest; daysAway: number }): BuiltEmail | null {
  const { due, posted } = d.digest;
  if (due.length === 0 && posted.length === 0) return null;
  const blocks: Block[] = [
    { t: "heading", text: "Here's what's new" },
    {
      t: "p",
      text: `Hi ${ctx.firstName}, it's been a couple of weeks. Here's what you'd see if you stopped by.`,
    },
  ];
  if (posted.length)
    blocks.push(
      { t: "section", text: "New scores" },
      {
        t: "facts",
        max: 3,
        items: posted.map((x): Fact => ({ label: x.course, detail: x.title, value: `${x.score} of ${x.outOf}` })),
      },
    );
  if (due.length)
    blocks.push(
      { t: "section", text: "Due this week" },
      { t: "facts", max: 3, items: due.map((x): Fact => ({ label: x.course, detail: x.title, value: x.when })) },
    );
  blocks.push({ t: "button", label: "See what's new", url: ctx.link("/") });
  const subject = posted.length
    ? `${plural(posted.length, "new score")} since you last checked`
    : `${plural(due.length, "thing")} due this week`;
  return compose(ctx, {
    subject,
    preheader: "No catching up needed. Here's the short version.",
    blocks,
    reason:
      "You're getting this because it's been a while since your last visit. We won't write again unless there's something new.",
  });
}

export function renderSemesterStart(ctx: BuildCtx, d: { term: string }): BuiltEmail {
  return compose(ctx, {
    subject: clip(`New semester? Set up ${d.term} in 5 minutes`),
    preheader: "Your old courses are in, so the new ones go quickly.",
    blocks: [
      { t: "heading", text: `Getting ready for ${d.term}` },
      {
        t: "p",
        text: `Hi ${ctx.firstName}, a new term is starting. Add your syllabi and your grades and due dates fill in, so you start with a clear picture instead of a blank page.`,
      },
      { t: "button", label: `Set up ${d.term}`, url: ctx.link("/settings/uploads") },
    ],
    reason: "You're getting this once a semester, when a new term starts and no courses are set up yet.",
  });
}

export function renderSemesterRecap(
  ctx: BuildCtx,
  d: {
    name: string;
    gpa: number | null;
    best: { code: string; letter: string } | null;
    courses: number;
    credits: number;
  },
): BuiltEmail {
  const items: Fact[] = [];
  if (d.gpa !== null)
    items.push({ label: "Semester GPA", detail: `${d.credits} graded credits`, value: d.gpa.toFixed(2) });
  if (d.best) items.push({ label: "Strongest course", detail: d.best.code, value: d.best.letter });
  items.push({ label: "Courses", detail: `${plural(d.courses, "course")} this semester` });
  return compose(ctx, {
    subject: clip(`Your ${d.name} recap${d.gpa !== null ? `: ${d.gpa.toFixed(2)} GPA` : ""}`),
    preheader: "How the semester came out.",
    blocks: [
      { t: "heading", text: `${d.name}, wrapped up` },
      { t: "p", text: `Hi ${ctx.firstName}, here's how the semester came out.` },
      { t: "facts", max: 3, items },
      { t: "button", label: "See your GPA", url: ctx.link("/gradebook?tab=gpa") },
    ],
    reason: "You're getting this once a semester, when it wraps up.",
  });
}

export function renderAnnouncement(
  ctx: BuildCtx,
  d: { subject: string; preheader: string; body: string; ctaLabel: string; ctaPath: string },
): BuiltEmail {
  const paragraphs = d.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return compose(ctx, {
    subject: d.subject,
    preheader: d.preheader,
    blocks: [
      ...paragraphs.map((t): Block => ({ t: "p", text: t })),
      { t: "button", label: d.ctaLabel, url: ctx.link(d.ctaPath) },
    ],
    reason: "You're getting this because you chose to hear about product news.",
  });
}

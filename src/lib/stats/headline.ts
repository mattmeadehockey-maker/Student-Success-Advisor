/**
 * Section 0, the headline strip: one Win, one Heads up, one Do this, and a "What's working" sentence.
 *
 * Each card picks the strongest finding from the sections below with plain rules (no AI): the most
 * trustworthy one first (confidence), then a fixed order of kinds, then how big the effect is. Anything
 * with too few scores to show (under 5) is never picked, so a thin sample can't headline the page.
 */

import { formatDay } from "@/lib/dates";
import { confidenceFor, type Confidence } from "./confidence";
import type { Audit } from "./audit";
import type { SubmissionTiming, RealStrengths } from "./canvas-data";
import {
  CLASS_CLEAR_GAP,
  DRIVER_MIN_GROUP,
  HEADLINE_MIN_STREAK,
  WORKING_HEAVY_TOLERANCE,
  WORKING_MIN_GAP,
  WORKING_MIN_JOURNAL_DELTA,
} from "./constants";
import type { Crunch, EarlyWarning, JournalInsights } from "./drivers";
import type { FocusRanking } from "./next";
import type { PersonalRecords } from "./records";
import type { StandingResult } from "./standing";

export type ShownConfidence = Exclude<Confidence, "hidden">;

export interface HeadlineCard {
  /** Which rule produced it, for tests and the page. */
  kind: string;
  /** One bold sentence. */
  title: string;
  /** One supporting sentence. */
  detail: string;
  confidence: ShownConfidence;
  /** Graded scores behind it. */
  sample: number;
  courseId?: string;
  link?: { href: string; label: string };
  /** The one next step for this insight: where to look or what to do about it. Set for every card. */
  action?: { href: string; label: string };
}

export interface WorkingFigure {
  label: string;
  value: string;
}

export interface WhatsWorking {
  sentence: string;
  figures: WorkingFigure[];
  confidence: ShownConfidence;
  /** The smallest sample among the patterns used. */
  sample: number;
}

export interface Headline {
  win: HeadlineCard | null;
  heads: HeadlineCard | null;
  doThis: HeadlineCard | null;
  working: WhatsWorking | null;
}

export interface HeadlineInputs {
  standing: StandingResult;
  records: PersonalRecords;
  strengths: RealStrengths;
  audit: Audit;
  earlyWarning: EarlyWarning;
  focus: FocusRanking;
  timing: SubmissionTiming;
  crunch: Crunch;
  journal: JournalInsights;
}

interface Candidate {
  card: Omit<HeadlineCard, "confidence">;
  /** Lower goes first among equally trusted candidates. */
  priority: number;
  /** Bigger goes first among the same priority. */
  strength: number;
}

const RANK: Record<ShownConfidence, number> = { low: 1, medium: 2, high: 3 };
const day = (ymd: string) => formatDay(ymd, { month: "short", day: "numeric" });
const r0 = (n: number) => Math.round(n);
const r1 = (n: number) => Math.round(n * 10) / 10;

/** The most trusted candidate, then the earliest kind, then the biggest effect. Under 5 scores never qualifies. */
function pick(candidates: readonly Candidate[]): HeadlineCard | null {
  let best: { c: Candidate; confidence: ShownConfidence } | null = null;
  for (const c of candidates) {
    const confidence = confidenceFor(c.card.sample);
    if (confidence === "hidden") continue;
    if (
      !best ||
      RANK[confidence] > RANK[best.confidence] ||
      (RANK[confidence] === RANK[best.confidence] &&
        (c.priority < best.c.priority || (c.priority === best.c.priority && c.strength > best.c.strength)))
    )
      best = { c, confidence };
  }
  return best ? { ...best.c.card, confidence: best.confidence } : null;
}

function winCandidates(i: HeadlineInputs): Candidate[] {
  const out: Candidate[] = [];
  const imp = i.records.mostImproved;
  if (imp)
    out.push({
      priority: 0,
      strength: imp.change,
      card: {
        kind: "improved",
        title: `${imp.code} is on the way up`,
        detail: `Its second half averages ${r0(imp.second)}%, up ${r1(imp.change)} points from ${r0(imp.first)}% in the first half.`,
        sample: imp.count,
        courseId: imp.courseId,
      },
    });
  const lead = i.strengths.courses.find((c) => c.diff >= CLASS_CLEAR_GAP);
  if (lead)
    out.push({
      priority: 1,
      strength: lead.diff,
      card: {
        kind: "beating-class",
        title: `You're beating the class in ${lead.code}`,
        detail: `You average ${r0(lead.you)}% on assignments where the class averages ${r0(lead.classAvg)}%, ${r1(lead.diff)} points ahead.`,
        sample: lead.count,
        courseId: lead.courseId,
      },
    });
  for (const row of i.standing.rows)
    if (row.momentum?.kind === "rising")
      out.push({
        priority: 2,
        strength: row.momentum.recent - row.momentum.average,
        card: {
          kind: "rising",
          title: `${row.code} is rising`,
          detail: `Your last 3 scores average ${r0(row.momentum.recent)}%, above your ${r0(row.momentum.average)}% for the course.`,
          sample: row.scoreCount,
          courseId: row.courseId,
        },
      });
  const s = i.records.streak;
  if (s && s.length >= HEADLINE_MIN_STREAK)
    out.push({
      priority: 3,
      strength: s.length,
      card: {
        kind: "streak",
        title: `${s.length} strong scores in a row`,
        detail: `Every score from ${day(s.from)} to ${day(s.to)} was 90% or better${s.ongoing ? ", and the run is still going" : ""}.`,
        sample: i.records.sample,
      },
    });
  return out;
}

function headsUpCandidates(i: HeadlineInputs, scored: number): Candidate[] {
  const out: Candidate[] = [];
  for (const f of i.audit.findings) {
    if (f.severity === "low") continue;
    // A score far below the rest is likely a mistake or a placeholder: the Checks tab says so, the summary doesn't.
    if (f.check === "outlier") continue;
    out.push({
      priority: f.severity === "high" ? 0 : 4,
      strength: 0,
      card: {
        kind: "audit",
        title: f.title,
        detail: f.detail,
        sample: scored,
        courseId: f.courseId,
        link: f.link,
      },
    });
  }
  for (const row of i.earlyWarning.rows)
    if (row.warning)
      out.push({
        priority: 1,
        strength: row.quizSlide?.drop ?? 0,
        card: {
          kind: "early-warning",
          title: `${row.code}: quizzes are slipping before an exam`,
          detail: `Your last 3 quizzes fell ${r0(row.quizSlide?.drop ?? 0)} points and ${row.upcomingExam?.title ?? "an exam"} is coming up.`,
          sample: i.earlyWarning.sample,
          courseId: row.courseId,
        },
      });
  for (const row of i.standing.rows)
    if (row.momentum?.kind === "slipping")
      out.push({
        priority: 2,
        strength: row.momentum.average - row.momentum.recent,
        card: {
          kind: "slipping",
          title: `${row.code} is slipping`,
          detail: `Your last 3 scores average ${r0(row.momentum.recent)}%, below your ${r0(row.momentum.average)}% for the course.`,
          sample: row.scoreCount,
          courseId: row.courseId,
        },
      });
  for (const c of i.strengths.courses)
    if (c.diff <= -CLASS_CLEAR_GAP)
      out.push({
        priority: 3,
        strength: -c.diff,
        card: {
          kind: "behind-class",
          title: `You're trailing the class in ${c.code}`,
          detail: `You average ${r0(c.you)}% where the class averages ${r0(c.classAvg)}%, ${r1(-c.diff)} points behind.`,
          sample: c.count,
          courseId: c.courseId,
        },
      });
  return out;
}

/** The first course within reach of its next letter, else the first within a stretch (the ranking's own order). */
function doThisCard(focus: FocusRanking): HeadlineCard | null {
  for (const realism of ["within", "stretch"] as const) {
    const row = focus.rows.find((r) => r.realism === realism && r.nextLetter !== null && r.needed !== null);
    if (!row) continue;
    const confidence = confidenceFor(row.scores);
    if (confidence === "hidden") continue;
    return {
      kind: realism === "within" ? "within-reach" : "stretch",
      title: `Aim for a ${row.nextLetter} in ${row.code}`,
      detail:
        `You need ${r0(row.needed!)}% on what's left` +
        (row.recent !== null ? `; you've been averaging ${r0(row.recent)}% on that kind of work.` : ".") +
        (realism === "stretch" ? " It's a stretch, but possible." : ""),
      confidence,
      sample: row.scores,
      courseId: row.courseId,
      link: { href: "/statistics?tab=targets#next-letter", label: "See the full ranking" },
    };
  }
  return null;
}

export function whatsWorking(i: Pick<HeadlineInputs, "timing" | "crunch" | "journal">): WhatsWorking | null {
  const phrases: string[] = [];
  const figures: WorkingFigure[] = [];
  const samples: number[] = [];

  const usable = i.timing.buckets.filter((b) => b.count >= DRIVER_MIN_GROUP && b.avg !== null);
  if (i.timing.sample > 0 && usable.length >= 2 && confidenceFor(i.timing.sample) !== "hidden") {
    const top = usable.reduce((a, b) => (b.avg! > a.avg! ? b : a));
    const low = usable.reduce((a, b) => (b.avg! < a.avg! ? b : a));
    if (top.avg! - low.avg! >= WORKING_MIN_GAP) {
      phrases.push(`you score best when you hand work in ${top.label.toLowerCase()}`);
      figures.push({ label: top.label, value: `${r0(top.avg!)}%` });
      samples.push(i.timing.sample);
    }
  }

  const { heavy, light, gap } = i.crunch;
  if (
    heavy &&
    light &&
    gap !== null &&
    gap >= -WORKING_HEAVY_TOLERANCE &&
    confidenceFor(i.crunch.sample) !== "hidden"
  ) {
    phrases.push("heavy weeks haven't dragged your scores down");
    figures.push({ label: "Heavy vs lighter weeks", value: `${r0(heavy.avg)}% vs ${r0(light.avg)}%` });
    samples.push(i.crunch.sample);
  }

  const tag = i.journal.tags
    .filter((t) => t.delta >= WORKING_MIN_JOURNAL_DELTA && confidenceFor(t.scores) !== "hidden")
    .sort((a, b) => b.delta - a.delta)[0];
  if (tag) {
    phrases.push(`the week after a "${tag.tag}" entry runs above your normal`);
    figures.push({ label: `After "${tag.tag}"`, value: `+${r1(tag.delta)} pts` });
    samples.push(tag.scores);
  }

  if (phrases.length === 0) return null;
  const sample = Math.min(...samples);
  const sentence = phrases.join("; ");
  return {
    sentence: sentence.charAt(0).toUpperCase() + sentence.slice(1) + ".",
    figures: figures.slice(0, 3),
    confidence: confidenceFor(sample) as ShownConfidence,
    sample,
  };
}

/**
 * Where each kind of insight sends the student. A card's own link (a flagged grade, the full ranking) is already the
 * most specific next step, so it wins; otherwise the card points at the statistic behind it or at Plan.
 */
const ACTIONS: Record<string, { href: string; label: string }> = {
  improved: { href: "/statistics?tab=trends#grade-over-time", label: "See the climb" },
  rising: { href: "/statistics?tab=trends#grade-over-time", label: "See the climb" },
  "beating-class": { href: "/statistics?tab=trends#vs-class", label: "See you vs the class" },
  "behind-class": { href: "/statistics?tab=trends#vs-class", label: "See you vs the class" },
  streak: { href: "/statistics?tab=trends#personal-bests", label: "See your records" },
  slipping: { href: "/plan", label: "See your plan" },
  "early-warning": { href: "/plan", label: "Plan for the exam" },
};

export function withAction(card: HeadlineCard | null): HeadlineCard | null {
  if (!card) return null;
  return {
    ...card,
    action: card.link ?? ACTIONS[card.kind] ?? { href: "/statistics?tab=targets", label: "See your targets" },
  };
}

export function buildHeadline(inputs: HeadlineInputs, scoredCount: number): Headline {
  return {
    win: withAction(pick(winCandidates(inputs))),
    heads: withAction(pick(headsUpCandidates(inputs, scoredCount))),
    doThis: withAction(doThisCard(inputs.focus)),
    working: whatsWorking(inputs),
  };
}

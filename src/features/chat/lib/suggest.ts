/**
 * Suggested actions, the pure half: the Advisor proposes one thing (add a to-do, a calendar date, a course goal, a
 * journal note) with a marker like `[[do:task|CHEM 201|Review ch. 4-6|2026-12-10|90]]`. `[[do:advisor|topic]]` is the
 * one that writes nothing: on a high-stakes question it shows the "talk to your advisor" card (features/advising). These functions only check a
 * marker's shape and word its button; `do.ts` performs it, after the student taps. Safe to import on the client.
 */

import { EVENT_TITLE_MAX } from "@/features/planner/plan/events-limits";
import { isValidYmd } from "@/shared/lib/dates";

export type ChatAction =
  | { type: "task"; course: string; title: string; date: string; minutes: number }
  | { type: "event"; course: string; title: string; date: string }
  | { type: "goal"; course: string; letter: string }
  | { type: "journal"; note: string }
  | { type: "advisor"; topic: string };

export const ACTION_RE = /\[\[do:(task|event|goal|journal|advisor)\|([^\]]*)\]\]/g;
const MAX_ACTIONS = 3;

const clean = (s: string | undefined, max: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** One marker's fields, checked for shape only (the student's data is checked when it runs). Null if malformed. */
export function parseAction(type: string, argText: string): ChatAction | null {
  const a = argText.split("|");
  if (type === "task") {
    const title = clean(a[1], 160);
    const minutes = Number(a[3] ?? 30);
    if (!clean(a[0], 40) || !title || !isValidYmd(clean(a[2], 10))) return null;
    return {
      type,
      course: clean(a[0], 40),
      title,
      date: clean(a[2], 10),
      minutes: Number.isFinite(minutes) ? Math.min(480, Math.max(5, Math.round(minutes))) : 30,
    };
  }
  if (type === "event") {
    const title = clean(a[1], EVENT_TITLE_MAX);
    if (!title || !isValidYmd(clean(a[2], 10))) return null;
    return { type, course: clean(a[0], 40), title, date: clean(a[2], 10) };
  }
  if (type === "goal") {
    const letter = clean(a[1], 4).toUpperCase();
    return clean(a[0], 40) && /^[A-F][+-]?$/.test(letter) ? { type, course: clean(a[0], 40), letter } : null;
  }
  if (type === "advisor") {
    const topic = clean(argText, 120);
    return topic ? { type, topic } : null;
  }
  if (type === "journal") {
    const note = clean(argText, 500);
    return note ? { type, note } : null;
  }
  return null;
}

/** Every valid marker in a reply (at most three), in order. */
export function extractActions(text: string): ChatAction[] {
  const out: ChatAction[] = [];
  for (const m of text.matchAll(ACTION_RE)) {
    const act = parseAction(m[1], m[2]);
    if (act && out.length < MAX_ACTIONS) out.push(act);
  }
  return out;
}

/** The label a button shows. */
export function actionLabel(a: ChatAction): string {
  switch (a.type) {
    case "task":
      return `Add to your to-dos: ${a.title} (${a.course}, ${a.date}, ${a.minutes} min)`;
    case "event":
      return `Add to your calendar: ${a.title} (${a.date})`;
    case "goal":
      return `Set your ${a.course} goal to ${a.letter}`;
    case "journal":
      return `Save a journal note: ${a.note}`;
    case "advisor":
      return `Talk to your advisor about ${a.topic}`;
  }
}

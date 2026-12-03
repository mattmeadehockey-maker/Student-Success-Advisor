/**
 * Deterministic daily scheduling with a per-day cap.
 *
 * Each step wants to land `daysBefore` days before its item's due day
 * (never before today). Days are then filled in order, starting today:
 *
 *   1. A step is eligible on a day once its wanted day has come and the
 *      item's previous step is placed (steps stay in order).
 *   2. Eligible steps are placed earliest deadline first (higher priority
 *      breaks ties) until the day's cap is used; what doesn't fit rolls
 *      forward to the next day. Deadline order is what keeps work from
 *      piling up on deadline days; the Today list is still ranked by
 *      priority.
 *   3. A step never rolls past its last allowed day: the due day for small
 *      items, the day before for big ones (or the due day if that's today).
 *      On that day it's placed even if the cap is exceeded, and the day is
 *      marked over cap, so a deadline is never silently missed.
 *   4. A step longer than the cap is first split into parts that each fit
 *      ("Write a draft (1 of 2)"), which then roll forward like any step.
 *   5. If an item still ends up forcing a day over the cap (rule 3), it may
 *      start up to MAX_EARLY_START_DAYS earlier. Items are tried one at a
 *      time, lowest priority first, and a change is kept only if the most
 *      overloaded day gets lighter (or total overload drops), so spare
 *      time earlier on is used before a deadline day overflows.
 *
 * Minutes already on a day (done tasks, tasks the engine didn't make) count
 * toward its cap.
 */

import { addDays } from "@/lib/dates";
import { STEP_LIMITS, type PlanStep } from "./subtasks";

/** Splits a step longer than the cap into equal parts that fit, keyed "<key>.1", "<key>.2"…. */
export function splitStep(step: PlanStep, capMinutes: number): PlanStep[] {
  const done = step.partsDone ?? 0;
  const limit = Math.max(STEP_LIMITS.minMinutes, capMinutes);
  const parts = Math.ceil(step.minutes / limit);
  if (parts <= 1 && done === 0) return [step];
  const total = done + parts;
  const base = Math.floor(step.minutes / parts / 5) * 5;
  return Array.from({ length: parts }, (_, i) => ({
    key: `${step.key}.${done + i + 1}`,
    title: `${step.title} (${done + i + 1} of ${total})`,
    daysBefore: step.daysBefore,
    // Last part takes the rounding remainder.
    minutes: i === parts - 1 ? step.minutes - base * (parts - 1) : base,
  }));
}

export interface ScheduleItem {
  assignmentId: string;
  courseId: string;
  /** "YYYY-MM-DD" the item is due, in the student's zone. */
  dueDay: string;
  priority: number;
  /** Big items finish the day before the due day. */
  big: boolean;
  /** Steps still to do, any order. */
  steps: PlanStep[];
}

export interface ScheduledTask {
  assignmentId: string;
  courseId: string;
  planStep: string;
  title: string;
  minutes: number;
  day: string;
}

export interface DayLoad {
  day: string;
  minutes: number;
  overCap: boolean;
}

export interface ScheduleResult {
  tasks: ScheduledTask[];
  days: DayLoad[];
}

interface Pending {
  item: ScheduleItem;
  step: PlanStep;
  wanted: string;
  latest: string;
  prev: Pending | null;
  placedOn: string | null;
  /** Placed past the cap because its last allowed day had come. */
  forced: boolean;
}

/** How many days earlier than its template an item may start to avoid an over-cap deadline day. */
export const MAX_EARLY_START_DAYS = 14;

const maxDay = (a: string, b: string) => (a > b ? a : b);
const minDay = (a: string, b: string) => (a < b ? a : b);

interface ScheduleInput {
  today: string;
  capMinutes: number;
  items: ScheduleItem[];
  /** Minutes already used per day. */
  fixedMinutes?: Map<string, number>;
}

export function schedule(input: ScheduleInput): ScheduleResult {
  const earlier = new Map<string, number>();
  let best = fill(input, earlier);
  let bestCost = overflowCost(best.result, input.capMinutes);
  const stuck = new Set<string>();

  // One item at a time: start the lowest-priority overflowing item a day earlier,
  // keep it if the worst day (then the total) overflows less, otherwise leave it be.
  for (let guard = 0; guard < 200 && bestCost.peak > 0; guard++) {
    const candidate = best.pending
      .filter((p) => p.forced && !stuck.has(p.item.assignmentId))
      .sort((x, y) => x.item.priority - y.item.priority)[0];
    if (!candidate) break;
    const id = candidate.item.assignmentId;
    const first = best.pending.find((p) => p.item.assignmentId === id && !p.prev)!;
    const shift = (earlier.get(id) ?? 0) + 1;
    if (first.wanted <= input.today || shift > MAX_EARLY_START_DAYS) {
      stuck.add(id);
      continue;
    }
    const trial = new Map(earlier).set(id, shift);
    const next = fill(input, trial);
    const cost = overflowCost(next.result, input.capMinutes);
    if (cost.peak < bestCost.peak || (cost.peak === bestCost.peak && cost.total < bestCost.total)) {
      earlier.set(id, shift);
      best = next;
      bestCost = cost;
    } else if (cost.peak === bestCost.peak && cost.total === bestCost.total) {
      // No better yet, but starting earlier still might be: keep going without committing.
      earlier.set(id, shift);
      best = next;
    } else {
      stuck.add(id);
    }
  }
  return best.result;
}

function overflowCost(r: ScheduleResult, cap: number): { peak: number; total: number } {
  const over = r.days.map((d) => Math.max(0, d.minutes - cap));
  return { peak: Math.max(0, ...over), total: over.reduce((a, b) => a + b, 0) };
}

function fill(input: ScheduleInput, earlier: Map<string, number>): { result: ScheduleResult; pending: Pending[] } {
  const { today, capMinutes } = input;
  const used = new Map(input.fixedMinutes ?? []);

  const pending: Pending[] = [];
  for (const item of input.items) {
    const latest = item.big && item.dueDay > today ? addDays(item.dueDay, -1) : maxDay(item.dueDay, today);
    let prev: Pending | null = null;
    const ordered = [...item.steps]
      .sort((a, b) => b.daysBefore - a.daysBefore)
      .flatMap((st) => splitStep(st, capMinutes));
    for (const step of ordered) {
      const lead = step.daysBefore + (earlier.get(item.assignmentId) ?? 0);
      const wanted = minDay(latest, maxDay(today, addDays(item.dueDay, -lead)));
      const p: Pending = { item, step, wanted, latest, prev, placedOn: null, forced: false };
      pending.push(p);
      prev = p;
    }
  }

  const lastDay = pending.reduce((d, p) => maxDay(d, p.latest), today);
  for (let day = today; day <= lastDay; day = addDays(day, 1)) {
    let placedSomething = true;
    while (placedSomething) {
      placedSomething = false;
      const eligible = pending
        .filter((p) => !p.placedOn && p.wanted <= day && (!p.prev || p.prev.placedOn))
        .sort(
          (a, b) =>
            Number(b.latest <= day) - Number(a.latest <= day) || // must-place first
            a.latest.localeCompare(b.latest) || // then earliest deadline
            b.item.priority - a.item.priority ||
            b.step.daysBefore - a.step.daysBefore,
        );
      for (const p of eligible) {
        const dayUsed = used.get(day) ?? 0;
        const fits = dayUsed + p.step.minutes <= capMinutes;
        if (fits || p.latest <= day || dayUsed === 0) {
          p.placedOn = day;
          p.forced = !fits && dayUsed > 0;
          used.set(day, dayUsed + p.step.minutes);
          placedSomething = true;
          break; // re-evaluate: placing a step can make the next one eligible
        }
      }
    }
  }

  const tasks = pending.map((p) => ({
    assignmentId: p.item.assignmentId,
    courseId: p.item.courseId,
    planStep: p.step.key,
    title: p.step.title,
    minutes: p.step.minutes,
    day: p.placedOn!,
  }));
  const days = [...used.entries()]
    .filter(([d]) => d >= today)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, minutes]) => ({ day, minutes, overCap: minutes > capMinutes }));
  return { result: { tasks, days }, pending };
}

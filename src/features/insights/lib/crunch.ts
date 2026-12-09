/**
 * Score by how crowded the week was: each graded item is grouped by how many items (graded or not, excused ones left
 * out) were due in the same Monday-to-Sunday week, then each group's average score is compared. Needs only due dates and
 * scores, so it works when Canvas is connected by calendar feed alone. No Next imports.
 */

import { CLASS_CLEAR_GAP, DRIVER_MIN_GROUP } from "@/shared/config";
import { addDays, ymdInTz } from "@/shared/lib/dates";
import { mean } from "@/shared/stats/numbers";
import { insightItems, type ScoredItemContext } from "@/shared/stats/scored-items";
import type { StatsCourse } from "@/shared/stats/types";

export type CrunchId = "light" | "busy" | "crunch";

const GROUPS: { id: CrunchId; label: string; test: (n: number) => boolean }[] = [
  { id: "light", label: "Light weeks (1–2 due)", test: (n) => n <= 2 },
  { id: "busy", label: "Busy weeks (3–4 due)", test: (n) => n >= 3 && n <= 4 },
  { id: "crunch", label: "Crunch weeks (5+ due)", test: (n) => n >= 5 },
];

export interface CrunchGroup {
  id: CrunchId;
  label: string;
  /** Weeks in this group that had graded work. */
  weeks: number;
  /** Graded items behind the average. */
  count: number;
  avg: number | null;
}

export interface CrunchWeeks {
  groups: CrunchGroup[];
  /** Graded items with a due date. */
  graded: number;
  takeaway: string | null;
}

/** The Monday on or before a "YYYY-MM-DD" day. */
function weekStart(ymd: string): string {
  const dow = new Date(`${ymd}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(ymd, -((dow + 6) % 7));
}

export function crunchWeeks(courses: readonly StatsCourse[], ctx: ScoredItemContext): CrunchWeeks {
  const load = new Map<string, number>();
  for (const c of courses)
    for (const i of c.items) {
      if (!i.dueAt || i.status === "excused") continue;
      const wk = weekStart(ymdInTz(i.dueAt, ctx.timeZone));
      load.set(wk, (load.get(wk) ?? 0) + 1);
    }
  const scoresByWeek = new Map<string, number[]>();
  for (const c of courses) {
    const due = new Map(c.items.map((i) => [i.id, i.dueAt]));
    for (const s of insightItems(c, ctx)) {
      const at = due.get(s.itemId);
      if (!at) continue;
      const wk = weekStart(ymdInTz(at, ctx.timeZone));
      scoresByWeek.set(wk, [...(scoresByWeek.get(wk) ?? []), s.percent]);
    }
  }
  const groups: CrunchGroup[] = GROUPS.map((g) => {
    const weeks = [...scoresByWeek.entries()].filter(([wk]) => g.test(load.get(wk) ?? 0));
    const scores = weeks.flatMap(([, list]) => list);
    return { id: g.id, label: g.label, weeks: weeks.length, count: scores.length, avg: mean(scores) };
  });
  const graded = groups.reduce((a, g) => a + g.count, 0);
  const solid = groups.filter((g) => g.count >= DRIVER_MIN_GROUP && g.avg !== null);
  if (solid.length < 2) return { groups, graded, takeaway: null };
  const best = solid.reduce((a, b) => (b.avg! > a.avg! ? b : a));
  const worst = solid.reduce((a, b) => (b.avg! < a.avg! ? b : a));
  const gap = best.avg! - worst.avg!;
  const takeaway =
    gap < CLASS_CLEAR_GAP
      ? "How crowded a week is makes little difference to your scores: every group with enough work averages within about 2 points of the others."
      : `You score best in ${best.label.split(" (")[0].toLowerCase()} (${Math.round(best.avg!)}% over ${best.count} items) and lowest in ${worst.label.split(" (")[0].toLowerCase()} (${Math.round(worst.avg!)}% over ${worst.count}). That's a pattern in your scores, not proof the workload causes it.`;
  return { groups, graded, takeaway };
}

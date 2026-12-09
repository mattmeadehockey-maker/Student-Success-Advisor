/**
 * Round axis ticks for the course grade chart. Pure.
 */

const DAY = 86_400_000;

/**
 * A y-range rounded out to a tidy step (1, 2, 5 or 10 points, whichever gives about four to seven ticks), clamped to
 * [floor, ceil], with its ticks.
 */
export function niceTicks(
  min: number,
  max: number,
  floor = 0,
  ceil = 110,
): { lo: number; hi: number; ticks: number[] } {
  const span = Math.max(1, max - min);
  const step = [1, 2, 5, 10, 20].find((s) => span / s <= 6) ?? 25;
  const lo = Math.max(floor, Math.floor(min / step) * step);
  const hi = Math.min(ceil, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(Math.round(t * 100) / 100);
  return { lo, hi, ticks };
}

/** Weekday of a moment in a time zone, 0 = Monday. */
function weekdayIn(t: number, timeZone: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(new Date(t));
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(name);
}

/**
 * Date ticks on Mondays between t0 and t1: every week for spans up to ten weeks, every two weeks up to twenty, then
 * every four. Always at least the two ends when the span is shorter than a week.
 */
export function weekTicks(t0: number, t1: number, timeZone: string): number[] {
  if (!(t1 > t0)) return [t0];
  const weeks = (t1 - t0) / (7 * DAY);
  const every = weeks <= 10 ? 1 : weeks <= 20 ? 2 : 4;
  const shift = (7 - weekdayIn(t0, timeZone)) % 7;
  const ticks: number[] = [];
  for (let t = t0 + shift * DAY; t <= t1; t += every * 7 * DAY) ticks.push(t);
  return ticks.length >= 2 ? ticks : [t0, t1];
}

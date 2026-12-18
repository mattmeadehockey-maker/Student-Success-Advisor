/** Display formatting shared by server and client components. */

/** 45 → "45 min", 90 → "1h 30m", 120 → "2h". */
export function formatMinutes(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h ${rest}m` : `${h}h`;
}

/** A grade as a percent, always to the hundredth: 98.45 → "98.45%", 90 → "90.00%". */
export function formatPercent(p: number | null | undefined, digits = 2): string {
  return p === null || p === undefined || !Number.isFinite(p) ? "—" : `${p.toFixed(digits)}%`;
}

/** A score a student still needs, rounded UP to the hundredth so the figure is never short: 88.701 → "88.71". */
export const ceilHundredth = (n: number): number => Math.ceil(n * 100 - 1e-6) / 100;

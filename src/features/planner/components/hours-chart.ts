/** Scale for the this-week bars: the tallest bar, or the daily cap line if that is higher, so both always fit. */
export function barScale(dayHours: number[], capHours: number): { max: number; capPercent: number } {
  const max = Math.max(1, capHours, ...dayHours) * 1.1;
  return { max, capPercent: (capHours / max) * 100 };
}

/** Height of one segment as a percent of the chart. */
export const segmentPercent = (hours: number, max: number): number =>
  max > 0 ? Math.min(100, (hours / max) * 100) : 0;

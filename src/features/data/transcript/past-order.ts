/**
 * The order the Gradebook's Courses tab lists the past semesters in: newest first until the student drags them, then the order
 * they chose. A semester that has no saved place (a newer one added since) goes at the top, newest first.
 */
export function pastDisplayOrder<T extends { id: string; position: number | null }>(chronological: readonly T[]): T[] {
  const newestFirst = [...chronological].reverse();
  const placed = newestFirst.filter((t) => t.position !== null).sort((a, b) => a.position! - b.position!);
  return [...newestFirst.filter((t) => t.position === null), ...placed];
}

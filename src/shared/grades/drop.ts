/**
 * Drop-lowest selection, Canvas-style.
 *
 * Canvas doesn't drop the item with the lowest raw score or lowest percent: it
 * drops whichever items leave the highest category percentage. With mixed
 * point values those differ. Example: 9/10, 1/2, 70/100, drop 1 → dropping the
 * 70/100 (not the 1/2) gives 10/12 = 83.3%.
 *
 * This is a 0-1 fractional program: choose exactly `keepCount` candidates to
 * maximize (fixedScore + Σscore) / (fixedPossible + Σpossible). Dinkelbach's
 * method solves it exactly: for a guess q, the best set is the top-k by
 * (score − q·possible); repeat with q = that set's ratio until it stops rising.
 */

export interface DropCandidate {
  id: string;
  score: number;
  possible: number;
}

interface Totals {
  score: number;
  possible: number;
}

const EPS = 1e-12;
const MAX_ITERATIONS = 200;

function ratio(selected: DropCandidate[], fixed: Totals): number {
  let s = fixed.score;
  let p = fixed.possible;
  for (const c of selected) {
    s += c.score;
    p += c.possible;
  }
  return p > 0 ? s / p : 0;
}

function topK(cands: DropCandidate[], k: number, q: number): DropCandidate[] {
  return (
    cands
      .map((c, idx) => ({ c, idx, v: c.score - q * c.possible }))
      // Ties keep the earlier item, so results are deterministic.
      .sort((a, b) => b.v - a.v || a.idx - b.idx)
      .slice(0, k)
      .sort((a, b) => a.idx - b.idx)
      .map((r) => r.c)
  );
}

/**
 * Returns the candidates to keep. `fixed` is the total of items that are always
 * kept (never-drop items); they don't count toward keepCount.
 * Candidates must have possible > 0.
 */
export function selectKept(
  cands: DropCandidate[],
  keepCount: number,
  fixed: Totals = { score: 0, possible: 0 },
): DropCandidate[] {
  if (keepCount >= cands.length) return [...cands];
  if (keepCount <= 0) return [];

  let selected = topK(cands, keepCount, 0);
  let q = ratio(selected, fixed);
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const next = topK(cands, keepCount, q);
    const nq = ratio(next, fixed);
    if (nq <= q + EPS) return selected;
    selected = next;
    q = nq;
  }
  return selected;
}

/**
 * Reads grades copied from a course site's Grades page (Canvas: Grades, select all, copy) and lines them up with
 * the assignments already in a course. Pure: no database, no network, no AI.
 *
 * Copying that page gives text, not a file, and its exact shape depends on the browser, so the reader accepts a few
 * shapes instead of one: tab-separated rows ("Quiz 3<tab>Dec 5<tab>18<tab>20"), a line with "18 / 20", and the
 * stacked layout where the title, the score and the points each sit on their own line. A row it can't read is left
 * out and counted, never guessed.
 */

import { suggestCategory } from "@/features/courses/syllabus/filing";
import { normalizeTitle } from "@/shared/lib/text";

export const MAX_PASTE_CHARS = 200_000;
export const MAX_PASTED_ROWS = 500;

export interface PastedRow {
  title: string;
  /** null when the course site shows no score yet (a dash or blank). */
  score: number | null;
  points: number;
  excused: boolean;
}

export interface ParsedPaste {
  rows: PastedRow[];
  /** Lines that looked like they held a score but could not be read. */
  skipped: number;
}

const NUM = "\\d{1,5}(?:\\.\\d{1,3})?";
const OUT_OF = new RegExp(`^(${NUM}|-|–|—|EX)?\\s*(?:/|out of)\\s*(${NUM})$`, "i");
const BARE_NUMBER = new RegExp(`^${NUM}$`);
const HEADER_WORDS = new Set(["name", "due", "submitted", "status", "score", "out of", "assignment", "points"]);
/** Lines the page adds around the table; none of them is an assignment. */
const NOISE =
  /^(?:(?:total|assignments?):?$|final grade|course grade|calculate based on graded assignments only|show all details|arrange by|print grades|grades for\b|click to test a different score|\d+(\.\d+)?\s*%)/i;

const clean = (s: string) => s.replace(/ /g, " ").replace(/\s+/g, " ").trim();
const num = (s: string) => Number(s.replace(/,/g, ""));
const isDash = (s: string) => /^(-|–|—|)$/.test(s);
const isDate = (s: string) =>
  /^(mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d/i.test(s) ||
  /^\d{1,2}\/\d{1,2}(\/\d{2,4})?(\s|$)/.test(s);

/** A score cell on its own: "18", "18.5", "-", "EX", or "18 / 20". */
function readScoreCell(cell: string): { score: number | null; excused: boolean; points: number | null } | null {
  const c = clean(cell);
  if (/^EX$/i.test(c)) return { score: null, excused: true, points: null };
  const both = OUT_OF.exec(c);
  if (both) {
    const first = both[1] ?? "";
    return {
      score: BARE_NUMBER.test(first) ? num(first) : null,
      excused: /^EX$/i.test(first),
      points: num(both[2]),
    };
  }
  if (BARE_NUMBER.test(c)) return { score: num(c), excused: false, points: null };
  return null;
}

/** Tab-separated row: the title is the first cell, the score and points are the numbers at the end. */
function readTabRow(line: string): PastedRow | null | "skip" {
  const cells = line.split("\t").map(clean);
  while (cells.length && cells[cells.length - 1] === "") cells.pop();
  if (cells.length < 2) return null;
  const title = cells.find((c) => c !== "");
  if (!title) return null;
  if (HEADER_WORDS.has(title.toLowerCase()) || NOISE.test(title)) return "skip";
  const rest = cells.slice(cells.indexOf(title) + 1).filter((c) => !isDate(c));

  // "18 / 20" in one cell.
  for (const cell of rest) {
    const one = readScoreCell(cell);
    if (one && one.points !== null) return { title, score: one.score, points: one.points, excused: one.excused };
  }
  // Score cell then points cell, the last two cells that are a number, a dash or EX.
  const tail = rest.filter((c) => readScoreCell(c) || isDash(c));
  const pts = tail.length ? tail[tail.length - 1] : null;
  if (pts !== null && BARE_NUMBER.test(pts)) {
    const before = tail.length > 1 ? tail[tail.length - 2] : "";
    const sc = readScoreCell(before);
    if (sc && sc.points === null) return { title, score: sc.score, points: num(pts), excused: sc.excused };
    if (isDash(before)) return { title, score: null, points: num(pts), excused: false };
  }
  return null;
}

/** A line with the title and "18 / 20" together: "Quiz 3  18 / 20" or "Quiz 3: 18 out of 20". */
function readInline(line: string): PastedRow | null {
  const m = new RegExp(
    `^(.*?\\S)\\s*[:\\-–—]?\\s+(${NUM}|-|–|—|EX)\\s*(?:/|out of)\\s*(${NUM})\\s*(?:pts?|points)?$`,
    "i",
  ).exec(clean(line));
  if (!m) return null;
  const title = m[1].replace(/[:\-–—]\s*$/, "").trim();
  if (!title || isDate(title)) return null;
  const scoreText = m[2];
  return {
    title,
    score: BARE_NUMBER.test(scoreText) ? num(scoreText) : null,
    points: num(m[3]),
    excused: /^EX$/i.test(scoreText),
  };
}

export function parseGradesPaste(text: string): ParsedPaste {
  const lines = text
    .slice(0, MAX_PASTE_CHARS)
    .split(/\r?\n/)
    .map((l) => l.replace(/ /g, " "));
  const rows: PastedRow[] = [];
  let skipped = 0;
  /** Stacked layout: the last plain line seen, and a score waiting for its points. */
  let pendingTitle: string | null = null;
  let pendingScore: { score: number | null; excused: boolean } | null = null;

  const push = (r: PastedRow) => {
    if (rows.length < MAX_PASTED_ROWS) rows.push(r);
  };

  for (const raw of lines) {
    const line = clean(raw);
    if (!line) continue;

    if (raw.includes("\t")) {
      const row = readTabRow(raw);
      if (row === "skip") continue;
      if (row) {
        push(row);
        pendingTitle = null;
        pendingScore = null;
        continue;
      }
      // A tab line that has a number but no clear pair is something we could not read.
      if (/\d/.test(line) && !isDate(line)) skipped++;
      continue;
    }

    const inline = readInline(line);
    if (inline && !NOISE.test(inline.title) && !HEADER_WORDS.has(inline.title.toLowerCase())) {
      push(inline);
      pendingTitle = null;
      pendingScore = null;
      continue;
    }

    // Stacked layout.
    const cell = readScoreCell(line);
    if (cell && pendingTitle) {
      if (cell.points !== null) {
        push({ title: pendingTitle, score: cell.score, points: cell.points, excused: cell.excused });
        pendingTitle = null;
        pendingScore = null;
      } else if (pendingScore === null) {
        pendingScore = { score: cell.score, excused: cell.excused };
      } else {
        push({
          title: pendingTitle,
          score: pendingScore.score,
          points: cell.score ?? 0,
          excused: pendingScore.excused,
        });
        pendingTitle = null;
        pendingScore = null;
      }
      continue;
    }
    if (pendingTitle && pendingScore === null && isDash(line)) {
      pendingScore = { score: null, excused: false };
      continue;
    }
    if (HEADER_WORDS.has(line.toLowerCase()) || NOISE.test(line) || isDate(line)) continue;
    if (/^(late|missing|excused|resubmitted|submitted|graded|not graded)$/i.test(line)) continue;
    // A plain line is the next title; drop a half-read one before it.
    if (pendingTitle && pendingScore) skipped++;
    pendingTitle = line.length <= 160 ? line : null;
    pendingScore = null;
  }
  return { rows, skipped };
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

export interface LocalItem {
  id: string;
  title: string;
  pointsPossible: number;
  score: number | null;
}

export type PlanKind = "fill" | "change" | "same" | "points" | "new" | "excused";

export interface PlanItem {
  /** Stable for the same paste and course, so the apply step can re-plan and know which rows were ticked. */
  key: string;
  kind: PlanKind;
  title: string;
  /** The assignment it matched, when it matched one. */
  assignmentId: string | null;
  oldScore: number | null;
  score: number | null;
  points: number;
  oldPoints: number | null;
  categoryId: string | null;
  /** Ticked when the preview opens. A score that would replace a different one starts unticked. */
  defaultOn: boolean;
}

const tokens = (s: string) => normalizeTitle(s).split(" ").filter(Boolean);

/** True when `small` appears inside `big` as whole, consecutive words ("quiz 3" in "quiz 3 chapter 4"). */
function containsWords(big: string[], small: string[]): boolean {
  if (!small.length || small.length > big.length) return false;
  for (let i = 0; i + small.length <= big.length; i++) {
    if (small.every((w, j) => big[i + j] === w)) return true;
  }
  return false;
}

/**
 * Lines the pasted rows up with the course's assignments and says what saving would do for each.
 * A row named like a category (or "total") that matches no assignment is skipped: the page shows group totals in the
 * same table. A category and an assignment can share a name ("Final Exam"), so a real match wins.
 */
export function planPaste(
  rows: readonly PastedRow[],
  local: readonly LocalItem[],
  categories: readonly { id: string; name: string }[],
): PlanItem[] {
  const groupNames = new Set(categories.map((c) => normalizeTitle(c.name)));
  const used = new Set<string>();
  const seen = new Map<string, number>();
  const plan: PlanItem[] = [];
  const keyed = local.map((l) => ({ l, key: normalizeTitle(l.title), words: tokens(l.title) }));

  for (const r of rows) {
    const norm = normalizeTitle(r.title);
    if (!norm || norm === "total") continue;
    const n = (seen.get(norm) ?? 0) + 1;
    seen.set(norm, n);
    const key = `${norm}#${n}`;

    // Same words first, then one that holds the other as whole words and is the only such candidate.
    let hit = keyed.find((k) => !used.has(k.l.id) && k.key === norm);
    if (!hit) {
      const words = tokens(r.title);
      const near = keyed.filter(
        (k) => !used.has(k.l.id) && (containsWords(k.words, words) || containsWords(words, k.words)),
      );
      if (near.length === 1) hit = near[0];
    }

    if (!hit) {
      // Group totals sit in the same table; a row named like a category with no matching assignment is one.
      if (groupNames.has(norm)) continue;
      plan.push({
        key,
        kind: r.excused ? "excused" : "new",
        title: r.title,
        assignmentId: null,
        oldScore: null,
        score: r.score,
        points: r.points,
        oldPoints: null,
        categoryId: suggestCategory(r.title, null, categories),
        defaultOn: !r.excused && r.score !== null,
      });
      continue;
    }
    used.add(hit.l.id);
    const l = hit.l;
    const base = {
      key,
      title: l.title,
      assignmentId: l.id,
      oldScore: l.score,
      score: r.score,
      points: r.points,
      oldPoints: l.pointsPossible,
      categoryId: null,
    };
    if (r.excused) {
      plan.push({ ...base, kind: "excused", defaultOn: true });
    } else if (r.score === null) {
      plan.push({ ...base, kind: "same", defaultOn: false });
    } else if (l.pointsPossible > 0 && l.pointsPossible !== r.points) {
      // Same name, different points: scoring it against the wrong total would give the wrong percent.
      plan.push({ ...base, kind: "points", defaultOn: false });
    } else if (l.score === null) {
      plan.push({ ...base, kind: "fill", defaultOn: true });
    } else if (l.score === r.score) {
      plan.push({ ...base, kind: "same", defaultOn: false });
    } else {
      plan.push({ ...base, kind: "change", defaultOn: false });
    }
  }
  return plan;
}

/**
 * The text of several screenshots of one Grades page (scrolled, so they may overlap) as one paste. A line already seen
 * in an earlier picture is left out; identical lines inside one picture are kept, since two real rows can match.
 */
export function mergePictureTexts(texts: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const text of texts) {
    const here = new Set<string>();
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const key = line.replace(/\s+/g, " ").toLowerCase();
      if (seen.has(key)) continue;
      here.add(key);
      out.push(line);
    }
    here.forEach((k) => seen.add(k));
  }
  return out.join("\n");
}

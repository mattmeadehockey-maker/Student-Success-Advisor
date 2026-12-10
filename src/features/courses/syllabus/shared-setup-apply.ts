/**
 * The browser-safe half of shared syllabus setups: the shape, and filling a draft from one. The database half is
 * shared-setup.ts. No server imports here, so the review screen can use it.
 */

import { z } from "zod";
import { normalizeTitle } from "@/shared/lib/text";
import type { SyllabusDraft } from "./draft";

export const SetupSchema = z.object({
  gradingMode: z.enum(["weighted", "points"]),
  categories: z
    .array(
      z.object({
        name: z.string().max(120),
        weight: z.number().finite().nullable(),
        dropLowest: z.number().int().min(0).max(50),
      }),
    )
    .max(50),
  useScale: z.boolean(),
  gradeScale: z.array(z.object({ letter: z.string().max(8), minPercent: z.number().finite() })).max(30),
});
export type SharedSetup = z.infer<typeof SetupSchema>;

export interface SharedOffer {
  setup: SharedSetup;
  /** How many students confirmed this setup. */
  confirmed: number;
}

/** "FIN 3520-01" and "fin3520 01" are the same course section. */
export const codeKey = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const termKey = (term: string) => normalizeTitle(term);

/** The setup a draft would share: only what the grading is built from. */
export function setupOf(draft: SyllabusDraft): SharedSetup {
  return {
    gradingMode: draft.gradingMode,
    categories: draft.categories
      .filter((c) => c.include && c.name.trim())
      .map((c) => ({ name: c.name.trim(), weight: c.weight, dropLowest: c.dropLowest })),
    useScale: draft.useScale,
    gradeScale: draft.useScale ? draft.gradeScale.map((g) => ({ letter: g.letter, minPercent: g.minPercent })) : [],
  };
}

/**
 * Fills a draft's grading setup from a shared one. Categories are matched by name: a match takes the weight and
 * drops; a shared category the draft lacks is added. Assignments, dates and rules are left as read from this
 * student's own syllabus. The student reviews the result like any other draft.
 */
export function applySetup(draft: SyllabusDraft, setup: SharedSetup): SyllabusDraft {
  const byName = new Map(setup.categories.map((c) => [normalizeTitle(c.name), c]));
  const seen = new Set<string>();
  const categories = draft.categories.map((c) => {
    const hit = byName.get(normalizeTitle(c.name));
    if (!hit) return c;
    seen.add(normalizeTitle(c.name));
    return { ...c, weight: hit.weight, dropLowest: hit.dropLowest, include: true };
  });
  let n = 0;
  for (const c of setup.categories) {
    if (seen.has(normalizeTitle(c.name))) continue;
    categories.push({
      key: `shared-${n++}`,
      name: c.name,
      weight: c.weight,
      dropLowest: c.dropLowest,
      quote: null,
      existingId: null,
      include: true,
    });
  }
  return {
    ...draft,
    gradingMode: setup.gradingMode,
    categories,
    useScale: setup.useScale && setup.gradeScale.length > 0,
    gradeScale: setup.gradeScale.length > 0 ? setup.gradeScale : draft.gradeScale,
  };
}

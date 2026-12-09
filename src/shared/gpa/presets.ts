/**
 * School presets: a ready-made set of GPA lines and credits to graduate a student can apply in one step. Pure. Only
 * Babson has one (confirmed by the owner 2026-12-09); other schools stay neutral. Applying never silently replaces
 * what a student set: planPreset lists every change first, and anything that overwrites a value is marked.
 */

import { DEFAULT_HONORS, type HonorLevel } from "./honors";

export interface SchoolPreset {
  id: string;
  name: string;
  /** Latin honors, cumulative; and the Dean's list, measured per semester. */
  lines: readonly HonorLevel[];
  creditsRequired: number;
  /** Rules the app can't enforce yet, shown with the preview so nobody assumes they are checked. */
  notes: readonly string[];
}

export const BABSON_PRESET: SchoolPreset = {
  id: "babson",
  name: "Babson",
  lines: [...DEFAULT_HONORS, { label: "Dean's list", minGpa: 3.3, scope: "semester" }],
  creditsRequired: 128,
  notes: [
    "Dean's list at Babson also needs at least 12 letter-graded credits in the semester. The app does not check that.",
  ],
};

/** Whether a free-text school answer means Babson ("Babson", "Babson College", "babson"). */
export const isBabsonSchool = (school: string | null | undefined): boolean => /\bbabson\b/i.test(school ?? "");

export interface PresetChange {
  what: string;
  from: string;
  to: string;
  /** True when it replaces a value the student already set. */
  overwrites: boolean;
}

export interface PresetPlan {
  changes: PresetChange[];
  /** What to save: the honors lines (preset's, plus any of the student's own that it doesn't name) and the credits. */
  honors: HonorLevel[];
  creditsRequired: number;
  /** Nothing would change. */
  upToDate: boolean;
}

const sameLine = (a: HonorLevel, b: HonorLevel) =>
  a.label.toLowerCase() === b.label.toLowerCase() && a.minGpa === b.minGpa && (a.scope ?? "c") === (b.scope ?? "c");
const describe = (l: HonorLevel) =>
  `${l.label} ${l.minGpa.toFixed(2)}${l.scope === "semester" ? " (each semester)" : ""}`;

/**
 * `current.honors` null means the student never edited their lines, so they see the suggested ones. The student's own
 * lines that the preset doesn't name are kept; a line with the same name but a different GPA or scope is replaced.
 */
export function planPreset(
  current: { honors: readonly HonorLevel[] | null; creditsRequired: number | null },
  preset: SchoolPreset,
): PresetPlan {
  const have = current.honors ?? DEFAULT_HONORS;
  const changes: PresetChange[] = [];
  const kept = have.filter((h) => !preset.lines.some((p) => p.label.toLowerCase() === h.label.toLowerCase()));
  for (const line of preset.lines) {
    const existing = have.find((h) => h.label.toLowerCase() === line.label.toLowerCase());
    if (existing && sameLine(existing, line)) continue;
    changes.push({
      what: existing ? line.label : `GPA line: ${line.label}`,
      from: existing ? describe(existing) : "not set",
      to: describe(line),
      overwrites: Boolean(existing),
    });
  }
  if (current.creditsRequired !== preset.creditsRequired)
    changes.push({
      what: "Credits to graduate",
      from: current.creditsRequired === null ? "not set" : String(current.creditsRequired),
      to: String(preset.creditsRequired),
      overwrites: current.creditsRequired !== null,
    });
  const honors = [...kept, ...preset.lines].sort((a, b) => a.minGpa - b.minGpa);
  return { changes, honors, creditsRequired: preset.creditsRequired, upToDate: changes.length === 0 };
}

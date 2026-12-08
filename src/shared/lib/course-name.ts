/**
 * What a course is called on screen. A student can give a course their own name ("Security Valuation" for FIN 3520);
 * the official code stays on the course for matching with Canvas and syllabi and for showing small next to the name.
 *
 * This is the ONE place that decides "display name if set, otherwise the official code". Loaders call `courseLabel`
 * once, so every screen, chart and sentence (including what Plan writes) uses the same name. Never match or look up
 * a course by its label: use its id (or Canvas course id).
 */

export const DISPLAY_NAME_MAX = 60;

/** The display name without stray spaces, or null when there is none (empty or only spaces counts as none). */
export function cleanDisplayName(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").replace(/\s+/g, " ").trim();
  return trimmed === "" ? null : trimmed;
}

/** The name to show for a course: its display name if the student set one, otherwise the official code. */
export function courseLabel(course: { code: string; displayName?: string | null }): string {
  return cleanDisplayName(course.displayName) ?? course.code;
}

export interface CanvasNameParts {
  /** "Fall 2026". */
  term: string;
  /** "FIN 3520". */
  code: string;
  /** "Section 01", or null. */
  section: string | null;
}

const CODE_LIKE =
  /^(\d{4})\s*(Fall|Spring|Summer|Winter)[\s_-]+([A-Za-z]{2,5})\s*-?\s*(\d{3,4}[A-Za-z]?)(?:[\s_-]+(\w+))?$/i;

/**
 * Canvas often names a course by its section code ("2026Fall-AQM2000-02") instead of a title. This reads that
 * pattern; null means the name is a real title (or something else) and should be shown as it is.
 */
export function canvasNameParts(name: string | null | undefined): CanvasNameParts | null {
  const m = CODE_LIKE.exec((name ?? "").trim());
  if (!m) return null;
  const season = m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase();
  return {
    term: `${season} ${m[1]}`,
    code: `${m[3].toUpperCase()} ${m[4].toUpperCase()}`,
    section: m[5] ? `Section ${m[5]}` : null,
  };
}

/** Where a course is shown by its full name rather than its code: the display name if set, else the official name. */
export function courseFullName(course: { name: string; displayName?: string | null }): string {
  return cleanDisplayName(course.displayName) ?? canvasNameParts(course.name)?.code ?? course.name;
}

/**
 * A course row ready for screens: `code` becomes the name to show and the official code moves to `officialCode`.
 * Every loader that hands course rows to the UI runs them through this.
 */
export function withCourseLabel<T extends { code: string; displayName?: string | null }>(
  row: T,
): T & { officialCode: string } {
  return { ...row, officialCode: row.code, code: courseLabel(row) };
}

/** The official code to show small beside the label, or null when the label already is the official code. */
export function officialHint(course: { code: string; displayName?: string | null }): string | null {
  return cleanDisplayName(course.displayName) === null ? null : course.code;
}

/** The small gray line beside a course's name: its official code when it has a display name, else its Canvas name. */
export function officialLine(course: {
  code: string;
  officialCode?: string;
  displayName?: string | null;
  name: string;
}): string | null {
  if (cleanDisplayName(course.displayName) !== null) return course.officialCode ?? course.code;
  // A section code like "2026Fall-AQM2000-02" says nothing the code and subtitle don't: show nothing.
  return canvasNameParts(course.name) ? null : course.name;
}

export type DisplayNameCheck = { ok: true; value: string | null } | { ok: false; message: string };

/** Checks what the student typed. Empty (or only spaces) is allowed and means "go back to the official name". */
export function checkDisplayName(input: unknown): DisplayNameCheck {
  if (typeof input !== "string") return { ok: false, message: "Enter a name." };
  const value = cleanDisplayName(input);
  if (value !== null && value.length > DISPLAY_NAME_MAX)
    return { ok: false, message: `Use ${DISPLAY_NAME_MAX} characters or fewer (this one is ${value.length}).` };
  return { ok: true, value };
}

/** Whether a course matches what the student typed in a search or filter: its display name, code or official name. */
export function matchesCourseQuery(
  course: { code: string; name?: string | null; displayName?: string | null },
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (q === "") return true;
  return [cleanDisplayName(course.displayName), course.code, course.name].some(
    (t) => !!t && t.toLowerCase().includes(q),
  );
}

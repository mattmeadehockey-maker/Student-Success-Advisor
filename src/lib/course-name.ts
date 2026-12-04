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

/** Where a course is shown by its full name rather than its code: the display name if set, else the official name. */
export function courseFullName(course: { name: string; displayName?: string | null }): string {
  return cleanDisplayName(course.displayName) ?? course.name;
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
}): string {
  return cleanDisplayName(course.displayName) === null ? course.name : (course.officialCode ?? course.code);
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

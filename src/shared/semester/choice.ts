/**
 * Owns which semester the semester-aware pages (Home, Insights, Planner, Data) show. The choice lives in the address
 * (`?semester=<id>`, or `?scope=all` for All semesters) so a link opens the same view, and in a cookie so it carries
 * over when the address has none (opening the app, or a menu link). The address wins over the cookie. Pure: the
 * server helper reads the cookie and the picker writes it.
 */

export const SEMESTER_PARAM = "semester";
export const SCOPE_PARAM = "scope";
/** Cookie that remembers the last choice: a semester id, or "all". */
export const SEMESTER_COOKIE = "semester";
export const ALL_SEMESTERS_VALUE = "all";
/** About 400 days, the longest a browser keeps a cookie. */
export const SEMESTER_COOKIE_MAX_AGE_S = 400 * 24 * 60 * 60;

export interface SemesterChoice {
  /** The chosen semester id; undefined means "the default" (the newest semester with courses). */
  semesterId: string | undefined;
  /** True for All semesters. */
  all: boolean;
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The choice from the address, falling back to the cookie. A malformed value is ignored (the loaders fall back to
 * the default semester for an id that isn't the student's own).
 */
export function semesterChoice(
  searchParams: Record<string, string | string[] | undefined>,
  cookieValue: string | undefined,
): SemesterChoice {
  if (first(searchParams[SCOPE_PARAM]) === ALL_SEMESTERS_VALUE) return { semesterId: undefined, all: true };
  const fromUrl = first(searchParams[SEMESTER_PARAM]);
  if (fromUrl && SAFE_ID.test(fromUrl)) return { semesterId: fromUrl, all: false };
  if (cookieValue === ALL_SEMESTERS_VALUE) return { semesterId: undefined, all: true };
  if (cookieValue && SAFE_ID.test(cookieValue)) return { semesterId: cookieValue, all: false };
  return { semesterId: undefined, all: false };
}

/** The query string (without "?") that carries a choice, for links between semester-aware pages. Empty for none. */
export function semesterQuery(choice: { semesterId?: string | null; all?: boolean }): string {
  if (choice.all) return `${SCOPE_PARAM}=${ALL_SEMESTERS_VALUE}`;
  return choice.semesterId ? `${SEMESTER_PARAM}=${encodeURIComponent(choice.semesterId)}` : "";
}

/**
 * Pages under the semester-aware sections that don't follow the choice: the Calendar lists every course, and the plan
 * pages are always for the current semester.
 */
const EVERY_SEMESTER = ["/planner/calendar", "/planner/week", "/planner/month", "/planner/semester"];

/** Pages whose content depends on the semester; the picker shows on these, and menu links to them keep the choice. */
export function isSemesterAware(pathname: string): boolean {
  if (EVERY_SEMESTER.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return false;
  return (
    pathname === "/" || ["/insights", "/planner", "/data"].some((p) => pathname === p || pathname.startsWith(`${p}/`))
  );
}

/** Pages that can show All semesters (only Insights has career-wide views). */
export function allowsAllSemesters(pathname: string): boolean {
  return pathname === "/insights" || pathname.startsWith("/insights/");
}

/** The semester for pages that show one semester only: "All semesters" there means the default semester. */
export function singleSemesterId(choice: SemesterChoice): string | undefined {
  return choice.all ? undefined : choice.semesterId;
}

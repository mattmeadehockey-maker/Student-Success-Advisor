/**
 * Every kind of email the engine knows about, with its default rules. Pure data: admins can override the caps on
 * Admin → Email (email_kind_settings), and students switch groups of kinds on or off in Settings.
 *
 * `class`:  service = about their account or a broken connection (never counted against the budget);
 *           lifecycle = getting started and coming back; academic = about their own classes.
 * `priority`: lower wins when several emails qualify at once.
 */

export type EmailClass = "service" | "lifecycle" | "academic";

/** What a student sees as one switch in Settings (several kinds can share a switch). */
export type KindGroup = "recap" | "deadlines" | "grades" | "setup" | "checkins" | "news";

export interface KindDef {
  key: string;
  label: string;
  /** One sentence for the admin and the student's email settings. */
  description: string;
  class: EmailClass;
  group: KindGroup | null;
  priority: number;
  /** Counts toward the weekly budget and the gap between emails. */
  budgeted: boolean;
  /** A reminder to come back: skipped when the student used the site in the last day. */
  nudge: boolean;
  /** Which cadence levels may receive it. */
  cadences: ("normal" | "light" | "minimal")[];
  /** Default cap: at most `max` sent in any `days`-day window (null = only the dedupe key limits it). */
  cap: { max: number; days: number } | null;
  /** Academic emails pause between terms (no semester in progress). */
  pausesBetweenTerms: boolean;
}

const ALL: KindDef["cadences"] = ["normal", "light", "minimal"];

export const KINDS: readonly KindDef[] = [
  {
    key: "deadline_heads_up",
    label: "Deadline heads-up",
    description: "A big exam or assignment is coming up and you haven't been on the site in a few days.",
    class: "academic",
    group: "deadlines",
    priority: 10,
    budgeted: true,
    nudge: true,
    cadences: ["normal", "light"],
    cap: { max: 1, days: 4 },
    pausesBetweenTerms: true,
  },
  {
    key: "grade_moved",
    label: "Grade changed",
    description: "A course's letter grade moved up or down.",
    class: "academic",
    group: "grades",
    priority: 20,
    budgeted: true,
    nudge: false,
    cadences: ["normal"],
    cap: { max: 1, days: 7 },
    pausesBetweenTerms: true,
  },
  {
    key: "weekly_recap",
    label: "Weekly recap",
    description: "One email a week: what's due, new scores and how your courses moved.",
    class: "academic",
    group: "recap",
    priority: 30,
    budgeted: true,
    nudge: false,
    cadences: ALL,
    cap: { max: 1, days: 6 },
    pausesBetweenTerms: false,
  },
  {
    key: "syllabus_review",
    label: "Syllabus ready to review",
    description: "A syllabus has been read and is waiting for you to confirm the weights.",
    class: "lifecycle",
    group: "setup",
    priority: 40,
    budgeted: false,
    nudge: true,
    cadences: ["normal", "light"],
    cap: { max: 1, days: 3 },
    pausesBetweenTerms: false,
  },
  {
    key: "welcome",
    label: "Welcome",
    description: "A short hello once your email is confirmed.",
    class: "lifecycle",
    group: "setup",
    priority: 45,
    budgeted: false,
    nudge: false,
    cadences: ["normal"],
    cap: { max: 1, days: 36500 },
    pausesBetweenTerms: false,
  },
  {
    key: "setup_nudge",
    label: "Finish setting up",
    description: "A reminder of the one step left in setting up.",
    class: "lifecycle",
    group: "setup",
    priority: 50,
    budgeted: true,
    nudge: true,
    cadences: ["normal"],
    cap: { max: 2, days: 36500 },
    pausesBetweenTerms: false,
  },
  {
    key: "winback",
    label: "What changed while you were away",
    description: "Checks in after a couple of weeks away, only when there's something new to see.",
    class: "lifecycle",
    group: "checkins",
    priority: 60,
    budgeted: true,
    nudge: true,
    cadences: ["normal"],
    cap: { max: 1, days: 14 },
    pausesBetweenTerms: false,
  },
  {
    key: "semester_start",
    label: "New semester",
    description: "A new term is starting and you haven't set it up yet.",
    class: "lifecycle",
    group: "checkins",
    priority: 70,
    budgeted: true,
    nudge: true,
    cadences: ["normal"],
    cap: { max: 1, days: 90 },
    pausesBetweenTerms: false,
  },
  {
    key: "semester_recap",
    label: "Semester recap",
    description: "Your term GPA and best course when the semester wraps up.",
    class: "academic",
    group: "checkins",
    priority: 75,
    budgeted: true,
    nudge: false,
    cadences: ["normal", "light"],
    cap: { max: 1, days: 90 },
    pausesBetweenTerms: false,
  },
  {
    key: "announcement",
    label: "Product news",
    description: "Something new on the site, from the person who runs it.",
    class: "lifecycle",
    group: "news",
    priority: 90,
    budgeted: true,
    nudge: false,
    cadences: ["normal"],
    cap: { max: 1, days: 14 },
    pausesBetweenTerms: false,
  },
  {
    key: "canvas_broken",
    label: "Canvas connection problem",
    description: "Your grades stopped updating because the Canvas connection needs attention.",
    class: "service",
    group: null,
    priority: 5,
    budgeted: false,
    nudge: false,
    cadences: ALL,
    cap: { max: 1, days: 7 },
    pausesBetweenTerms: false,
  },
];

const BY_KEY = new Map(KINDS.map((k) => [k.key, k]));

export const kindDef = (key: string): KindDef | undefined => BY_KEY.get(key);

export const GROUP_LABELS: Record<KindGroup, { label: string; description: string }> = {
  recap: { label: "Weekly recap", description: "What's due, new scores and how your courses moved." },
  deadlines: { label: "Deadline heads-ups", description: "Big exams and assignments coming up." },
  grades: { label: "Grade changes", description: "When a course's letter grade moves." },
  setup: { label: "Setup and syllabus reminders", description: "Finishing setup and confirming a syllabus." },
  checkins: { label: "Check-ins", description: "A note after time away, and at the start and end of a semester." },
  news: { label: "Product news", description: "New things on the site." },
};

/** The kinds a switch controls. */
export const kindsInGroup = (g: KindGroup): string[] => KINDS.filter((k) => k.group === g).map((k) => k.key);

export const CADENCES = ["normal", "light", "minimal", "off"] as const;
export type Cadence = (typeof CADENCES)[number];

export const CADENCE_INFO: Record<Cadence, { label: string; description: string; weeklyBudget: number }> = {
  normal: {
    label: "Normal",
    description: "Up to two emails a week, only when there's something worth saying.",
    weeklyBudget: 2,
  },
  light: {
    label: "Light",
    description: "The weekly recap and big deadlines, at most one email a week.",
    weeklyBudget: 1,
  },
  minimal: { label: "Minimal", description: "A recap every two weeks. Nothing else.", weeklyBudget: 1 },
  off: { label: "Off", description: "Only account emails, like password resets.", weeklyBudget: 0 },
};

export const DEFAULTS = {
  /** Non-service emails in any 7 days at "normal"; light and minimal use their own number above. */
  weeklyBudget: 2,
  /** Hours between two budgeted emails. */
  minGapHours: 48,
  /** Local hours (inclusive start, exclusive end) when anything but the recap may go out. */
  quietStartHour: 8,
  quietEndHour: 20,
  /** The weekly recap goes out on this local day (0 = Sunday) from this hour for two hours. */
  recapDay: 0,
  recapHour: 18,
  /** A nudge is skipped if they used the site this recently. */
  recentlyActiveHours: 24,
  /** After this many days away only service email is sent. */
  lapsedAfterDays: 60,
} as const;

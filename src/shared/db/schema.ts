/**
 * Database schema (SQLite via Drizzle).
 *
 * Conventions:
 * - ids are text UUIDs, so rows can later move between databases or users.
 * - Instants (due dates, sync times) are integer ms timestamps → Date.
 * - Calendar days (term start, task days, key dates) are "YYYY-MM-DD" text,
 *   read in the student's time zone.
 * - Every course hangs off a student. A student signs in through an account (username, email,
 *   password) and a session cookie; every read goes through getCurrentStudent.
 */

import { relations, sql } from "drizzle-orm";
import {
  TRANSCRIPT_CHOICES,
  TRANSCRIPT_GRADE_TYPES,
  type TranscriptChoice,
  type TranscriptGradeType,
  type TranscriptTotals,
} from "@/features/data/transcript/types";
import { DEGREE_REPORT_STATUSES, type DegreeProgress } from "@/features/data/degree/types";
import type { DegreePlan } from "@/features/data/degree/plan/types";
import {
  type AnySQLiteColumn,
  blob,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = (column = "created_at") =>
  integer(column, { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
    .$onUpdateFn(() => new Date());

export const GRADING_MODES = ["weighted", "points"] as const;
export const ASSIGNMENT_STATUSES = ["upcoming", "submitted", "graded", "missing", "excused"] as const;
export const ASSIGNMENT_SOURCES = ["syllabus", "canvas", "ics", "manual"] as const;
export const KEY_DATE_TYPES = ["exam", "no-class", "other"] as const;
export const EVENT_REPEATS = ["none", "daily", "weekly", "monthly"] as const;
export const EVENT_LABELS = ["personal", "work", "club", "appointment", "travel"] as const;
export const RULE_SOURCES = ["syllabus", "canvas", "manual"] as const;
export const JOURNAL_IMPACTS = ["positive", "neutral", "negative"] as const;
/** A journal row is a note the student wrote, or a habit saved from the Advisor's daily habit card. */
export const JOURNAL_KINDS = ["note", "habit"] as const;
export const PLAN_TIME_FRAMES = ["week", "month", "semester"] as const;
export const PLAN_FEEDBACK_STATUSES = ["done", "not-useful"] as const;
export const PLAN_WRITERS = ["template", "gemini"] as const;
export const TRANSCRIPT_STATUSES = ["extracting", "ready", "failed", "applied"] as const;
export { TRANSCRIPT_CHOICES, TRANSCRIPT_GRADE_TYPES, type TranscriptChoice, type TranscriptTotals };

/**
 * What Canvas last reported for an assignment. Sync compares Canvas's new
 * values and the local values against this: a field changed only on Canvas
 * is updated, changed only locally is kept, changed on both goes to review.
 */
export interface AssignmentCanvasSnapshot {
  dueAt: number | null;
  pointsPossible: number | null;
  score: number | null;
  status: (typeof ASSIGNMENT_STATUSES)[number] | null;
}

export interface StoredPlanStep {
  key: string;
  title: string;
  daysBefore: number;
  minutes: number;
}

export interface CategoryCanvasSnapshot {
  weight: number;
  dropLowest: number;
}

// ---------------------------------------------------------------------------

/**
 * An institution: a college or university that holds a license (its advising office runs it), kept apart from the
 * individual students who use the app on their own. A student with `institutionId` null is an individual; one with an
 * institution id is covered by that institution and is the only kind its advisors may see. Every institution-owned
 * record carries the institution id (see shared/institution/institutions.ts), so one institution never reads another's.
 */
export const institutions = sqliteTable(
  "institutions",
  {
    id: id(),
    name: text("name").notNull(),
    /** "pilot" (free semester) or "licensed"; "ended" keeps the row but ends the institution's reach into its students. */
    status: text("status", { enum: ["pilot", "licensed", "closing", "ended", "closed"] })
      .notNull()
      .default("pilot"),
    /** The advisor view (summaries, alerts, briefs) stays off until the data agreement is signed. */
    advisorViewEnabled: integer("advisor_view_enabled", { mode: "boolean" }).notNull().default(false),
    /** Most students the institution may have; null = no limit set yet. Sign-up with its code stops at the limit. */
    seatLimit: integer("seat_limit"),
    /** Email domains the institution's students use (comma separated, e.g. "babson.edu"); used for SSO matching. */
    emailDomains: text("email_domains"),
    /** Monthly AI requests per student when the institution's own key is used; null = the app default. */
    aiMonthlyCapPerStudent: integer("ai_monthly_cap_per_student"),
    /** License facts, set by the Owner. `priceNote` is free text and never shown to the institution's people. */
    licenseStartsAt: integer("license_starts_at", { mode: "timestamp_ms" }),
    renewsAt: integer("renews_at", { mode: "timestamp_ms" }),
    priceNote: text("price_note"),
    /** When the Owner ticked "data agreement signed", and who. No staff view shows student data before this. */
    agreementSignedAt: integer("agreement_signed_at", { mode: "timestamp_ms" }),
    agreementSignedBy: text("agreement_signed_by").references((): AnySQLiteColumn => accounts.id, {
      onDelete: "set null",
    }),
    /** When the Owner ended the license; everyone has until `deleteAfter` (30 days) to download their data. */
    closingStartedAt: integer("closing_started_at", { mode: "timestamp_ms" }),
    deleteAfter: integer("delete_after", { mode: "timestamp_ms" }),
    /** The last reminder day sent (7, 21 or 28), so each goes out once. */
    closingNoticeDay: integer("closing_notice_day").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("institutions_name_unique").on(sql`lower(${t.name})`)],
);

export const students = sqliteTable("students", {
  id: id(),
  name: text("name").notNull(),
  /** What the student told us at sign-up (null for accounts made before names were collected). `name` is "First Last". */
  firstName: text("first_name"),
  lastName: text("last_name"),
  /** The institution that covers this student (null = an individual on their own). Set by an institution invite. */
  institutionId: text("institution_id").references(() => institutions.id, { onDelete: "set null" }),
  /** Marked "Left" by the Administrator: the seat is freed and the account is deleted after 30 days (`deleteAfter`). */
  leftAt: integer("left_at", { mode: "timestamp_ms" }),
  deleteAfter: integer("delete_after", { mode: "timestamp_ms" }),
  /** On a leave of absence: no seat, no staff view, no AI; all data kept until they return. */
  onLeave: integer("on_leave", { mode: "boolean" }).notNull().default(false),
  /**
   * When the student graduates, and where that date came from: 'workday' (official), 'student_report' (their uploaded
   * degree report) or 'profile'. Only a 'workday' date closes an account on its own; the others wait for the
   * Administrator to confirm. `graduationNoticeFor` is the date the 30-day reminder was last sent for.
   */
  graduationDate: integer("graduation_date", { mode: "timestamp_ms" }),
  graduationDateSource: text("graduation_date_source"),
  graduationNoticeFor: integer("graduation_notice_for", { mode: "timestamp_ms" }),
  /** IANA zone used for "today", task days and display. */
  timezone: text("timezone").notNull().default("America/New_York"),
  /** True once the student has confirmed their time zone (new accounts start on the default). */
  timezoneSet: integer("timezone_set", { mode: "boolean" }).notNull().default(false),
  /** When the student finished or skipped the quick setup; null means a new account that has not seen it yet. Accounts that existed before it was added are marked done. */
  onboardingDoneAt: integer("onboarding_done_at", { mode: "timestamp_ms" }),
  /** How far the quick setup got (0 = not started, 1–5 = the screen to come back to), so it resumes where it stopped. */
  onboardingStep: integer("onboarding_step").notNull().default(0),
  /** True once the student closed the "Finish setup" chip on Home. */
  setupHidden: integer("setup_hidden", { mode: "boolean" }).notNull().default(false),
  /** Whether the Advisor may search the student's journal notes (on by default; the student can turn it off). */
  advisorUsesJournal: integer("advisor_uses_journal", { mode: "boolean" }).notNull().default(true),
  /** Show the quiet "Weeks on track" line on the Journal page (Settings → Account turns it off). */
  showStreak: integer("show_streak", { mode: "boolean" }).notNull().default(true),
  /** Notification kinds the student turned off (Settings → Account); empty means all are on. */
  notificationsOff: text("notifications_off", { mode: "json" })
    .notNull()
    .$type<string[]>()
    .default(sql`'[]'`),
  /** Letter cutoffs and GPA points the student set; null means the standard defaults (src/lib/gpa.ts). */
  /** Cumulative GPA from before the courses tracked here, entered by hand (null when not given). */
  priorGpa: real("prior_gpa"),
  /** The graded credits that GPA is based on. */
  priorCredits: integer("prior_credits"),
  gradeScale: text("grade_scale", { mode: "json" }).$type<{ letter: string; minPercent: number; points: number }[]>(),
  /** Latin-honors GPA cutoffs the student set (lowest to highest); null means the defaults in shared/gpa/honors.ts. */
  honorsCutoffs: text("honors_cutoffs", { mode: "json" }).$type<
    { label: string; minGpa: number; scope?: "semester" }[]
  >(),
  /** Credits needed to graduate, for the GPA path (null when not given). */
  creditsRequired: integer("credits_required"),
  /** Daily study-hours cap for the old study plan (removed 2026-12-08); unused, kept so no live data is lost. */
  dailyHoursCap: real("daily_hours_cap").notNull().default(3),
  createdAt: createdAt(),
});

/**
 * Sign-in details for a student. Kept apart from `students` so the password hash never rides along
 * with the student row that pages read. Usernames and emails are unique ignoring case.
 */
export const accounts = sqliteTable(
  "accounts",
  {
    id: id(),
    /** 'student' (has a student record) or 'staff' (an advisor or administrator at an institution: none). */
    role: text("role", { enum: ["student", "staff"] })
      .notNull()
      .default("student"),
    /** The student this account belongs to; null for staff (rule R1: a student account always has one, staff never). */
    studentId: text("student_id")
      .unique()
      .references(() => students.id, { onDelete: "cascade" }),
    username: text("username").notNull(),
    email: text("email").notNull(),
    /** scrypt hash with its salt and cost; see src/lib/auth/password.ts. */
    passwordHash: text("password_hash").notNull(),
    /** Set by the admin reset command: the next sign-in is sent to change the password. */
    mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
    /** When the owner of the address clicked the link we emailed; null until then (the app is closed to them). */
    emailVerifiedAt: integer("email_verified_at", { mode: "timestamp_ms" }),
    /** The site owner: may use the Owner pages (people, sign-up switch, invites). A flag, not a role. */
    isOwner: integer("is_owner", { mode: "boolean" }).notNull().default(false),
    /** Set by an owner: the account can't sign in and its sessions end. */
    disabledAt: integer("disabled_at", { mode: "timestamp_ms" }),
    /** The campus channel code on the link this person arrived through (?ref=finclub), or null. A channel, not a person. */
    signupRef: text("signup_ref"),
    /** A personal email for getting back in after a school account closes (used from Phase 8; never for marketing). */
    personalEmail: text("personal_email"),
    personalEmailVerifiedAt: integer("personal_email_verified_at", { mode: "timestamp_ms" }),
    /** Two-step sign-in: the authenticator-app secret (AES-256-GCM, see shared/secrets), set while enrolling. */
    totpSecret: text("totp_secret"),
    /** When the first code was confirmed; null means two-step sign-in is off. */
    totpEnabledAt: integer("totp_enabled_at", { mode: "timestamp_ms" }),
    /** The last 30-second step accepted, so one code can't be used twice. */
    totpLastStep: integer("totp_last_step"),
    /** JSON list of SHA-256 hashes of the unused one-time recovery codes. */
    recoveryCodes: text("recovery_codes"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("accounts_username_unique").on(sql`lower(${t.username})`),
    uniqueIndex("accounts_email_unique").on(sql`lower(${t.email})`),
    uniqueIndex("accounts_personal_email_unique")
      .on(sql`lower(${t.personalEmail})`)
      .where(sql`${t.personalEmail} IS NOT NULL`),
  ],
);

/** A signed-in browser. `id` is the SHA-256 of the cookie's token, so a copy of the database can't be used to sign in. */
export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("sessions_account_idx").on(t.accountId)],
);

/**
 * A named group of courses ("Fall 2026"). The student names and orders these; `position` is 0 for the
 * one shown first.
 */
export const semesters = sqliteTable(
  "semesters",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("semesters_student_idx").on(t.studentId)],
);

/**
 * A student's own connections. Anything secret (the Canvas token, the calendar feed link, which carries a
 * private key in its address) is stored encrypted; see src/lib/secrets. One row per student.
 */
export const studentIntegrations = sqliteTable("student_integrations", {
  id: id(),
  studentId: text("student_id")
    .notNull()
    .unique()
    .references(() => students.id, { onDelete: "cascade" }),
  /** True once the student has saved (or cleared) their Canvas connection; until then the owner's .env.local applies. */
  canvasTouched: integer("canvas_touched", { mode: "boolean" }).notNull().default(false),
  /** The Canvas site, e.g. https://school.instructure.com (not secret). */
  canvasBaseUrl: text("canvas_base_url"),
  canvasTokenEnc: text("canvas_token_enc"),
  canvasIcsUrlEnc: text("canvas_ics_url_enc"),
  /** Which course site the feed comes from (canvas, moodle, blackboard, brightspace, google, other); null = canvas. */
  lmsPlatform: text("lms_platform"),
  /** The student's own Google Gemini API key (encrypted, free tier); reads their syllabi and transcript. */
  geminiKeyEnc: text("gemini_key_enc"),
  updatedAt: updatedAt(),
});

export const courses = sqliteTable(
  "courses",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** Which semester group the course is listed under. */
    semesterId: text("semester_id").references(() => semesters.id, { onDelete: "set null" }),
    /** The official course name (from Canvas or the syllabus); sync and re-uploads may update it. */
    name: text("name").notNull(),
    /** The official course code, e.g. "FIN 3520". */
    code: text("code").notNull(),
    /** What the student calls the course. Only the student sets it; null = use the official code. See src/lib/course-name.ts. */
    displayName: text("display_name"),
    term: text("term").notNull(),
    termStartDate: text("term_start_date").notNull(),
    instructor: text("instructor"),
    canvasCourseId: text("canvas_course_id"),
    /** Credits the course counts for in GPA (whole number); null when not set. Unused for pass/fail courses. */
    gradedCredits: integer("graded_credits"),
    /** The course's goal: a letter from its scale, or "Pass" for pass/fail. Null = the student hasn't chosen one yet. */
    targetGrade: text("target_grade"),
    /**
     * When the student chose the goal. Null with a letter in `targetGrade` means an old default "A" nobody confirmed
     * (shown as a "default goal" until they answer the Set-your-goals prompt).
     */
    goalSetAt: integer("goal_set_at", { mode: "timestamp_ms" }),
    /** Percent that counts as passing for a "Pass" target; null = the lowest passing letter on the scale. */
    passingPercent: real("passing_percent"),
    gradingMode: text("grading_mode", { enum: GRADING_MODES }).notNull().default("weighted"),
    /** Hex color for course-coded UI (timeline, chips). */
    color: text("color").notNull().default("#6366f1"),
    /** Canvas's own current score, kept to sanity-check ours (section 5). */
    canvasCurrentScore: real("canvas_current_score"),
    canvasScoreSyncedAt: integer("canvas_score_synced_at", {
      mode: "timestamp_ms",
    }),
    /** When the student marked the course finished and graded (the teacher gave a final mark); null = still live. */
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
    /** The teacher's final mark as the student reported it: a letter from the scale, or "Pass" / "Fail". */
    finalGrade: text("final_grade"),
    /** The teacher's final percent, when the student knows it. */
    finalPercent: real("final_percent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("courses_student_idx").on(t.studentId)],
);

export const gradingCategories = sqliteTable(
  "grading_categories",
  {
    id: id(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Percent of the final grade (0–100). Ignored for points-mode courses. */
    weight: real("weight").notNull().default(0),
    dropLowest: integer("drop_lowest").notNull().default(0),
    notes: text("notes"),
    canvasGroupId: text("canvas_group_id"),
    canvasSnapshot: text("canvas_snapshot", {
      mode: "json",
    }).$type<CategoryCanvasSnapshot>(),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("categories_course_idx").on(t.courseId)],
);

/** Empty for a course means "use the default 93/90/87… scale". */
export const gradeScaleEntries = sqliteTable(
  "grade_scale_entries",
  {
    id: id(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    letter: text("letter").notNull(),
    minPercent: real("min_percent").notNull(),
  },
  (t) => [uniqueIndex("scale_course_letter_idx").on(t.courseId, t.letter)],
);

export const assignments = sqliteTable(
  "assignments",
  {
    id: id(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    categoryId: text("category_id").references(() => gradingCategories.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    dueAt: integer("due_at", { mode: "timestamp_ms" }),
    pointsPossible: real("points_possible").notNull().default(0),
    score: real("score"),
    status: text("status", { enum: ASSIGNMENT_STATUSES }).notNull().default("upcoming"),
    isExtraCredit: integer("is_extra_credit", { mode: "boolean" }).notNull().default(false),
    neverDrop: integer("never_drop", { mode: "boolean" }).notNull().default(false),
    source: text("source", { enum: ASSIGNMENT_SOURCES }).notNull().default("manual"),
    canvasAssignmentId: text("canvas_assignment_id"),
    canvasSnapshot: text("canvas_snapshot", {
      mode: "json",
    }).$type<AssignmentCanvasSnapshot>(),
    estimatedHours: real("estimated_hours"),
    /** When the score was posted; drives the grade-over-time chart. */
    gradedAt: integer("graded_at", { mode: "timestamp_ms" }),
    /**
     * What Canvas reports about the submission and the class. Canvas owns these: they are overwritten on
     * every sync and never go through review. All are null when Canvas hasn't said (or there is no Canvas link).
     * secondsLate is 0 for on-time work; pointsDeducted is the late penalty in points.
     */
    submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
    secondsLate: integer("seconds_late"),
    pointsDeducted: real("points_deducted"),
    /** Class score statistics, in the assignment's own points; only some instructors let Canvas show them. */
    classMin: real("class_min"),
    classQ1: real("class_q1"),
    classMedian: real("class_median"),
    classQ3: real("class_q3"),
    classMax: real("class_max"),
    classMean: real("class_mean"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("assignments_course_idx").on(t.courseId), index("assignments_due_idx").on(t.dueAt)],
);

export const SYLLABUS_STATUSES = ["extracting", "ready", "failed", "confirmed"] as const;

/**
 * One uploaded syllabus. Extraction output stays here, unconfirmed, until the
 * student confirms it on the review screen; only then is it copied into the
 * course/category/scale/assignment tables.
 *
 * courseId is null for a syllabus that will create a new course; it is set
 * when the student confirms.
 */
export const syllabusDocs = sqliteTable(
  "syllabus_docs",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    courseId: text("course_id").references(() => courses.id, {
      onDelete: "cascade",
    }),
    /** For an upload that will create a new course: the semester it was uploaded under. */
    semesterId: text("semester_id").references(() => semesters.id, { onDelete: "set null" }),
    /** Path relative to the project root, e.g. data/uploads/<id>.pdf. */
    filePath: text("file_path").notNull(),
    originalName: text("original_name").notNull().default("syllabus.pdf"),
    status: text("status", { enum: SYLLABUS_STATUSES }).notNull().default("extracting"),
    /** User-facing failure reason (never contains secrets). */
    error: text("error"),
    model: text("model"),
    rawExtractionJson: text("raw_extraction_json", { mode: "json" }),
    uploadedAt: createdAt(),
    confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("syllabus_student_idx").on(t.studentId)],
);

/**
 * One uploaded transcript. The PDF is read in memory and never saved (it carries the student ID and date of
 * birth); what is kept is Gemini's reading of the term tables, with no ID or birth date, so the numbers can be
 * re-checked. Nothing reaches the term and course tables below until the student applies it.
 */
export const transcriptImports = sqliteTable(
  "transcript_imports",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull().default("transcript.pdf"),
    status: text("status", { enum: TRANSCRIPT_STATUSES }).notNull().default("extracting"),
    /** User-facing failure reason (never contains secrets). */
    error: text("error"),
    model: text("model"),
    /** The draft as Gemini returned it (or an empty draft for manual entry). Contains no student ID or birth date. */
    rawExtractionJson: text("raw_extraction_json", { mode: "json" }),
    /** Optional: the program line from the header. */
    program: text("program"),
    uploadedAt: createdAt(),
    appliedAt: integer("applied_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("transcript_imports_student_idx").on(t.studentId)],
);

/** One term block of an applied transcript ("Fall 2024"), with the totals the transcript printed for it. */
export const transcriptTerms = sqliteTable(
  "transcript_terms",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    importId: text("import_id")
      .notNull()
      .references(() => transcriptImports.id, { onDelete: "cascade" }),
    /** As printed, e.g. "Fall 2024". */
    name: text("name").notNull(),
    /** Normalized "2024-fall" for matching against the app's own semesters; null when the name has no season and year. */
    termKey: text("term_key"),
    /** Oldest first: year * 10 + season order. */
    sortKey: integer("sort_key").notNull().default(0),
    /** Where the student dragged this semester on the Gradebook's Courses tab; null until they reorder (then newest first). */
    position: integer("position"),
    statedPeriod: text("stated_period", { mode: "json" }).$type<TranscriptTotals | null>(),
    statedCumulative: text("stated_cumulative", { mode: "json" }).$type<TranscriptTotals | null>(),
  },
  (t) => [index("transcript_terms_student_idx").on(t.studentId), index("transcript_terms_import_idx").on(t.importId)],
);

/** One course row of a transcript term. Grades here come from the transcript; the student may keep the app's value instead. */
export const transcriptCourses = sqliteTable(
  "transcript_courses",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    termId: text("term_id")
      .notNull()
      .references(() => transcriptTerms.id, { onDelete: "cascade" }),
    /** The official code as printed, e.g. "ACC 1000". */
    code: text("code").notNull(),
    /** Title in title case. */
    title: text("title").notNull(),
    /** What the student calls it; only the student sets it (see src/lib/course-name.ts). */
    displayName: text("display_name"),
    /** The final grade as printed ("A-", "P", "W", "In Progress"); null when none. */
    grade: text("grade"),
    gradeType: text("grade_type", { enum: TRANSCRIPT_GRADE_TYPES }).notNull().default("letter"),
    creditsAttempted: real("credits_attempted").notNull().default(0),
    creditsEarned: real("credits_earned").notNull().default(0),
    /** Grade points as printed, if any (kept only for the totals check). */
    gradePoints: real("grade_points"),
    position: integer("position").notNull().default(0),
    /** The row as printed, with no ID or birth date, for re-checking. */
    sourceLine: text("source_line"),
    /** The app course this row was matched to (same term and code), if any. */
    matchedCourseId: text("matched_course_id").references(() => courses.id, { onDelete: "set null" }),
    /** What the student chose when the grade differed from the app's; null = not decided. */
    gradeChoice: text("grade_choice", { enum: TRANSCRIPT_CHOICES }),
    /** The app's letter at the moment the student chose to keep it. */
    gradeOverride: text("grade_override"),
    creditsChoice: text("credits_choice", { enum: TRANSCRIPT_CHOICES }),
    creditsOverride: real("credits_override"),
    decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
    /** The student's own note about this course (the professor, what went well); never read from a transcript. */
    notes: text("notes"),
    /** True for a course the student added or changed by hand; a re-uploaded transcript keeps these (see apply.ts). */
    manual: integer("manual", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [
    index("transcript_courses_student_idx").on(t.studentId),
    index("transcript_courses_term_idx").on(t.termId),
    index("transcript_courses_match_idx").on(t.matchedCourseId),
  ],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: id(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    assignmentId: text("assignment_id").references(() => assignments.id, {
      onDelete: "cascade",
    }),
    title: text("title").notNull(),
    /** "YYYY-MM-DD" in the student's time zone. */
    scheduledFor: text("scheduled_for").notNull(),
    estimatedMinutes: integer("estimated_minutes").notNull().default(30),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    /**
     * Which plan step this task is ("t0", "c1", "do"…) when the plan engine
     * made it. Null for tasks it didn't make; those are never moved.
     */
    planStep: text("plan_step"),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_day_idx").on(t.scheduledFor), index("tasks_assignment_step_idx").on(t.assignmentId, t.planStep)],
);

/** Sub-task steps Gemini suggested for one assignment; kept so it's asked only once. */
export const subtaskPlans = sqliteTable("subtask_plans", {
  id: id(),
  assignmentId: text("assignment_id")
    .notNull()
    .unique()
    .references(() => assignments.id, { onDelete: "cascade" }),
  steps: text("steps", { mode: "json" }).notNull().$type<StoredPlanStep[]>(),
  model: text("model").notNull(),
  createdAt: createdAt(),
});

export const keyDates = sqliteTable("key_dates", {
  id: id(),
  courseId: text("course_id")
    .notNull()
    .references(() => courses.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  /** "YYYY-MM-DD". */
  date: text("date").notNull(),
  type: text("type", { enum: KEY_DATE_TYPES }).notNull().default("other"),
});

/** A date the student put on their calendar that belongs to no course (a club meeting, an appointment, a trip). */
export const personalEvents = sqliteTable(
  "personal_events",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** "YYYY-MM-DD". */
    date: text("date").notNull(),
    type: text("type", { enum: KEY_DATE_TYPES }).notNull().default("other"),
    /** The course this event is tied to (it takes the course's colour); null for a personal label. */
    courseId: text("course_id").references(() => courses.id, { onDelete: "cascade" }),
    /** One of EVENT_LABELS when there is no course; null reads as "personal". */
    label: text("label", { enum: EVENT_LABELS }),
    /** The last day of a multi-day event, "YYYY-MM-DD"; null for one day. */
    endDate: text("end_date"),
    /** "HH:MM", 24-hour, in the student's time zone; null for an all-day event. */
    startTime: text("start_time"),
    endTime: text("end_time"),
    location: text("location"),
    notes: text("notes"),
    repeat: text("repeat", { enum: EVENT_REPEATS }).notNull().default("none"),
    /** The last day a repeating event can happen; null means about a year ahead. */
    repeatUntil: text("repeat_until"),
  },
  (t) => [index("personal_events_student_idx").on(t.studentId, t.date)],
);

/**
 * A short note a student writes about how a stretch of the semester went ("Busy week", "Sick"). The
 * Statistics page marks entries on its charts and, later, compares grades after entries with the same tag.
 */
export const journalEntries = sqliteTable(
  "journal_entries",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** When the entry was written (an instant); shown in the student's own time zone. */
    createdAt: createdAt(),
    note: text("note").notNull(),
    tag: text("tag").notNull(),
    impact: text("impact", { enum: JOURNAL_IMPACTS }),
    /**
     * The day the event starts, "YYYY-MM-DD" in the student's time zone. Null on entries written before this
     * column existed: those count as the day they were written. Charts and "How life events affect your
     * scores" read this, not created_at.
     */
    eventStart: text("event_start"),
    /** The last day of the event; null for a single day. */
    eventEnd: text("event_end"),
    /** "habit" rows are kept apart: they show under My habits and stay out of entries and statistics. */
    kind: text("kind", { enum: JOURNAL_KINDS }).notNull().default("note"),
    /** The saved habit's id (from the habit bank, or "personal-…"); null on notes. */
    habitId: text("habit_id"),
  },
  (t) => [index("journal_entries_student_idx").on(t.studentId, t.createdAt)],
);

/** Which courses a journal entry is about (none, one or several). */
export const journalEntryCourses = sqliteTable(
  "journal_entry_courses",
  {
    entryId: text("entry_id")
      .notNull()
      .references(() => journalEntries.id, { onDelete: "cascade" }),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.entryId, t.courseId] })],
);

/**
 * A saved Plan: the recommendations for one week, month or semester, kept so the page never calls Gemini on
 * every load. `periodKey` names the period ("2026-11-30" for the week starting that Monday, "2026-12" for a
 * month, the semester id for a semester). `inputHash` lets a refresh skip work when nothing changed.
 */
export const planSnapshots = sqliteTable(
  "plan_snapshots",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    timeFrame: text("time_frame", { enum: PLAN_TIME_FRAMES }).notNull(),
    periodKey: text("period_key").notNull(),
    generatedAt: createdAt(),
    inputHash: text("input_hash").notNull(),
    /** The facts the plan was built from (ids, numbers, confidence). */
    signals: text("signals", { mode: "json" }).notNull(),
    /** The ranked candidates, before writing. */
    candidates: text("candidates", { mode: "json" }).notNull(),
    /** The final recommendations as shown, plus the focus sentence. */
    recommendations: text("recommendations", { mode: "json" }).notNull(),
    /** Who wrote the sentences: the built-in templates or Gemini. */
    writer: text("writer", { enum: PLAN_WRITERS }).notNull().default("template"),
    model: text("model"),
  },
  (t) => [index("plan_snapshots_student_idx").on(t.studentId, t.timeFrame, t.generatedAt)],
);

/** What the student did with a recommendation. The key (type + course + target date) outlives a regeneration. */
export const planFeedback = sqliteTable(
  "plan_feedback",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    recommendationKey: text("recommendation_key").notNull(),
    status: text("status", { enum: PLAN_FEEDBACK_STATUSES }).notNull(),
    /** The task made from the recommendation, if any (kept if the task is later deleted: it just goes null). */
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("plan_feedback_student_key_idx").on(t.studentId, t.recommendationKey)],
);

/** Grading rules the engine can't model, shown as "Not modeled — check manually". */
export const gradeRules = sqliteTable("grade_rules", {
  id: id(),
  courseId: text("course_id")
    .notNull()
    .references(() => courses.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  sourceQuote: text("source_quote"),
  source: text("source", { enum: RULE_SOURCES }).notNull().default("syllabus"),
  createdAt: createdAt(),
});

/** "Needs review" conflicts from Canvas/ICS reconciliation. */
export const reviewItems = sqliteTable(
  "review_items",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    courseId: text("course_id").references(() => courses.id, {
      onDelete: "cascade",
    }),
    kind: text("kind").notNull(),
    message: text("message").notNull(),
    payload: text("payload", { mode: "json" }),
    /** What the item is about, e.g. "assignment:<id>:due"; one open item per key. */
    targetKey: text("target_key"),
    createdAt: createdAt(),
    resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("review_student_target_idx").on(t.studentId, t.targetKey)],
);

/**
 * Canvas courses seen in the last sync (from the API or the calendar feed),
 * so Settings can link each one to a local course, create one, or ignore it.
 * The link itself is courses.canvasCourseId.
 */
export const canvasCourses = sqliteTable(
  "canvas_courses",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    canvasCourseId: text("canvas_course_id").notNull(),
    name: text("name").notNull(),
    courseCode: text("course_code"),
    termName: text("term_name"),
    /** "YYYY-MM-DD" when Canvas gives a start date. */
    startDate: text("start_date"),
    ignored: integer("ignored", { mode: "boolean" }).notNull().default(false),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [uniqueIndex("canvas_courses_student_course_idx").on(t.studentId, t.canvasCourseId)],
);

export const syncState = sqliteTable(
  "sync_state",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["canvas", "ics"] }).notNull(),
    lastSyncedAt: integer("last_synced_at", { mode: "timestamp_ms" }),
    lastError: text("last_error"),
  },
  (t) => [uniqueIndex("sync_student_source_idx").on(t.studentId, t.source)],
);

// ---------------------------------------------------------------------------
// Relations (for db.query.* with `with`)
// ---------------------------------------------------------------------------

export const studentsRelations = relations(students, ({ many }) => ({
  courses: many(courses),
}));

export const coursesRelations = relations(courses, ({ one, many }) => ({
  student: one(students, {
    fields: [courses.studentId],
    references: [students.id],
  }),
  categories: many(gradingCategories),
  scale: many(gradeScaleEntries),
  assignments: many(assignments),
  syllabusDocs: many(syllabusDocs),
  tasks: many(tasks),
  keyDates: many(keyDates),
  gradeRules: many(gradeRules),
}));

export const gradingCategoriesRelations = relations(gradingCategories, ({ one, many }) => ({
  course: one(courses, {
    fields: [gradingCategories.courseId],
    references: [courses.id],
  }),
  assignments: many(assignments),
}));

export const gradeScaleEntriesRelations = relations(gradeScaleEntries, ({ one }) => ({
  course: one(courses, {
    fields: [gradeScaleEntries.courseId],
    references: [courses.id],
  }),
}));

export const assignmentsRelations = relations(assignments, ({ one, many }) => ({
  course: one(courses, {
    fields: [assignments.courseId],
    references: [courses.id],
  }),
  category: one(gradingCategories, {
    fields: [assignments.categoryId],
    references: [gradingCategories.id],
  }),
  tasks: many(tasks),
}));

export const syllabusDocsRelations = relations(syllabusDocs, ({ one }) => ({
  student: one(students, {
    fields: [syllabusDocs.studentId],
    references: [students.id],
  }),
  course: one(courses, {
    fields: [syllabusDocs.courseId],
    references: [courses.id],
  }),
}));

export const tasksRelations = relations(tasks, ({ one }) => ({
  course: one(courses, { fields: [tasks.courseId], references: [courses.id] }),
  assignment: one(assignments, {
    fields: [tasks.assignmentId],
    references: [assignments.id],
  }),
}));

export const keyDatesRelations = relations(keyDates, ({ one }) => ({
  course: one(courses, {
    fields: [keyDates.courseId],
    references: [courses.id],
  }),
}));

export const gradeRulesRelations = relations(gradeRules, ({ one }) => ({
  course: one(courses, {
    fields: [gradeRules.courseId],
    references: [courses.id],
  }),
}));

// ---------------------------------------------------------------------------

export type Student = typeof students.$inferSelect;
export type Course = typeof courses.$inferSelect;
export type Semester = typeof semesters.$inferSelect;
export type StudentIntegrations = typeof studentIntegrations.$inferSelect;
export type GradingCategory = typeof gradingCategories.$inferSelect;
export type GradeScaleEntryRow = typeof gradeScaleEntries.$inferSelect;
export type Assignment = typeof assignments.$inferSelect;
export type NewAssignment = typeof assignments.$inferInsert;
export type SyllabusDoc = typeof syllabusDocs.$inferSelect;
export type TranscriptImport = typeof transcriptImports.$inferSelect;
export type TranscriptTerm = typeof transcriptTerms.$inferSelect;
export type TranscriptCourse = typeof transcriptCourses.$inferSelect;
export type { TranscriptGradeType };
export type Task = typeof tasks.$inferSelect;
export type KeyDate = typeof keyDates.$inferSelect;
export type GradeRule = typeof gradeRules.$inferSelect;
export type ReviewItem = typeof reviewItems.$inferSelect;
export type CanvasCourseRow = typeof canvasCourses.$inferSelect;
export type PlanSnapshot = typeof planSnapshots.$inferSelect;
export type PlanFeedback = typeof planFeedback.$inferSelect;

/**
 * One-time sign-up codes the person running the app hands out. Only the SHA-256 of the code is stored
 * (the code itself is shown once, when it is made), so a copy of the database can't be used to sign up.
 */
export const invites = sqliteTable("invites", {
  id: id(),
  codeHash: text("code_hash").notNull().unique(),
  /** Who it's for, so the list makes sense ("Sam"). */
  label: text("label").notNull(),
  createdAt: createdAt(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  usedByAccountId: text("used_by_account_id").references(() => accounts.id, { onDelete: "set null" }),
  /** An institution invite puts the new student under that institution; null = an ordinary invite. */
  institutionId: text("institution_id").references(() => institutions.id, { onDelete: "cascade" }),
  /** The student who made this link for a classmate, or null for one the site's admin made. */
  invitedByStudentId: text("invited_by_student_id").references(() => students.id, { onDelete: "set null" }),
  /** 'student' (the default) or 'administrator': an invite for the institution's primary or a co-Administrator. */
  role: text("role", { enum: ["student", "administrator"] })
    .notNull()
    .default("student"),
  isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
  /** For an Administrator invite: the address it was emailed to (shown on the join page). */
  email: text("email"),
});

/** A request from the public "Request access" form. Kept so nothing is lost if an email fails. */
export const institutionRequests = sqliteTable("institution_requests", {
  id: id(),
  contactName: text("contact_name").notNull(),
  contactEmail: text("contact_email").notNull(),
  contactRole: text("contact_role"),
  institutionName: text("institution_name").notNull(),
  emailDomain: text("email_domain"),
  approxStudents: integer("approx_students"),
  message: text("message"),
  status: text("status", { enum: ["new", "approved", "declined"] })
    .notNull()
    .default("new"),
  declineNote: text("decline_note"),
  institutionId: text("institution_id").references(() => institutions.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
});

export const EMAIL_TOKEN_PURPOSES = ["verify", "reset", "personal_verify", "personal_signin", "export"] as const;
export type EmailTokenPurpose = (typeof EMAIL_TOKEN_PURPOSES)[number];

/**
 * A link we emailed: confirm an address, or reset a password. `id` is the SHA-256 of the token in the link,
 * so a copy of the database can't be used to follow one. Single use, and short-lived.
 */
export const emailTokens = sqliteTable(
  "email_tokens",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    purpose: text("purpose", { enum: EMAIL_TOKEN_PURPOSES }).notNull(),
    /** The address the link was sent to; a verify link only counts while the account still has that address. */
    email: text("email").notNull(),
    createdAt: createdAt(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("email_tokens_account_idx").on(t.accountId, t.purpose)],
);

/** Settings the admin changes from the Admin page, so they take effect without a redeploy. */
export const siteSettings = sqliteTable("site_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: updatedAt(),
});

/** What admins did on the Admin page, newest first there. `target` is a username or setting, kept as text. */
export const adminEvents = sqliteTable(
  "admin_events",
  {
    id: id(),
    actorAccountId: text("actor_account_id").references(() => accounts.id, { onDelete: "set null" }),
    actorName: text("actor_name").notNull(),
    action: text("action").notNull(),
    target: text("target"),
    createdAt: createdAt(),
  },
  (t) => [index("admin_events_created_idx").on(t.createdAt)],
);

export const CLASS_YEARS = ["first-year", "sophomore", "junior", "senior", "graduate", "other"] as const;
export const HEARD_FROM = ["friend", "invite", "social", "class", "search", "other"] as const;

/**
 * What a student chose to tell us about themselves (all optional), asked once on Home after sign-up.
 * `skippedAt` or `completedAt` set means the card is closed for good.
 */
export const accountProfiles = sqliteTable("account_profiles", {
  id: id(),
  studentId: text("student_id")
    .notNull()
    .unique()
    .references(() => students.id, { onDelete: "cascade" }),
  school: text("school"),
  classYear: text("class_year", { enum: CLASS_YEARS }),
  major: text("major"),
  /** Free text such as "May 2028". */
  expectedGraduation: text("expected_graduation"),
  heardFrom: text("heard_from", { enum: HEARD_FROM }),
  heardFromNote: text("heard_from_note"),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  skippedAt: integer("skipped_at", { mode: "timestamp_ms" }),
  updatedAt: updatedAt(),
});

/**
 * How often each feature was used, one row per student, feature and day ("YYYY-MM-DD" UTC). Counts only: no
 * content, page views, IP addresses or browser details. For the operator's Admin page; deleted with the student.
 */
export const usageEvents = sqliteTable(
  "usage_events",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    feature: text("feature").notNull(),
    day: text("day").notNull(),
    count: integer("count").notNull().default(1),
  },
  (t) => [
    uniqueIndex("usage_student_feature_day_idx").on(t.studentId, t.feature, t.day),
    index("usage_day_idx").on(t.day),
  ],
);

/**
 * The AI cost meter: tokens Gemini used, one row per day, feature, model and student (`studentKey` is the student's id,
 * or "site" for calls made for no one in particular, such as reading the school's pages). Counts only, never what was
 * asked or answered. For the Admin page's AI cost card; a student's rows go with them.
 */
export const aiUsage = sqliteTable(
  "ai_usage",
  {
    id: id(),
    studentKey: text("student_key").notNull(),
    studentId: text("student_id").references(() => students.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    feature: text("feature").notNull(),
    model: text("model").notNull(),
    calls: integer("calls").notNull().default(0),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    thinkingTokens: integer("thinking_tokens").notNull().default(0),
  },
  (t) => [
    uniqueIndex("ai_usage_key_idx").on(t.studentKey, t.day, t.feature, t.model),
    index("ai_usage_day_idx").on(t.day),
  ],
);

/**
 * The opt-in weekly email digest, one row per student (made when they first turn it on). `token` is the key in the
 * unsubscribe link, so it works without signing in. `snapshot` is each course's percent and letter when the last digest
 * went out, so the next one can say how each course moved.
 */
export const digestSettings = sqliteTable(
  "digest_settings",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
    token: text("token").notNull(),
    lastSentAt: integer("last_sent_at", { mode: "timestamp_ms" }),
    snapshot: text("snapshot", { mode: "json" }).$type<
      Record<string, { percent: number | null; letter: string | null }>
    >(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("digest_settings_student_unique").on(t.studentId),
    uniqueIndex("digest_settings_token_unique").on(t.token),
  ],
);

/**
 * A secret link to the student's calendar feed (.ics). Only the SHA-256 of the token is kept. One live row per student;
 * a revoked row stays so the history is visible, and its token no longer works.
 */
/**
 * A read-only link to a student's grades for an advisor or a parent (see src/shared/share/links.ts). Only a hash of
 * the token is kept; the link expires and can be ended. Deleted with the student.
 */
export const shareLinks = sqliteTable(
  "share_links",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    lastViewedAt: integer("last_viewed_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("share_links_token_unique").on(t.tokenHash), index("share_links_student_idx").on(t.studentId)],
);

/**
 * A confirmed syllabus setup (categories, weights, drops, scale) a student chose to let classmates start from. Keyed by
 * school + normalized course code + term. It holds no student id, no PDF, no scores and no names, so it stays when the
 * student who shared it leaves. See src/features/courses/syllabus/shared-setup.ts.
 */
export const sharedSyllabi = sqliteTable(
  "shared_syllabi",
  {
    id: id(),
    /** Set for students covered by an institution: classmates match on this id, not the name. */
    institutionId: text("institution_id").references(() => institutions.id, { onDelete: "set null" }),
    school: text("school").notNull(),
    codeKey: text("code_key").notNull(),
    termKey: text("term_key").notNull(),
    setupJson: text("setup_json").notNull(),
    confirmedCount: integer("confirmed_count").notNull().default(1),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("shared_syllabi_unique").on(t.school, t.codeKey, t.termKey)],
);

/**
 * A phone or browser that agreed to push notifications (src/features/notifications/push.ts). The endpoint and keys
 * are what the browser's push service gave it; nothing here is a password. `kinds` is the comma list of notification
 * kinds this device gets. A subscription the push service says is gone is deleted. Deleted with the student.
 */
export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    kinds: text("kinds").notNull().default("grade,deadline,canvas"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("push_subscriptions_endpoint_unique").on(t.endpoint),
    index("push_subscriptions_student_idx").on(t.studentId),
  ],
);

/**
 * Visits to the public pages, one counter per day, page and source (a ref code, a referring site's name, or "direct").
 * No cookie, address or visitor ID is kept. See src/shared/usage/visits.ts.
 */
export const pageVisits = sqliteTable(
  "page_visits",
  {
    day: text("day").notNull(),
    page: text("page").notNull(),
    source: text("source").notNull(),
    count: integer("count").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.day, t.page, t.source] })],
);

export const calendarFeeds = sqliteTable(
  "calendar_feeds",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    createdAt: createdAt(),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("calendar_feeds_token_unique").on(t.tokenHash),
    index("calendar_feeds_student_idx").on(t.studentId),
  ],
);

export const CHAT_ROLES = ["user", "assistant"] as const;

/**
 * One Advisor chat. A student can pin up to 3; unpinned chats older than a day (or past the newest 3) are archived:
 * hidden from the Advisor page but still openable and searchable. A pop-up chat on a course page keeps the course.
 */
export const chatConversations = sqliteTable(
  "chat_conversations",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** The first question, cut to about 60 characters; the student can rename it. */
    title: text("title").notNull(),
    courseId: text("course_id").references(() => courses.id, { onDelete: "set null" }),
    pinnedAt: integer("pinned_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    lastMessageAt: integer("last_message_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index("chat_conversations_student_idx").on(t.studentId, t.lastMessageAt)],
);

export type ChatConversationRow = typeof chatConversations.$inferSelect;

/** The Advisor chat's messages, each in one conversation. Deleting a conversation deletes its messages. */
export const chatMessages = sqliteTable(
  "chat_messages",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** Null only on rows from before conversations existed; migration 0042 filed those under "Earlier chat". */
    conversationId: text("conversation_id").references(() => chatConversations.id, { onDelete: "cascade" }),
    role: text("role", { enum: CHAT_ROLES }).notNull(),
    content: text("content").notNull(),
    /** The student's thumbs on an answer: "up" or "down"; null when unrated. Only answers are rated. */
    rating: text("rating", { enum: ["up", "down"] }),
    /** Why a thumbs-down, one of the short reasons offered; null when none was given. */
    ratingReason: text("rating_reason"),
    ratedAt: integer("rated_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("chat_messages_student_idx").on(t.studentId, t.createdAt),
    index("chat_messages_conversation_idx").on(t.conversationId, t.createdAt),
  ],
);

export type ChatMessageRow = typeof chatMessages.$inferSelect;

/** Warnings the student dismissed, saved to the account so they follow the student across devices and list in Settings. */
export const dismissedWarnings = sqliteTable(
  "dismissed_warnings",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** The warning's stable id (the one Hideable uses in the page). */
    key: text("key").notNull(),
    title: text("title").notNull(),
    detail: text("detail"),
    href: text("href"),
    dismissedAt: createdAt(),
    /** Removed from the Settings list for good. The warning stays hidden where it came from. */
    clearedAt: integer("cleared_at", { mode: "timestamp_ms" }),
  },
  (t) => [uniqueIndex("dismissed_warnings_student_key").on(t.studentId, t.key)],
);

export type DismissedWarningRow = typeof dismissedWarnings.$inferSelect;

export const NOTIFICATION_KINDS = ["transcript", "deadline", "grade", "canvas", "school"] as const;

/**
 * In-app notifications. Each is worked out from the student's data when the app opens (see src/features/notifications),
 * stored once per `key`, shown in the Notifications page, and marked resolved when the thing it says is no longer true.
 */
export const notifications = sqliteTable(
  "notifications",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** What it is about, stable across visits, e.g. "transcript:<semesterId>". */
    key: text("key").notNull(),
    kind: text("kind", { enum: NOTIFICATION_KINDS }).notNull(),
    title: text("title").notNull(),
    body: text("body"),
    href: text("href"),
    createdAt: createdAt(),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    /** Set when it stopped being true (the transcript was uploaded, the deadline passed, ...). */
    resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
    /** Deleted by the student: never listed again and never raised again, even if it becomes true once more. */
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("notifications_student_key").on(t.studentId, t.key),
    index("notifications_student_idx").on(t.studentId, t.createdAt),
  ],
);

export type NotificationRow = typeof notifications.$inferSelect;

export const HEALTH_KINDS = ["email", "sync", "signin", "ai", "error"] as const;

/**
 * One line per thing that happened to the site itself (an email sent or refused, a Canvas sync, a sign-in, an
 * AI call, an error). Only the outcome: no student id, address, IP, browser, message or answer text. Pruned after
 * a few weeks.
 */
export const healthEvents = sqliteTable(
  "health_events",
  {
    id: id(),
    kind: text("kind").notNull(),
    ok: integer("ok", { mode: "boolean" }).notNull(),
    /** Which part: "verify", "reset", "canvas", "ics", "chat", "syllabus", a route, and so on. */
    source: text("source").notNull(),
    /** A short reason when something failed (status code or one sentence). */
    detail: text("detail"),
    createdAt: createdAt(),
  },
  (t) => [index("health_kind_created_idx").on(t.kind, t.createdAt)],
);

export const KNOWLEDGE_KINDS = [
  "syllabus",
  "journal",
  "task",
  "event",
  "plan",
  "chat",
  "course",
  "library",
  "file",
] as const;

/**
 * What the Advisor can search: one row per passage of a syllabus, a journal note, a task, a past chat exchange, a
 * course's grades and so on, rebuilt from the real tables (so it is never the source of truth). `student_id` is null
 * for the shared school library. A full-text index over title and text (`knowledge_fts`) is made by the migration.
 */
export const knowledgeChunks = sqliteTable(
  "knowledge_chunks",
  {
    id: id(),
    studentId: text("student_id").references(() => students.id, { onDelete: "cascade" }),
    /** Library passages only: the institution they apply to (null with no `school` = every institution). */
    institutionId: text("institution_id").references(() => institutions.id, { onDelete: "set null" }),
    /** Library passages only: a school named in free text, for schools that are not customers (null = no tag). */
    school: text("school"),
    kind: text("kind", { enum: KNOWLEDGE_KINDS }).notNull(),
    /** The row this came from (a journal entry id, a syllabus doc id, ...). A source can have several chunks. */
    sourceId: text("source_id").notNull(),
    courseId: text("course_id").references(() => courses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    text: text("text").notNull(),
    /** Where the student can open the original (a site path). */
    href: text("href"),
    /** Hash of the whole source's text, so an unchanged source is skipped on the next refresh. */
    contentHash: text("content_hash").notNull(),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("knowledge_student_source_idx").on(t.studentId, t.kind, t.sourceId)],
);

/**
 * A passage's meaning as a vector (Gemini embeddings, scaled to length 1), for searching by meaning next to the
 * keyword index. One per passage; it goes when the passage is rewritten. `model` says which embedding made it, so a
 * change of model re-embeds.
 */
export const knowledgeVectors = sqliteTable("knowledge_vectors", {
  chunkId: text("chunk_id")
    .primaryKey()
    .references(() => knowledgeChunks.id, { onDelete: "cascade" }),
  model: text("model").notNull(),
  /** Float32 values, little-endian. */
  vector: blob("vector", { mode: "buffer" }).notNull(),
});

/** "calendar" is the school's academic calendar: its dates are also read into `school_dates`. */
export const LIBRARY_KINDS = ["handbook", "policy", "catalog", "guide", "calendar"] as const;

/** A document in the shared school library (admin-curated). Its passages live in `knowledge_chunks` (kind "library"). */
export const libraryDocs = sqliteTable("library_docs", {
  id: id(),
  /** The institution it applies to; null with no `school` = every institution. */
  institutionId: text("institution_id").references(() => institutions.id, { onDelete: "set null" }),
  /** A school named in free text (as students write it on their profile), for schools that are not customers. */
  school: text("school"),
  title: text("title").notNull(),
  kind: text("kind", { enum: LIBRARY_KINDS }).notNull(),
  sourceUrl: text("source_url"),
  /** Web documents: whether the linked pages were read too, so a refresh reads the same pages. */
  followLinks: integer("follow_links", { mode: "boolean" }).notNull().default(false),
  /** Web documents: when the pages were last read (a monthly job reads them again). */
  fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

export const STUDENT_FILE_KINDS = ["policy", "handbook", "requirements", "other"] as const;
export const STUDENT_FILE_STATUSES = ["ready", "needs_ocr", "failed"] as const;

/**
 * A PDF a student dropped on the Files page that is neither a syllabus nor a transcript (those keep their own tables
 * and review steps): a school policy, a handbook, concentration requirements. The text is read on this server and
 * indexed as that student's own passages (kind "file"), so only their Advisor can search it. `shareable` lets the
 * admin consider adding it to the shared school library; `promotedLibraryDocId` marks one that was.
 */
export const studentFiles = sqliteTable(
  "student_files",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    /** Path relative to the project root, in the student's own upload folder. */
    filePath: text("file_path").notNull(),
    originalName: text("original_name").notNull(),
    kind: text("kind", { enum: STUDENT_FILE_KINDS }).notNull().default("other"),
    status: text("status", { enum: STUDENT_FILE_STATUSES }).notNull().default("ready"),
    /** User-facing failure reason. */
    error: text("error"),
    textChars: integer("text_chars").notNull().default(0),
    shareable: integer("shareable", { mode: "boolean" }).notNull().default(true),
    promotedLibraryDocId: text("promoted_library_doc_id"),
    uploadedAt: createdAt(),
  },
  (t) => [index("student_files_student_idx").on(t.studentId)],
);

export type StudentFile = typeof studentFiles.$inferSelect;

/**
 * A degree progress report the student uploaded (Workday "Academic Progress"), read into requirements. The newest
 * ready one is the student's current degree progress. The PDF itself is not kept, and the stored reading holds no
 * student ID, birth date or name.
 */
export const degreeReports = sqliteTable(
  "degree_reports",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull().default("academic-progress.pdf"),
    status: text("status", { enum: DEGREE_REPORT_STATUSES }).notNull().default("extracting"),
    /** User-facing failure reason (never contains secrets). */
    error: text("error"),
    model: text("model"),
    progressJson: text("progress_json", { mode: "json" }).$type<DegreeProgress>(),
    uploadedAt: createdAt(),
  },
  (t) => [index("degree_reports_student_idx").on(t.studentId)],
);

export type DegreeReport = typeof degreeReports.$inferSelect;

/**
 * Settings an admin keeps per institution (by `institutionId`) or per other school (matched to a student's profile
 * school with `schoolsMatch`): for now the advising office's booking page, which the Advisor's "talk to your advisor"
 * card opens. Seeded with Babson's Advisor Link.
 */
export const schoolSettings = sqliteTable(
  "school_settings",
  {
    id: id(),
    /** Set when the row is an institution's own booking page; null for other schools (matched by name). */
    institutionId: text("institution_id").references(() => institutions.id, { onDelete: "set null" }),
    school: text("school").notNull(),
    bookingUrl: text("booking_url"),
    /** What the booking page is called at the school ("Advisor Link"); null shows "the booking page". */
    bookingLabel: text("booking_label"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("school_settings_school_unique").on(t.school)],
);

/**
 * Staff at an institution: an Advisor or an Administrator. One institution per staff account (rule R4). Staff have no
 * student record (rule R1) and see only what the guards in src/shared/auth/guards.ts let them.
 */
export const institutionStaff = sqliteTable(
  "institution_staff",
  {
    accountId: text("account_id")
      .primaryKey()
      .references(() => accounts.id, { onDelete: "cascade" }),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["advisor", "administrator"] }).notNull(),
    /** Administrators only: exactly one primary per institution (rule R7). */
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
    /** An advisor always advises; an Administrator chooses. */
    advises: integer("advises", { mode: "boolean" }).notNull().default(true),
    /** pending = signed in with school sign-in, waiting for an Administrator's approval. */
    status: text("status", { enum: ["pending", "active", "removed"] })
      .notNull()
      .default("active"),
    /** Shown to students on the advisor card, e.g. "Associate Dean". */
    title: text("title"),
    approvedByAccountId: text("approved_by_account_id").references(() => accounts.id, { onDelete: "set null" }),
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("institution_staff_institution_idx").on(t.institutionId),
    uniqueIndex("institution_staff_primary_unique")
      .on(t.institutionId)
      .where(sql`${t.isPrimary} = 1`),
  ],
);

/** The student's plan to graduation (one per student): the AI draft plus their edits. See features/data/degree/plan. */
export const degreePlans = sqliteTable(
  "degree_plans",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    planJson: text("plan_json", { mode: "json" }).notNull().$type<DegreePlan>(),
    /** The UTC day (YYYY-MM-DD) `draftsCount` counts AI drafts for. */
    draftsDay: text("drafts_day"),
    draftsCount: integer("drafts_count").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("degree_plans_student_idx").on(t.studentId)],
);

export const SCHOOL_DATE_KINDS = [
  "term",
  "registration",
  "add-drop",
  "withdraw",
  "pass-fail",
  "exams",
  "break",
  "holiday",
  "other",
] as const;

/**
 * Dates read from a school's academic calendar (a library document of kind "calendar"), so the Advisor knows when
 * registration opens or the add/drop deadline is. Rebuilt whenever the document is read again.
 */
export const schoolDates = sqliteTable(
  "school_dates",
  {
    id: id(),
    docId: text("doc_id")
      .notNull()
      .references(() => libraryDocs.id, { onDelete: "cascade" }),
    /** Copied from the document. */
    institutionId: text("institution_id").references(() => institutions.id, { onDelete: "set null" }),
    school: text("school"),
    /** "YYYY-MM-DD". */
    date: text("date").notNull(),
    endDate: text("end_date"),
    title: text("title").notNull(),
    kind: text("kind", { enum: SCHOOL_DATE_KINDS }).notNull(),
  },
  (t) => [index("school_dates_date_idx").on(t.date)],
);

/**
 * One row per day (UTC) of site-wide counts for the Admin scoreboard: how many accounts, new sign-ups, students who used
 * something, AI calls and failures, server errors. Counts only; nobody is named. Kept 13 months.
 */
export const dailyStats = sqliteTable("daily_stats", {
  day: text("day").primaryKey(),
  accounts: integer("accounts").notNull().default(0),
  signups: integer("signups").notNull().default(0),
  active: integer("active").notNull().default(0),
  aiCalls: integer("ai_calls").notNull().default(0),
  aiFailures: integer("ai_failures").notNull().default(0),
  errors: integer("errors").notNull().default(0),
  /** Courses with a fresh Canvas score that night, and how many of them our grade differs from. Counts only. */
  canvasCompared: integer("canvas_compared").notNull().default(0),
  canvasDiffers: integer("canvas_differs").notNull().default(0),
});

export const FEEDBACK_KINDS = ["feedback", "idea", "pulse", "leaving"] as const;

/**
 * What students tell us: free feedback, feature ideas others can vote on, the one-question pulse (rating only; a null
 * rating means "not now"), and why someone left. "leaving" rows have no student (the account is being deleted).
 * Admin shows them without names.
 */
export const feedbackItems = sqliteTable(
  "feedback_items",
  {
    id: id(),
    studentId: text("student_id").references(() => students.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: FEEDBACK_KINDS }).notNull(),
    message: text("message"),
    rating: integer("rating"),
    status: text("status", { enum: ["new", "done"] })
      .notNull()
      .default("new"),
    createdAt: createdAt(),
  },
  (t) => [index("feedback_kind_idx").on(t.kind, t.createdAt)],
);

export const ideaVotes = sqliteTable(
  "idea_votes",
  {
    ideaId: text("idea_id")
      .notNull()
      .references(() => feedbackItems.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.ideaId, t.studentId] })],
);

/** What the site costs to run: one row per bill (month "YYYY-MM", what it was for, amount in cents). Typed in by the owner. */
export const costEntries = sqliteTable(
  "cost_entries",
  {
    id: id(),
    month: text("month").notNull(),
    label: text("label").notNull(),
    cents: integer("cents").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("cost_month_idx").on(t.month)],
);

// ---------------------------------------------------------------------------
// Email notifications (docs/email-notifications-plan.md)

/**
 * How one student wants email, one row per student (made the first time anything needs it; no row means the site
 * defaults). `cadence` is how much non-service email they get; `cadenceSource` says who chose it (the student, the
 * engagement rules, or an admin). `token` is the key in the unsubscribe and email-settings links, so those work
 * without signing in.
 */
export const emailPreferences = sqliteTable(
  "email_preferences",
  {
    studentId: text("student_id")
      .primaryKey()
      .references(() => students.id, { onDelete: "cascade" }),
    cadence: text("cadence").$type<"normal" | "light" | "minimal" | "off">().notNull().default("normal"),
    cadenceSource: text("cadence_source").$type<"default" | "user" | "auto" | "admin">().notNull().default("default"),
    /** Email kinds the student turned off (keys from src/features/email/kinds.ts). */
    kindsOff: text("kinds_off", { mode: "json" })
      .notNull()
      .$type<string[]>()
      .default(sql`'[]'`),
    /** Weekly recap day (0 = Sunday) and hour (0-23) in the student's time zone; null means the site default. */
    recapDay: integer("recap_day"),
    recapHour: integer("recap_hour"),
    /** No email except service email until this moment. */
    pausedUntil: integer("paused_until", { mode: "timestamp_ms" }),
    /** Set when they unsubscribed from everything; only account and security email still reaches them. */
    unsubscribedAt: integer("unsubscribed_at", { mode: "timestamp_ms" }),
    token: text("token").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("email_preferences_token_unique").on(t.token)],
);

/**
 * One row per email the engine decided about: sent, skipped (with the reason), failed or only pretended (dry run).
 * `dedupeKey` is unique, so the same fact can never be emailed twice (even after a restart). Facts are the small
 * summary of what the email said, for the admin log; never message bodies or links that sign people in.
 */
export const emailSends = sqliteTable(
  "email_sends",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    status: text("status").$type<"sent" | "skipped" | "failed" | "dry_run" | "bounced" | "complained">().notNull(),
    skipReason: text("skip_reason"),
    subject: text("subject"),
    facts: text("facts", { mode: "json" }).$type<string[]>(),
    campaignId: text("campaign_id"),
    resendId: text("resend_id"),
    createdAt: createdAt(),
    sentAt: integer("sent_at", { mode: "timestamp_ms" }),
    clickedAt: integer("clicked_at", { mode: "timestamp_ms" }),
    returnedAt: integer("returned_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    uniqueIndex("email_sends_dedupe_unique").on(t.dedupeKey),
    index("email_sends_student_idx").on(t.studentId, t.createdAt),
    index("email_sends_kind_idx").on(t.kind, t.createdAt),
  ],
);

/** A one-off announcement the owner writes and sends to a chosen audience (never to people who opted out). */
export const emailCampaigns = sqliteTable("email_campaigns", {
  id: id(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  preheader: text("preheader").notNull().default(""),
  body: text("body").notNull(),
  ctaLabel: text("cta_label").notNull(),
  ctaPath: text("cta_path").notNull().default("/"),
  /** Who gets it: lifecycle stages and tags to include (empty = everyone), and tags to leave out. */
  audience: text("audience", { mode: "json" })
    .notNull()
    .$type<{ stages: string[]; tags: string[]; excludeTags: string[] }>(),
  status: text("status").$type<"draft" | "sending" | "sent">().notNull().default("draft"),
  createdBy: text("created_by"),
  createdAt: createdAt(),
  sentAt: integer("sent_at", { mode: "timestamp_ms" }),
  recipientCount: integer("recipient_count"),
});

/** Addresses that bounced or complained; nothing but account security email goes to them (lowercase address). */
export const emailSuppressions = sqliteTable("email_suppressions", {
  email: text("email").primaryKey(),
  reason: text("reason").$type<"bounce" | "complaint" | "manual">().notNull(),
  createdAt: createdAt(),
});

/** Admin controls for each kind of email; a kind with no row uses the built-in defaults in kinds.ts. */
export const emailKindSettings = sqliteTable("email_kind_settings", {
  kind: text("kind").primaryKey(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  minGapHours: integer("min_gap_hours"),
  maxPerWindow: integer("max_per_window"),
  windowDays: integer("window_days"),
  subjectOverride: text("subject_override"),
  introOverride: text("intro_override"),
  updatedAt: updatedAt(),
});

/** Admin tags on a student ("test", "beta", "vip", "do_not_email", or your own). Lowercase, a-z 0-9 _ -. */
export const studentTags = sqliteTable(
  "student_tags",
  {
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    tag: text("tag").notNull(),
    createdBy: text("created_by"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.studentId, t.tag] }), index("student_tags_tag_idx").on(t.tag)],
);

/**
 * What the email engine worked out about a student, recomputed about daily (src/features/email/segments.ts): the
 * lifecycle stage, a few plain-fact signals, and an engagement score from 0 to 100. Never typed in by hand.
 */
export const studentSegments = sqliteTable("student_segments", {
  studentId: text("student_id")
    .primaryKey()
    .references(() => students.id, { onDelete: "cascade" }),
  stage: text("stage").notNull(),
  signals: text("signals", { mode: "json" }).$type<string[]>().notNull(),
  betweenTerms: integer("between_terms", { mode: "boolean" }).notNull().default(false),
  engagement: integer("engagement").notNull().default(0),
  /** Each course's letter and percent at this refresh, and at the one before, so a letter change can be noticed. */
  letters: text("letters", { mode: "json" }).$type<Record<string, { letter: string | null; percent: number | null }>>(),
  prevLetters: text("prev_letters", { mode: "json" }).$type<
    Record<string, { letter: string | null; percent: number | null }>
  >(),
  computedAt: integer("computed_at", { mode: "timestamp_ms" }).notNull(),
});

/** A saved filter over students (stage, signals, tags, school, year, cadence), used for the admin list and announcements. */
export const adminSegments = sqliteTable("admin_segments", {
  id: id(),
  name: text("name").notNull(),
  filter: text("filter", { mode: "json" }).$type<Record<string, string>>().notNull(),
  createdBy: text("created_by"),
  createdAt: createdAt(),
});

/** An institution's connection settings, one row per kind. Secrets are encrypted; config holds non-secret JSON. */
export const INSTITUTION_CONNECTION_KINDS = ["sso", "workday", "canvas", "gemini"] as const;
export const institutionConnections = sqliteTable(
  "institution_connections",
  {
    id: id(),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: INSTITUTION_CONNECTION_KINDS }).notNull(),
    configJson: text("config_json"),
    secretEnc: text("secret_enc"),
    status: text("status", { enum: ["untested", "ok", "failed"] })
      .notNull()
      .default("untested"),
    lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("institution_connections_kind_unique").on(t.institutionId, t.kind)],
);

/** Links a school sign-in (the person's id inside the institution's directory) to the account made for them. */
export const ssoIdentities = sqliteTable(
  "sso_identities",
  {
    id: id(),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("sso_identities_institution_subject_unique").on(t.institutionId, t.subject),
    uniqueIndex("sso_identities_account_unique").on(t.accountId),
  ],
);

/** A private link an institution's IT contact opens, without an account, to enter its connection settings. */
export const institutionSetupLinks = sqliteTable(
  "institution_setup_links",
  {
    id: id(),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    /** SHA-256 of the token in the link, so a copy of the database cannot open one. */
    tokenHash: text("token_hash").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("institution_setup_links_token_unique").on(t.tokenHash)],
);

/** Who advises a student (rule R3: at most one). The database refuses an advisor from another institution (R5, R6). */
export const advisorAssignments = sqliteTable(
  "advisor_assignments",
  {
    studentId: text("student_id")
      .primaryKey()
      .references(() => students.id, { onDelete: "cascade" }),
    advisorAccountId: text("advisor_account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    term: text("term"),
    source: text("source", { enum: ["upload", "manual"] })
      .notNull()
      .default("manual"),
    assignedByAccountId: text("assigned_by_account_id").references(() => accounts.id, { onDelete: "set null" }),
    assignedAt: createdAt("assigned_at"),
  },
  (t) => [index("advisor_assignments_advisor_idx").on(t.advisorAccountId)],
);

/** Past assignments, written by the code that changes one (and by the trigger when a student leaves). */
export const advisorAssignmentHistory = sqliteTable("advisor_assignment_history", {
  id: id(),
  studentId: text("student_id").notNull(),
  advisorAccountId: text("advisor_account_id").notNull(),
  institutionId: text("institution_id").notNull(),
  term: text("term"),
  source: text("source").notNull(),
  assignedAt: integer("assigned_at", { mode: "timestamp_ms" }).notNull(),
  endedAt: createdAt("ended_at"),
  endedReason: text("ended_reason", { enum: ["reassigned", "left", "license_ended"] }).notNull(),
});

/** An advisor's private notes about a student. Keyed by the student, so they stay with the student when advisors change. */
export const advisorNotes = sqliteTable(
  "advisor_notes",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    authorAccountId: text("author_account_id").references(() => accounts.id, { onDelete: "set null" }),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
    updatedAt: createdAt("updated_at"),
  },
  (t) => [index("advisor_notes_student_idx").on(t.studentId, t.createdAt)],
);

/** A short to-do an advisor gives a student. The student sees it and marks it done; the advisor sees whether and when. */
export const advisorTasks = sqliteTable(
  "advisor_tasks",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    authorAccountId: text("author_account_id").references(() => accounts.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    /** "YYYY-MM-DD", or null for no due date. */
    dueOn: text("due_on"),
    createdAt: createdAt(),
    doneAt: integer("done_at", { mode: "timestamp_ms" }),
    canceledAt: integer("canceled_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("advisor_tasks_student_idx").on(t.studentId, t.createdAt)],
);

/**
 * The record of what an advisor does with the AI about students (feature B, approved 2026-12-17): the question text, who
 * asked and which student it concerned. Readable by that advisor and the institution's primary Administrator. Never shown to
 * the student: the column is `about_student_id`, not `student_id`, so the student's export does not include it.
 */
export const advisorActivity = sqliteTable(
  "advisor_activity",
  {
    id: id(),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    advisorAccountId: text("advisor_account_id").references(() => accounts.id, { onDelete: "set null" }),
    kind: text("kind", { enum: ["ai_question", "task", "message", "approval"] }).notNull(),
    aboutStudentId: text("about_student_id").references(() => students.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("advisor_activity_inst_idx").on(t.institutionId, t.createdAt),
    index("advisor_activity_advisor_idx").on(t.advisorAccountId, t.kind, t.createdAt),
  ],
);

/** Something a student chose to share with their advisor: a copy made at the time, so later edits don't leak. */
export const sharedItems = sqliteTable(
  "shared_items",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["brief", "note", "journal_entry"] }).notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    sourceId: text("source_id"),
    sharedAt: createdAt("shared_at"),
    withdrawnAt: integer("withdrawn_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("shared_items_student_idx").on(t.studentId, t.sharedAt)],
);

/** A specialty group of students at an institution (Posse, student-athletes...), with an optional liaison advisor. */
export const studentGroups = sqliteTable(
  "student_groups",
  {
    id: id(),
    institutionId: text("institution_id")
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    liaisonAccountId: text("liaison_account_id").references(() => accounts.id, { onDelete: "set null" }),
    source: text("source", { enum: ["workday", "manual"] })
      .notNull()
      .default("manual"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("student_groups_name_idx").on(t.institutionId, sql`lower(${t.name})`)],
);

export const studentGroupMembers = sqliteTable(
  "student_group_members",
  {
    groupId: text("group_id")
      .notNull()
      .references(() => studentGroups.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["workday", "manual"] })
      .notNull()
      .default("manual"),
    addedAt: createdAt("added_at"),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.studentId] })],
);

export const ANNOUNCEMENT_AUDIENCES = [
  "my_students",
  "my_students_in_group",
  "one_student",
  "institution",
  "institution_group",
] as const;

/** A message from an advisor or Administrator. Its recipients are fixed when it is sent (see announcement_recipients). */
export const announcements = sqliteTable("announcements", {
  id: id(),
  institutionId: text("institution_id")
    .notNull()
    .references(() => institutions.id, { onDelete: "cascade" }),
  authorAccountId: text("author_account_id").references(() => accounts.id, { onDelete: "set null" }),
  audience: text("audience", { enum: ANNOUNCEMENT_AUDIENCES }).notNull(),
  groupId: text("group_id"),
  studentId: text("student_id"),
  title: text("title"),
  body: text("body").notNull(),
  createdAt: createdAt(),
  retractedAt: integer("retracted_at", { mode: "timestamp_ms" }),
});

/** Who got an announcement. `readAt` only clears the student's own unread dot: staff never see it (no read receipts). */
export const announcementRecipients = sqliteTable(
  "announcement_recipients",
  {
    announcementId: text("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    emailedAt: integer("emailed_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    primaryKey({ columns: [t.announcementId, t.studentId] }),
    index("announcement_recipients_student_idx").on(t.studentId),
  ],
);

/**
 * What the site owner did at an institution (support views, server look-ups, acting on a student's account). The
 * institution's Administrators can read it. No student names: the actor and a short detail only.
 */
export const institutionEvents = sqliteTable("institution_events", {
  id: id(),
  institutionId: text("institution_id")
    .notNull()
    .references(() => institutions.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  actor: text("actor").notNull(),
  detail: text("detail"),
  at: integer("at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

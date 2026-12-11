/** Shapes shared by the email engine. No Next imports: the engine runs from the server's timer and from tests. */

import type { Db } from "@/shared/db/connection";
import type { EmailConfig } from "@/shared/email/config";
import type { StudentData } from "./data";
import type { PolicyPrefs } from "./policy";
import type { Segment } from "./segments";

/** What the engine tells a template about the person it is writing to. */
export interface BuildCtx {
  to: string;
  firstName: string;
  cfg: EmailConfig;
  /** The student's email-settings token: it opens the settings and unsubscribe pages without signing in. */
  token: string;
  /** The no-sign-in page where they choose how much email they get (also where "Unsubscribe" goes). */
  settingsLink: string;
  /** The finished email's link to a page on the site, already tracked when tracking is on. */
  link: (path: string, query?: Record<string, string>) => string;
}

export interface BuiltEmail {
  subject: string;
  preheader?: string;
  html: string;
  text: string;
}

/** One email that could go to one student right now. The policy decides whether it does. */
export interface Candidate {
  kind: string;
  /** Unique per fact and period (e.g. "weekly_recap:2026-W50"), so the same thing is never sent twice. */
  dedupeKey: string;
  /** Short lines naming what the email says, for the admin log. Must not be empty. */
  facts: string[];
  /** True when a push notification for the same thing was delivered and tapped. */
  pushDelivered?: boolean;
  /** Writes the email, or returns null when there turns out to be nothing worth saying (then nothing is sent). */
  build: (ctx: BuildCtx) => BuiltEmail | null;
  /** Runs after a real send went out (not in a dry run): bookkeeping such as the recap's "since" marker. */
  afterSend?: (db: Db, now: Date) => void;
}

/** What a detector can see about one student. */
export interface DetectCtx {
  db: Db;
  studentId: string;
  now: Date;
  timeZone: string;
  firstName: string;
  signedUpAt: Date;
  lastActiveAt: Date | null;
  stage: string | null;
  segment: Segment;
  prefs: PolicyPrefs;
  /** The student's courses, deadlines and so on, loaded once per tick the first time a detector asks. */
  data: () => StudentData;
  cfg: EmailConfig;
}

export type Detector = (ctx: DetectCtx) => Candidate[];

export type SendStatus = "sent" | "skipped" | "failed" | "dry_run" | "bounced" | "complained";

export type SkipReason =
  | "unsubscribed"
  | "suppressed"
  | "tag_blocked"
  | "paused"
  | "kind_off"
  | "kind_disabled"
  | "cadence"
  | "lapsed"
  | "between_terms"
  | "recently_active"
  | "push_delivered"
  | "quiet_hours"
  | "schedule"
  | "kind_cap"
  | "min_gap"
  | "budget"
  | "outranked"
  | "empty"
  | "duplicate"
  | "unknown_kind";

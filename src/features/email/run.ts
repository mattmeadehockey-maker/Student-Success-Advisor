/**
 * One tick of the email engine: for each student, find what could be said (detectors), let the policy pick at most
 * one, write it, and send it. Takes the database and a send function, so tests run it on an in-memory database with
 * a recording transport. No Next imports.
 *
 * Modes (Admin → Email): off = does nothing; dry_run = decides and logs but sends nothing; admins_only = sends only
 * to admin accounts; live = sends to everyone the policy allows.
 */

import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, sessions, students } from "@/shared/db/schema";
import type { EmailConfig } from "@/shared/email/config";
import { logHealth } from "@/shared/health/log";
import type { EmailMessage, SendResult } from "@/shared/email/send";
import { ALL_DETECTORS } from "./detectors";
import { kindDef } from "./kinds";
import { decide, QUIET_REASONS } from "./policy";
import { emailSettingsLink, listUnsubscribeHeaders } from "./unsubscribe-headers";
import {
  ensurePrefs,
  insertSend,
  isSuppressed,
  loadHistory,
  markFailed,
  recentFailures,
  setResendId,
  toPolicyPrefs,
} from "./store";
import {
  getEngineMode,
  getKindOverrides,
  getMinGapHours,
  getWeeklyBudget,
  releaseLock,
  takeLock,
  type EngineMode,
} from "./settings";
import { loadStudentData } from "./data";
import { attributeReturns, backOffIfIgnored, trackedLink } from "./tracking";
import { refreshAllSegmentsDaily } from "./segments";
import { loadStudentSignals } from "./signals";
import type { Candidate, Detector } from "./types";

const DAY = 24 * 60 * 60_000;

export interface EngineRun {
  mode: EngineMode;
  considered: number;
  sent: number;
  dryRun: number;
  skipped: number;
  failed: number;
}

export interface EngineOptions {
  db: Db;
  send: (msg: EmailMessage) => Promise<SendResult>;
  cfg: EmailConfig;
  now?: Date;
  detectors?: Detector[];
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export async function runEmailEngine(opts: EngineOptions): Promise<EngineRun> {
  const { db, send, cfg } = opts;
  const now = opts.now ?? new Date();
  const detectors = opts.detectors ?? ALL_DETECTORS;
  const mode = getEngineMode(db);
  const run: EngineRun = { mode, considered: 0, sent: 0, dryRun: 0, skipped: 0, failed: 0 };
  if (mode === "off") return run;
  if (!takeLock(db, now)) return run;

  try {
    refreshAllSegmentsDaily(db, now);
    attributeReturns(db, now);
    const overrides = getKindOverrides(db);
    const weeklyBudget = getWeeklyBudget(db);
    const minGapHours = getMinGapHours(db);

    const people = db
      .select({
        studentId: students.id,
        firstName: students.firstName,
        name: students.name,
        timeZone: students.timezone,
        signedUpAt: students.createdAt,
        email: accounts.email,
        isAdmin: accounts.isAdmin,
        lastActive: sql<
          number | null
        >`(select max(${sessions.lastUsedAt}) from ${sessions} where ${sessions.accountId} = ${accounts.id})`,
      })
      .from(accounts)
      .innerJoin(students, eq(students.id, accounts.studentId))
      .where(and(isNotNull(accounts.emailVerifiedAt), isNull(accounts.disabledAt)))
      .all();

    for (const p of people) {
      if (mode === "admins_only" && !p.isAdmin) continue;
      run.considered += 1;
      const tickStudent = async () => {
        backOffIfIgnored(db, p.studentId, now);
        const prefsRow = ensurePrefs(db, p.studentId);
        const signals = loadStudentSignals(db, p.studentId, now);
        const lastActiveAt = p.lastActive ? new Date(p.lastActive) : null;
        const firstName = p.firstName?.trim() || p.name.split(" ")[0] || "there";
        let loaded: ReturnType<typeof loadStudentData> | null = null;
        const data = () => (loaded ??= loadStudentData(db, p.studentId, now));
        const candidates: Candidate[] = detectors.flatMap((d) =>
          d({
            db,
            studentId: p.studentId,
            now,
            timeZone: p.timeZone,
            firstName,
            signedUpAt: p.signedUpAt,
            lastActiveAt,
            stage: signals.stage,
            segment: signals.segment,
            prefs: toPolicyPrefs(prefsRow),
            data,
            cfg,
          }),
        );
        if (candidates.length === 0) return;

        const history = loadHistory(db, p.studentId, new Date(now.getTime() - 400 * DAY), mode === "dry_run");
        const result = decide({
          now,
          timeZone: p.timeZone,
          prefs: toPolicyPrefs(prefsRow),
          suppressed: isSuppressed(db, p.email),
          tags: signals.tags,
          lastActiveAt,
          betweenTerms: signals.betweenTerms,
          history,
          kindOverrides: overrides,
          weeklyBudget,
          minGapHours,
          candidates,
        });

        for (const d of result.decisions) {
          if (d.outcome !== "skip" || !d.reason || QUIET_REASONS.has(d.reason)) continue;
          // One line per candidate, reason and day, so a 15-minute tick does not repeat itself.
          const wrote = insertSend(db, {
            studentId: p.studentId,
            kind: d.candidate.kind,
            dedupeKey: `${d.candidate.dedupeKey}:skip:${d.reason}:${dayKey(now)}`,
            status: "skipped",
            skipReason: d.reason,
            facts: d.candidate.facts,
            at: now,
          });
          if (wrote) run.skipped += 1;
        }

        const chosen = result.send;
        if (!chosen) return;
        if (recentFailures(db, chosen.dedupeKey, now) >= 3) return;

        const sendId = crypto.randomUUID();
        const built = chosen.build({
          to: p.email,
          firstName,
          cfg,
          token: prefsRow.token,
          settingsLink: emailSettingsLink(cfg, prefsRow.token),
          link: (path, query) => trackedLink(cfg, sendId, path, query),
        });
        if (!built) {
          if (
            insertSend(db, {
              studentId: p.studentId,
              kind: chosen.kind,
              dedupeKey: `${chosen.dedupeKey}:skip:empty:${dayKey(now)}`,
              status: "skipped",
              skipReason: "empty",
              facts: chosen.facts,
              at: now,
            })
          )
            run.skipped += 1;
          return;
        }

        // The row goes in first (the dedupe key is unique), so a restart or a second tick cannot send it twice.
        const claimed = insertSend(db, {
          id: sendId,
          studentId: p.studentId,
          kind: chosen.kind,
          dedupeKey: chosen.dedupeKey,
          status: mode === "dry_run" ? "dry_run" : "sent",
          subject: built.subject,
          facts: chosen.facts,
          at: now,
        });
        if (!claimed) return;
        if (mode === "dry_run") {
          run.dryRun += 1;
          return;
        }
        // Anything that is not about the account carries one-click unsubscribe headers and a reply-to address.
        const service = kindDef(chosen.kind)?.class === "service";
        const res = await send({
          to: p.email,
          subject: built.subject,
          html: built.html,
          text: built.text,
          ...(service ? {} : { headers: listUnsubscribeHeaders(cfg, prefsRow.token) }),
          ...(!service && cfg.replyTo ? { replyTo: cfg.replyTo } : {}),
        });
        if (res.ok) {
          run.sent += 1;
          if (res.id) setResendId(db, chosen.dedupeKey, res.id);
          chosen.afterSend?.(db, now);
        } else {
          run.failed += 1;
          markFailed(db, chosen.dedupeKey, now);
        }
      };
      try {
        await tickStudent();
      } catch {
        run.failed += 1;
        logHealth(db, { kind: "error", ok: false, source: "email engine", detail: "one student failed" });
      }
    }
  } finally {
    releaseLock(db);
  }
  return run;
}

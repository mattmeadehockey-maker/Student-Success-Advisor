/**
 * The AI the app itself provides (HOSTED_GEMINI_API_KEY) for accounts that haven't added their own Gemini key. Each
 * account gets a small allowance, and the whole site has a monthly cap, so the bill can't run away. An account with its
 * own key is never limited here. Pure over the database: no cookies or Next imports, so it is tested on its own.
 */

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { usageEvents } from "@/shared/db/schema";
import { recordUse, usageDay } from "@/shared/usage/usage";

export const HOSTED_CHAT_PER_DAY = 20;
/** Syllabus and transcript readings together, per rolling 7 days. */
export const HOSTED_DOCS_PER_WEEK = 5;
/** Every hosted use on the site in a calendar month, unless HOSTED_GEMINI_MONTHLY_CAP says otherwise. */
export const HOSTED_MONTHLY_CAP_DEFAULT = 3000;

export type HostedKind = "chat" | "doc";
export type HostedAllowance = { ok: true } | { ok: false; message: string };

const FEATURE = { chat: "hosted-chat", doc: "hosted-doc" } as const;
const OWN_KEY = "Add your own free Google key in Settings → Advanced to keep going without limits.";

const DAY_MS = 24 * 60 * 60_000;

function used(db: Db, studentId: string | null, features: readonly string[], sinceDay: string): number {
  const where = [
    inArray(usageEvents.feature, features as string[]),
    gte(usageEvents.day, sinceDay),
    ...(studentId ? [eq(usageEvents.studentId, studentId)] : []),
  ];
  return (
    db
      .select({ n: sql<number>`coalesce(sum(${usageEvents.count}), 0)` })
      .from(usageEvents)
      .where(and(...where))
      .get()?.n ?? 0
  );
}

export function hostedAllowance(
  db: Db,
  studentId: string,
  kind: HostedKind,
  now: Date = new Date(),
  monthlyCap: number = HOSTED_MONTHLY_CAP_DEFAULT,
): HostedAllowance {
  const month = usageDay(now).slice(0, 7) + "-01";
  if (used(db, null, [FEATURE.chat, FEATURE.doc], month) >= monthlyCap)
    return { ok: false, message: `The included AI has reached its limit for this month. ${OWN_KEY}` };
  if (kind === "chat") {
    if (used(db, studentId, [FEATURE.chat], usageDay(now)) >= HOSTED_CHAT_PER_DAY)
      return { ok: false, message: `You've used today's ${HOSTED_CHAT_PER_DAY} included messages. ${OWN_KEY}` };
    return { ok: true };
  }
  const weekAgo = usageDay(new Date(now.getTime() - 6 * DAY_MS));
  if (used(db, studentId, [FEATURE.doc], weekAgo) >= HOSTED_DOCS_PER_WEEK)
    return { ok: false, message: `You've used this week's ${HOSTED_DOCS_PER_WEEK} included readings. ${OWN_KEY}` };
  return { ok: true };
}

/** Checks the allowance and, when there is room, counts this use. */
export function claimHosted(
  db: Db,
  studentId: string,
  kind: HostedKind,
  now: Date = new Date(),
  monthlyCap: number = HOSTED_MONTHLY_CAP_DEFAULT,
): HostedAllowance {
  const r = hostedAllowance(db, studentId, kind, now, monthlyCap);
  if (r.ok) recordUse(db, studentId, FEATURE[kind], now);
  return r;
}

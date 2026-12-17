/** The institution's activity record: what the site owner did there. Administrators can read it. No Next imports. */

import { desc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { institutionEvents } from "@/shared/db/schema";

export type EventKind = "support.started" | "support.viewed" | "support.server_access" | "owner.account_action";

export function recordEvent(db: Db, institutionId: string, kind: EventKind, actor: string, detail?: string): void {
  db.insert(institutionEvents)
    .values({ institutionId, kind, actor, detail: detail?.slice(0, 300) ?? null })
    .run();
}

export function eventsFor(db: Db, institutionId: string, limit = 50) {
  return db
    .select()
    .from(institutionEvents)
    .where(eq(institutionEvents.institutionId, institutionId))
    .orderBy(desc(institutionEvents.at))
    .limit(limit)
    .all();
}

export const EVENT_LABEL: Record<string, string> = {
  "support.started": "Support opened a read-only view",
  "support.viewed": "Support viewed a page",
  "support.server_access": "Support looked at the data on the server",
  "owner.account_action": "Support changed a student's account",
};

/**
 * What needs the owner's attention across schools: failed connections and seat limits. Pure reads, no Next imports,
 * so tests use an in-memory database.
 */

import type { Db } from "@/shared/db/connection";
import { SCHOOL_CONNECTION_KINDS } from "@/shared/db/schema";
import { capacityOf } from "./capacity";
import { connectionInfo } from "./connections";
import { listSchools } from "./schools";

export interface AttentionItem {
  schoolId: string;
  school: string;
  text: string;
}

export interface SchoolSummary {
  id: string;
  name: string;
  status: string;
  seatsUsed: number;
  seatLimit: number | null;
  advisorViewEnabled: boolean;
}

export function schoolSummaries(db: Db): SchoolSummary[] {
  return listSchools(db).map((s) => {
    const cap = capacityOf(db, s.id);
    return {
      id: s.id,
      name: s.name,
      status: s.status,
      seatsUsed: cap.used,
      seatLimit: cap.limit,
      advisorViewEnabled: s.advisorViewEnabled,
    };
  });
}

export function schoolAttention(db: Db): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const s of listSchools(db)) {
    if (s.status === "ended") continue;
    const cap = capacityOf(db, s.id);
    if (cap.full) items.push({ schoolId: s.id, school: s.name, text: "is full, so new sign-ups are refused" });
    else if (cap.nearLimit) items.push({ schoolId: s.id, school: s.name, text: "is nearly full" });
    for (const kind of SCHOOL_CONNECTION_KINDS) {
      if (connectionInfo(db, s.id, kind)?.status === "failed") {
        items.push({ schoolId: s.id, school: s.name, text: `has a failing ${kind} connection` });
      }
    }
  }
  return items;
}

/**
 * What needs the owner's attention across institutions: failed connections and seat limits. Pure reads, no Next imports,
 * so tests use an in-memory database.
 */

import type { Db } from "@/shared/db/connection";
import { INSTITUTION_CONNECTION_KINDS } from "@/shared/db/schema";
import { capacityOf } from "./capacity";
import { connectionInfo } from "./connections";
import { listInstitutions } from "./institutions";

export interface AttentionItem {
  institutionId: string;
  school: string;
  text: string;
}

export interface InstitutionSummary {
  id: string;
  name: string;
  status: string;
  seatsUsed: number;
  seatLimit: number | null;
  advisorViewEnabled: boolean;
}

export function institutionSummaries(db: Db): InstitutionSummary[] {
  return listInstitutions(db).map((s) => {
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

export function institutionAttention(db: Db): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const s of listInstitutions(db)) {
    if (s.status === "ended" || s.status === "closed") continue;
    const cap = capacityOf(db, s.id);
    if (cap.full) items.push({ institutionId: s.id, school: s.name, text: "is full, so new sign-ups are refused" });
    else if (cap.nearLimit) items.push({ institutionId: s.id, school: s.name, text: "is nearly full" });
    for (const kind of INSTITUTION_CONNECTION_KINDS) {
      if (connectionInfo(db, s.id, kind)?.status === "failed") {
        items.push({ institutionId: s.id, school: s.name, text: `has a failing ${kind} connection` });
      }
    }
  }
  return items;
}

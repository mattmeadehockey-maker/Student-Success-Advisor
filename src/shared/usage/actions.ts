"use server";

import { currentSession } from "@/shared/auth/session";
import { withDemoReadsAllowed } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { VIEW_FEATURES, recordUse } from "./usage";

/**
 * A page or panel the student opened or used, counted once. Only the features in VIEW_FEATURES can be counted this
 * way, and only for a signed-in, confirmed account: a demo visitor or a signed-out browser counts for nothing.
 */
export async function noteFeatureUse(feature: unknown): Promise<void> {
  // It runs by itself when a page opens and changes nothing for a demo viewer: the page's redraw must not be refused.
  await withDemoReadsAllowed(async () => {
    const session = await currentSession();
    if (!session?.emailVerified || !session.studentId) return;
    const known = VIEW_FEATURES.find((f) => f === feature);
    if (known) recordUse(db, session.studentId, known);
  });
}

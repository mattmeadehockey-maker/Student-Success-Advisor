"use server";

import { currentSession } from "@/shared/auth/session";
import { db } from "@/shared/db/client";
import { VIEW_FEATURES, recordUse } from "./usage";

/**
 * A page or panel the student opened or used, counted once. Only the features in VIEW_FEATURES can be counted this
 * way, and only for a signed-in, confirmed account: a demo visitor or a signed-out browser counts for nothing.
 */
export async function noteFeatureUse(feature: unknown): Promise<void> {
  const session = await currentSession();
  if (!session?.emailVerified) return;
  const known = VIEW_FEATURES.find((f) => f === feature);
  if (known) recordUse(db, session.studentId, known);
}

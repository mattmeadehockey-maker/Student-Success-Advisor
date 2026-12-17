import "server-only";
import { cookies } from "next/headers";

export const SUPPORT_COOKIE = "ssa_support";

/** The institution the owner is looking at in support view, if any. The cookie only matters for an owner session. */
export async function supportInstitutionId(): Promise<string | null> {
  return (await cookies()).get(SUPPORT_COOKIE)?.value ?? null;
}

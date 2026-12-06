import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { accounts } from "@/shared/db/schema";

/** The signed-in student's username and email. Never includes the password hash. */
export async function getAccountSummary(
  studentId: string,
): Promise<{ username: string; email: string; mustChangePassword: boolean } | null> {
  return (
    db
      .select({ username: accounts.username, email: accounts.email, mustChangePassword: accounts.mustChangePassword })
      .from(accounts)
      .where(eq(accounts.studentId, studentId))
      .get() ?? null
  );
}

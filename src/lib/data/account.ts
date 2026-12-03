import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { accounts } from "@/lib/db/schema";

/** The signed-in student's username and email. Never includes the password hash. */
export async function getAccountSummary(studentId: string): Promise<{ username: string; email: string } | null> {
  return (
    db
      .select({ username: accounts.username, email: accounts.email })
      .from(accounts)
      .where(eq(accounts.studentId, studentId))
      .get() ?? null
  );
}

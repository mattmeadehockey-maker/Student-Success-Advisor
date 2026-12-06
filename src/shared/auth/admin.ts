import "server-only";
import { notFound } from "next/navigation";
import { getCurrentStudent } from "@/shared/data/courses";
import { currentSession } from "./session";

/**
 * The signed-in admin, or a 404 for everyone else (so the Admin page doesn't announce itself). Every admin
 * page and every admin action calls this; hiding the menu item is not the check. Reads cookies, so render
 * callers inside <Suspense>.
 */
export async function requireAdmin(): Promise<{ accountId: string; username: string }> {
  await getCurrentStudent(); // signed out → sign-in page; unconfirmed email → /verify-email
  const session = await currentSession();
  if (!session?.isAdmin) notFound();
  return { accountId: session.accountId, username: session.username };
}

/** Whether the signed-in account is an admin (for showing the menu item). Never throws or redirects. */
export async function isAdminSession(): Promise<boolean> {
  return (await currentSession())?.isAdmin === true;
}

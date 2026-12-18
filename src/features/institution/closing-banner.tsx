import Link from "next/link";
import { eq } from "drizzle-orm";
import { currentSession } from "@/shared/auth/session";
import { db } from "@/shared/db/client";
import { accounts, institutions, students } from "@/shared/db/schema";
import { graduationBannerDate } from "@/shared/institution/graduation";
import { exportLinkToken } from "@/shared/institution/license-end";

const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

/**
 * A calm line at the top of the app while an institution's license is ending, or after a student was marked as having left:
 * the date, a download link, and a nudge to add a personal email. Nothing for anyone else.
 */
export async function ClosingBanner() {
  const session = await currentSession();
  if (!session) return null;
  let until: Date | null = null;
  let who = "";
  if (session.studentId) {
    const s = db
      .select({
        del: students.deleteAfter,
        instDel: institutions.deleteAfter,
        status: institutions.status,
        name: institutions.name,
        graduates: students.graduationDate,
        inInstitution: students.institutionId,
      })
      .from(students)
      .leftJoin(institutions, eq(institutions.id, students.institutionId))
      .where(eq(students.id, session.studentId))
      .get();
    if (s?.del) {
      until = s.del;
      who = "You've left your institution on Student Success Advisor.";
    } else if (s?.status === "closing" && s.instDel) {
      until = s.instDel;
      who = `${s.name}'s license ends soon.`;
    } else if (s) {
      // The 30 days before graduation: a calm reminder, with the same promise as the email.
      const graduates = graduationBannerDate(s.graduates, !!s.inInstitution);
      if (graduates)
        return (
          <p
            role="status"
            className="border-b bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
          >
            You graduate on {fmt(graduates)}. Your school account closes 30 days after that.{" "}
            <Link href="/settings/privacy" className="font-medium underline underline-offset-4">
              Download your data
            </Link>
            , and{" "}
            <Link href="/settings/account" className="underline underline-offset-4">
              add a personal email
            </Link>{" "}
            so you can still sign in.
          </p>
        );
    }
  }
  if (!until) return null;
  const acc = db
    .select({ id: accounts.id, email: accounts.email })
    .from(accounts)
    .where(eq(accounts.id, session.accountId))
    .get();
  const link = acc ? `/export/${exportLinkToken(db, acc.id, acc.email)}` : "/settings/privacy";
  return (
    <p
      role="status"
      className="border-b bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
    >
      {who} Your account and data are deleted on {fmt(until)}.{" "}
      <a href={link} className="font-medium underline underline-offset-4">
        Download your data
      </a>
      .{" "}
      <Link href="/settings/account" className="underline underline-offset-4">
        Add a personal email
      </Link>{" "}
      so you can still sign in after your school account closes.
    </p>
  );
}

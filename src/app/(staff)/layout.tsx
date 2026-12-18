import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/shared/brand/logo";
import { signOut } from "@/shared/auth/actions";
import { currentStaff } from "@/shared/auth/guards";
import { Button } from "@/shared/ui/button";

/**
 * The staff shell for Advisors and Administrators. It never reads a student record: it asks only for the signed-in staff
 * member and their institution. Each role sees only its own menu; the guards on each page are the real check.
 */
export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-1.5">
        <Link href="/staff" aria-label="Student Success Advisor home" className="shrink-0">
          <Wordmark className="text-lg" />
        </Link>
        <Suspense fallback={null}>
          <StaffMenu />
        </Suspense>
      </header>
      <Suspense fallback={null}>
        <SupportBar />
        <StaffClosingNote />
      </Suspense>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 md:px-6">{children}</main>
    </div>
  );
}

async function StaffMenu() {
  const me = await currentStaff();
  const active = me.staff.status === "active";
  const links: { href: string; label: string }[] = [];
  if (active && me.staff.advises) links.push({ href: "/advising", label: "My students" });
  if (active && me.staff.advises) links.push({ href: "/advising/announcements", label: "Announcements" });
  if (active && me.staff.advises) links.push({ href: "/advising/activity", label: "My activity" });
  if (active && me.staff.role === "administrator") links.push({ href: "/institution", label: "Institution" });
  links.push({ href: "/staff/account", label: "Settings" });
  return (
    <nav
      aria-label="Staff menu"
      className="flex min-w-0 basis-full flex-wrap items-center gap-1 text-sm sm:flex-1 sm:basis-0 sm:flex-nowrap sm:overflow-x-auto"
    >
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="rounded-md px-2.5 py-1 hover:bg-muted">
          {l.label}
        </Link>
      ))}
      <span className="ml-auto hidden truncate text-xs text-muted-foreground sm:block">{me.institution.name}</span>
      <form action={signOut}>
        <Button type="submit" size="sm" variant="ghost">
          Sign out
        </Button>
      </form>
    </nav>
  );
}

/** While the license is ending, staff can look but not change anything. */
async function StaffClosingNote() {
  const me = await currentStaff();
  if (me.institution.status !== "closing") return null;
  return (
    <p
      role="status"
      className="border-b bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
    >
      {me.institution.name}&apos;s license ends on{" "}
      {me.institution.deleteAfter?.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.
      Everything is read only now. Check your email for your download link.
    </p>
  );
}

/** The coloured bar across the top while the owner is looking in read only. */
async function SupportBar() {
  const me = await currentStaff();
  if (!me.support) return null;
  return (
    <form
      action="/support"
      method="post"
      className="flex flex-wrap items-center gap-3 border-b bg-violet-600 px-4 py-2 text-sm text-white"
    >
      <input type="hidden" name="exit" value="1" />
      <input type="hidden" name="institution" value={me.institution.id} />
      <span>Viewing {me.institution.name} as support · read only · every page you open is recorded</span>
      <Button type="submit" size="sm" variant="secondary">
        Exit
      </Button>
    </form>
  );
}

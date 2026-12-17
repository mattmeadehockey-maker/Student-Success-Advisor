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
      <header className="flex h-12 shrink-0 items-center gap-4 border-b px-4">
        <Link href="/staff" aria-label="Student Success Advisor home" className="shrink-0">
          <Wordmark className="text-lg" />
        </Link>
        <Suspense fallback={null}>
          <StaffMenu />
        </Suspense>
      </header>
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
  if (active && me.staff.role === "administrator") links.push({ href: "/institution", label: "Institution" });
  links.push({ href: "/staff/account", label: "Settings" });
  return (
    <nav aria-label="Staff menu" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-sm">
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

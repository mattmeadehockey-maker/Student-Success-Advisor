import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";
import { requireSchoolAdmin } from "@/shared/auth/school-admin";
import { studentsInSchool } from "@/shared/school/schools";
import { db } from "@/shared/db/client";
import Link from "next/link";

function tabsFor(id: string) {
  const base = `/admin/schools/${id}`;
  return [
    { href: base, label: "Overview", exact: true },
    { href: `${base}/students`, label: "Students" },
    { href: `${base}/advisors`, label: "Advisors" },
    { href: `${base}/connections`, label: "Connections" },
    { href: `${base}/booking`, label: "Booking and dates" },
    { href: `${base}/documents`, label: "Documents" },
    { href: `${base}/license`, label: "License" },
  ] as const;
}

/** One school: its name and status, then a tab per area. Same guard for every tab. */
export default function SchoolLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Loading label="the school" />}>
      <Shell params={params}>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { school } = await requireSchoolAdmin(id);
  const tabs = tabsFor(school.id);
  const students = studentsInSchool(db, school.id).length;
  return (
    <div className="space-y-4">
      <div>
        <Link href="/admin/schools" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
          &larr; All organizations
        </Link>
        <h2 className="text-lg font-semibold">{school.name}</h2>
        <p className="text-sm text-muted-foreground">
          {school.status === "ended" ? "License ended" : school.status === "licensed" ? "Licensed" : "Free pilot"} ·{" "}
          {students} student{students === 1 ? "" : "s"} · advisor view {school.advisorViewEnabled ? "on" : "off"}
        </p>
      </div>
      <Suspense fallback={<RouteTabLinks tabs={tabs} ariaLabel={`${school.name} sections`} pathname={null} />}>
        <RouteTabs tabs={tabs} ariaLabel={`${school.name} sections`} />
      </Suspense>
      {children}
    </div>
  );
}

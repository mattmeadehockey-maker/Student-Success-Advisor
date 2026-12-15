import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";
import { requireInstitutionAdmin } from "@/shared/auth/institution-admin";
import { studentsInInstitution } from "@/shared/institution/institutions";
import { db } from "@/shared/db/client";
import Link from "next/link";

function tabsFor(id: string) {
  const base = `/owner/institutions/${id}`;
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

/** One institution: its name and status, then a tab per area. Same guard for every tab. */
export default function InstitutionLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Loading label="the institution" />}>
      <Shell params={params}>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { institution } = await requireInstitutionAdmin(id);
  const tabs = tabsFor(institution.id);
  const students = studentsInInstitution(db, institution.id).length;
  return (
    <div className="space-y-4">
      <div>
        <Link href="/owner/institutions" className="text-xs text-muted-foreground underline-offset-4 hover:underline">
          &larr; All institutions
        </Link>
        <h2 className="text-lg font-semibold">{institution.name}</h2>
        <p className="text-sm text-muted-foreground">
          {institution.status === "ended"
            ? "License ended"
            : institution.status === "licensed"
              ? "Licensed"
              : "Free pilot"}{" "}
          · {students} student{students === 1 ? "" : "s"} · advisor view {institution.advisorViewEnabled ? "on" : "off"}
        </p>
      </div>
      <Suspense fallback={<RouteTabLinks tabs={tabs} ariaLabel={`${institution.name} sections`} pathname={null} />}>
        <RouteTabs tabs={tabs} ariaLabel={`${institution.name} sections`} />
      </Suspense>
      {children}
    </div>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";
import { requireOwner } from "@/shared/auth/admin";
import { HealthStrip } from "@/features/admin/health-strip";

export const metadata: Metadata = { title: "Owner" };

const PLATFORM_PATHS = ["/owner/library", "/owner/email", "/owner/feedback", "/owner/costs", "/owner/site"] as const;

const ADMIN_TABS = [
  { href: "/owner", label: "Home", exact: true },
  { href: "/owner/institutions", label: "Institutions" },
  { href: "/owner/requests", label: "Requests" },
  { href: "/owner/people", label: "People" },
  { href: "/owner/site", label: "Platform", match: PLATFORM_PATHS },
] as const;

/** Owner: only the owner see anything here; everyone else gets "not found". */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Loading label="the owner page" />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireOwner();
  return (
    <>
      <PageHeader title="Owner" tip="Numbers, institutions, people, and the platform itself." />
      <Suspense fallback={<RouteTabLinks tabs={ADMIN_TABS} ariaLabel="Owner" pathname={null} />}>
        <RouteTabs tabs={ADMIN_TABS} ariaLabel="Owner" />
      </Suspense>
      <Suspense fallback={null}>
        <HealthStrip compact />
      </Suspense>
      {children}
    </>
  );
}

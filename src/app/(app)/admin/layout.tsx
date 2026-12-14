import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";
import { requireAdmin } from "@/shared/auth/admin";
import { HealthStrip } from "@/features/admin/health-strip";

export const metadata: Metadata = { title: "Admin" };

const PLATFORM_PATHS = ["/admin/library", "/admin/email", "/admin/feedback", "/admin/costs", "/admin/site"] as const;

const ADMIN_TABS = [
  { href: "/admin", label: "Home", exact: true },
  { href: "/admin/schools", label: "Organizations" },
  { href: "/admin/people", label: "People" },
  { href: "/admin/site", label: "Platform", match: PLATFORM_PATHS },
] as const;

/** Admin: only admins see anything here; everyone else gets "not found". */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Loading label="the admin page" />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Admin" tip="Numbers, schools, people, and the platform itself." />
      <Suspense fallback={<RouteTabLinks tabs={ADMIN_TABS} ariaLabel="Admin" pathname={null} />}>
        <RouteTabs tabs={ADMIN_TABS} ariaLabel="Admin" />
      </Suspense>
      <Suspense fallback={null}>
        <HealthStrip compact />
      </Suspense>
      {children}
    </>
  );
}

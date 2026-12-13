import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";
import { requireAdmin } from "@/shared/auth/admin";
import { HealthStrip } from "@/features/admin/health-strip";

export const metadata: Metadata = { title: "Admin" };

const ADMIN_TABS = [
  { href: "/admin", label: "Users", exact: true },
  { href: "/admin/scoreboard", label: "Scoreboard" },
  { href: "/admin/feedback", label: "Feedback" },
  { href: "/admin/library", label: "Library" },
  { href: "/admin/schools", label: "Schools" },
  { href: "/admin/email", label: "Email" },
  { href: "/admin/costs", label: "Costs" },
  { href: "/admin/site", label: "Site" },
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
      <PageHeader title="Admin" tip="Who uses the site, and who can sign up." />
      <Suspense fallback={<RouteTabLinks tabs={ADMIN_TABS} ariaLabel="Admin" pathname={null} />}>
        <RouteTabs tabs={ADMIN_TABS} ariaLabel="Admin" />
      </Suspense>
      <Suspense fallback={null}>
        <HealthStrip />
      </Suspense>
      {children}
    </>
  );
}

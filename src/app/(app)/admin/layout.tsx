import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";
import { requireAdmin } from "@/shared/auth/admin";
import { HealthStrip } from "@/features/admin/health-strip";

export const metadata: Metadata = { title: "Admin" };

const ADMIN_TABS = [
  { href: "/admin", label: "Users", exact: true, group: "People" },
  { href: "/admin/schools", label: "Schools", group: "People" },
  { href: "/admin/library", label: "Library", group: "Content" },
  { href: "/admin/email", label: "Email", group: "Content" },
  { href: "/admin/feedback", label: "Feedback", group: "Content" },
  { href: "/admin/scoreboard", label: "Scoreboard", group: "Numbers" },
  { href: "/admin/costs", label: "Costs", group: "Numbers" },
  { href: "/admin/site", label: "Site", group: "System" },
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
      <PageHeader title="Admin" tip="People and schools, content, numbers, and the site itself." />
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

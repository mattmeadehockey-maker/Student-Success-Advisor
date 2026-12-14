import { Suspense } from "react";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";

const PLATFORM_TABS = [
  { href: "/admin/library", label: "Library" },
  { href: "/admin/email", label: "Email" },
  { href: "/admin/feedback", label: "Feedback" },
  { href: "/admin/costs", label: "Costs" },
  { href: "/admin/site", label: "Site" },
] as const;

/** The owner's platform tools: content shared by every school, email, feedback, costs and the site itself. */
export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<RouteTabLinks tabs={PLATFORM_TABS} ariaLabel="Platform" pathname={null} />}>
        <RouteTabs tabs={PLATFORM_TABS} ariaLabel="Platform" />
      </Suspense>
      {children}
    </>
  );
}

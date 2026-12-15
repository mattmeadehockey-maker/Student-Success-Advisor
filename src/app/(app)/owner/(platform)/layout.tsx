import { Suspense } from "react";
import { RouteTabLinks, RouteTabs } from "@/shared/app-shell/route-tabs";

const PLATFORM_TABS = [
  { href: "/owner/library", label: "Library" },
  { href: "/owner/email", label: "Email" },
  { href: "/owner/feedback", label: "Feedback" },
  { href: "/owner/costs", label: "Costs" },
  { href: "/owner/site", label: "Site" },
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

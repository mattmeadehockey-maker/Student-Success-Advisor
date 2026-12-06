import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/shared/app-shell/page-header";

export const metadata: Metadata = { title: "Planner" };

export default function Page() {
  return (
    <>
      <PageHeader title="Planner" />
      <ComingSoon
        what="Planner (focus ranking, safety nets, GPA sensitivity and the GPA path calculator) is being built."
        links={[
          { href: "/planner/calendar", label: "Calendar" },
          { href: "/courses?tab=week", label: "This week" },
          { href: "/courses?tab=month", label: "This month" },
          { href: "/courses?tab=semester", label: "This semester" },
          { href: "/insights/statistics?tab=targets", label: "Statistics → Targets" },
        ]}
      />
    </>
  );
}

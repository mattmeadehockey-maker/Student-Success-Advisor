import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/shared/app-shell/page-header";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return (
    <>
      <PageHeader title="Home" />
      <ComingSoon
        what="Home (your headline strip and one row per course) is being built."
        links={[
          { href: "/insights/statistics", label: "Statistics → Overview" },
          { href: "/courses", label: "Courses" },
          { href: "/planner/calendar", label: "Calendar" },
        ]}
      />
    </>
  );
}

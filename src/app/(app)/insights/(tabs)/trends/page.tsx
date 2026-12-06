import type { Metadata } from "next";
import { ComingSoon } from "@/shared/app-shell/page-header";

export const metadata: Metadata = { title: "Trends" };

export default function Page() {
  return (
    <ComingSoon
      what="Trends (running grade by course, the semester's arc, GPA trajectory and journal markers) is being built."
      links={[{ href: "/insights/statistics?tab=trends", label: "Statistics → Trends" }]}
    />
  );
}

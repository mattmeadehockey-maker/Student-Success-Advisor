import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell/page-header";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Connections, targets and term dates." />
      <ComingSoon section="section 3">
        Canvas connection, calendar feed URL, and per-course targets and term start dates.
      </ComingSoon>
    </>
  );
}

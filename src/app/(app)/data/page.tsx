import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/shared/app-shell/page-header";

export const metadata: Metadata = { title: "Data" };

export default function Page() {
  return (
    <>
      <PageHeader title="Data" />
      <ComingSoon
        what="Data (gradebook audit, Canvas sync and data health, backfill and backups) is being built."
        links={[
          { href: "/insights/statistics?tab=checks", label: "Statistics → Checks" },
          { href: "/settings/canvas", label: "Settings → Canvas" },
          { href: "/settings/transcript", label: "Settings → Transcript" },
        ]}
      />
    </>
  );
}

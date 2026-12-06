import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/shared/app-shell/page-header";

export const metadata: Metadata = { title: "Journal" };

export default function Page() {
  return (
    <>
      <PageHeader title="Journal" />
      <ComingSoon
        what="The Journal page (entries, tags, impact and filters) is being built."
        links={[{ href: "/insights/statistics?tab=trends", label: "Statistics → Trends (journal entries)" }]}
      />
    </>
  );
}

import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell/page-header";

export const metadata: Metadata = { title: "Timeline" };

export default function TimelinePage() {
  return (
    <>
      <PageHeader title="Timeline" description="Every deadline and exam across your classes." />
      <ComingSoon section="section 3">
        Calendar and list views, color-coded by course, with heavy weeks highlighted.
      </ComingSoon>
    </>
  );
}

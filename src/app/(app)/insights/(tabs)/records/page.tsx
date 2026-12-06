import type { Metadata } from "next";
import { InsightsTab } from "@/features/insights/components/insights-tab";
import { RecordsSection } from "@/features/insights/components/records-section";

export const metadata: Metadata = { title: "Records" };

/** Insights → Records: best score, longest 90%+ streak and most improved course. */
export default function RecordsPage({ searchParams }: PageProps<"/insights/records">) {
  return (
    <InsightsTab searchParams={searchParams} render={(semesterId) => <RecordsSection semesterId={semesterId} />} />
  );
}

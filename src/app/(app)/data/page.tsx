import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { AuditSection } from "@/features/data/components/audit-section";
import { BackfillCard, BackupCard, SyncHealth } from "@/features/data/components/data-health";
import { BoxGrid } from "@/features/insights/components/box-grid";

export const metadata: Metadata = { title: "Data" };

/**
 * Data: is the data right and complete? The gradebook audit (possible grading errors), Canvas sync and data health,
 * filling in earlier semesters, and backups. Nothing on this page changes your data: each change is made on the page
 * it links to, which asks first.
 */
export default function DataPage({ searchParams }: PageProps<"/data">) {
  return (
    <>
      <PageHeader title="Data" />
      <Suspense fallback={<StatBoxSkeleton wide />}>
        <DataContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function DataContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const semesterId = singleSemesterId(await getSemesterChoice(await searchParams));
  return (
    <div className="space-y-4">
      <BoxGrid>
        <AuditSection semesterId={semesterId} />
      </BoxGrid>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <SyncHealth semesterId={semesterId} />
        <BackfillCard />
        <BackupCard />
      </div>
    </div>
  );
}

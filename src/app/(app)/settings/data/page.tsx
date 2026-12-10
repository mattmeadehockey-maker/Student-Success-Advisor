import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { AuditSection } from "@/features/data/components/audit-section";
import { BackupCard } from "@/features/data/components/data-health";
import { BoxGrid } from "@/features/insights/components/box-grid";
import { DismissedWarnings } from "@/shared/warnings/dismissed-warnings";
import { listDismissed } from "@/shared/warnings/store";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { formatDay } from "@/shared/lib/dates";

export const metadata: Metadata = { title: "Checks and backups" };

export default function DataSettingsPage() {
  return (
    <SettingsScreen
      title="Checks and backups"
      tip="A check that your courses and scores are complete and add up. Nothing here changes your data; each fix happens on the page it links to, which asks first."
    >
      <Suspense fallback={<Loading label="data checks" />}>
        <BoxGrid>
          <AuditSection semesterId={undefined} />
        </BoxGrid>
      </Suspense>
      <Suspense fallback={<Loading label="hidden warnings" />}>
        <HiddenWarnings />
      </Suspense>
      <BackupCard />
    </SettingsScreen>
  );
}

/** Warnings the student closed, to bring back or clear for good. */
async function HiddenWarnings() {
  const student = await getCurrentStudent();
  return (
    <div id="warnings">
      <DismissedWarnings
        items={listDismissed(db, student.id).map((w) => ({
          key: w.key,
          title: w.title,
          detail: w.detail,
          href: w.href,
          when: formatDay(w.dismissedAt.toISOString().slice(0, 10), { month: "short", day: "numeric" }),
        }))}
      />
    </div>
  );
}

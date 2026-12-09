import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { AuditSection } from "@/features/data/components/audit-section";
import { BackupCard } from "@/features/data/components/data-health";
import { BoxGrid } from "@/features/insights/components/box-grid";

export const metadata: Metadata = { title: "Data & backups" };

export default function DataSettingsPage() {
  return (
    <SettingsScreen
      title="Data & backups"
      description="A check that your courses and scores are complete and add up. Nothing here changes your data; each fix happens on the page it links to, which asks first."
    >
      <Suspense fallback={<Loading label="data checks" />}>
        <BoxGrid>
          <AuditSection semesterId={undefined} />
        </BoxGrid>
      </Suspense>
      <BackupCard />
    </SettingsScreen>
  );
}

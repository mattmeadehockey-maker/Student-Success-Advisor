import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { CourseSiteSection } from "@/features/data/canvas/components/course-site-section";
import { SyncHealth } from "@/features/data/components/data-health";

export const metadata: Metadata = { title: "Canvas & sync" };

export default function CanvasSettingsPage() {
  return (
    <SettingsScreen
      title="Canvas & sync"
      description="Link your course site once and your due dates (and, with Canvas, your scores) come in by themselves. The link covers this term only: earlier terms and their final grades come from your transcript."
    >
      <Suspense fallback={<Loading label="your course site" />}>
        <CourseSiteSection />
      </Suspense>
      <Suspense fallback={<Loading label="sync status" />}>
        <SyncHealth semesterId={undefined} />
      </Suspense>
    </SettingsScreen>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { requireAdvisorRole } from "@/shared/auth/guards";
import { AnnouncementsScreen } from "@/features/institution/announcements-screen";

export const metadata: Metadata = { title: "Announcements" };

export default function Page() {
  return (
    <Suspense fallback={<Loading label="announcements" />}>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  const me = await requireAdvisorRole();
  return (
    <>
      <PageHeader title="Announcements" tip="Write to your students. There are no read receipts." />
      <AnnouncementsScreen me={me} />
    </>
  );
}

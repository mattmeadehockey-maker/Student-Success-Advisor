import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdministrator } from "@/shared/auth/guards";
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
  const me = await requireAdministrator();
  return <AnnouncementsScreen me={me} />;
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { DeleteAccountCard, DownloadDataCard, YourDataCard } from "@/shared/settings/account-sections";
import { ShareCard } from "@/shared/share/share-card";
import { db } from "@/shared/db/client";
import { listLiveShareLinks } from "@/shared/share/links";
import { JournalSwitch } from "@/features/chat/components/journal-switch";
import { getCurrentStudent } from "@/shared/data/courses";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <SettingsScreen
      title="Privacy"
      description="What the Advisor can read, what's kept about you, and how to remove it."
    >
      <Suspense fallback={<Loading label="your privacy settings" />}>
        <AdvisorReading />
      </Suspense>
      <Suspense fallback={<Loading label="your share links" />}>
        <ShareGrades />
      </Suspense>
      <YourDataCard />
      <DownloadDataCard />
      <DeleteAccountCard />
    </SettingsScreen>
  );
}

async function ShareGrades() {
  const student = await getCurrentStudent();
  const day = (d: Date) =>
    new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: student.timezone }).format(d);
  const links = listLiveShareLinks(db, student.id).map((l) => ({
    id: l.id,
    expires: day(l.expiresAt),
    viewed: l.lastViewedAt ? day(l.lastViewedAt) : null,
  }));
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Share my grades</CardTitle>
        <CardDescription className="text-xs">
          A link for an advisor or a parent that shows your courses, grades and GPA, read only, for seven days. It never
          shows your journal, chats, notes, uploads or Canvas details. Anyone with the link can see it, so send it only
          to someone you trust. You can stop it at any time.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ShareCard links={links} />
      </CardContent>
    </Card>
  );
}

async function AdvisorReading() {
  const student = await getCurrentStudent();
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>What the Advisor can read</CardTitle>
        <CardDescription className="text-xs">
          To answer you, the Advisor looks through your syllabi, scores, due dates, past chats and the school library.
          Your journal is up to you.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <JournalSwitch initial={student.advisorUsesJournal} />
      </CardContent>
    </Card>
  );
}

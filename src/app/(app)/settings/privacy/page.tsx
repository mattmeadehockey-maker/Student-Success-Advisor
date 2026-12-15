import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { DeleteAccountCard, DownloadDataCard, YourDataCard } from "@/shared/settings/account-sections";
import { JournalSwitch } from "@/features/chat/components/journal-switch";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { ADVISOR_SEES_NOTICE } from "@/shared/institution/advisor";
import { institutionOfStudent } from "@/shared/institution/institutions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <SettingsScreen title="Privacy" tip="What the Advisor can read, what's kept about you, and how to remove it.">
      <Suspense fallback={<Loading label="your privacy settings" />}>
        <AdvisorReading />
        <InstitutionSees />
      </Suspense>
      <YourDataCard />
      <DownloadDataCard />
      <DeleteAccountCard />
    </SettingsScreen>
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

/** For a student covered by a school: exactly what its advising office can and cannot see. Nothing for individuals. */
async function InstitutionSees() {
  const student = await getCurrentStudent();
  const school = institutionOfStudent(db, student.id);
  if (!school) return null;
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{school.name}&rsquo;s advising office</CardTitle>
        <CardDescription className="text-xs">
          {school.advisorViewEnabled
            ? ADVISOR_SEES_NOTICE
            : "Your school covers your account, but its advising office cannot see anything about you right now."}
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

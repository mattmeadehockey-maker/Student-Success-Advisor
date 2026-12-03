import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { CourseDot } from "@/components/course-chip";
import { SettingsRow } from "@/components/settings/parts";
import { getAccountSummary } from "@/lib/data/account";
import { getCourseBundles, getCurrentStudent } from "@/lib/data/courses";
import { integrationStatus } from "@/lib/env";
import { formatDay } from "@/lib/dates";
import { isPassTarget } from "@/lib/grades";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Choose something to change." />
      <Suspense fallback={<Loading label="settings" />}>
        <SettingsList />
      </Suspense>
    </>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="space-y-1.5">
      <h2 className="label-caps">{title}</h2>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">{children}</ul>
    </section>
  );
}

async function SettingsList() {
  const student = await getCurrentStudent();
  const [account, bundles] = await Promise.all([getAccountSummary(student.id), getCourseBundles(student.id)]);
  const status = integrationStatus();

  const canvasValue =
    status.canvasBaseUrl === "ok"
      ? [status.canvasHost, status.icsFeed === "ok" ? "calendar feed on" : null].filter(Boolean).join(" · ")
      : "Not connected";

  return (
    <div className="max-w-3xl space-y-5">
      <Group title="General">
        <SettingsRow
          href="/settings/account"
          title="Account"
          description="Your username and email, and signing out."
          value={account?.username}
        />
        <SettingsRow
          href="/settings/syllabi"
          title="Syllabi"
          description="Upload a syllabus for Claude to read."
          value={status.anthropicKey === "ok" ? undefined : "API key needed"}
        />
        <SettingsRow
          href="/settings/canvas"
          title="Canvas"
          description="Connection, syncing, and which Canvas course is which."
          value={canvasValue}
        />
        <SettingsRow
          href="/settings/plan"
          title="Daily plan"
          description="The most study time planned for one day."
          value={`${student.dailyHoursCap} h a day`}
        />
      </Group>

      <Group title="Courses">
        {bundles.length === 0 && (
          <li className="px-4 py-3 text-sm text-muted-foreground">
            No courses yet. Upload a syllabus or link a Canvas course to add one.
          </li>
        )}
        {bundles.map((b) => (
          <SettingsRow
            key={b.id}
            href={`/settings/courses/${b.id}`}
            lead={<CourseDot color={b.color} />}
            title={b.code}
            description={b.name}
            value={`${isPassTarget(b.targetGrade) ? "Pass / Fail" : `Target ${b.targetGrade}`} · starts ${formatDay(b.termStartDate, { month: "short", day: "numeric" })}`}
          />
        ))}
      </Group>
    </div>
  );
}

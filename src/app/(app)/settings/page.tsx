import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { CourseDot } from "@/shared/components/course-chip";
import { ShowHiddenWarnings } from "@/shared/components/show-hidden-warnings";
import { SettingsRow } from "@/shared/settings/parts";
import { getAccountSummary } from "@/shared/data/account";
import { getCourseBundles, getCurrentStudent } from "@/shared/data/courses";
import { canvasConnectionStatus } from "@/features/data/canvas/config";
import { claudeStatus } from "@/shared/claude/config";
import { formatDay } from "@/shared/lib/dates";
import { isPassTarget } from "@/shared/grades";
import { db } from "@/shared/db/client";
import { listSemesters } from "@/shared/semesters/semesters";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { studentScale } from "@/shared/data/gpa-store";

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
  // Courses under their semester, in the order the student arranged the semesters. A course is in exactly one.
  const semesterList = listSemesters(db, student.id);
  const known = new Set(semesterList.map((s) => s.id));
  const courseSections = [
    ...semesterList.map((s) => ({ id: s.id, title: s.name, bundles: bundles.filter((b) => b.semesterId === s.id) })),
    {
      id: "none",
      title: "Not in a semester",
      bundles: bundles.filter((b) => !b.semesterId || !known.has(b.semesterId)),
    },
  ].filter((s) => s.bundles.length > 0);
  const claude = claudeStatus(student.id);
  const canvas = canvasConnectionStatus(student.id);
  const gradeScaleIsDefault = JSON.stringify(studentScale(db, student.id)) === JSON.stringify(DEFAULT_SCALE_ROWS);

  const canvasValue =
    canvas.siteHost || canvas.feedSet
      ? [canvas.siteHost ?? canvas.feedHost, canvas.siteHost && canvas.feedSet ? "calendar feed on" : null]
          .filter(Boolean)
          .join(" · ")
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
          description="Upload a syllabus for Gemini to read."
          value={claude.keySet ? undefined : "API key needed"}
        />
        <SettingsRow
          href="/settings/transcript"
          title="Transcript"
          description="Upload your Workday transcript for your full college history."
        />
        <SettingsRow
          href="/settings/canvas"
          title="Course site"
          description="Connect Canvas, Moodle, Blackboard or a calendar; syncing and which course is which."
          value={canvasValue}
        />
        <SettingsRow
          href="/settings/grading"
          title="Grade scale & GPA"
          description="Letter cutoffs and GPA points (Babson College by default)."
          value={gradeScaleIsDefault ? "Babson defaults" : "Custom"}
        />
        <SettingsRow
          href="/settings/plan"
          title="Daily plan"
          description="The most study time planned for one day."
          value={`${student.dailyHoursCap} h a day`}
        />
      </Group>

      <section aria-label="Warnings" className="space-y-1.5">
        <h2 className="label-caps">Warnings</h2>
        <div className="rounded-lg border bg-card px-4 py-3">
          <ShowHiddenWarnings />
        </div>
      </section>

      {bundles.length === 0 && (
        <Group title="Courses">
          <li className="px-4 py-3 text-sm text-muted-foreground">
            No courses yet. Upload a syllabus or link a Canvas course to add one.
          </li>
        </Group>
      )}
      {courseSections.map((s) => (
        <Group key={s.id} title={s.title}>
          {s.bundles.map((b) => (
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
      ))}
    </div>
  );
}

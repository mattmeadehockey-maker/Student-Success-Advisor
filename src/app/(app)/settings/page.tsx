import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { CourseDot } from "@/shared/components/course-chip";
import { DismissedWarnings } from "@/shared/warnings/dismissed-warnings";
import { listDismissed } from "@/shared/warnings/store";
import { SettingsRow } from "@/shared/settings/parts";
import { getAccountSummary } from "@/shared/data/account";
import { getCourseBundles, getCurrentStudent } from "@/shared/data/courses";
import { canvasConnectionStatus } from "@/features/data/canvas/config";
import { geminiStatus } from "@/shared/gemini/config";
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
      <PageHeader title="Settings" description="Everything you can change, in one place." />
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
  const gemini = geminiStatus(student.id);
  const canvas = canvasConnectionStatus(student.id);
  const gradeScaleIsDefault = JSON.stringify(studentScale(db, student.id)) === JSON.stringify(DEFAULT_SCALE_ROWS);

  const siteConnected = canvas.siteHost || canvas.feedSet;

  return (
    <div className="max-w-3xl space-y-5">
      <Group title="Account">
        <SettingsRow
          href="/settings/account"
          title="Account"
          description="Your name, sign-in, time zone and light or dark."
          value={student.firstName && student.lastName ? account?.username : "Add your name"}
        />
      </Group>
      <Group title="Connections">
        <SettingsRow
          href="/settings/canvas"
          title="Canvas & sync"
          description="Where your due dates and scores come from."
          value={siteConnected ? "Linked" : "Not linked yet"}
        />
        <SettingsRow
          href="/settings/ai"
          title="AI key"
          description={
            gemini.source === "hosted"
              ? "The Advisor and PDF reading are included, with daily limits. Add your own free key for no limits."
              : "Your free Gemini key, for the Advisor and for reading PDFs."
          }
          value={gemini.source === "hosted" ? "Included" : gemini.keySet ? "Added" : "Needed"}
        />
        <SettingsRow
          href="/settings/uploads"
          title="Uploads"
          description="Syllabi for your courses and your latest transcript."
        />
      </Group>
      <Group title="Grades">
        <SettingsRow
          href="/settings/grading"
          title="Grades & GPA"
          description="Letter cutoffs, earlier grades, your GPA lines and credits to graduate."
          value={gradeScaleIsDefault ? "Standard scale" : "Your own scale"}
        />
      </Group>
      <Group title="Privacy & data">
        <SettingsRow
          href="/settings/privacy"
          title="Privacy"
          description="What the Advisor can read, what's kept, and deleting your account."
          value={student.advisorUsesJournal ? "Advisor reads your journal" : "Journal kept private"}
        />
        <SettingsRow
          href="/settings/data"
          title="Data & backups"
          description="Checks that your courses and scores add up, and the daily backup."
        />
      </Group>

      {bundles.length === 0 && (
        <Group title="Courses">
          <li className="px-4 py-3 text-sm text-muted-foreground">
            No courses yet. Link Canvas or upload a syllabus to add one.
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
              value={`${isPassTarget(b.targetGrade) ? "Pass / Fail" : b.targetGrade ? `Goal ${b.targetGrade}` : "No goal yet"} · starts ${formatDay(b.termStartDate, { month: "short", day: "numeric" })}`}
            />
          ))}
        </Group>
      ))}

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

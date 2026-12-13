import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { CourseDot } from "@/shared/components/course-chip";
import { listDismissed } from "@/shared/warnings/store";
import { SettingsRow } from "@/shared/settings/parts";
import { getCourseBundles, getCurrentStudent } from "@/shared/data/courses";
import { canvasConnectionStatus } from "@/features/data/canvas/config";
import { geminiStatus } from "@/shared/gemini/config";
import { formatDay } from "@/shared/lib/dates";
import { count, eq } from "drizzle-orm";
import { syllabusDocs } from "@/shared/db/schema";
import { foundCourses } from "@/features/data/canvas/links";
import { isPassTarget } from "@/shared/grades";
import { db } from "@/shared/db/client";
import { listSemesters } from "@/shared/semesters/semesters";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { studentScale } from "@/shared/data/gpa-store";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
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
  const bundles = await getCourseBundles(student.id);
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
  const found = foundCourses(db, student.id).length;
  const hidden = listDismissed(db, student.id).length;
  const syllabusCount = db
    .select({ n: count() })
    .from(syllabusDocs)
    .where(eq(syllabusDocs.studentId, student.id))
    .get()!.n;

  return (
    <div className="max-w-3xl space-y-5">
      <Group title="You">
        <SettingsRow
          href="/settings/account"
          title="You"
          description="Your name, school, time zone, sign-in and how the site looks."
          value={student.firstName ? [student.firstName, student.lastName].filter(Boolean).join(" ") : "Add your name"}
        />
      </Group>
      <Group title="Your classes">
        <SettingsRow
          href="/settings/canvas"
          title="School site"
          description="Where your courses and due dates come from. Canvas can send your scores too."
          value={
            found > 0
              ? `${found} course${found === 1 ? "" : "s"} to add`
              : siteConnected
                ? "Connected"
                : "Not connected"
          }
        />
        <SettingsRow
          href="/settings/uploads"
          title="Syllabi and transcript"
          description="A syllabus makes a course's grade exact. A transcript fills in earlier semesters."
          value={`${syllabusCount} syllab${syllabusCount === 1 ? "us" : "i"}`}
        />
        <SettingsRow
          href="/settings/grading"
          title="Grades and GPA"
          description="Letter grades, GPA goals and credits to graduate."
          value={gradeScaleIsDefault ? "Standard scale" : "Your own scale"}
        />
      </Group>
      <Group title="Alerts and privacy">
        <SettingsRow
          href="/settings/alerts"
          title="Alerts and sharing"
          description="What we tell you about, calendar apps, and sharing your grades."
        />
        <SettingsRow
          href="/settings/privacy"
          title="Privacy"
          description="What the Advisor can read, what's kept, and deleting your account."
          value={student.advisorUsesJournal ? "Advisor reads your journal" : "Journal kept private"}
        />
      </Group>
      {bundles.length === 0 && (
        <Group title="Courses">
          <li className="px-4 py-3 text-sm text-muted-foreground">
            No courses yet. Connect your school site or add a syllabus to add one.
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

      <details className="group space-y-1.5">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-dashed bg-card/50 px-4 py-2.5 text-sm hover:bg-card">
          <ChevronRight
            className="size-4 text-muted-foreground transition-transform group-open:rotate-90"
            aria-hidden
          />
          <span className="font-medium">Advanced</span>
          <span className="text-muted-foreground">· most people never need these</span>
        </summary>
        <ul className="mt-1.5 divide-y overflow-hidden rounded-lg border bg-card">
          <SettingsRow
            href="/settings/ai"
            title="AI usage and your own key"
            description={
              gemini.source === "school"
                ? "AI is provided by your school, with a monthly allowance. A free Google key of your own removes it."
                : gemini.source === "hosted"
                  ? "AI is included with daily limits. A free Google key of your own removes them."
                  : "Your own Google AI key, for the Advisor and reading PDFs."
            }
            value={
              gemini.source === "hosted" || gemini.source === "school"
                ? "Included"
                : gemini.keySet
                  ? "Your key"
                  : "Not set up"
            }
          />
          <SettingsRow
            href="/settings/data"
            title="Checks and backups"
            description="Look for scores or weights that don't add up, warnings you hid, and the daily backup."
            value={hidden > 0 ? `${hidden} hidden warning${hidden === 1 ? "" : "s"}` : undefined}
          />
        </ul>
      </details>
    </div>
  );
}

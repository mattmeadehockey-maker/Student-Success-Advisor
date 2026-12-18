import Link from "next/link";
import { computeStanding } from "@/features/home/lib/standing";
import { formatDay, ymdInTz } from "@/shared/lib/dates";
import type { BriefInput } from "../lib/brief";

const SOON = 14 * 24 * 3600 * 1000;

/**
 * A compact "where you stand" beside the chat: each course's letter and goal, the cumulative GPA and what is due soon.
 * Only what the student already sees on the Gradebook and Calendar; nothing here is sent anywhere.
 */
export function ContextPanel({ brief }: { brief: BriefInput }) {
  if (brief.courses.length === 0) return null;
  const standing = computeStanding(brief.courses, { timeZone: brief.timeZone, semesterStart: brief.semesterStart });
  const now = brief.now.getTime();
  const due = brief.courses
    .flatMap((c) =>
      c.items
        .filter(
          (i) =>
            i.dueAt &&
            i.score === null &&
            !i.submittedAt &&
            i.dueAt.getTime() >= now &&
            i.dueAt.getTime() - now <= SOON,
        )
        .map((i) => ({ id: i.id, title: i.title, course: c.code, at: i.dueAt! })),
    )
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, 4);
  return (
    <aside aria-label="Where you stand" className="w-full shrink-0 space-y-4 text-sm lg:w-72">
      <section className="rounded-2xl border bg-card p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">{brief.semesterName ?? "This semester"}</h2>
          {brief.cumulativeGpa !== null && (
            <span className="text-xs text-muted-foreground">GPA {brief.cumulativeGpa.toFixed(2)}</span>
          )}
        </div>
        <ul className="mt-2 divide-y">
          {brief.courses.map((c) => {
            const row = standing.rows.find((r) => r.courseId === c.id);
            return (
              <li key={c.id} className="flex items-center justify-between gap-2 py-1.5">
                <Link href={`/courses/${c.id}`} className="min-w-0 truncate underline-offset-4 hover:underline">
                  <span
                    className="mr-1.5 inline-block size-2 rounded-full"
                    style={{ background: c.color }}
                    aria-hidden
                  />
                  {c.code}
                </Link>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {row?.letter ? `${row.letter} (${(row.percent ?? 0).toFixed(2)}%)` : "no grade yet"}
                  {c.targetGrade ? ` · goal ${c.targetGrade}` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="rounded-2xl border bg-card p-4">
        <h2 className="text-sm font-semibold">Due in the next two weeks</h2>
        {due.length === 0 ? (
          <p className="mt-2 text-muted-foreground">Nothing due.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {due.map((d) => (
              <li key={d.id} className="flex justify-between gap-2">
                <span className="min-w-0 truncate">
                  {d.title} <span className="text-muted-foreground">{d.course}</span>
                </span>
                <span className="shrink-0 text-muted-foreground">
                  {formatDay(ymdInTz(d.at, brief.timeZone), { month: "short", day: "numeric" })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <Link href="/calendar" className="mt-2 inline-block text-xs text-primary underline underline-offset-4">
          Open the calendar
        </Link>
      </section>
    </aside>
  );
}

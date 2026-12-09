import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/shared/db/client";
import { loadSemesterGroups, type SemesterCourseCard } from "@/shared/data/courses";
import { students } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { openShareLink } from "@/shared/share/links";
import { Card, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = {
  title: "Shared grades",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Params = Promise<{ token: string }>;

/**
 * A read-only view of one student's grades, opened from a link they made in Settings → Privacy. Course cards and GPA
 * figures only: never the journal, chats, notes, uploads or Canvas details. Nothing here changes anything.
 */
export default function SharedGradesPage({ params }: { params: Params }) {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-10">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Shared params={params} />
      </Suspense>
    </main>
  );
}

const pct = (n: number | null) => (n === null ? "No grade yet" : `${(Math.round(n * 10) / 10).toFixed(1)}%`);

async function Shared({ params }: { params: Params }) {
  await connection();
  const { token } = await params;
  const link = openShareLink(db, token);
  if (!link) {
    return (
      <Card size="sm">
        <CardHeader>
          <CardTitle>This link isn&apos;t working</CardTitle>
          <CardDescription>
            It may have expired or been stopped. Ask the student for a new one. Links last seven days.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }
  const student = db.select().from(students).where(eq(students.id, link.studentId)).get();
  if (!student) return null;
  const { groups, unsorted, gpa } = await loadSemesterGroups(student);
  const expires = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: student.timezone,
  }).format(link.expiresAt);
  const sections: { name: string; cards: SemesterCourseCard[] }[] = [
    ...groups.map((g) => ({ name: g.semester.name, cards: g.cards })),
    ...(unsorted.length ? [{ name: "Other courses", cards: unsorted }] : []),
  ].filter((s) => s.cards.length > 0);

  return (
    <>
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-semibold">Grades, read only</h1>
        <p className="text-sm text-muted-foreground">
          Shared by the student for a week; this link stops working on {expires}. Grades shown are estimates, and the
          school&apos;s own record is the official one.
        </p>
      </header>
      <section className="grid gap-3 sm:grid-cols-2" aria-label="GPA">
        <Card size="sm">
          <CardHeader>
            <CardDescription>Cumulative GPA</CardDescription>
            <CardTitle className="text-2xl">
              {gpa.cumulative.gpa === null ? "Not yet" : gpa.cumulative.gpa.toFixed(2)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>{gpa.latest ? gpa.latest.name : "This semester"}</CardDescription>
            <CardTitle className="text-2xl">
              {gpa.latest?.result.gpa == null ? "Not yet" : gpa.latest.result.gpa.toFixed(2)}
            </CardTitle>
          </CardHeader>
        </Card>
      </section>
      {sections.map((s) => (
        <section key={s.name} className="space-y-2">
          <h2 className="font-heading text-lg font-semibold">{s.name}</h2>
          <ul className="divide-y rounded-md border">
            {s.cards.map((c) => (
              <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
                <span>
                  <span className="font-medium">{c.displayName ?? c.code}</span>
                  {c.displayName && <span className="text-muted-foreground"> · {c.code}</span>}
                  {c.targetGrade && <span className="text-sm text-muted-foreground"> · goal {c.targetGrade}</span>}
                </span>
                <span className="tabular-nums">
                  {c.final?.grade ? (
                    <>
                      <span className="font-medium">{c.final.grade}</span>{" "}
                      <span className="text-sm text-muted-foreground">final</span>
                    </>
                  ) : (
                    <>
                      <span className="font-medium">{c.current.letter ?? "—"}</span>{" "}
                      <span className="text-sm text-muted-foreground">{pct(c.current.percent)}</span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {sections.length === 0 && <p className="text-sm text-muted-foreground">No courses to show yet.</p>}
      <footer className="border-t pt-4 text-xs text-muted-foreground">
        Made with{" "}
        <Link href="/welcome" className="underline underline-offset-4">
          Student Success Advisor
        </Link>
        , a free grade tracker made by a student.
      </footer>
    </>
  );
}

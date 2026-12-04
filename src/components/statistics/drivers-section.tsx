import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getStatisticsContext } from "@/lib/data/statistics";
import { formatDay } from "@/lib/dates";
import { EARLY_WARNING_BAND, JOURNAL_WINDOW_DAYS } from "@/lib/stats/constants";
import {
  bounceBack,
  crunchPenalty,
  earlyWarning,
  examVsHomework,
  journalInsights,
  spillover,
} from "@/lib/stats/drivers";
import { realStrengths, submissionTiming } from "@/lib/stats/canvas-data";
import { StrengthsBox, TimingBox } from "./canvas-boxes";
import { CourseLink, Figure, GapBar, pct, signed } from "./driver-parts";
import { StatBox } from "./stat-box";

const NOT_ENOUGH = "Not enough scores on both sides to compare yet.";

/** Section 3: six patterns that show what moves your scores up or down. */
export async function DriversSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  // `new Date()` comes after the awaited read above, as the page's caching rules require.
  const now = new Date();
  const scored = { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart };

  const exams = examVsHomework(ctx.courses, scored);
  const crunch = crunchPenalty(ctx.courses, ctx.examDates, scored);
  const bounce = bounceBack(ctx.courses, scored);
  const spill = spillover(ctx.courses, scored);
  const early = earlyWarning(ctx.courses, ctx.examKeyDates, scored, now);
  const journal = journalInsights(ctx.courses, ctx.journal, scored);
  const timing = submissionTiming(ctx.courses, scored);
  const strengths = realStrengths(ctx.courses, scored);
  const gapScale = Math.max(10, ...exams.rows.map((r) => Math.abs(r.gap)), Math.abs(exams.overall?.gap ?? 0));

  return (
    <>
      <StatBox
        className="md:col-span-2 xl:col-span-2"
        id="exams-vs-homework"
        title="Exams vs homework"
        subtitle="Your average on exams minus your average on homework"
        sampleSize={exams.sample}
        emptyMessage="No exam-versus-homework comparison yet"
        emptyHint="A course needs at least 1 graded exam and 2 graded homework scores,, and 5 graded scores in all."
        takeaway={exams.takeaway ?? undefined}
        link={{ href: "/courses", label: "Open a course to see its categories" }}
      >
        {exams.rows.length === 0 ? (
          <p className="text-muted-foreground">
            No course has both a graded exam and at least 2 graded homework scores yet.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Course</TableHead>
                <TableHead>Exams</TableHead>
                <TableHead>Homework</TableHead>
                <TableHead title="Exam average minus homework average, in points">Gap</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {exams.rows.map((r) => (
                <TableRow key={r.courseId}>
                  <TableCell>
                    <CourseLink {...r} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {pct(r.exam.avg)} <span className="text-muted-foreground">({r.exam.n})</span>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {pct(r.homework.avg)} <span className="text-muted-foreground">({r.homework.n})</span>
                  </TableCell>
                  <TableCell>
                    <GapBar
                      value={r.gap}
                      max={gapScale}
                      label={`${r.code}: exams ${signed(r.gap)} points compared with homework`}
                    />
                  </TableCell>
                </TableRow>
              ))}
              {exams.overall && (
                <TableRow className="bg-muted/40 font-bold">
                  <TableCell>All courses</TableCell>
                  <TableCell className="tabular-nums">
                    {pct(exams.overall.exam.avg)}{" "}
                    <span className="font-normal text-muted-foreground">({exams.overall.exam.n})</span>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {pct(exams.overall.homework.avg)}{" "}
                    <span className="font-normal text-muted-foreground">({exams.overall.homework.n})</span>
                  </TableCell>
                  <TableCell>
                    <GapBar
                      value={exams.overall.gap}
                      max={gapScale}
                      label={`All courses: exams ${signed(exams.overall.gap)} points compared with homework`}
                    />
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </StatBox>

      <StatBox
        id="busy-weeks"
        title="Busy weeks vs light weeks"
        subtitle="Work due in heavy weeks vs light weeks"
        sampleSize={crunch.sample}
        emptyMessage={crunch.heavyWeeks === 0 ? "No busy weeks yet" : "Not enough scores to compare"}
        emptyHint="This needs at least 3 graded scores due in busy weeks and 3 in light weeks, as Plan marks them."
        takeaway={crunch.takeaway ?? undefined}
        link={{ href: "/plan?tab=month", label: "See your busy weeks in Plan" }}
      >
        {crunch.heavy && crunch.light ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Figure label="Busy weeks" value={pct(crunch.heavy.avg)} note={`${crunch.heavy.n} scores`} />
              <Figure label="Light weeks" value={pct(crunch.light.avg)} note={`${crunch.light.n} scores`} />
            </div>
            <p className="text-xs text-muted-foreground">
              A busy week is one Plan marks: 18 or more hours of work, or 2 or more exams. {crunch.heavyWeeks} of this
              semester&apos;s weeks {crunch.heavyWeeks === 1 ? "is" : "are"} busy.
            </p>
          </div>
        ) : (
          <p className="text-muted-foreground">
            {crunch.heavyWeeks === 0 ? "No week is marked busy yet, so there is nothing to compare." : NOT_ENOUGH}
          </p>
        )}
      </StatBox>

      <StatBox
        id="recovery"
        title="Recovery after a low score"
        subtitle="How your next score changes after a score below your own average in that class"
        sampleSize={bounce.sample}
        emptyMessage="No recovery pattern yet"
        emptyHint="A class needs at least 3 scores below your own average there that were followed by another score."
        takeaway={bounce.takeaway ?? undefined}
      >
        {bounce.rows.length === 0 ? (
          <p className="text-muted-foreground">No course has 3 low scores that were followed by another score yet.</p>
        ) : (
          <ul className="divide-y">
            {bounce.rows.map((r) => (
              <li key={r.courseId} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <CourseLink {...r} />
                  <p className="text-xs text-muted-foreground">after {r.times} low scores</p>
                </div>
                <div className="flex items-center gap-2">
                  {bounce.rows.length > 1 && r === bounce.best && (
                    <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">Best</Badge>
                  )}
                  {r === bounce.weakest && (
                    <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-400">Weakest</Badge>
                  )}
                  <span className="figure tabular-nums">{signed(r.change)} pts</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </StatBox>

      <StatBox
        className="md:col-span-2 xl:col-span-2"
        id="quiz-vs-exam"
        title="Do your quizzes predict your exams?"
        subtitle={`Did your quizzes and homework predict your exam score (within ${EARLY_WARNING_BAND} pts)?`}
        sampleSize={early.sample}
        emptyMessage="No early-warning data yet"
        emptyHint="This needs a graded exam with at least 2 quizzes or homework scores before it."
        takeaway={early.takeaway ?? undefined}
        link={{ href: "/plan?tab=month", label: "See upcoming exams in Plan" }}
      >
        {early.rows.length === 0 ? (
          <p className="text-muted-foreground">
            No course has a graded exam with 2 or more quizzes or homework scores before it, and no quiz slide, yet.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Course</TableHead>
                <TableHead title="Quiz and homework average before the exam, then the exam score">
                  Exams so far
                </TableHead>
                <TableHead>Next exam</TableHead>
                <TableHead>Last 3 quizzes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {early.rows.map((r) => (
                <TableRow key={r.courseId}>
                  <TableCell>
                    <CourseLink {...r} />
                  </TableCell>
                  <TableCell className="min-w-56 whitespace-normal">
                    {r.exams.length === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <ul className="space-y-1">
                        {r.exams.map((e) => (
                          <li key={e.title} className="tabular-nums">
                            {e.title}: {pct(e.before.avg)} → {pct(e.score)}{" "}
                            <Badge
                              className={
                                e.predicted
                                  ? "bg-muted text-muted-foreground"
                                  : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                              }
                              title={`The exam came in ${signed(e.diff)} points from your quiz and homework average (${e.before.n} scores)`}
                            >
                              {e.predicted ? "Predicted" : `${signed(e.diff)} pts`}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {r.upcomingExam ? (
                      <span>
                        {r.upcomingExam.title}{" "}
                        <span className="text-muted-foreground">{formatDay(r.upcomingExam.date)}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {r.quizSlide ? (
                      <div className="space-y-1">
                        <p className="tabular-nums">{r.quizSlide.scores.map(pct).join(" → ")}</p>
                        <Badge
                          className={
                            r.warning
                              ? "bg-red-500/10 text-red-700 dark:text-red-400"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                          }
                        >
                          {r.warning ? "Heads up: exam ahead" : "Sliding"}
                        </Badge>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">Holding</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </StatBox>

      <StatBox
        id="class-spillover"
        title="How one class affects another"
        subtitle="One course's busy weeks against another course's scores"
        sampleSize={spill.sample}
        emptyMessage="No class-to-class pattern yet"
        emptyHint="Two courses need at least 3 graded scores in the other's busy weeks and 3 in its other weeks."
        takeaway={spill.takeaway ?? undefined}
        link={{ href: "/plan?tab=month", label: "See your weeks in Plan" }}
      >
        {spill.pairs.length === 0 ? (
          <p className="text-muted-foreground">
            No pair of courses has 3 graded scores both in and out of the other&apos;s busy weeks yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {spill.pairs.map((p) => (
              <li key={`${p.from.courseId}-${p.to.courseId}`} className="space-y-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <CourseLink {...p.from} /> <span className="text-muted-foreground">busy →</span>{" "}
                  <CourseLink {...p.to} /> <span className="text-muted-foreground">scores</span>
                </p>
                <p className="tabular-nums">
                  {pct(p.loaded.avg)} <span className="text-muted-foreground">({p.loaded.n}) in busy weeks vs</span>{" "}
                  {pct(p.other.avg)} <span className="text-muted-foreground">({p.other.n}) otherwise</span>{" "}
                  <span className="font-bold">{signed(p.gap)} pts</span>
                </p>
              </li>
            ))}
            <li className="text-xs text-muted-foreground">
              A course is busy in weeks with an exam, or with more work due than usual for that course.
            </li>
          </ul>
        )}
      </StatBox>

      <StatBox
        className="xl:col-span-2"
        id="life-events"
        title="How life events affect your scores"
        subtitle={`Scores on work due in the ${JOURNAL_WINDOW_DAYS} days after an entry, against your normal in that course`}
        sampleSize={journal.sample}
        emptyMessage="Not enough journal entries yet"
        emptyHint={
          ctx.journal.length === 0
            ? "Add entries with “+ Journal entry” at the top of the page. Tags need graded work due in the 7 days after them."
            : "A tag needs at least 3, and 5 in all, graded scores due in the 7 days after its entries."
        }
        takeaway={journal.takeaway ?? undefined}
      >
        <ul className="divide-y">
          {journal.tags.map((t) => (
            <li key={t.tag} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-bold">{t.tag}</p>
                <p className="text-xs text-muted-foreground">
                  {t.entries} {t.entries === 1 ? "entry" : "entries"}, {t.scores} graded scores after
                </p>
              </div>
              <GapBar
                value={t.delta}
                max={Math.max(10, ...journal.tags.map((x) => Math.abs(x.delta)))}
                label={`Work after ${t.tag} entries scores ${signed(t.delta)} points against your normal`}
              />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">A pattern, not proof of cause.</p>
      </StatBox>

      <TimingBox timing={timing} />
      <StrengthsBox strengths={strengths} />
    </>
  );
}

import { Badge } from "@/shared/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { getStatisticsContext } from "@/shared/data/statistics";
import { formatDay } from "@/shared/lib/dates";
import { earlyWarning, examVsHomework } from "@/features/insights/lib/drivers";
import { CourseLink, GapBar, pct, shortTitle, signed } from "./driver-parts";
import { StatBox } from "@/shared/components/stat-box";
import {
  CONFIDENCE_THRESHOLDS,
  EARLY_WARNING_MIN_BEFORE,
  EARLY_WARNING_RECENT_QUIZZES,
  EXAM_HOMEWORK_MIN_EXAMS,
  EXAM_HOMEWORK_MIN_HOMEWORK,
  EXAM_IN_LINE_WITHIN,
} from "@/shared/config";

/** "5.1 pts lower", "in line", "2.0 pts higher": how exams compare with the work before them. */
function gapWords(gap: number): string {
  if (Math.abs(gap) < EXAM_IN_LINE_WITHIN) return "in line";
  return `${(Math.round(Math.abs(gap) * 10) / 10).toFixed(1)} pts ${gap < 0 ? "lower" : "higher"}`;
}

const daysAway = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** Are your exams matching your quizzes and homework, and is an exam coming that your recent quizzes put at risk? */
export async function ExamWarningSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  // `new Date()` comes after the awaited read above, as the page's caching rules require.
  const now = new Date();
  const early = earlyWarning(
    ctx.courses,
    ctx.examKeyDates,
    { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart },
    now,
  );

  return (
    <StatBox
      wide
      id="quiz-vs-exam"
      title="Exam warning"
      subtitle="Compares your quiz and homework average with how your exams actually went, and flags a class whose recent quizzes slipped with an exam still ahead"
      sampleSize={early.sample}
      emptyMessage="No exam warning yet"
      emptyHint={`This needs a graded exam with at least ${EARLY_WARNING_MIN_BEFORE} quiz or homework scores before it, or ${EARLY_WARNING_RECENT_QUIZZES} quizzes in a class with an exam ahead.`}
      takeaway={early.takeaway ?? undefined}
      link={{ href: "/courses?tab=month", label: "See upcoming exams on your Dashboard" }}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Class</TableHead>
            <TableHead>Next exam</TableHead>
            <TableHead title="Your average on quizzes and homework so far">Quiz and homework average</TableHead>
            <TableHead title="How your graded exams compared with the quiz and homework average before each one">
              Exams vs that average
            </TableHead>
            <TableHead title={`Your last ${EARLY_WARNING_RECENT_QUIZZES} quiz scores`}>Recent quizzes</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {early.rows.map((r) => (
            <TableRow key={r.courseId}>
              <TableCell>
                <CourseLink {...r} />
              </TableCell>
              <TableCell className="whitespace-normal">
                {r.upcomingExam ? (
                  <span title={r.upcomingExam.title}>
                    {shortTitle(r.upcomingExam.title)}
                    <span className="block text-xs text-muted-foreground">
                      {formatDay(r.upcomingExam.date)}
                      {r.daysAway !== null ? `, ${daysAway(r.daysAway)}` : ""}
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">None scheduled</span>
                )}
              </TableCell>
              <TableCell className="tabular-nums">
                {r.prepNow ? (
                  <>
                    {pct(r.prepNow.avg)} <span className="text-muted-foreground">({r.prepNow.n})</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="whitespace-normal">
                {r.gap === null ? (
                  <span className="text-muted-foreground">No exam yet</span>
                ) : (
                  <span
                    title={r.exams
                      .map((e) => `${shortTitle(e.title)}: ${pct(e.score)} after a ${pct(e.before.avg)} average`)
                      .join("\n")}
                  >
                    <Badge
                      className={
                        Math.abs(r.gap) < EXAM_IN_LINE_WITHIN
                          ? "bg-muted text-muted-foreground"
                          : r.gap < 0
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                            : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      }
                    >
                      {gapWords(r.gap)}
                    </Badge>{" "}
                    <span className="text-xs text-muted-foreground">
                      {r.exams.length} exam{r.exams.length === 1 ? "" : "s"}
                    </span>
                  </span>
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
                      {r.warning ? "Slipping, exam ahead" : "Slipping"}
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
    </StatBox>
  );
}

/** Exams against homework, class by class. */
export async function ExamsVsHomeworkSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const exams = examVsHomework(ctx.courses, { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart });
  const gapScale = Math.max(10, ...exams.rows.map((r) => Math.abs(r.gap)), Math.abs(exams.overall?.gap ?? 0));

  return (
    <StatBox
      className="md:col-span-2 xl:col-span-2"
      id="exams-vs-homework"
      title="Exams vs homework"
      subtitle="Your average on exams minus your average on homework"
      sampleSize={exams.sample}
      emptyMessage="No exam-versus-homework comparison yet"
      emptyHint={`A class needs at least ${EXAM_HOMEWORK_MIN_EXAMS} graded exam and ${EXAM_HOMEWORK_MIN_HOMEWORK} graded homework scores, and ${CONFIDENCE_THRESHOLDS.low} graded scores in all.`}
      takeaway={exams.takeaway ?? undefined}
      link={{ href: "/courses", label: "Open a class to see its categories" }}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Class</TableHead>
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
              <TableCell>All classes</TableCell>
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
                  label={`All classes: exams ${signed(exams.overall.gap)} points compared with homework`}
                />
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </StatBox>
  );
}

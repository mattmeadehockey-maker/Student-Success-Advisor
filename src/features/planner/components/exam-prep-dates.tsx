import { CourseDot } from "@/shared/components/course-chip";
import { formatDay } from "@/shared/lib/dates";
import type { ExamPrepDate } from "@/features/planner/plan-advice/types";

const day = (ymd: string) => formatDay(ymd, { weekday: "short", month: "short", day: "numeric" });

/** When to start preparing for each exam in the next six weeks, and why a start date is earlier than usual. */
export function ExamPrepDates({ dates, today }: { dates: ExamPrepDate[]; today: string }) {
  return (
    <section id="exam-prep" aria-labelledby="exam-prep-title" className="scroll-mt-16 rounded-md border bg-card p-4">
      <h3 id="exam-prep-title" className="text-sm font-bold">
        Exam prep start dates
      </h3>
      <p className="text-xs text-muted-foreground">
        A week before by default. Earlier when your quizzes are sliding or your exams run below your homework.
      </p>
      {dates.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No exams in the next six weeks.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {dates.map((d) => (
            <li key={`${d.courseId}:${d.examDate}`} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-2 text-sm">
              <span className="flex min-w-0 flex-1 basis-56 items-center gap-2">
                <CourseDot color={d.color} />
                <span className="min-w-0">
                  <span className="font-bold">{d.exam}</span>{" "}
                  <span className="text-muted-foreground">
                    ({d.code}) · {day(d.examDate)}
                  </span>
                </span>
              </span>
              <span className="flex-1 basis-56">
                <span className="font-medium">
                  {d.prepStart === today ? "Start today" : `Start ${day(d.prepStart)}`}
                </span>{" "}
                <span className="text-muted-foreground">
                  ({d.leadDays} days before
                  {d.reasons.length > 0 ? `; ${d.reasons.join(" and ")}` : ""})
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

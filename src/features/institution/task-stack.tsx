import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { tasksForStudent } from "@/shared/institution/tasks";
import { ymdInTz } from "@/shared/lib/dates";
import { StudentTasks } from "./student-tasks";

/** Open tasks from the student's advisor, above the Advisor chat. Nothing at all when there are none. */
export async function TaskStack() {
  const student = await getCurrentStudent();
  const today = ymdInTz(new Date(), student.timezone);
  const open = tasksForStudent(db, student.id).filter((t) => !t.doneAt);
  if (open.length === 0) return null;
  return (
    <section
      aria-label="Tasks from your advisor"
      className="mx-auto mb-3 w-full max-w-3xl rounded-lg border bg-card p-3"
    >
      <h2 className="mb-2 text-sm font-semibold">From your academic advisor</h2>
      <StudentTasks
        tasks={open.map((t) => ({
          id: t.id,
          title: t.title,
          dueOn: t.dueOn,
          from: t.from,
          done: false,
          overdue: !!t.dueOn && t.dueOn < today,
        }))}
      />
    </section>
  );
}

import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { Badge } from "@/shared/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import type { CourseTarget } from "@/features/planner/plan-advice/types";
import { cn } from "@/shared/lib/utils";

const STANCE: Record<Exclude<CourseTarget["stance"], "none">, { label: string; className: string; note: string }> = {
  push: {
    label: "Push",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    note: "A higher letter is within reach if you put extra time in.",
  },
  protect: {
    label: "Protect",
    className: "bg-accent text-foreground",
    note: "You're in a good spot. Keep your usual pace and don't let it slip.",
  },
  accept: {
    label: "Accept",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    note: "The next letter is a long way off. Hold your grade and spend the extra time elsewhere.",
  },
};

/** Per class: push, protect or accept, with the number behind it. */
export function CourseTargets({ targets }: { targets: CourseTarget[] }) {
  return (
    <section
      id="course-targets"
      aria-labelledby="course-targets-title"
      className="scroll-mt-16 rounded-md border bg-card p-4"
    >
      <h3 id="course-targets-title" className="text-sm font-bold">
        Targets by course
      </h3>
      <p className="text-xs text-muted-foreground">
        Where extra effort is likely to pay off, and where to hold steady.
      </p>
      {targets.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No courses in this semester yet.</p>
      ) : (
        <Table className="mt-2">
          <TableHeader>
            <TableRow>
              <TableHead>Course</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Why</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {targets.map((t) => (
              <TableRow key={t.courseId}>
                <TableCell className="whitespace-nowrap">
                  <Link
                    href={`/courses/${t.courseId}`}
                    className="inline-flex items-center gap-2 font-bold hover:text-primary hover:underline"
                  >
                    <CourseDot color={t.color} />
                    {t.code}
                  </Link>
                </TableCell>
                <TableCell>
                  {t.stance === "none" ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <Badge className={cn(STANCE[t.stance].className)} title={STANCE[t.stance].note}>
                      {STANCE[t.stance].label}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="min-w-56 whitespace-normal">{t.reason}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

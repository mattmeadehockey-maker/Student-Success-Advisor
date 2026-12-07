import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { getSyllabusList } from "@/features/courses/data/syllabus";

const STATUS_LABEL = {
  ready: "Ready to review",
  failed: "Couldn't be read",
  extracting: "Being read",
  confirmed: "Imported",
} as const;

/**
 * Every syllabus the student has uploaded, newest first, each linking to its review page. Lives in Settings → Links & API connectors;
 * a course's own page links to that course's syllabus.
 */
export async function SyllabusList() {
  const docs = await getSyllabusList();
  if (docs.length === 0) return <p className="text-sm text-muted-foreground">No syllabi uploaded yet.</p>;
  const imported = docs.filter((d) => d.status === "confirmed").length;
  const waiting = docs.length - imported;
  return (
    <>
      <p className="mb-1.5 text-xs text-muted-foreground">
        {docs.length} uploaded · {imported} imported
        {waiting > 0 && <span className="text-amber-700 dark:text-amber-400"> · {waiting} need attention</span>}
      </p>
      <ul className="divide-y text-sm">
        {docs.map((d) => (
          <li key={d.id}>
            <Link href={`/syllabus/${d.id}`} className="flex items-center gap-2 rounded-sm px-1 py-1.5 hover:bg-muted">
              {d.courseColor && <CourseDot color={d.courseColor} />}
              <span className="w-20 shrink-0 font-medium">{d.courseCode ?? "New course"}</span>
              <span className="truncate">{d.originalName}</span>
              <span className="ml-auto shrink-0 text-muted-foreground">
                {d.status === "confirmed" ? d.when : `${STATUS_LABEL[d.status]} · ${d.when}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

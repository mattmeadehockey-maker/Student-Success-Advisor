import Link from "next/link";
import { cn } from "@/shared/lib/utils";

export function CourseDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      className={cn("inline-block size-2 shrink-0 rounded-full", className)}
      style={{ backgroundColor: color }}
      aria-hidden
    />
  );
}

export function CourseChip({
  course,
  link = true,
}: {
  /** `officialCode` (when the course has a display name) shows on hover. */
  course: { id: string; code: string; color: string; officialCode?: string };
  link?: boolean;
}) {
  const hover = course.officialCode && course.officialCode !== course.code ? course.officialCode : undefined;
  const inner = (
    <>
      <CourseDot color={course.color} />
      {course.code}
    </>
  );
  const className = "inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground";
  return link ? (
    <Link href={`/courses/${course.id}`} title={hover} className={cn(className, "hover:text-foreground")}>
      {inner}
    </Link>
  ) : (
    <span className={className} title={hover}>
      {inner}
    </span>
  );
}

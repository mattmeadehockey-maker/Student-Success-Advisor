import Link from "next/link";
import { cn } from "@/lib/utils";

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
  course: { id: string; code: string; color: string };
  link?: boolean;
}) {
  const inner = (
    <>
      <CourseDot color={course.color} />
      {course.code}
    </>
  );
  const className = "inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground";
  return link ? (
    <Link href={`/courses/${course.id}`} className={cn(className, "hover:text-foreground")}>
      {inner}
    </Link>
  ) : (
    <span className={className}>{inner}</span>
  );
}

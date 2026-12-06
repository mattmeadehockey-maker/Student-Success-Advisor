import { StatBoxSkeleton } from "@/shared/components/stat-box";

/** A course page while it loads: the header, the tab links and the first boxes, in their places. */
export function CourseSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Loading the course">
      <div className="h-4 w-40 animate-pulse rounded bg-muted" />
      <div className="h-8 w-2/3 animate-pulse rounded bg-muted" />
      <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
      <div className="grid gap-4 md:grid-cols-2">
        <StatBoxSkeleton wide />
        <StatBoxSkeleton />
        <StatBoxSkeleton />
      </div>
    </div>
  );
}

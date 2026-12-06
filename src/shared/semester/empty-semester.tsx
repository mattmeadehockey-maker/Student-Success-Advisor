import Link from "next/link";

/**
 * What a semester-aware page says when the chosen semester has no courses: what is missing and where to fix it,
 * instead of a page of empty boxes.
 */
export function EmptySemester({ name }: { name: string | null }) {
  return (
    <p className="rounded-lg border p-6 text-sm">
      {name ? `${name} has no courses yet.` : "This semester has no courses yet."} Pick another semester at the top, or
      add courses to this one on the{" "}
      <Link href="/courses" className="font-medium underline underline-offset-4">
        Courses
      </Link>{" "}
      page.
    </p>
  );
}

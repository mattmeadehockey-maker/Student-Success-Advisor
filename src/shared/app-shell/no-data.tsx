import Link from "next/link";

export function NoData() {
  return (
    <div className="ui-empty-page">
      Your data couldn&apos;t be loaded. Reload the page, or sign out and back in from Settings → Account.
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return <p className="text-sm text-muted-foreground">Loading {label}…</p>;
}

/**
 * Shown once the student exists but hasn't added a class yet: one sentence and one link, the same next step the
 * setup checklist offers (`step`), or uploading a syllabus when the page doesn't know it.
 */
export function NoCourses({ step }: { step?: { title: string; href: string } | null }) {
  const next = step ?? { title: "Upload a syllabus", href: "/settings/uploads" };
  return (
    <div className="ui-empty-page">
      <p className="font-medium">No courses yet.</p>
      <p className="mt-1 text-muted-foreground">
        Your grades and due dates show up here once you have one.{" "}
        <Link href={next.href} className="font-medium underline underline-offset-4">
          {next.title}
        </Link>
        .
      </p>
    </div>
  );
}

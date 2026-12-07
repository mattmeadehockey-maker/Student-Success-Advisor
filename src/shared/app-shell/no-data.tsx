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

/** Shown once the student exists but hasn't added a class yet. */
export function NoCourses() {
  const link = "font-medium underline underline-offset-4";
  return (
    <div className="ui-empty-page">
      <p className="font-medium">No courses yet.</p>
      <p className="mt-1 text-muted-foreground">
        Add one by{" "}
        <Link href="/settings/connections#upload" className={link}>
          uploading a syllabus
        </Link>{" "}
        or by{" "}
        <Link href="/settings/connections#links" className={link}>
          connecting your course site
        </Link>{" "}
        and linking your courses. Your due dates, grades and daily plan show up here once you have one.
      </p>
    </div>
  );
}

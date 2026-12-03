import Link from "next/link";

export function NoData() {
  return (
    <div className="rounded-lg border p-6 text-sm">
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
    <div className="rounded-lg border p-6 text-sm">
      <p className="font-medium">No classes yet.</p>
      <p className="mt-1 text-muted-foreground">
        Add one by{" "}
        <Link href="/settings/syllabi" className={link}>
          uploading a syllabus
        </Link>{" "}
        or by{" "}
        <Link href="/settings/canvas" className={link}>
          connecting Canvas
        </Link>{" "}
        and linking your Canvas courses. Your due dates, grades and daily plan show up here once you have one.
      </p>
    </div>
  );
}

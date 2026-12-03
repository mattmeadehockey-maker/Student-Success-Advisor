import Link from "next/link";

export function NoData() {
  return (
    <div className="rounded-lg border p-6 text-sm">
      No data yet. Run <code className="rounded bg-muted px-1.5 py-0.5">npm run db:fresh</code> to start with your own
      classes, or <code className="rounded bg-muted px-1.5 py-0.5">npm run db:seed</code> to look around with demo data,
      then reload.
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
        <Link href="/syllabus/new" className={link}>
          uploading a syllabus
        </Link>{" "}
        or by linking your Canvas courses in{" "}
        <Link href="/settings" className={link}>
          Settings
        </Link>
        .
      </p>
    </div>
  );
}

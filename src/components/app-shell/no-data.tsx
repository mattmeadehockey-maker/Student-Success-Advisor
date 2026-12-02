export function NoData() {
  return (
    <div className="rounded-lg border p-6 text-sm">
      No data yet. Run <code className="rounded bg-muted px-1.5 py-0.5">npm run db:seed</code> to load the demo student,
      then reload.
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return <p className="text-sm text-muted-foreground">Loading {label}…</p>;
}

import { ACTIVITY_LABEL, type ActivityRow } from "@/shared/institution/activity";

const when = (d: Date) =>
  `${d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" })} UTC`;

/** The advisor activity record as a plain list. `showWho` adds the staff member (the Administrator's view). */
export function ActivityList({ rows, showWho }: { rows: ActivityRow[]; showWho: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>;
  return (
    <ul className="divide-y text-sm">
      {rows.map((r) => (
        <li key={r.id} className="space-y-0.5 py-2.5">
          <p>
            <span className="font-medium">{ACTIVITY_LABEL[r.kind]}</span>
            {showWho && <span className="text-muted-foreground"> · {r.who}</span>}
            {r.student && <span className="text-muted-foreground"> · about {r.student}</span>}
          </p>
          <p className="whitespace-pre-line">{r.text}</p>
          <p className="text-xs text-muted-foreground">{when(r.at)}</p>
        </li>
      ))}
    </ul>
  );
}

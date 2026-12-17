import type { AdvisorRow } from "@/shared/institution/advisor";

export function Alerts({ alerts }: { alerts: string[] }) {
  if (alerts.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {alerts.map((a) => (
        <li
          key={a}
          className="rounded-md bg-amber-100 px-2 py-0.5 text-xs text-amber-950 dark:bg-amber-950/60 dark:text-amber-50"
        >
          {a}
        </li>
      ))}
    </ul>
  );
}

export function courseLine(r: AdvisorRow): string {
  return r.courses.length === 0
    ? "No courses added."
    : r.courses
        .map(
          (c) => `${c.name}${c.letter ? ` ${c.letter}` : ""}${c.percent != null ? ` (${Math.round(c.percent)}%)` : ""}`,
        )
        .join(" · ");
}

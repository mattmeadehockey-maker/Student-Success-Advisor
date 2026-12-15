import Link from "next/link";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { latestCanvasCompare } from "@/shared/health/daily";
import { readServerFacts } from "@/shared/health/facts";
import { healthSummary, pruneHealth, recentFailures } from "@/shared/health/log";
import { healthTiles, summaryLine, type Level } from "@/shared/health/status";
import { cn } from "@/shared/lib/utils";

const DOT: Record<Level, string> = {
  good: "bg-emerald-500",
  warn: "bg-amber-500",
  bad: "bg-red-500",
};
const WORD: Record<Level, string> = { good: "Fine", warn: "Look at this", bad: "Needs attention" };
const BOX: Record<Level, string> = {
  good: "",
  warn: "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30",
  bad: "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/30",
};

/** The traffic-light strip at the top of Admin: is the site healthy, in one glance, with what to do when it isn't. */
export async function HealthStrip({ compact = false }: { compact?: boolean } = {}) {
  const { timezone } = await getCurrentStudent();
  pruneHealth(db);
  const tiles = healthTiles(healthSummary(db), {
    ...readServerFacts(),
    canvasCompare: latestCanvasCompare(db),
  });
  if (compact) {
    const worst: Level = tiles.some((t) => t.level === "bad")
      ? "bad"
      : tiles.some((t) => t.level === "warn")
        ? "warn"
        : "good";
    return (
      <p aria-label="Site health" className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span className={cn("size-2 shrink-0 rounded-full", DOT[worst])} aria-hidden />
        {summaryLine(tiles)}
        <Link href="/owner/site#health" className="text-primary underline underline-offset-4">
          Details
        </Link>
      </p>
    );
  }
  const failures = recentFailures(db, 10);
  const fmt = (d: Date) =>
    d.toLocaleString("en-US", {
      timeZone: timezone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });

  return (
    <section aria-label="Site health" className="mb-4 space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium">Site health</h2>
        <p className="text-sm text-muted-foreground">{summaryLine(tiles)}</p>
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.key} className={cn("rounded-md border p-2.5", BOX[t.level])}>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-2 shrink-0 rounded-full", DOT[t.level])} aria-hidden />
              {t.label}
              <span className="sr-only">: {WORD[t.level]}</span>
            </div>
            <p className="mt-0.5 text-sm font-medium">{t.headline}</p>
            {t.hint && <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>}
          </li>
        ))}
      </ul>
      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground">
          What went wrong lately{failures.length ? ` (${failures.length})` : ""}
        </summary>
        {failures.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">Nothing in the last 30 days.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-xs">
            {failures.map((f) => (
              <li key={f.id}>
                <span className="text-muted-foreground tabular-nums">{fmt(f.createdAt)}</span> {f.kind}: {f.source}
                {f.detail ? ` (${f.detail})` : ""}
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}

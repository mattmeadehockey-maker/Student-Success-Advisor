"use client";

/** Small pieces shared by the journal list, the entry dialog and the chart markers. */

import { CourseDot } from "@/shared/components/course-chip";
import { Badge } from "@/shared/ui/badge";
import { formatDay, formatTime, ymdInTz } from "@/shared/lib/dates";
import { IMPACT_LABEL } from "@/features/journal/lib/limits";
import Link from "next/link";
import { journalEntryHref, type JournalEntryView } from "@/features/journal/lib/journal-view";
import { cn } from "@/shared/lib/utils";

export interface CourseLabel {
  id: string;
  code: string;
  color: string;
}

/** "Thu, Dec 3, 8:23 PM" in the student's own time zone. */
export function formatEntryTime(ms: number, timeZone: string): string {
  const date = new Date(ms);
  return `${formatDay(ymdInTz(date, timeZone))}, ${formatTime(date, timeZone)}`;
}

/** "Event Sep 22 to Sep 24" when the event isn't the day the entry was written; null otherwise. */
function eventLabel(entry: JournalEntryView, timeZone: string): string | null {
  const written = ymdInTz(new Date(entry.at), timeZone);
  if (entry.day === written && !entry.endDay) return null;
  const short = (d: string) => formatDay(d, { month: "short", day: "numeric" });
  return entry.endDay ? `Event ${short(entry.day)} to ${short(entry.endDay)}` : `Event ${short(entry.day)}`;
}

const IMPACT_STYLE = {
  positive: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  neutral: "bg-muted text-muted-foreground",
  negative: "bg-destructive/10 text-destructive",
} as const;

export function ImpactBadge({ impact }: { impact: JournalEntryView["impact"] }) {
  if (!impact) return null;
  return <Badge className={IMPACT_STYLE[impact]}>{IMPACT_LABEL[impact]}</Badge>;
}

/** The round number that ties a list entry to its marker on a chart. */
export function EntryNumber({ number, className }: { number: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground tabular-nums",
        className,
      )}
      title={`Journal entry ${number}`}
    >
      {number}
    </span>
  );
}

/** One entry: number, when, tag, impact, courses and the note. `actions` sit at the right. */
export function EntryCard({
  entry,
  courses,
  timeZone,
  actions,
}: {
  entry: JournalEntryView;
  courses: ReadonlyMap<string, CourseLabel>;
  timeZone: string;
  actions?: React.ReactNode;
}) {
  const linked = entry.courseIds.map((id) => courses.get(id)).filter((c): c is CourseLabel => !!c);
  return (
    <div className="flex gap-3">
      <EntryNumber number={entry.number} className="mt-0.5" />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span>{formatEntryTime(entry.at, timeZone)}</span>
          {eventLabel(entry, timeZone) && <Badge variant="secondary">{eventLabel(entry, timeZone)}</Badge>}
          <Badge variant="outline">{entry.tag}</Badge>
          <ImpactBadge impact={entry.impact} />
          {linked.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1.5">
              <CourseDot color={c.color} />
              {c.code}
            </span>
          ))}
        </div>
        <p className="text-sm break-words whitespace-pre-wrap">{entry.note}</p>
      </div>
      {actions && <div className="flex shrink-0 items-start gap-1">{actions}</div>}
    </div>
  );
}

/** What shows under a chart when a marker is clicked. */
export function MarkerPanel({
  entries,
  courses,
  timeZone,
  onClose,
}: {
  entries: JournalEntryView[];
  courses: ReadonlyMap<string, CourseLabel>;
  timeZone: string;
  onClose: () => void;
}) {
  return (
    <div className="space-y-3 rounded-sm border bg-muted/40 p-3" role="region" aria-label="Journal entry">
      {entries.map((e) => (
        <div key={e.id} className="space-y-1">
          <EntryCard entry={e} courses={courses} timeZone={timeZone} />
          <Link href={journalEntryHref(e.number)} className="ml-9 inline-block text-xs text-primary hover:underline">
            Open entry {e.number} in the Journal →
          </Link>
        </div>
      ))}
      <button type="button" onClick={onClose} className="text-xs text-primary hover:underline">
        Close
      </button>
    </div>
  );
}

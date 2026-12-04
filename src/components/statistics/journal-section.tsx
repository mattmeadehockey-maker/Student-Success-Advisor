import { getStatisticsContext } from "@/lib/data/statistics";
import { JournalList } from "./journal-list";

/** Section 7: every journal entry, with a tag filter, edit and delete. */
export async function JournalSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const n = ctx.journal.length;
  return (
    <article className="col-span-full flex min-w-0 flex-col gap-3 rounded-md border bg-card p-4">
      <header>
        <h3 className="text-sm font-bold">Your entries</h3>
        <p className="text-xs text-muted-foreground">
          {n === 0
            ? "Notes about how the semester went"
            : `${n} ${n === 1 ? "entry" : "entries"}, newest first. The numbers match the markers on the charts.`}
        </p>
      </header>
      <JournalList
        entries={ctx.journal}
        courses={ctx.allCourses}
        currentSemesterId={ctx.selected?.id ?? null}
        timeZone={ctx.timeZone}
      />
    </article>
  );
}

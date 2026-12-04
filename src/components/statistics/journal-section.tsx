import { getStatisticsContext } from "@/lib/data/statistics";
import { JournalButton } from "./journal-dialog";
import { JournalList } from "./journal-list";

/** Section 7: every journal entry, with a tag filter, edit and delete. */
export async function JournalSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const n = ctx.journal.length;
  return (
    <>
      <article
        id="new-entry"
        className="col-span-full flex min-w-0 scroll-mt-16 flex-col gap-3 rounded-md border bg-card p-4"
      >
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">New entry</h3>
            <p className="text-xs text-muted-foreground">
              Note a busy week, a trip, or anything else that may affect your grades.
            </p>
          </div>
          <JournalButton
            label="New entry"
            courses={ctx.allCourses}
            currentSemesterId={ctx.selected?.id ?? null}
            timeZone={ctx.timeZone}
          />
        </header>
      </article>
      <article
        id="entries"
        className="col-span-full flex min-w-0 scroll-mt-16 flex-col gap-3 rounded-md border bg-card p-4"
      >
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
    </>
  );
}

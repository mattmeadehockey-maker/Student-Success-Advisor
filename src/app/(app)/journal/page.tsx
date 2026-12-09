import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { JournalList } from "@/features/journal/components/journal-list";
import { JournalQuickAdd } from "@/features/journal/components/journal-quick-add";
import { getJournalPanel } from "@/features/journal/data/journal-panel";
import { getJournalPayoff } from "@/features/journal/lib/actions";
import { listSavedHabits } from "@/features/journal/lib/journal";
import { WeeksOnTrack } from "@/features/progress/components/weeks-on-track";
import { getWeeksOnTrack } from "@/features/progress/data/weeks-on-track";
import { MyHabits } from "@/features/habits/components/my-habits";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";

export const metadata: Metadata = { title: "Journal" };

/**
 * Journal: short dated notes about the semester (a busy week, a trip, being sick). Quick add at the top (inline, so it
 * works on a phone), then every entry with filters by tag, course and how it affected you, and edit / delete. Entries
 * are stored exactly as before; the floating button still adds them from any page. My habits (saved from the Advisor's
 * habit card) sit at the top, apart from the entries and their statistics.
 */
export default function JournalPage() {
  return (
    <>
      <PageHeader title="Journal" description="Note anything that may affect your grades." />
      <Suspense fallback={<Loading label="your journal" />}>
        <JournalContent />
      </Suspense>
    </>
  );
}

async function JournalContent() {
  const [data, payoff, student] = await Promise.all([getJournalPanel(), getJournalPayoff(), getCurrentStudent()]);
  const weeks = await getWeeksOnTrack(student);
  const habits = listSavedHabits(db, student.id).map((h) => ({ id: h.id, title: h.title, why: h.why }));
  return (
    <div className="space-y-8">
      {weeks !== null && <WeeksOnTrack weeks={weeks} />}
      <MyHabits habits={habits} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <JournalQuickAdd
          courses={data.courses}
          currentSemesterId={data.currentSemesterId}
          timeZone={data.timeZone}
          payoff={payoff}
        />
        <section aria-labelledby="journal-entries-title" className="min-w-0 space-y-3">
          <h2 id="journal-entries-title" className="text-base font-semibold">
            Entries ({data.entries.length})
          </h2>
          {payoff && <p className="rounded-md bg-muted/40 p-2 text-sm">{payoff} A pattern, not proof of cause.</p>}
          <JournalList
            entries={data.entries}
            courses={data.courses}
            currentSemesterId={data.currentSemesterId}
            timeZone={data.timeZone}
            fullFilters
          />
        </section>
      </div>
    </div>
  );
}

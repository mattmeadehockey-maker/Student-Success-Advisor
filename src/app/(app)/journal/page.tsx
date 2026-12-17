import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { JournalList } from "@/features/journal/components/journal-list";
import { JournalQuickAdd } from "@/features/journal/components/journal-quick-add";
import { getJournalPanel } from "@/features/journal/data/journal-panel";
import { getJournalPayoff } from "@/features/journal/lib/actions";
import { listSavedHabits } from "@/features/journal/lib/journal";
import { MyHabits } from "@/features/habits/components/my-habits";
import { SuggestedHabits } from "@/features/habits/components/suggested-habits";
import { suggestedHabits } from "@/features/habits/data/habits";
import { getStatisticsContext } from "@/shared/data/statistics";
import { advisorOf } from "@/shared/institution/assignments";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { formatDay, ymdInTz } from "@/shared/lib/dates";

export const metadata: Metadata = { title: "Journal" };

/**
 * Journal: short dated notes about the semester (a busy week, a trip, being sick). Quick add at the top (inline, so it
 * works on a phone), then every entry with filters by tag, course and how it affected you, and edit / delete. Entries
 * are stored exactly as before; the floating button still adds them from any page. The Habits tab here (Journal → Habits)
 * holds the suggested habits and My habits, apart from the entries and their statistics.
 */
export default function JournalPage({ searchParams }: PageProps<"/journal">) {
  return (
    <>
      <PageHeader title="Journal" tip="Note anything that may affect your grades." />
      <Suspense fallback={<Loading label="your journal" />}>
        <JournalContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const TABS = [
  { id: "entries", label: "Entries", blurb: "Notes about your semester: a busy week, a trip, being sick." },
  { id: "habits", label: "Habits", blurb: "Study habits you chose to keep." },
] as const;

function TabBar({ tab }: { tab: (typeof TABS)[number]["id"] }) {
  return (
    <nav className="ui-pill-track" aria-label="Journal views">
      {TABS.map((t) => (
        <Link
          key={t.id}
          href={t.id === "entries" ? "/journal" : `/journal?tab=${t.id}`}
          title={t.blurb}
          aria-current={tab === t.id ? "page" : undefined}
          className="ui-tab"
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

async function JournalContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tab = (await searchParams).tab === "habits" ? "habits" : "entries";
  const [data, payoff, student] = await Promise.all([getJournalPanel(), getJournalPayoff(), getCurrentStudent()]);
  const habits = listSavedHabits(db, student.id).map((h) => ({
    id: h.id,
    title: h.title,
    why: h.why,
    savedOn: formatDay(ymdInTz(h.savedAt, student.timezone), { month: "short", day: "numeric" }),
  }));
  if (tab === "habits") {
    const ctx = await getStatisticsContext();
    return (
      <div className="space-y-5">
        <TabBar tab={tab} />
        <SuggestedHabits habits={suggestedHabits(student.id, ctx)} />
        <MyHabits habits={habits} />
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <TabBar tab={tab} />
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
            canShare={!!advisorOf(db, student.id)}
          />
        </section>
      </div>
    </div>
  );
}

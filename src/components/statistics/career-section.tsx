import { getStatisticsContext } from "@/lib/data/statistics";
import { CareerGpaBox, CareerSummaryBox, HistoryNote, NoCareerYet, TermByTermBox } from "./career-boxes";
import { RecordsSection } from "./records-section";

/**
 * What the tabs that are about one semester's grades show when the student chose All semesters. Tabs whose boxes
 * work across semesters (Patterns, Lost points, Journal) are rendered by their own sections instead.
 */

async function load(semesterId: string) {
  const ctx = await getStatisticsContext(semesterId);
  const career = ctx.career && ctx.career.terms.length > 0 ? ctx.career : null;
  return {
    ctx,
    career,
    sample: career?.terms.reduce((s, t) => s + t.courseCount, 0) ?? 0,
    scaleMax: Math.max(...ctx.scaleRows.map((r) => r.points), 0) || 4,
  };
}

export async function CareerSummary({ semesterId }: { semesterId: string }) {
  const { career, sample } = await load(semesterId);
  if (!career) return <NoCareerYet />;
  return (
    <>
      <HistoryNote>
        Across every semester. The biggest win, biggest risk and top priority are about right now, so they are shown for
        This semester.
      </HistoryNote>
      <CareerSummaryBox career={career} sample={sample} />
      <RecordsSection semesterId={semesterId} />
    </>
  );
}

export async function CareerStanding({ semesterId }: { semesterId: string }) {
  const { career, sample } = await load(semesterId);
  if (!career) return <NoCareerYet />;
  return (
    <>
      <HistoryNote>
        Where each class stands today only makes sense for the current semester, so it is shown for This semester. Here
        is every term instead.
      </HistoryNote>
      <TermByTermBox career={career} sample={sample} />
    </>
  );
}

export async function CareerTrends({ semesterId }: { semesterId: string }) {
  const { career, sample, scaleMax } = await load(semesterId);
  if (!career) return <NoCareerYet />;
  return (
    <>
      <HistoryNote>
        The week-by-week charts (grade by class, average score by week, and whether the work got harder) follow one
        semester, so they are shown for This semester. Here is your GPA across all of them.
      </HistoryNote>
      <CareerGpaBox career={career} scaleMax={scaleMax} sample={sample} />
    </>
  );
}

export function CareerTargets() {
  return (
    <HistoryNote>
      Grade targets look forward from where your classes stand today, so they are shown for This semester. Your
      cumulative GPA path starts from your whole history either way (it includes your transcript).
    </HistoryNote>
  );
}

export function CareerErrors() {
  return (
    <HistoryNote>
      The error check looks for mistakes in grades that are still open, so it is shown for This semester. The number
      beside the tab counts this semester&apos;s flags.
    </HistoryNote>
  );
}

/** Said above the boxes that do work across semesters, so it is clear they use all of them. */
export function AcrossSemestersNote({ what }: { what: string }) {
  return <HistoryNote>{what}</HistoryNote>;
}

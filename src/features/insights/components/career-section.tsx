import { getStatisticsContext } from "@/shared/data/statistics";
import { CareerGpaBox, CareerSummaryBox, HistoryNote, NoCareerYet, TermByTermBox } from "./career-boxes";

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
      <HistoryNote>Across every semester. The win, risk and priority cards are for This semester only.</HistoryNote>
      <CareerSummaryBox career={career} sample={sample} />
    </>
  );
}

export async function CareerStanding({ semesterId }: { semesterId: string }) {
  const { career, sample } = await load(semesterId);
  if (!career) return <NoCareerYet />;
  return (
    <>
      <TermByTermBox career={career} sample={sample} />
    </>
  );
}

export async function CareerTrends({ semesterId }: { semesterId: string }) {
  const { career, sample, scaleMax } = await load(semesterId);
  if (!career) return <NoCareerYet />;
  return (
    <>
      <HistoryNote>The week-by-week charts follow one semester, so they are in This semester.</HistoryNote>
      <CareerGpaBox career={career} scaleMax={scaleMax} sample={sample} />
    </>
  );
}

export function CareerTargets() {
  return (
    <HistoryNote>Targets look ahead from where your classes stand today, so they are in This semester.</HistoryNote>
  );
}

export function CareerErrors() {
  return (
    <HistoryNote>
      Checks look at grades that are still open, so they are in This semester. The number on the tab counts that
      semester&apos;s flags.
    </HistoryNote>
  );
}

/** Said above the boxes that do work across semesters, so it is clear they use all of them. */
export function AcrossSemestersNote({ what }: { what: string }) {
  return <HistoryNote>{what}</HistoryNote>;
}

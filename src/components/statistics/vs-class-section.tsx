import { getStatisticsContext } from "@/lib/data/statistics";
import { difficultyTrend, realStrengths } from "@/lib/stats/canvas-data";
import { DifficultyBox, StrengthsBox } from "./canvas-boxes";

/** You against the class: the average class by class, and whether the work got harder or you changed. */
export async function VsClassSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const scored = { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart };
  return (
    <>
      <StrengthsBox strengths={realStrengths(ctx.courses, scored)} />
      <DifficultyBox trend={difficultyTrend(ctx.courses, scored)} />
    </>
  );
}

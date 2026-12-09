import "server-only";
import { getCourseBundles } from "@/shared/data/courses";
import type { Student } from "@/shared/db/schema";
import { weeksOnTrack } from "../lib/weeks-on-track";

/** The student's run of weeks on track, or null when they turned the line off. */
export async function getWeeksOnTrack(student: Student): Promise<number | null> {
  if (!student.showStreak) return null;
  const bundles = await getCourseBundles(student.id);
  return weeksOnTrack(
    bundles.flatMap((b) => b.assignments),
    new Date(),
    student.timezone,
  );
}

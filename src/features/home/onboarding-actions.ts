"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { isVisitorDemo } from "@/shared/data/demo-store";
import { isBabsonSchool } from "@/shared/gpa/presets";
import { autoApplyBabson } from "@/shared/settings/preset";
import { redirect } from "next/navigation";
import { foundCourses, type FoundCourse } from "@/features/data/canvas/links";
import {
  applyClassmateSetup,
  clampStep,
  classmateOffers,
  finishSetup,
  pauseSetup,
  reopenSetupFor,
  saveSetupStep,
  type ClassmateOffer,
} from "./lib/setup-flow";
import {
  addManualCourse,
  onboardingSummary,
  parseNewCourse,
  parseWelcome,
  saveWelcome,
  type OnboardingSummary,
} from "./lib/onboarding";

async function requireStudent() {
  const student = await getCurrentStudent({ sandbox: "quiet" });
  if (!student) throw new Error("You're not signed in.");
  return student;
}

/** Quick setup, screen 1: name, school and (quietly) the browser's time zone. */
export async function saveWelcomeAnswers(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const check = parseWelcome(formData);
  if (!check.ok) return { ok: false, message: check.message };
  // A demo student keeps its demo name and mark (they are how a demo is told apart from a real account), so a demo
  // viewer's answers are accepted but not written.
  if (!isVisitorDemo(student)) {
    saveWelcome(db, student.id, check.value);
    // Babson's honors lines and credits to graduate, set without asking (only when nothing is set yet).
    if (isBabsonSchool(check.value.school)) autoApplyBabson(db, student.id);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved" };
}

/** Quick setup, screen 2: a course typed in by hand. */
export async function addCourseByHand(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const check = parseNewCourse(formData);
  if (!check.ok) return { ok: false, message: check.message };
  addManualCourse(db, student.id, check.value);
  revalidatePath("/", "layout");
  return { ok: true, message: "Added" };
}

/** Quick setup, screen 3: what the student ended up with. */
export async function getOnboardingSummary(): Promise<OnboardingSummary> {
  const student = await requireStudent();
  return onboardingSummary(db, student.id);
}

/** Moving forward a screen: remembered, so leaving and coming back picks up here. */
export async function saveOnboardingStep(step: number): Promise<void> {
  const student = await requireStudent();
  saveSetupStep(db, student.id, step);
}

/** "Skip for now": the setup closes unfinished, and Home offers to carry on from this screen. */
export async function skipOnboarding(step: number): Promise<ActionResult> {
  const student = await requireStudent();
  pauseSetup(db, student.id, clampStep(step));
  revalidatePath("/", "layout");
  return { ok: true, message: "Skipped" };
}

/** The last screen's button: setup is done and the bar on Home goes away. */
export async function finishOnboarding(): Promise<ActionResult> {
  const student = await requireStudent();
  finishSetup(db, student.id);
  revalidatePath("/", "layout");
  return { ok: true, message: "Done" };
}

/** Settings → You → Re-open setup, and the bar's Continue: shows the setup again from where it stopped. */
export async function reopenSetup(): Promise<void> {
  const student = await requireStudent();
  if (!isVisitorDemo(student)) reopenSetupFor(db, student.id);
  revalidatePath("/", "layout");
  redirect("/");
}

export interface SetupCourses {
  found: FoundCourse[];
  courses: { id: string; code: string; name: string; scored: boolean }[];
  offers: ClassmateOffer[];
  dueDates: number;
}

/** The Courses screen: what the school site offered, the courses the student has, and classmates' setups. */
export async function getSetupCourses(): Promise<SetupCourses> {
  const student = await requireStudent();
  const summary = onboardingSummary(db, student.id);
  return {
    found: foundCourses(db, student.id),
    courses: summary.courses,
    offers: classmateOffers(db, student.id),
    dueDates: summary.dueDates,
  };
}

/** "Use it": a classmate's grading setup for one course. */
export async function takeClassmateSetup(courseId: string): Promise<ActionResult> {
  const student = await requireStudent();
  if (typeof courseId !== "string" || courseId.length > 64) return { ok: false, message: "Course not found." };
  const ok = applyClassmateSetup(db, student.id, courseId);
  revalidatePath("/", "layout");
  return ok ? { ok: true, message: "Set up" } : { ok: false, message: "That setup isn't available any more." };
}

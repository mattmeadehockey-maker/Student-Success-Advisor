"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { isVisitorDemo } from "@/shared/data/demo-store";
import {
  addManualCourse,
  markOnboarded,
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
  if (!isVisitorDemo(student)) saveWelcome(db, student.id, check.value);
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

/** Finishing or skipping the quick setup: it doesn't come back on its own. */
export async function finishOnboarding(): Promise<ActionResult> {
  const student = await requireStudent();
  markOnboarded(db, student.id);
  revalidatePath("/", "layout");
  return { ok: true, message: "Done" };
}

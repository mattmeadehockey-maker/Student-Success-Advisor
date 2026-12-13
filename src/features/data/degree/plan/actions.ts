"use server";

/**
 * Degree plan server actions: draft a plan with AI, and the student's edits (move, remove, add, start over). Each
 * checks the student and only touches their own plan.
 */

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { claimAi, geminiConfigured } from "@/shared/gemini/config";
import { recordUse } from "@/shared/usage/usage";
import { currentDegreeReport } from "../store";
import { PlanDraftError, toStoredPlan } from "./draft";
import { runPlanDraft } from "./service";
import {
  addPlannedCourse,
  deleteDegreePlan,
  movePlannedCourse,
  planAllowance,
  removePlannedCourse,
  saveDraftedPlan,
  updatePlan,
} from "./store";
import { firstPlannableTerm, mainTermsBetween, parseTerm, termName } from "./terms";
import { MAX_CREDITS_PER_TERM, MIN_CREDITS_PER_TERM } from "./types";

export type PlanResult = { ok: true } | { ok: false; message: string };

const done = (): PlanResult => {
  revalidatePath("/gradebook");
  return { ok: true };
};

/** Drafts (or redrafts) the plan to `gradTerm`. Takes up to a minute; the Degree tab shows the result. */
export async function draftPlan(formData: FormData): Promise<PlanResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "You're not signed in." };
  const report = currentDegreeReport(db, student.id);
  if (!report) return { ok: false, message: "Upload your degree progress report first." };
  if (!geminiConfigured(student.id))
    return { ok: false, message: "AI planning isn't switched on for your account yet." };

  const grad = parseTerm(String(formData.get("gradTerm") ?? ""));
  if (!grad || grad.season === "Summer") return { ok: false, message: "Pick a fall or spring graduation term." };
  const creditsPerTerm = Math.round(Number(formData.get("creditsPerTerm")));
  if (
    !Number.isFinite(creditsPerTerm) ||
    creditsPerTerm < MIN_CREDITS_PER_TERM ||
    creditsPerTerm > MAX_CREDITS_PER_TERM
  )
    return {
      ok: false,
      message: `Credits per term must be between ${MIN_CREDITS_PER_TERM} and ${MAX_CREDITS_PER_TERM}.`,
    };

  const progress = report.progressJson;
  const now = new Date();
  const terms = mainTermsBetween(firstPlannableTerm(now), grad).map(termName);
  if (terms.length === 0) return { ok: false, message: "That graduation term has already passed." };

  const allowance = planAllowance(db, student.id, now);
  if (!allowance.ok) return allowance;
  const claim = claimAi(student.id, "chat");
  if (!claim.ok) return { ok: false, message: claim.message };

  try {
    const { draft, model } = await runPlanDraft(student.id, { progress, terms, creditsPerTerm });
    const plan = toStoredPlan(draft, {
      progress,
      terms,
      gradTerm: termName(grad),
      creditsPerTerm,
      reportId: report.id,
      model,
      now,
    });
    saveDraftedPlan(db, student.id, plan, now);
    recordUse(db, student.id, "degree-plan");
  } catch (error) {
    return {
      ok: false,
      message: error instanceof PlanDraftError ? error.message : "Drafting the plan failed. Try again.",
    };
  }
  return done();
}

export async function removePlanCourse(courseId: string): Promise<PlanResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "You're not signed in." };
  if (!updatePlan(db, student.id, (p) => removePlannedCourse(p, courseId)))
    return { ok: false, message: "That course isn't in your plan." };
  return done();
}

export async function movePlanCourse(courseId: string, toTerm: string): Promise<PlanResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "You're not signed in." };
  if (!updatePlan(db, student.id, (p) => movePlannedCourse(p, courseId, toTerm)))
    return { ok: false, message: "Couldn't move that course." };
  return done();
}

export async function addPlanCourse(formData: FormData): Promise<PlanResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "You're not signed in." };
  const term = String(formData.get("term") ?? "");
  const code =
    String(formData.get("code") ?? "")
      .trim()
      .slice(0, 20) || null;
  const title = String(formData.get("title") ?? "")
    .trim()
    .slice(0, 120);
  const credits = Math.round(Number(formData.get("credits") ?? 4));
  const fill = String(formData.get("fills") ?? "").trim();
  const fills = fill ? [fill] : [];
  if (!code && !title) return { ok: false, message: "Give the course a code or a name." };
  if (!Number.isFinite(credits) || credits < 0 || credits > 12)
    return { ok: false, message: "Credits must be between 0 and 12." };
  const ok = updatePlan(db, student.id, (p) =>
    addPlannedCourse(p, term, { id: crypto.randomUUID(), code, title: title || code!, credits, fills }),
  );
  if (!ok) return { ok: false, message: "Couldn't add that course (a term holds at most 10)." };
  return done();
}

export async function clearPlan(): Promise<PlanResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "You're not signed in." };
  deleteDegreePlan(db, student.id);
  return done();
}

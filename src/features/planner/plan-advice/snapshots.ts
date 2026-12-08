/**
 * Builds a plan and saves it as three snapshots (week, month, semester). The Plan page reads the saved snapshots.
 * Plain functions over a database handle, so they are tested without the network.
 */

import { createHash } from "node:crypto";
import type { Conn } from "@/shared/semesters/semesters";
import { buildPlan } from "./build";
import { needsRegeneration, stateKey, triggerStateOf, type TriggerState } from "./refresh";
import type { PlanInputs } from "./signals";
import { latestSnapshot, saveSnapshot } from "./store";
import type { Candidate, CourseTarget, ExamPrepDate, PlanResult } from "./types";

export interface SavedPlan {
  /** When the plan was built. */
  generatedAt: Date;
  state: TriggerState | null;
  writer: "template" | "gemini";
  plan: PlanResult;
}

const hashOf = (text: string) => createHash("sha1").update(text).digest("hex").slice(0, 16);

export interface GenerateOptions {
  /** Keys marked "Not useful" recently; left out of the new plan. */
  skipKeys: ReadonlySet<string>;
}

export interface Generated {
  plan: PlanResult;
  writer: "template" | "gemini";
  /** Why Gemini wasn't used or was partly rejected, safe to show; null when all went well or there is no key. */
  note: string | null;
}

/** Builds the plan with its template sentences. (The Advisor chat answers follow-up questions, so the plan is no
 * longer reworded by Gemini.) Async so callers keep one shape if a slower writer comes back. */
export async function generatePlan(inputs: PlanInputs, opts: GenerateOptions): Promise<Generated> {
  const built = buildPlan(inputs, opts.skipKeys);
  const { signals: _signals, ...template } = built;
  void _signals;
  return { plan: template, writer: "template", note: null };
}

/** Saves a plan as the newest snapshot of each time frame. */
export function savePlan(
  db: Conn,
  studentId: string,
  inputs: PlanInputs,
  generated: Generated,
  model: string | null,
  now: Date = new Date(),
): void {
  const state = triggerStateOf(inputs);
  const inputHash = hashOf(stateKey(state));
  const writer = generated.writer;
  const common = { inputHash, signals: { state }, writer, model: writer === "gemini" ? model : null };
  const { plan } = generated;
  const week = state.week;
  db.transaction((tx) => {
    saveSnapshot(
      tx,
      studentId,
      {
        ...common,
        timeFrame: "week",
        periodKey: week,
        candidates: plan.week,
        recommendations: { focus: plan.focus, cards: plan.week },
      },
      now,
    );
    saveSnapshot(
      tx,
      studentId,
      {
        ...common,
        timeFrame: "month",
        periodKey: week,
        candidates: plan.month,
        recommendations: { examPrep: plan.examPrep, cards: plan.month },
      },
      now,
    );
    saveSnapshot(
      tx,
      studentId,
      {
        ...common,
        timeFrame: "semester",
        periodKey: state.semester ?? week,
        candidates: plan.semester,
        recommendations: { classTargets: plan.classTargets, cards: plan.semester },
      },
      now,
    );
  });
}

// ---------------------------------------------------------------------------
// Reading

const isArray = (v: unknown): v is unknown[] => Array.isArray(v);
const rec = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : null;

/** The saved plan, or null when there isn't a complete, readable one (then the page builds one in memory). */
export function loadSavedPlan(db: Conn, studentId: string): SavedPlan | null {
  const week = latestSnapshot(db, studentId, "week");
  const month = latestSnapshot(db, studentId, "month");
  const semester = latestSnapshot(db, studentId, "semester");
  if (!week || !month || !semester) return null;
  const w = rec(week.recommendations);
  const m = rec(month.recommendations);
  const s = rec(semester.recommendations);
  if (!w || !m || !s || !isArray(w.cards) || !isArray(m.cards) || !isArray(s.cards)) return null;
  if (!isArray(m.examPrep) || !isArray(s.classTargets)) return null;
  const state = rec(week.signals)?.state as TriggerState | undefined;
  return {
    generatedAt: week.generatedAt,
    state: state && typeof state.week === "string" ? state : null,
    writer: week.writer,
    plan: {
      week: w.cards as Candidate[],
      month: m.cards as Candidate[],
      semester: s.cards as Candidate[],
      examPrep: m.examPrep as ExamPrepDate[],
      classTargets: s.classTargets as CourseTarget[],
      focus: typeof w.focus === "string" ? w.focus : null,
    },
  };
}

/** Whether the saved plan is out of date for the data now (or there is none). */
export function isStale(saved: SavedPlan | null, inputs: PlanInputs): boolean {
  return needsRegeneration(saved?.state ?? null, triggerStateOf(inputs));
}

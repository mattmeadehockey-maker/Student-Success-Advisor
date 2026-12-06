/**
 * Server wiring for Plan's saved snapshots: rebuild the plan (with the student's own Claude key when they have
 * one), one run at a time per student so two open tabs don't both pay for a rewrite.
 */

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { resolveClaude } from "@/shared/claude/config";
import { db } from "@/shared/db/client";
import type { PlanInputs } from "./signals";
import { generatePlan, savePlan, type Generated } from "./snapshots";
import { recentNotUsefulKeys } from "./store";

const g = globalThis as unknown as { __planRuns?: Map<string, Promise<Generated>> };
const runs = (g.__planRuns ??= new Map<string, Promise<Generated>>());

/** Rebuilds and saves the student's plan. A second call while one is running waits for the same run. */
export function rebuildPlan(studentId: string, inputs: PlanInputs, now: Date = new Date()): Promise<Generated> {
  const running = runs.get(studentId);
  if (running) return running;
  const claude = resolveClaude(studentId);
  const run = generatePlan(inputs, {
    skipKeys: recentNotUsefulKeys(db, studentId, now),
    claude: claude.apiKey
      ? { client: new Anthropic({ apiKey: claude.apiKey, maxRetries: 1 }), model: claude.model }
      : null,
  })
    .then((generated) => {
      savePlan(db, studentId, inputs, generated, claude.model, now);
      return generated;
    })
    .finally(() => {
      runs.delete(studentId);
    });
  runs.set(studentId, run);
  return run;
}

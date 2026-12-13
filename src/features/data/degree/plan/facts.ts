/** The Advisor's fact-sheet section for the student's saved degree plan. Pure, so tests feed it plain objects. */

import type { DegreeProgress } from "../types";
import { checkPlan, registeredByTerm, sortKey } from "./check";
import type { DegreePlan } from "./types";

export function planFactLines(progress: DegreeProgress, plan: DegreePlan): string[] {
  const check = checkPlan(progress, plan);
  const registered = registeredByTerm(progress);
  const out = [
    `## Degree plan (the student's own plan to graduation, drafted ${plan.draftedAt.slice(0, 10)} and edited by them)`,
    "Use it for questions about what to take next and when they graduate. It is a plan, not registration: only courses marked registered are booked.",
    `Graduating: ${plan.gradTerm}; target ${plan.creditsPerTerm} credits per term`,
  ];
  for (const term of [...plan.terms].sort((a, b) => sortKey(a.term) - sortKey(b.term))) {
    const load = check.loads.find((l) => l.term === term.term);
    const reg = (registered.get(term.term) ?? []).map((c) => `${c.code} (registered)`);
    const planned = term.courses.map(
      (c) => `${c.code ?? c.title}${c.code ? "" : " (to pick)"}${c.fills.length ? ` for ${c.fills.join(" & ")}` : ""}`,
    );
    const all = [...reg, ...planned];
    out.push(`- ${term.term} (${load?.total ?? 0} credits): ${all.length ? all.join(", ") : "nothing planned"}`);
  }
  if (check.uncovered.length) out.push(`Open requirements the plan doesn't cover: ${check.uncovered.join("; ")}`);
  if (check.creditsAtGraduation !== null && check.creditsRequired !== null)
    out.push(`Credits by graduation if the plan holds: ${check.creditsAtGraduation} of ${check.creditsRequired}`);
  return out;
}

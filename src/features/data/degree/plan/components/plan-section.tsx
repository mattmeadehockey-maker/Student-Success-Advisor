import { AlertCircle, Check, Lock } from "lucide-react";
import { Panel } from "@/shared/components/panel";
import { eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { accountProfiles } from "@/shared/db/schema";
import { cn } from "@/shared/lib/utils";
import type { DegreeProgress } from "../../types";
import { checkPlan, openRequirements, registeredByTerm, sortKey } from "../check";
import { getDegreePlan } from "../store";
import { gradTermFromProfile, gradTermOptions, suggestGradTerm } from "../terms";
import { DEFAULT_CREDITS_PER_TERM } from "../types";
import { AddCourseForm, ClearPlanButton, CourseControls, DraftPlanForm } from "./plan-controls";

/**
 * The Degree tab's plan to graduation: a form to draft one with AI, then each term with its registered and planned
 * courses, and the plan's checks (requirements left uncovered, light or heavy terms, credits at graduation).
 */
export function PlanSection({
  studentId,
  progress,
  reportId,
  now = new Date(),
}: {
  studentId: string;
  progress: DegreeProgress;
  reportId: string;
  now?: Date;
}) {
  const plan = getDegreePlan(db, studentId);
  const registered = registeredByTerm(progress);
  const regTerms = [...registered.keys()];
  const gradOptions = gradTermOptions(regTerms, now);
  const t = progress.totals;
  const creditsLeft =
    t && t.creditsRequired !== null && t.creditsCompleted !== null
      ? Math.max(0, t.creditsRequired - t.creditsCompleted - (t.creditsInProgress ?? 0))
      : 0;

  if (!plan) {
    const expected = db
      .select({ g: accountProfiles.expectedGraduation })
      .from(accountProfiles)
      .where(eq(accountProfiles.studentId, studentId))
      .get()?.g;
    const profileTerm = gradTermFromProfile(expected);
    const fromProfile = profileTerm && gradOptions.includes(profileTerm) ? profileTerm : null;
    const suggested = suggestGradTerm(regTerms, creditsLeft, DEFAULT_CREDITS_PER_TERM, now);
    const open = openRequirements(progress).length;
    return (
      <Panel aria-labelledby="plan-heading">
        <h2 id="plan-heading" className="label-caps">
          Plan to graduation
        </h2>
        <p className="mt-2 max-w-2xl text-sm">
          {open > 0
            ? `You have ${open} requirement${open === 1 ? "" : "s"} still open. `
            : "Every requirement is done or in progress. "}
          Pick when you want to graduate and the AI drafts which courses to take each term, using your report and your
          school&apos;s catalog. You can move, remove or add courses afterwards.
        </p>
        <div className="mt-3">
          <DraftPlanForm gradOptions={gradOptions} gradTerm={fromProfile ?? suggested} />
        </div>
      </Panel>
    );
  }

  const check = checkPlan(progress, plan);
  const terms = [...plan.terms].sort((a, b) => sortKey(a.term) - sortKey(b.term));
  const termNames = terms.map((x) => x.term);
  const openNames = check.open.map((r) => r.name);
  const drafted = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(
    new Date(plan.draftedAt),
  );
  const reasons = new Map(plan.uncovered.map((u) => [u.requirement.trim().toLowerCase(), u.reason]));
  const options = gradOptions.includes(plan.gradTerm) ? gradOptions : [plan.gradTerm, ...gradOptions];

  return (
    <div className="space-y-4">
      <Panel aria-labelledby="plan-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="plan-heading" className="label-caps">
              Plan to graduation
            </h2>
            <p className="mt-1 text-lg font-medium">Graduating {plan.gradTerm}</p>
            <p className="text-xs text-muted-foreground">
              Drafted {drafted} · {plan.creditsPerTerm} credits per term
              {check.creditsAtGraduation !== null && check.creditsRequired !== null
                ? ` · ${check.creditsAtGraduation} of ${check.creditsRequired} credits by graduation`
                : ""}
            </p>
          </div>
          <ClearPlanButton />
        </div>

        {plan.reportId !== reportId && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
            This plan was drafted from an older progress report. Redraft it to use your newest one.
          </p>
        )}

        <ul className="mt-3 space-y-1 text-sm">
          {check.uncovered.length === 0 ? (
            <li className="flex gap-2 text-emerald-700 dark:text-emerald-400">
              <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
              {check.open.length === 0
                ? "Nothing left open on your report."
                : "Every open requirement has a course planned for it."}
            </li>
          ) : (
            check.uncovered.map((name) => (
              <li key={name} className="flex gap-2 text-amber-700 dark:text-amber-300">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  Not covered yet: <span className="font-medium">{name}</span>
                  {reasons.get(name.trim().toLowerCase()) ? ` (${reasons.get(name.trim().toLowerCase())})` : ""}
                </span>
              </li>
            ))
          )}
          {check.creditsAtGraduation !== null &&
            check.creditsRequired !== null &&
            check.creditsAtGraduation < check.creditsRequired && (
              <li className="flex gap-2 text-amber-700 dark:text-amber-300">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {check.creditsRequired - check.creditsAtGraduation} credits short of {check.creditsRequired}.
              </li>
            )}
          {check.repeats.length > 0 && (
            <li className="flex gap-2 text-amber-700 dark:text-amber-300">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              Already taken or planned twice: {check.repeats.join(", ")}.
            </li>
          )}
        </ul>
        {plan.notes.length > 0 && (
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
            {plan.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        {terms.map((term) => {
          const load = check.loads.find((l) => l.term === term.term);
          const reg = registered.get(term.term) ?? [];
          return (
            <Panel key={term.term} aria-label={term.term}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-medium">{term.term}</h3>
                <p
                  className={cn("text-xs", load?.flag ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}
                >
                  {load?.total ?? 0} credits
                  {load?.flag === "part-time" ? " · below full-time" : load?.flag === "heavy" ? " · heavy term" : ""}
                </p>
              </div>
              <ul className="mt-2 divide-y text-sm">
                {reg.map((c) => (
                  <li key={`reg-${c.code}`} className="flex items-start gap-2 py-2 text-muted-foreground">
                    <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-foreground">{c.code}</span> {c.title ?? ""}
                    </div>
                    <span className="text-xs">{c.credits ?? "?"} cr · registered</span>
                  </li>
                ))}
                {term.courses.map((c) => {
                  const label = c.code ?? c.title;
                  return (
                    <li key={c.id} className="flex items-start gap-2 py-2">
                      <div className="min-w-0 flex-1">
                        <p>
                          {c.code && <span className="font-medium">{c.code} </span>}
                          {c.title}
                          <span className="text-xs text-muted-foreground"> · {c.credits} cr</span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {c.fills.length ? `Counts toward ${c.fills.join(" and ")}` : "Free elective"}
                          {c.why ? `. ${c.why}` : ""}
                        </p>
                      </div>
                      <CourseControls courseId={c.id} term={term.term} terms={termNames} label={label} />
                    </li>
                  );
                })}
                {reg.length === 0 && term.courses.length === 0 && (
                  <li className="py-2 text-xs text-muted-foreground">Nothing planned this term.</li>
                )}
              </ul>
              <div className="mt-2">
                <AddCourseForm term={term.term} requirements={openNames} />
              </div>
            </Panel>
          );
        })}
      </div>

      <Panel aria-label="Redraft the plan">
        <p className="mb-2 text-xs text-muted-foreground">
          Changed your graduation term or load, or uploaded a newer report? Redraft the whole plan.
        </p>
        <DraftPlanForm gradOptions={options} gradTerm={plan.gradTerm} creditsPerTerm={plan.creditsPerTerm} redraft />
      </Panel>
    </div>
  );
}

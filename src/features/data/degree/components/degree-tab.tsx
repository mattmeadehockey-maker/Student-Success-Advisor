import Link from "next/link";
import { AlertCircle, Check, CircleDashed, Clock } from "lucide-react";
import { Panel } from "@/shared/components/panel";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { cn } from "@/shared/lib/utils";
import { currentDegreeReport } from "@/features/data/degree/store";
import { PlanSection } from "@/features/data/degree/plan/components/plan-section";
import { catalogLabel, groupRequirements, openFirst, programLabel, summarize } from "@/features/data/degree/summary";
import {
  REQUIREMENT_STATUS_LABELS,
  type DegreeRequirement,
  type RequirementStatus,
} from "@/features/data/degree/types";

const TONE: Record<RequirementStatus, string> = {
  satisfied: "text-emerald-700 dark:text-emerald-400",
  "in-progress": "text-sky-700 dark:text-sky-300",
  "not-satisfied": "text-amber-700 dark:text-amber-300",
  unknown: "text-muted-foreground",
};
const ICON: Record<RequirementStatus, typeof Check> = {
  satisfied: Check,
  "in-progress": Clock,
  "not-satisfied": AlertCircle,
  unknown: CircleDashed,
};

/**
 * Gradebook → Degree: where the student stands on every requirement, as read from the progress report they uploaded
 * (Workday "Academic Progress"). Open requirements come first in each group.
 */
export async function DegreeTab() {
  const student = await getCurrentStudent();
  const report = currentDegreeReport(db, student.id);
  if (!report) return <NoReport />;

  const progress = report.progressJson;
  const sum = summarize(progress);
  const groups = groupRequirements(progress);
  const readOn = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(
    report.uploadedAt,
  );
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const t = progress.totals;

  return (
    <div className="space-y-4">
      <Panel aria-labelledby="degree-overview">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="degree-overview" className="label-caps">
              Degree progress
            </h2>
            <p className="mt-1 text-lg font-medium" title={progress.program ?? undefined}>
              {programLabel(progress.program) ?? "Your program"}
            </p>
            <p className="text-xs text-muted-foreground">
              {[
                catalogLabel(progress.catalogYear),
                progress.reportDate ? `Report run ${progress.reportDate}` : `Uploaded ${readOn}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {sum.share !== null && (
            <div className="text-right">
              <div className="figure text-4xl">{sum.counts.satisfied}</div>
              <p className="text-xs text-muted-foreground">of {sum.total} requirements done</p>
            </div>
          )}
        </div>
        {sum.share !== null && (
          <div
            className="mt-4 flex h-2 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={`${sum.counts.satisfied} done, ${sum.counts["in-progress"]} in progress, ${sum.counts["not-satisfied"]} still needed`}
          >
            <div className="h-full bg-primary/80" style={{ width: pct(sum.counts.satisfied / sum.total) }} />
            <div className="h-full bg-primary/30" style={{ width: pct(sum.counts["in-progress"] / sum.total) }} />
          </div>
        )}
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {(["not-satisfied", "in-progress", "satisfied"] as const).map((s) => (
            <li key={s} className={TONE[s]}>
              {sum.counts[s]} {REQUIREMENT_STATUS_LABELS[s].toLowerCase()}
            </li>
          ))}
          {t?.creditsRequired != null && t.creditsCompleted != null && (
            <li className="text-muted-foreground">
              {t.creditsCompleted} of {t.creditsRequired} credits
              {t.creditsInProgress ? `, ${t.creditsInProgress} in progress` : ""}
            </li>
          )}
        </ul>
        {progress.warnings.length > 0 && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
            Check against Workday: {progress.warnings.join(" ")}
          </p>
        )}
      </Panel>

      {groups.map((g) => (
        <Panel key={g.group} aria-label={g.group}>
          <h3 className="label-caps">
            {g.group}{" "}
            <span className="font-normal text-muted-foreground">
              ({g.items.filter((r) => r.status === "satisfied").length}/{g.items.length} done)
            </span>
          </h3>
          <ul className="mt-3 divide-y">
            {openFirst(g.items).map((r, i) => (
              <RequirementRow key={`${r.name}-${i}`} r={r} />
            ))}
          </ul>
        </Panel>
      ))}

      <PlanSection studentId={student.id} progress={progress} reportId={report.id} />

      <p className="max-w-3xl text-xs text-muted-foreground">
        Read from the progress report you uploaded on {readOn}. Workday stays the official record: upload a new report
        after you register or a grade posts. Your Advisor uses this to answer requirement questions.{" "}
        <Link href="/files" className="underline underline-offset-4">
          Upload a newer report
        </Link>
      </p>
    </div>
  );
}

function RequirementRow({ r }: { r: DegreeRequirement }) {
  const Icon = ICON[r.status];
  return (
    <li className="flex gap-3 py-2.5 text-sm">
      <Icon className={cn("mt-0.5 size-4 shrink-0", TONE[r.status])} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="font-medium">{r.name}</p>
          <p className={cn("text-xs", TONE[r.status])}>
            {REQUIREMENT_STATUS_LABELS[r.status]}
            {r.remaining && r.status !== "satisfied" ? ` · needs ${r.remaining}` : ""}
          </p>
        </div>
        {r.courses.length > 0 && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {r.courses
              .map(
                (c) =>
                  `${c.code}${c.grade ? ` ${c.grade}` : c.status === "in-progress" ? " (in progress)" : c.status === "planned" ? " (planned)" : ""}${c.term ? `, ${c.term}` : ""}`,
              )
              .join(" · ")}
          </p>
        )}
      </div>
    </li>
  );
}

function NoReport() {
  return (
    <Panel aria-labelledby="degree-empty" className="max-w-2xl">
      <h2 id="degree-empty" className="label-caps">
        See every requirement you have left
      </h2>
      <p className="mt-2 text-sm">
        Upload your degree progress report and this tab shows each requirement as done, in progress or still needed,
        with the courses that count. Your Advisor uses it to plan your next semesters.
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>
          In Workday, type <span className="font-medium text-foreground">academic progress</span> in the search bar and
          open <span className="font-medium text-foreground">View My Academic Progress</span>.
        </li>
        <li>Expand every section so all requirements show.</li>
        <li>Save it as a PDF (the print icon, or Ctrl+P → Save as PDF).</li>
        <li>
          Drop it on the{" "}
          <Link href="/files" className="text-primary underline underline-offset-4">
            Files page
          </Link>
          .
        </li>
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">
        Your name and student ID are never saved; only the requirements are.
      </p>
    </Panel>
  );
}

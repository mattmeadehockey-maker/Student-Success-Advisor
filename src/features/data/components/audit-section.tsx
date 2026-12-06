import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { getStatisticsContext } from "@/shared/data/statistics";
import { gradebookAudit, type Severity } from "@/features/data/lib/audit";
import { cn } from "@/shared/lib/utils";
import { CourseLink } from "@/features/insights/components/driver-parts";
import { StatBox } from "@/shared/components/stat-box";

const SEVERITY: Record<Severity, { label: string; className: string }> = {
  high: { label: "High", className: "bg-red-500/10 text-red-700 dark:text-red-400" },
  medium: { label: "Medium", className: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  low: { label: "Low", className: "bg-muted text-muted-foreground" },
};

/** Section 6: possible errors in the gradebook, each with where to check it. */
export async function AuditSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const audit = gradebookAudit(ctx.courses, {
    timeZone: ctx.timeZone,
    semesterStart: ctx.semesterStart,
    now: new Date(),
  });
  const ranAny = audit.checks.some((c) => c.ran);

  return (
    <StatBox
      wide
      id="grading-errors"
      title="Possible grading errors"
      subtitle="Things worth a second look. A flag is a prompt to check, not proof of a mistake."
      sampleSize={ctx.scoredCount}
      takeaway={audit.takeaway ?? undefined}
    >
      <div className="space-y-4">
        {audit.findings.length > 0 ? (
          <ul className="divide-y">
            {audit.findings.map((f) => (
              <li key={f.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:gap-4">
                <div className="flex shrink-0 items-start sm:w-20">
                  <Badge className={cn(SEVERITY[f.severity].className)}>{SEVERITY[f.severity].label}</Badge>
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-bold">{f.title}</p>
                  <p>
                    <CourseLink courseId={f.courseId} code={f.code} color={f.color} />
                  </p>
                  <p className="text-muted-foreground">{f.detail}</p>
                  <Link href={f.link.href} className="text-xs text-primary hover:underline">
                    {f.link.label} →
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          ranAny && <p className="font-bold">No possible errors found.</p>
        )}

        <div className="space-y-1.5 rounded-md bg-muted/40 p-3">
          <p className="label-caps">What was checked</p>
          <ul className="space-y-1">
            {audit.checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2">
                {c.ran ? (
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Checked" />
                ) : (
                  <Minus className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not checked" />
                )}
                <span>
                  <span className="font-bold">{c.label}.</span>{" "}
                  <span className="text-muted-foreground">
                    {c.note}
                    {c.ran && ` ${c.findings === 0 ? "Nothing found." : `${c.findings} found.`}`}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </StatBox>
  );
}

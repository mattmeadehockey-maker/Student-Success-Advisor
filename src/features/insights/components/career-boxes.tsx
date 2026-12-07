import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import type { StatisticsContext } from "@/shared/data/statistics";
import { CareerGpaChart } from "./career-chart";
import { StatBox } from "@/shared/components/stat-box";
import { CONFIDENCE_THRESHOLDS } from "@/shared/config";

type Career = NonNullable<StatisticsContext["career"]>;

const gpa = (n: number | null) => (n === null ? "—" : n.toFixed(2));

/** A line under the tab's blurb saying why a tab shows less (or something different) when All semesters is chosen. */
export function HistoryNote({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="note"
      className="col-span-full rounded-md border border-dashed bg-muted/30 p-3 text-sm text-muted-foreground"
    >
      {children}
    </p>
  );
}

/** Shown when the student chose All semesters but there is no history yet to show. */
export function NoCareerYet() {
  return (
    <StatBox
      wide
      title="Your college career"
      subtitle="Every semester together"
      sampleSize={0}
      emptyMessage="No history yet"
      emptyHint="Add courses to a semester, or import your transcript to see your earlier semesters here."
      link={{ href: "/settings/connections#upload", label: "Import your transcript" }}
    />
  );
}

/** Cumulative GPA, credits and the shape of the career in one box. */
export function CareerSummaryBox({ career, sample }: { career: Career; sample: number }) {
  const s = career.summary;
  return (
    <StatBox
      className="md:col-span-2 xl:col-span-1"
      id="career-summary"
      title="Your college career so far"
      subtitle={
        career.hasTranscript
          ? "Your transcript plus this semester's courses at today's standings"
          : "Your semesters in the app, at today's standings. Import your transcript for the full history."
      }
      sampleSize={sample}
      emptyMessage="Not enough history yet"
      emptyHint={`This needs at least ${CONFIDENCE_THRESHOLDS.low} graded courses across your semesters.`}
      takeaway={s.takeaway ?? undefined}
      link={
        career.hasTranscript ? undefined : { href: "/settings/connections#upload", label: "Import your transcript" }
      }
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        <div>
          <dt className="text-xs text-muted-foreground">Cumulative GPA</dt>
          <dd className="figure text-2xl">{gpa(s.cumulativeGpa)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Credits earned</dt>
          <dd className="figure text-2xl">{s.creditsEarned ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Semesters</dt>
          <dd className="font-medium">{s.terms}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Best semester</dt>
          <dd className="font-medium">{s.best ? `${s.best.name} (${gpa(s.best.gpa)})` : "—"}</dd>
        </div>
      </dl>
      {s.letters.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Final grades: {s.letters.map((l) => `${l.count} × ${l.letter}`).join(", ")}
          {s.withdrawals + s.incompletes + s.repeats > 0 &&
            `. Also ${[
              s.withdrawals ? `${s.withdrawals} withdrawal${s.withdrawals === 1 ? "" : "s"}` : null,
              s.incompletes ? `${s.incompletes} incomplete${s.incompletes === 1 ? "" : "s"}` : null,
              s.repeats ? `${s.repeats} repeated` : null,
            ]
              .filter(Boolean)
              .join(", ")}`}
          .
        </p>
      )}
    </StatBox>
  );
}

/** One row per term with its GPA and the cumulative GPA after it. */
export function TermByTermBox({ career, sample }: { career: Career; sample: number }) {
  return (
    <StatBox
      wide
      id="terms"
      title="Semester by semester"
      subtitle="Each semester's GPA, the credits earned, and your cumulative GPA after it"
      sampleSize={sample}
      emptyMessage="Not enough history yet"
      emptyHint={`This needs at least ${CONFIDENCE_THRESHOLDS.low} graded courses across your semesters.`}
      link={career.hasTranscript ? { href: "/transcript", label: "Open your transcript history" } : undefined}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Semester</TableHead>
            <TableHead>Courses</TableHead>
            <TableHead>Credits earned</TableHead>
            <TableHead>Semester GPA</TableHead>
            <TableHead>Cumulative GPA</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...career.terms].reverse().map((t) => (
            <TableRow key={t.key}>
              <TableCell className="font-bold">
                {t.name}
                {t.inProgress && <span className="ml-2 text-xs font-normal text-muted-foreground">as of today</span>}
              </TableCell>
              <TableCell className="tabular-nums text-muted-foreground">{t.courseCount}</TableCell>
              <TableCell className="tabular-nums">{t.source === "transcript" ? t.creditsEarned : "—"}</TableCell>
              <TableCell className="tabular-nums">{gpa(t.gpa)}</TableCell>
              <TableCell className="tabular-nums">{gpa(t.cumulativeGpa)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </StatBox>
  );
}

/** The GPA over the whole career as a chart. */
export function CareerGpaBox({ career, scaleMax, sample }: { career: Career; scaleMax: number; sample: number }) {
  const points = career.terms.map((t) => ({ name: t.name, term: t.gpa, cumulative: t.cumulativeGpa }));
  return (
    <StatBox
      wide
      id="gpa-by-term"
      title="GPA by semester"
      subtitle="Your GPA in each semester and the cumulative GPA after it, across your whole college career"
      sampleSize={sample}
      emptyMessage="Not enough history yet"
      emptyHint={`This needs at least ${CONFIDENCE_THRESHOLDS.low} graded courses across your semesters.`}
      link={{ href: "/courses", label: "See your GPA on Courses" }}
    >
      {points.filter((p) => p.term !== null).length >= 2 ? (
        <CareerGpaChart points={points} scaleMax={scaleMax} />
      ) : (
        <p className="text-muted-foreground">A trend needs at least two semesters with a GPA.</p>
      )}
    </StatBox>
  );
}

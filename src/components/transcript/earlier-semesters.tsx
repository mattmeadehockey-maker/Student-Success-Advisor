import Link from "next/link";
import { getTranscriptHistory } from "@/lib/data/transcript";

/**
 * The past semesters from the student's transcript, under the Dashboard's own semesters: read-only grades,
 * each term with its GPA and credits. Shows nothing until a transcript is imported.
 */
export async function EarlierSemesters() {
  const { terms, openMismatches } = await getTranscriptHistory();
  if (terms.length === 0) return null;
  return (
    <section aria-label="Earlier semesters" className="mt-4 space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="label-caps">Earlier semesters (from your transcript)</h2>
        <Link href="/transcript" className="text-xs text-muted-foreground underline underline-offset-4">
          Open transcript history
        </Link>
      </div>
      {openMismatches > 0 && (
        <p role="status" className="rounded-md border border-amber-500/60 p-2 text-sm">
          {openMismatches === 1 ? "1 difference" : `${openMismatches} differences`} between your transcript and the app.{" "}
          <Link href="/transcript" className="font-medium underline underline-offset-4">
            Review
          </Link>
        </p>
      )}
      <ul className="divide-y overflow-hidden rounded-md border bg-card text-sm">
        {[...terms].reverse().map((t) => (
          <li key={t.id}>
            <details>
              <summary className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2">
                <span className="font-medium">{t.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t.courses.length} course{t.courses.length === 1 ? "" : "s"} · {t.creditsEarned} credits
                  {t.gpa !== null ? ` · GPA ${t.gpa.toFixed(2)}` : ""}
                </span>
              </summary>
              <ul className="divide-y border-t bg-muted/20">
                {t.courses.map((c) => (
                  <li key={c.id} className="flex items-baseline justify-between gap-3 px-3 py-1.5">
                    <span className="min-w-0 truncate">
                      <span className="font-medium">{c.code}</span>{" "}
                      <span className="text-muted-foreground">{c.displayName !== null ? c.officialCode : c.title}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">{c.grade ?? "In progress"}</span>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

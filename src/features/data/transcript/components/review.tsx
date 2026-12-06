"use client";

import { AlertTriangle, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { defaultCreditsEarned, gradeTypeFor, type GradeScaleRow } from "@/shared/gpa";
import { applyTranscript, discardTranscript } from "@/features/data/transcript/actions";
import {
  checkTranscriptDraft,
  type DraftCourse,
  type DraftTerm,
  type TranscriptDraft,
} from "@/features/data/transcript/draft";
import { GRADE_TYPE_LABELS, TRANSCRIPT_GRADE_TYPES, type TranscriptGradeType } from "@/features/data/transcript/types";
import { cn } from "@/shared/lib/utils";

const cell = "h-8 px-2 text-sm";
const money = (n: number | null) => (n === null ? "—" : String(Math.round(n * 100) / 100));

/**
 * The review screen: every term and row Claude read, editable. The totals under each term are recomputed from
 * the rows as they change and set beside what the transcript printed, so a misread row shows up at once.
 * Nothing is saved until the student applies it.
 */
export function TranscriptReview({
  importId,
  initialDraft,
  scaleRows,
}: {
  importId: string;
  initialDraft: TranscriptDraft;
  scaleRows: GradeScaleRow[];
}) {
  const [draft, setDraft] = useState<TranscriptDraft>(initialDraft);
  const [pending, startTransition] = useTransition();
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const check = useMemo(() => checkTranscriptDraft(draft, scaleRows), [draft, scaleRows]);

  const setTerm = (ti: number, patch: Partial<DraftTerm>) =>
    setDraft((d) => ({ ...d, terms: d.terms.map((t, i) => (i === ti ? { ...t, ...patch } : t)) }));
  const setCourse = (ti: number, ci: number, patch: Partial<DraftCourse>) =>
    setDraft((d) => ({
      ...d,
      terms: d.terms.map((t, i) =>
        i === ti ? { ...t, courses: t.courses.map((c, j) => (j === ci ? { ...c, ...patch } : c)) } : t,
      ),
    }));

  /** A change to the grade, the type or the credits also resets the credits earned to what that implies. */
  const editGrade = (ti: number, ci: number, c: DraftCourse, patch: Partial<DraftCourse>) => {
    const next = { ...c, ...patch };
    const type: TranscriptGradeType =
      "gradeType" in patch ? next.gradeType : "grade" in patch ? gradeTypeFor(next.grade) : next.gradeType;
    setCourse(ti, ci, {
      ...patch,
      gradeType: type,
      creditsEarned: defaultCreditsEarned(type, next.grade, next.creditsAttempted),
    });
  };

  const apply = () => {
    setServerErrors([]);
    setMessage(null);
    startTransition(async () => {
      const r = await applyTranscript(importId, draft);
      if (r && !r.ok) {
        setMessage(r.message);
        setServerErrors(r.errors ?? []);
      }
    });
  };

  const discard = () => {
    if (!window.confirm("Discard this draft? Nothing from it will be imported.")) return;
    startTransition(async () => {
      const r = await discardTranscript(importId);
      if (r && !r.ok) setMessage(r.message);
    });
  };

  const last = check.terms.at(-1);
  const flagged = check.terms.filter((t) => t.differences.length > 0).length;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Check each semester against your transcript. Fix anything that was misread, then import. Nothing is saved until
        you do.
      </p>

      <div className="rounded-lg border p-3 text-sm">
        {last ? (
          <p>
            <span className="font-medium">Cumulative GPA from these rows: {money(last.cumulative.gpa)}</span> · credits
            earned {money(last.cumulative.creditsEarned)} · GPA credits {money(last.cumulative.gpaCredits)}
          </p>
        ) : (
          <p className="text-muted-foreground">No semesters yet. Add one below.</p>
        )}
        {flagged > 0 ? (
          <p className="mt-1 flex items-start gap-1.5 text-amber-700 dark:text-amber-500">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {flagged === 1 ? "1 semester doesn't" : `${flagged} semesters don't`} match the totals your transcript
            printed. Look at the flagged semesters.
          </p>
        ) : (
          last &&
          check.terms.some((t) => t.compared) && (
            <p className="mt-1 flex items-center gap-1.5 text-emerald-700 dark:text-emerald-500">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              Every semester matches the totals your transcript printed.
            </p>
          )
        )}
      </div>

      {check.repeats.length > 0 && (
        <p className="rounded-lg border p-3 text-sm">
          {check.repeats.map((r) => `${r.code} (${r.terms.join(", ")})`).join("; ")} appear
          {check.repeats.length === 1 ? "s" : ""} more than once. If you retook it, set the earlier try to
          &ldquo;Repeated (not counted)&rdquo; so it isn&apos;t counted twice.
        </p>
      )}
      {check.notes.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
          {check.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}

      {draft.terms.map((t, ti) => {
        const tc = check.terms[ti];
        return (
          <section
            key={ti}
            aria-label={t.name}
            className={cn("space-y-2 rounded-lg border p-3", tc.differences.length > 0 && "border-amber-500/60")}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label="Semester name"
                value={t.name}
                onChange={(e) => setTerm(ti, { name: e.target.value })}
                className="max-w-48 font-medium"
              />
              <span className="text-xs text-muted-foreground">
                {money(tc.period.creditsEarned)} credits earned · GPA {money(tc.period.gpa)} · running GPA{" "}
                {money(tc.cumulative.gpa)}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto"
                onClick={() => setDraft((d) => ({ ...d, terms: d.terms.filter((_, i) => i !== ti) }))}
              >
                <Trash2 aria-hidden /> Remove semester
              </Button>
            </div>

            {tc.differences.length > 0 && (
              <ul className="space-y-0.5 text-sm text-amber-700 dark:text-amber-500">
                {tc.differences.map((d) => (
                  <li key={d} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {d}
                  </li>
                ))}
              </ul>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-1 font-normal">Course</th>
                    <th className="pb-1 font-normal">Title</th>
                    <th className="pb-1 font-normal">Grade</th>
                    <th className="pb-1 font-normal">Type</th>
                    <th className="pb-1 font-normal">Credits</th>
                    <th className="pb-1 font-normal">Earned</th>
                    <th className="pb-1" />
                  </tr>
                </thead>
                <tbody>
                  {t.courses.map((c, ci) => (
                    <tr key={ci} className="align-top">
                      <td className="pr-1 pb-1">
                        <Input
                          aria-label="Course code"
                          value={c.code}
                          onChange={(e) => setCourse(ti, ci, { code: e.target.value })}
                          className={cn(cell, "w-24")}
                        />
                      </td>
                      <td className="pr-1 pb-1">
                        <Input
                          aria-label="Course title"
                          value={c.title}
                          onChange={(e) => setCourse(ti, ci, { title: e.target.value })}
                          className={cell}
                          title={c.sourceLine ?? undefined}
                        />
                      </td>
                      <td className="pr-1 pb-1">
                        <Input
                          aria-label="Grade"
                          value={c.grade ?? ""}
                          onChange={(e) => editGrade(ti, ci, c, { grade: e.target.value || null })}
                          className={cn(cell, "w-16")}
                        />
                      </td>
                      <td className="pr-1 pb-1">
                        <select
                          aria-label="Grade type"
                          value={c.gradeType}
                          onChange={(e) => editGrade(ti, ci, c, { gradeType: e.target.value as TranscriptGradeType })}
                          className={cn(nativeSelectClass, "w-44")}
                        >
                          {TRANSCRIPT_GRADE_TYPES.map((g) => (
                            <option key={g} value={g}>
                              {GRADE_TYPE_LABELS[g]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="pr-1 pb-1">
                        <Input
                          aria-label="Credits attempted"
                          type="number"
                          step="0.25"
                          min={0}
                          value={c.creditsAttempted}
                          onChange={(e) =>
                            editGrade(ti, ci, c, { creditsAttempted: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className={cn(cell, "w-20")}
                        />
                      </td>
                      <td className="pr-1 pb-1">
                        <Input
                          aria-label="Credits earned"
                          type="number"
                          step="0.25"
                          min={0}
                          value={c.creditsEarned}
                          onChange={(e) =>
                            setCourse(ti, ci, { creditsEarned: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className={cn(cell, "w-20")}
                        />
                      </td>
                      <td className="pb-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove ${c.code}`}
                          onClick={() => setTerm(ti, { courses: t.courses.filter((_, j) => j !== ci) })}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setTerm(ti, {
                  courses: [
                    ...t.courses,
                    {
                      code: "",
                      title: "",
                      grade: null,
                      gradeType: "letter",
                      creditsAttempted: 4,
                      creditsEarned: 4,
                      gradePoints: null,
                      sourceLine: null,
                    },
                  ],
                })
              }
            >
              <Plus aria-hidden /> Add a course
            </Button>
            {(t.statedPeriod || t.statedCumulative) && (
              <p className="text-xs text-muted-foreground">
                Printed on the transcript: semester {money(t.statedPeriod?.creditsEarned ?? null)} credits earned, GPA{" "}
                {money(t.statedPeriod?.gpa ?? null)} · running GPA {money(t.statedCumulative?.gpa ?? null)}
              </p>
            )}
          </section>
        );
      })}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() =>
          setDraft((d) => ({
            ...d,
            terms: [...d.terms, { name: "", statedPeriod: null, statedCumulative: null, courses: [] }],
          }))
        }
      >
        <Plus aria-hidden /> Add a semester
      </Button>

      {(check.errors.length > 0 || serverErrors.length > 0 || message) && (
        <div role="alert" className="space-y-1 rounded-lg border border-destructive/50 p-3 text-sm text-destructive">
          {message && <p className="font-medium">{message}</p>}
          <ul className="list-disc pl-5">
            {[...new Set([...check.errors, ...serverErrors])].map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={apply} disabled={pending || check.errors.length > 0}>
          {pending ? "Importing…" : "Import transcript"}
        </Button>
        <Button type="button" variant="outline" onClick={discard} disabled={pending}>
          Discard
        </Button>
      </div>
    </div>
  );
}

"use client";

/**
 * Syllabus review: every extracted value is editable before import. Problems
 * that block import (and softer warnings) are recomputed on every edit.
 */

import { AlertTriangle, Loader2, Plus, Sparkles, Trash2, Users, XCircle } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { PASS_TARGET, isPassTarget, isValidTarget, passingPercentFor } from "@/shared/grades/scale";
import { confirmSyllabus, discardSyllabus } from "@/features/courses/syllabus/actions";
import { applySetup, type SharedOffer } from "@/features/courses/syllabus/shared-setup-apply";
import {
  checkDraft,
  dateNote,
  draftLetters,
  withTermStart,
  type DraftAssignment,
  type DraftCategory,
  type DraftDate,
  type DraftKeyDate,
  type DraftRule,
  type KeyDateType,
  type SyllabusDraft,
} from "@/features/courses/syllabus/draft";
import { cn } from "@/shared/lib/utils";
import { Hideable } from "@/shared/components/hideable";

const KEY_DATE_LABELS: Record<KeyDateType, string> = {
  exam: "Exam",
  "no-class": "No class",
  other: "Other",
};

let newRowId = 0;
const newKey = (prefix: string) => `${prefix}-new-${++newRowId}`;
const emptyDate = (): DraftDate => ({
  date: null,
  time: null,
  relative: null,
  text: null,
  edited: true,
});

// ---------------------------------------------------------------------------
// Small fields
// ---------------------------------------------------------------------------

/** Number field that commits on blur, so partial input like "12." isn't lost. */
function NumberField({
  value,
  onCommit,
  label,
  className,
  disabled,
}: {
  value: number | null;
  onCommit: (v: number | null) => void;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value == null ? "" : String(value));
  const commit = () => {
    if (text == null) return;
    const t = text.trim();
    const n = Number(t);
    if (t === "") onCommit(null);
    else if (Number.isFinite(n)) onCommit(n);
    setText(null);
  };
  return (
    <Input
      inputMode="decimal"
      aria-label={label}
      value={shown}
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      className={cn("h-7 tabular-nums", className)}
    />
  );
}

function Quote({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="mt-1 line-clamp-2 text-xs italic text-muted-foreground" title={text}>
      “{text}”
    </p>
  );
}

function IncludeBox({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Checkbox checked={checked} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} aria-label={label} />
  );
}

function DateFields({
  value,
  onChange,
  label,
  withTime,
}: {
  value: DraftDate;
  onChange: (d: DraftDate) => void;
  label: string;
  withTime?: boolean;
}) {
  const note = dateNote(value);
  return (
    <div className="space-y-1">
      <div className="flex gap-1.5">
        <Input
          type="date"
          aria-label={`${label} date`}
          value={value.date ?? ""}
          onChange={(e) => onChange({ ...value, date: e.target.value || null, edited: true })}
          className="h-7 w-36"
        />
        {withTime && (
          <Input
            type="time"
            aria-label={`${label} time`}
            value={value.time ?? ""}
            onChange={(e) => onChange({ ...value, time: e.target.value || null })}
            className="h-7 w-28"
          />
        )}
      </div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      {!value.date && value.text && <p className="text-xs text-muted-foreground">Syllabus says “{value.text}”</p>}
    </div>
  );
}

function SectionHeader({
  title,
  description,
  onAdd,
  addLabel,
}: {
  title: string;
  description?: React.ReactNode;
  onAdd?: () => void;
  addLabel?: string;
}) {
  return (
    <CardHeader className="flex flex-row items-start justify-between gap-4">
      <div className="space-y-0.5">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
      </div>
      {onAdd && (
        <Button variant="outline" size="sm" onClick={onAdd}>
          <Plus aria-hidden /> {addLabel}
        </Button>
      )}
    </CardHeader>
  );
}

const th = "px-2 py-2 text-left text-xs font-medium text-muted-foreground";
const td = "px-2 py-2 align-top";

// ---------------------------------------------------------------------------

export function ReviewWorkbench({
  docId,
  initialDraft,
  courseLabel,
  offer,
  canShare,
}: {
  docId: string;
  initialDraft: SyllabusDraft;
  /** A classmate's setup for this section and term, if one was shared. */
  offer: SharedOffer | null;
  /** Whether the student has a school on their profile (sharing is matched by school). */
  canShare: boolean;
  /** "CHEM 201" when updating an existing course. */
  courseLabel: string | null;
}) {
  const [draft, setDraft] = useState(initialDraft);
  const [share, setShare] = useState(false);
  const [usedOffer, setUsedOffer] = useState(false);
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<"import" | "discard" | null>(null);
  const [serverError, setServerError] = useState<{
    message: string;
    errors?: string[];
  } | null>(null);
  const issues = useMemo(() => checkDraft(draft), [draft]);
  const letters = draftLetters(draft);
  const isNew = !draft.courseId;
  const weighted = draft.gradingMode === "weighted";

  const set = (patch: Partial<SyllabusDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const setCourse = (patch: Partial<SyllabusDraft["course"]>) =>
    setDraft((d) => ({ ...d, course: { ...d.course, ...patch } }));
  function updater<T extends { key: string }>(field: "categories" | "assignments" | "keyDates" | "rules") {
    return (key: string, patch: Partial<T>) =>
      setDraft((d) => ({
        ...d,
        [field]: (d[field] as unknown as T[]).map((x) => (x.key === key ? { ...x, ...patch } : x)),
      }));
  }
  const updateCategory = updater<DraftCategory>("categories");
  const updateAssignment = updater<DraftAssignment>("assignments");
  const updateKeyDate = updater<DraftKeyDate>("keyDates");
  const updateRule = updater<DraftRule>("rules");

  const includedCats = draft.categories.filter((c) => c.include);
  const weightTotal = includedCats.reduce((s, c) => s + (c.weight ?? 0), 0);
  const importCount = draft.assignments.filter((a) => a.include && !a.existingId).length;

  const doImport = () => {
    setServerError(null);
    setBusy("import");
    startTransition(async () => {
      const r = await confirmSyllabus(docId, draft, share);
      // Success redirects to the course; we only get here on failure.
      if (r && !r.ok) setServerError(r);
      setBusy(null);
    });
  };
  const doDiscard = () => {
    if (!window.confirm("Discard this upload? Nothing will be imported, and the PDF will be deleted.")) return;
    setBusy("discard");
    startTransition(async () => {
      const r = await discardSyllabus(docId);
      if (r && !r.ok) setServerError(r);
      setBusy(null);
    });
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      {offer && (
        <div className="flex shrink-0 flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          <Users className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            {usedOffer
              ? "A classmate's setup is filled in. Check it against your syllabus before you import."
              : `${offer.confirmed === 1 ? "A classmate" : `${offer.confirmed} classmates`} shared a setup for this course and term: ${offer.setup.categories.length} categories with weights and drops. Start from it, then check it against your syllabus.`}
          </span>
          {!usedOffer && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setDraft((d) => applySetup(d, offer.setup));
                setUsedOffer(true);
              }}
            >
              Use their setup
            </Button>
          )}
        </div>
      )}
      {draft.warnings.length > 0 && (
        <Hideable
          id={`syllabus-flags-${docId}`}
          className="shrink-0"
          title={`Gemini flagged ${draft.warnings.length} thing${draft.warnings.length === 1 ? "" : "s"} while reading ${courseLabel ?? draft.course.name ?? "a syllabus"}`}
          detail={draft.warnings[0]}
          href={`/syllabus/${docId}`}
        >
          <details className="group shrink-0 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-sm">
            <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-amber-900 dark:text-amber-200">
              <Sparkles className="size-4 shrink-0" aria-hidden />
              <span className="shrink-0">
                Gemini flagged {draft.warnings.length} thing
                {draft.warnings.length === 1 ? "" : "s"} while reading
              </span>
              <span className="truncate font-normal group-open:hidden">{draft.warnings[0]}</span>
              <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">
                <span className="group-open:hidden">Show</span>
                <span className="hidden group-open:inline">Hide</span>
              </span>
            </summary>
            <ScrollArea label="Warnings from reading" className="mt-1.5">
              <ul className="list-disc space-y-1 pl-6 text-amber-900/90 dark:text-amber-200/90">
                {draft.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </ScrollArea>
          </details>
        </Hideable>
      )}

      <Tabs defaultValue="course" className="flex-1">
        <TabsList variant="default" className="h-auto flex-wrap gap-0.5 rounded-full bg-muted p-[3px]">
          <TabsTrigger
            className="h-auto flex-none rounded-full border-0 px-4 py-1.5 text-sm font-medium text-muted-foreground data-active:bg-card data-active:text-foreground data-active:shadow-[var(--shadow-box)] dark:data-active:bg-card after:hidden"
            value="course"
          >
            Course &amp; scale
          </TabsTrigger>
          <TabsTrigger
            className="h-auto flex-none rounded-full border-0 px-4 py-1.5 text-sm font-medium text-muted-foreground data-active:bg-card data-active:text-foreground data-active:shadow-[var(--shadow-box)] dark:data-active:bg-card after:hidden"
            value="categories"
          >
            Categories ({draft.categories.length})
          </TabsTrigger>
          {draft.refile.length > 0 && (
            <TabsTrigger
              className="h-auto flex-none rounded-full border-0 px-4 py-1.5 text-sm font-medium text-muted-foreground data-active:bg-card data-active:text-foreground data-active:shadow-[var(--shadow-box)] dark:data-active:bg-card after:hidden"
              value="existing"
            >
              Existing work ({draft.refile.length})
            </TabsTrigger>
          )}
          <TabsTrigger
            className="h-auto flex-none rounded-full border-0 px-4 py-1.5 text-sm font-medium text-muted-foreground data-active:bg-card data-active:text-foreground data-active:shadow-[var(--shadow-box)] dark:data-active:bg-card after:hidden"
            value="assignments"
          >
            Assignments ({draft.assignments.length})
          </TabsTrigger>
          <TabsTrigger
            className="h-auto flex-none rounded-full border-0 px-4 py-1.5 text-sm font-medium text-muted-foreground data-active:bg-card data-active:text-foreground data-active:shadow-[var(--shadow-box)] dark:data-active:bg-card after:hidden"
            value="dates"
          >
            Key dates ({draft.keyDates.length})
          </TabsTrigger>
          <TabsTrigger
            className="h-auto flex-none rounded-full border-0 px-4 py-1.5 text-sm font-medium text-muted-foreground data-active:bg-card data-active:text-foreground data-active:shadow-[var(--shadow-box)] dark:data-active:bg-card after:hidden"
            value="rules"
          >
            Rules ({draft.rules.length})
          </TabsTrigger>
        </TabsList>
        <TabsContent value="course" className="flex flex-col">
          <ScrollArea label="Course details" innerClassName="grid grid-cols-2 items-start gap-3">
            {/* Course ------------------------------------------------------------ */}
            <Card size="sm" className="min-h-0">
              <SectionHeader
                title={isNew ? "New course" : `Updating ${courseLabel ?? "course"}`}
                description={
                  isNew
                    ? "Check the details Gemini found. Week-numbered dates below follow the semester start date."
                    : "Existing categories with the same name are updated. Nothing already in the course is deleted, and items it already has aren't imported again."
                }
              />
              <CardContent className="grid grid-cols-3 gap-x-2 gap-y-2.5">
                {isNew && (
                  <>
                    <div className="space-y-1">
                      <Label htmlFor="code">Course code</Label>
                      <Input
                        id="code"
                        value={draft.course.code}
                        onChange={(e) => setCourse({ code: e.target.value })}
                        placeholder="CHEM 201"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="name">Course name</Label>
                      <Input
                        id="name"
                        value={draft.course.name}
                        onChange={(e) => setCourse({ name: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="term">Semester</Label>
                      <Input
                        id="term"
                        value={draft.course.term}
                        onChange={(e) => setCourse({ term: e.target.value })}
                        placeholder="Fall 2026"
                      />
                    </div>
                  </>
                )}
                <div className="space-y-1">
                  <Label htmlFor="instructor">Instructor</Label>
                  <Input
                    id="instructor"
                    value={draft.course.instructor}
                    onChange={(e) => setCourse({ instructor: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="termStart">Semester start date</Label>
                  <Input
                    id="termStart"
                    type="date"
                    value={draft.course.termStartDate}
                    onChange={(e) => setDraft((d) => withTermStart(d, e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="mode">Grading</Label>
                  <select
                    id="mode"
                    className={cn(nativeSelectClass, "w-full")}
                    value={draft.gradingMode}
                    onChange={(e) =>
                      set({
                        gradingMode: e.target.value as SyllabusDraft["gradingMode"],
                      })
                    }
                  >
                    <option value="weighted">Weighted categories (% of final)</option>
                    <option value="points">Total points</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="target">Goal grade</Label>
                  <select
                    id="target"
                    className={cn(nativeSelectClass, "w-full")}
                    value={draft.course.targetGrade}
                    onChange={(e) => setCourse({ targetGrade: e.target.value })}
                  >
                    {!isValidTarget(draft.course.targetGrade, letters) && (
                      <option value={draft.course.targetGrade}>{draft.course.targetGrade || "Choose a goal…"}</option>
                    )}
                    {letters.map((l) => (
                      <option key={l.letter} value={l.letter}>
                        {l.letter}
                      </option>
                    ))}
                    <option value={PASS_TARGET}>Pass / Fail</option>
                  </select>
                </div>
                {isPassTarget(draft.course.targetGrade) && (
                  <div className="space-y-1">
                    <Label htmlFor="passing">Passing grade (percent)</Label>
                    <Input
                      id="passing"
                      type="number"
                      min={0}
                      max={100}
                      step={0.1}
                      value={draft.course.passingPercent ?? ""}
                      placeholder={`${passingPercentFor(letters)} (lowest passing letter)`}
                      onChange={(e) =>
                        setCourse({
                          passingPercent: e.target.value === "" ? null : Number(e.target.value),
                        })
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      From the syllabus if it says what passes; otherwise type it in.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Grade scale ------------------------------------------------------- */}
            <Card size="sm" className="min-h-0">
              <SectionHeader
                title="Letter-grade scale"
                description={
                  draft.gradeScale.length === 0
                    ? "The syllabus doesn't list cutoffs, so the default scale is used (A 93, A- 90, B+ 87 … D- 60)."
                    : "Minimum percent for each letter."
                }
              />
              {draft.gradeScale.length > 0 && (
                <CardContent className="space-y-3">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={draft.useScale} onCheckedChange={(v) => set({ useScale: v === true })} />
                    Use this syllabus&apos;s scale instead of the default
                  </label>
                  {draft.useScale && (
                    <div className="flex flex-wrap gap-2">
                      {draft.gradeScale.map((s, i) => (
                        <div key={i} className="flex items-center gap-1 rounded-lg border p-1.5">
                          <Input
                            aria-label="Letter"
                            value={s.letter}
                            onChange={(e) =>
                              set({
                                gradeScale: draft.gradeScale.map((x, j) =>
                                  j === i ? { ...x, letter: e.target.value } : x,
                                ),
                              })
                            }
                            className="h-7 w-12 text-center"
                          />
                          <NumberField
                            label={`Minimum percent for ${s.letter}`}
                            value={s.minPercent}
                            onCommit={(v) =>
                              set({
                                gradeScale: draft.gradeScale.map((x, j) =>
                                  j === i ? { ...x, minPercent: v ?? 0 } : x,
                                ),
                              })
                            }
                            className="w-16"
                          />
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Remove ${s.letter}`}
                            onClick={() =>
                              set({
                                gradeScale: draft.gradeScale.filter((_, j) => j !== i),
                              })
                            }
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </div>
                      ))}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          set({
                            gradeScale: [...draft.gradeScale, { letter: "", minPercent: 0 }],
                          })
                        }
                      >
                        <Plus aria-hidden /> Add letter
                      </Button>
                    </div>
                  )}
                </CardContent>
              )}
            </Card>
          </ScrollArea>
        </TabsContent>
        <TabsContent value="categories" className="flex flex-col">
          {/* Categories -------------------------------------------------------- */}
          <Card size="sm" className="min-h-0">
            <SectionHeader
              title="Grading categories"
              description={
                weighted
                  ? "Weights are percent of the final grade."
                  : "In a points course, categories only group assignments."
              }
              onAdd={() =>
                set({
                  categories: [
                    ...draft.categories,
                    {
                      key: newKey("cat"),
                      name: "",
                      weight: null,
                      dropLowest: 0,
                      quote: null,
                      existingId: null,
                      include: true,
                    },
                  ],
                })
              }
              addLabel="Add category"
            />
            <CardContent className="flex flex-col">
              <ScrollArea label="Categories">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="sticky top-0 z-10 border-b bg-card">
                    <tr>
                      <th className={cn(th, "w-8")}>
                        <span className="sr-only">Import</span>
                      </th>
                      <th className={th}>Category</th>
                      {weighted && <th className={cn(th, "w-28")}>Weight %</th>}
                      <th className={cn(th, "w-28")}>Drop lowest</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {draft.categories.map((c) => (
                      <tr key={c.key} className={cn(!c.include && "opacity-50")}>
                        <td className={td}>
                          <IncludeBox
                            checked={c.include}
                            onChange={(v) => updateCategory(c.key, { include: v })}
                            label={`Import category ${c.name}`}
                          />
                        </td>
                        <td className={td}>
                          <div className="flex items-center gap-2">
                            <Input
                              aria-label="Category name"
                              value={c.name}
                              onChange={(e) => updateCategory(c.key, { name: e.target.value })}
                              className="h-7"
                            />
                            {c.existingId && <Badge variant="secondary">Updates existing</Badge>}
                          </div>
                          <Quote text={c.quote} />
                        </td>
                        {weighted && (
                          <td className={td}>
                            <NumberField
                              label={`Weight for ${c.name}`}
                              value={c.weight}
                              onCommit={(v) => updateCategory(c.key, { weight: v })}
                            />
                          </td>
                        )}
                        <td className={td}>
                          <NumberField
                            label={`Drop lowest for ${c.name}`}
                            value={c.dropLowest}
                            onCommit={(v) => updateCategory(c.key, { dropLowest: v ?? 0 })}
                          />
                        </td>
                      </tr>
                    ))}
                    {draft.categories.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-2 py-4 text-muted-foreground">
                          No categories found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {weighted && includedCats.length > 0 && (
                    <tfoot className="border-t">
                      <tr>
                        <td />
                        <td className="px-2 py-2 text-right text-xs font-medium text-muted-foreground">Total</td>
                        <td
                          className={cn(
                            "px-2 py-2 font-medium tabular-nums",
                            Math.abs(weightTotal - 100) > 0.01 && "text-amber-700 dark:text-amber-400",
                          )}
                        >
                          {Math.round(weightTotal * 100) / 100}%
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
        {draft.refile.length > 0 && (
          <TabsContent value="existing" className="flex flex-col">
            {/* Existing work, filed into the syllabus's categories ----------------- */}
            <Card size="sm" className="min-h-0">
              <SectionHeader
                title="Work already in this course"
                description="The syllabus decides the categories and weights. Choose where each item you already have counts. Scores, points and dates are not changed."
              />
              <CardContent className="flex flex-col">
                <ScrollArea label="Existing work">
                  <table className="w-full min-w-[680px] text-sm">
                    <thead className="sticky top-0 z-10 border-b bg-card">
                      <tr>
                        <th className={th}>Item</th>
                        <th className={cn(th, "w-28")}>Your score</th>
                        <th className={cn(th, "w-40")}>Counts in now</th>
                        <th className={cn(th, "w-52")}>Move to</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {draft.refile.map((r) => (
                        <tr key={r.assignmentId}>
                          <td className={td}>{r.title}</td>
                          <td className={cn(td, "tabular-nums")}>
                            {r.score != null ? `${Math.round(r.score * 100) / 100} / ${r.points}` : `— / ${r.points}`}
                          </td>
                          <td className={cn(td, "text-muted-foreground")}>{r.fromCategory ?? "None"}</td>
                          <td className={td}>
                            <select
                              aria-label={`Category for ${r.title}`}
                              className={cn(nativeSelectClass, "h-7 w-full")}
                              value={r.categoryKey ?? ""}
                              onChange={(e) =>
                                setDraft((d) => ({
                                  ...d,
                                  refile: d.refile.map((x) =>
                                    x.assignmentId === r.assignmentId
                                      ? {
                                          ...x,
                                          categoryKey: e.target.value || null,
                                        }
                                      : x,
                                  ),
                                }))
                              }
                            >
                              <option value="">Leave where it is</option>
                              {draft.categories
                                .filter((c) => c.include || c.key === r.categoryKey)
                                .map((c) => (
                                  <option key={c.key} value={c.key}>
                                    {c.name || "(unnamed)"}
                                  </option>
                                ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>
        )}
        <TabsContent value="assignments" className="flex flex-col">
          {/* Assignments ------------------------------------------------------- */}
          <Card size="sm" className="min-h-0">
            <SectionHeader
              title="Assignments and exams"
              description="Due times default to 11:59 PM when none is given. Uncheck anything you don't want imported."
              onAdd={() =>
                set({
                  assignments: [
                    ...draft.assignments,
                    {
                      key: newKey("asg"),
                      title: "",
                      categoryKey: null,
                      due: emptyDate(),
                      points: null,
                      isExtraCredit: false,
                      quote: null,
                      existingId: null,
                      include: true,
                    },
                  ],
                })
              }
              addLabel="Add assignment"
            />
            <CardContent className="flex flex-col">
              <ScrollArea label="Assignments">
                <table className="w-full min-w-[860px] text-sm">
                  <thead className="sticky top-0 z-10 border-b bg-card">
                    <tr>
                      <th className={cn(th, "w-8")}>
                        <span className="sr-only">Import</span>
                      </th>
                      <th className={th}>Title</th>
                      <th className={cn(th, "w-40")}>Category</th>
                      <th className={cn(th, "w-[17rem]")}>Due</th>
                      <th className={cn(th, "w-24")}>{weighted ? "Points" : "Points*"}</th>
                      <th className={cn(th, "w-16")}>Extra credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {draft.assignments.map((a) => (
                      <tr key={a.key} className={cn(!a.include && "opacity-50")}>
                        <td className={td}>
                          <IncludeBox
                            checked={a.include}
                            disabled={!!a.existingId}
                            onChange={(v) => updateAssignment(a.key, { include: v })}
                            label={`Import ${a.title}`}
                          />
                        </td>
                        <td className={td}>
                          <Input
                            aria-label="Assignment title"
                            value={a.title}
                            onChange={(e) => updateAssignment(a.key, { title: e.target.value })}
                            className="h-7"
                          />
                          {a.existingId && (
                            <Badge variant="secondary" className="mt-1">
                              Already in course
                            </Badge>
                          )}
                          <Quote text={a.quote} />
                        </td>
                        <td className={td}>
                          <select
                            aria-label={`Category for ${a.title}`}
                            className={cn(nativeSelectClass, "h-7 w-full")}
                            value={a.categoryKey ?? ""}
                            onChange={(e) =>
                              updateAssignment(a.key, {
                                categoryKey: e.target.value || null,
                              })
                            }
                          >
                            <option value="">None</option>
                            {draft.categories
                              .filter((c) => c.include || c.key === a.categoryKey)
                              .map((c) => (
                                <option key={c.key} value={c.key}>
                                  {c.name || "(unnamed)"}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className={td}>
                          <DateFields
                            label={a.title}
                            withTime
                            value={a.due}
                            onChange={(due) => updateAssignment(a.key, { due })}
                          />
                        </td>
                        <td className={td}>
                          <NumberField
                            label={`Points for ${a.title}`}
                            value={a.points}
                            onCommit={(v) => updateAssignment(a.key, { points: v })}
                            className={cn(
                              !weighted && a.include && a.points == null && !a.isExtraCredit && "border-destructive",
                            )}
                          />
                        </td>
                        <td className={cn(td, "text-center")}>
                          <IncludeBox
                            checked={a.isExtraCredit}
                            onChange={(v) => updateAssignment(a.key, { isExtraCredit: v })}
                            label={`${a.title} is extra credit`}
                          />
                        </td>
                      </tr>
                    ))}
                    {draft.assignments.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-2 py-4 text-muted-foreground">
                          No assignments found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </ScrollArea>
              {weighted ? (
                <p className="mt-2 text-xs text-muted-foreground">Leave points blank to score an item out of 100.</p>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">* Required for a points-based course.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="dates" className="flex flex-col">
          {/* Key dates --------------------------------------------------------- */}
          <Card size="sm" className="min-h-0">
            <SectionHeader
              title="Key dates"
              description="Breaks, no-class days and due dates. They show on the timeline."
              onAdd={() =>
                set({
                  keyDates: [
                    ...draft.keyDates,
                    {
                      key: newKey("kd"),
                      title: "",
                      type: "other",
                      date: emptyDate(),
                      quote: null,
                      existing: false,
                      include: true,
                    },
                  ],
                })
              }
              addLabel="Add date"
            />
            <CardContent className="flex flex-col">
              <ScrollArea label="Key dates">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="sticky top-0 z-10 border-b bg-card">
                    <tr>
                      <th className={cn(th, "w-8")}>
                        <span className="sr-only">Import</span>
                      </th>
                      <th className={th}>Title</th>
                      <th className={cn(th, "w-32")}>Type</th>
                      <th className={cn(th, "w-44")}>Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {draft.keyDates.map((k) => (
                      <tr key={k.key} className={cn(!k.include && "opacity-50")}>
                        <td className={td}>
                          <IncludeBox
                            checked={k.include}
                            disabled={k.existing}
                            onChange={(v) => updateKeyDate(k.key, { include: v })}
                            label={`Import ${k.title}`}
                          />
                        </td>
                        <td className={td}>
                          <Input
                            aria-label="Key date title"
                            value={k.title}
                            onChange={(e) => updateKeyDate(k.key, { title: e.target.value })}
                            className="h-7"
                          />
                          {k.existing && (
                            <Badge variant="secondary" className="mt-1">
                              Already in course
                            </Badge>
                          )}
                          <Quote text={k.quote} />
                        </td>
                        <td className={td}>
                          <select
                            aria-label={`Type of ${k.title}`}
                            className={cn(nativeSelectClass, "h-7 w-full")}
                            value={k.type}
                            onChange={(e) =>
                              updateKeyDate(k.key, {
                                type: e.target.value as KeyDateType,
                              })
                            }
                          >
                            {(Object.keys(KEY_DATE_LABELS) as KeyDateType[]).map((t) => (
                              <option key={t} value={t}>
                                {KEY_DATE_LABELS[t]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={td}>
                          <DateFields
                            label={k.title}
                            value={k.date}
                            onChange={(date) => updateKeyDate(k.key, { date })}
                          />
                        </td>
                      </tr>
                    ))}
                    {draft.keyDates.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-2 py-4 text-muted-foreground">
                          No key dates found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="rules" className="flex flex-col">
          {/* Rules ------------------------------------------------------------- */}
          <Card size="sm" className="min-h-0">
            <SectionHeader
              title="Grading rules the calculator can't model"
              description="These show on the course page as “Not modeled — check manually”. Drop-lowest rules are handled in the categories above."
              onAdd={() =>
                set({
                  rules: [
                    ...draft.rules,
                    {
                      key: newKey("rule"),
                      description: "",
                      quote: null,
                      existing: false,
                      include: true,
                    },
                  ],
                })
              }
              addLabel="Add rule"
            />
            <CardContent className="flex flex-col">
              <ScrollArea label="Rules">
                <ul className="divide-y">
                  {draft.rules.map((r) => (
                    <li key={r.key} className={cn("flex gap-3 py-2", !r.include && "opacity-50")}>
                      <div className="pt-2">
                        <IncludeBox
                          checked={r.include}
                          disabled={r.existing}
                          onChange={(v) => updateRule(r.key, { include: v })}
                          label="Import rule"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <textarea
                          aria-label="Rule"
                          value={r.description}
                          onChange={(e) => updateRule(r.key, { description: e.target.value })}
                          rows={2}
                          className="w-full resize-y rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                        />
                        {r.existing && <Badge variant="secondary">Already in course</Badge>}
                        <Quote text={r.quote} />
                      </div>
                    </li>
                  ))}
                  {draft.rules.length === 0 && <li className="py-2 text-sm text-muted-foreground">None found.</li>}
                </ul>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Footer ------------------------------------------------------------ */}
      <div className="shrink-0 rounded-xl border bg-background p-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <ScrollArea
            label="Import checks"
            className="max-h-20 min-w-0 flex-none basis-0 grow"
            innerClassName="space-y-1 text-sm"
          >
            {[...issues.errors, ...(serverError?.errors ?? [])].map((e, i) => (
              <p key={`e${i}`} className="flex items-start gap-1.5 text-destructive">
                <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {e}
              </p>
            ))}
            {issues.warnings.map((w, i) => (
              <p key={`w${i}`} className="flex items-start gap-1.5 text-amber-800 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {w}
              </p>
            ))}
            {serverError && !serverError.errors && (
              <p role="alert" className="text-destructive">
                {serverError.message}
              </p>
            )}
            {issues.errors.length === 0 && issues.warnings.length === 0 && !serverError && (
              <p className="text-muted-foreground">
                Everything looks consistent. Give it a final read against the PDF.
              </p>
            )}
          </ScrollArea>
          <div className="shrink-0 text-xs text-muted-foreground">
            {canShare ? (
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={share}
                  onChange={(e) => setShare(e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span>
                  Let classmates start from this setup. Only the categories, weights, drops and grade scale are shared,
                  for this course and term at your school: no PDF, scores or names.
                </span>
              </label>
            ) : (
              <span>Add your school in Settings to let classmates start from your setup (and to see theirs).</span>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" onClick={doDiscard} disabled={pending}>
              Discard
            </Button>
            <Button onClick={doImport} disabled={pending || issues.errors.length > 0}>
              {busy === "import" && <Loader2 className="animate-spin" aria-hidden />}
              {isNew ? "Create course" : "Import"}
              {importCount > 0 && ` · ${importCount} assignment${importCount === 1 ? "" : "s"}`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

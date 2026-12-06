"use client";

import { ChevronRight } from "lucide-react";
import { Fragment, startTransition, useActionState, useState, useSyncExternalStore, type FormEvent } from "react";
import { CourseDot } from "@/shared/components/course-chip";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  updateCourseSettings,
  updateDisplayName,
  updateGradeBreakdown,
  updatePlanSettings,
  updateTimeZone,
  type ActionResult,
} from "@/features/courses/actions";
import { zoneLabel } from "@/shared/lib/timezone";
import { PASS_TARGET, isPassTarget, passingPercentFor } from "@/shared/grades";
import { cn } from "@/shared/lib/utils";
import { nativeSelectClass } from "@/shared/ui/native-select";

const selectClass = cn(nativeSelectClass, "w-full");

function Result({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  return (
    <span
      role="status"
      className={cn("text-xs", state.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}
    >
      {state.message}
    </span>
  );
}

/**
 * Submit without React's automatic form reset, which would snap the inputs
 * back to their old defaults before the refreshed values arrive.
 */
function submitWithoutReset(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}

/** "Display name": what the student calls the course. Saves on its own, apart from the course's other settings. */
export function DisplayNameForm({
  course,
}: {
  course: { id: string; officialCode: string; displayName: string | null };
}) {
  const [state, action, pending] = useActionState(updateDisplayName, null);
  const inputId = `display-name-${course.id}`;
  return (
    <form
      className="space-y-1 py-2"
      onSubmit={(e) => {
        e.preventDefault();
        // Include the button that was pressed, so "Reset to official name" reaches the action.
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => action(fd));
      }}
    >
      <input type="hidden" name="courseId" value={course.id} />
      <Label htmlFor={inputId} className="text-sm font-medium">
        Display name
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={inputId}
          name="displayName"
          // A new key after a save or reset shows the saved value (the form is not reset by React).
          key={course.displayName ?? ""}
          defaultValue={course.displayName ?? ""}
          placeholder={course.officialCode}
          autoComplete="off"
          aria-describedby={`${inputId}-help`}
          className="max-w-sm"
        />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        {course.displayName !== null && (
          <button
            type="submit"
            name="reset"
            value="1"
            disabled={pending}
            className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Reset to official name
          </button>
        )}
        <Result state={state} />
      </div>
      <p id={`${inputId}-help`} className="text-xs text-muted-foreground">
        What you call this course. Shown on your dashboard and across the app.
      </p>
    </form>
  );
}

export interface CourseSettingsRow {
  id: string;
  code: string;
  name: string;
  color: string;
  targetGrade: string;
  /** The student's own passing line, or null to use the lowest passing letter. */
  passingPercent: number | null;
  /** Credits counted in GPA, or null when not set. */
  gradedCredits: number | null;
  termStartDate: string;
  /** This course's scale, highest first (the default scale when the syllabus gave none). */
  letters: { letter: string; minPercent: number }[];
  gradingMode: "weighted" | "points";
  categories: BreakdownCategory[];
}

export function CourseSettingsForm({ course }: { course: CourseSettingsRow }) {
  const [state, action, pending] = useActionState(updateCourseSettings, null);
  const [target, setTarget] = useState(course.targetGrade);
  const isPass = isPassTarget(target);
  const defaultPassing = passingPercentFor(course.letters);
  return (
    <div className="py-2">
      <form
        action={action}
        onSubmit={submitWithoutReset(action)}
        className="grid grid-cols-2 items-end gap-x-2 gap-y-1.5 sm:grid-cols-4"
      >
        <input type="hidden" name="courseId" value={course.id} />
        <div className="col-span-full flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-medium">
              <CourseDot color={course.color} />
              {course.code}
            </div>
            <div className="truncate text-xs text-muted-foreground">{course.name}</div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Result state={state} />
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
        <div className="space-y-0.5">
          <Label htmlFor={`target-${course.id}`} className="text-xs text-muted-foreground">
            Target
          </Label>
          <select
            id={`target-${course.id}`}
            name="targetGrade"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className={selectClass}
          >
            {course.letters.map((l) => (
              <option key={l.letter} value={l.letter}>
                {l.letter}
              </option>
            ))}
            <option value={PASS_TARGET}>Pass / Fail</option>
          </select>
        </div>
        <div className="space-y-0.5">
          <Label htmlFor={`passing-${course.id}`} className="text-xs text-muted-foreground">
            Passing at (%)
          </Label>
          <Input
            id={`passing-${course.id}`}
            name="passingPercent"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step={0.1}
            defaultValue={course.passingPercent ?? ""}
            placeholder={isPass ? String(defaultPassing) : "Pass / Fail only"}
            disabled={!isPass}
            title={isPass ? "Lowest percent that still counts as passing" : "Only used when the target is Pass / Fail"}
          />
        </div>
        <div className="space-y-0.5">
          <Label htmlFor={`credits-${course.id}`} className="text-xs text-muted-foreground">
            Graded credits
          </Label>
          <Input
            id={`credits-${course.id}`}
            name="gradedCredits"
            type="number"
            inputMode="numeric"
            min={1}
            max={12}
            step={1}
            defaultValue={course.gradedCredits ?? ""}
            placeholder={isPass ? "Pass / Fail" : "e.g. 4"}
            disabled={isPass}
            title={
              isPass ? "Pass / Fail courses don't count toward GPA" : "Whole credits this course counts for in GPA"
            }
          />
        </div>
        <div className="space-y-0.5">
          <Label htmlFor={`term-${course.id}`} className="text-xs text-muted-foreground">
            Term start
          </Label>
          <Input
            id={`term-${course.id}`}
            name="termStartDate"
            type="date"
            defaultValue={course.termStartDate}
            required
          />
        </div>

        <details className="group col-span-full text-xs">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-muted-foreground hover:text-foreground">
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden />
            <span className="label-caps shrink-0 whitespace-nowrap">Grade scale</span>
            <span className="truncate group-open:hidden">
              {course.letters
                .filter((l) => l.minPercent > 0)
                .slice(0, 4)
                .map((l) => `${l.letter} ${l.minPercent}+`)
                .join(" · ")}
              …
            </span>
          </summary>
          <p className="mt-1 mb-1.5 text-muted-foreground">
            The lowest percent that earns each letter, as your syllabus states it (for example A at 93.5). Save to
            apply.
          </p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-x-3 gap-y-1.5">
            {course.letters.map((l, i) => {
              const last = i === course.letters.length - 1 && l.minPercent === 0;
              return (
                <label key={l.letter} className="flex items-center gap-1.5">
                  <span className="w-6 shrink-0 font-medium">{l.letter}</span>
                  <Input
                    name={`cutoff:${l.letter}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step={0.1}
                    defaultValue={l.minPercent}
                    readOnly={last}
                    aria-label={`${l.letter} starts at (percent) for ${course.code}`}
                    className="h-7 w-full px-1.5 text-xs"
                  />
                </label>
              );
            })}
          </div>
        </details>
      </form>
      <div className="mt-1">
        <BreakdownForm
          courseId={course.id}
          code={course.code}
          gradingMode={course.gradingMode}
          categories={course.categories}
        />
      </div>
    </div>
  );
}

export interface BreakdownCategory {
  id: string;
  name: string;
  weight: number;
  dropLowest: number;
}

/**
 * The grading breakdown, typed by hand: for a course with no syllabus, or to correct what one said.
 * A syllabus fills this in on upload; either way Canvas only supplies the scores.
 */
function BreakdownForm({
  courseId,
  code,
  gradingMode,
  categories,
}: {
  courseId: string;
  code: string;
  gradingMode: "weighted" | "points";
  categories: BreakdownCategory[];
}) {
  const [state, action, pending] = useActionState(updateGradeBreakdown, null);
  const [mode, setMode] = useState(gradingMode);
  const [weights, setWeights] = useState<Record<string, string>>(
    Object.fromEntries(categories.map((c) => [c.id, String(c.weight)])),
  );
  const [newWeight, setNewWeight] = useState("");
  const total = categories.reduce((s, c) => s + (Number(weights[c.id]) || 0), 0) + (Number(newWeight) || 0);
  const weighted = mode === "weighted";
  const field = "h-7 px-1.5 text-xs";
  return (
    <form action={action} onSubmit={submitWithoutReset(action)}>
      <input type="hidden" name="courseId" value={courseId} />
      <details className="group text-xs">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-muted-foreground hover:text-foreground">
          <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden />
          <span className="label-caps shrink-0 whitespace-nowrap">Grading breakdown</span>
          <span className="truncate group-open:hidden">
            {categories.length === 0
              ? "none yet"
              : weighted
                ? categories
                    .filter((c) => c.weight > 0)
                    .slice(0, 4)
                    .map((c) => `${c.name} ${c.weight}%`)
                    .join(" · ")
                : "total points"}
          </span>
        </summary>
        <p className="mt-1 mb-1.5 text-muted-foreground">
          How the final grade is made up, if you have no syllabus to upload (a syllabus fills this in for you). Canvas
          still supplies the scores.
        </p>
        <div className="mb-1.5 flex items-center gap-2">
          <Label htmlFor={`mode-${courseId}`} className="text-xs">
            Grade is
          </Label>
          <select
            id={`mode-${courseId}`}
            name="gradingMode"
            value={mode}
            onChange={(e) => setMode(e.target.value as "weighted" | "points")}
            className={cn(nativeSelectClass, "w-auto")}
          >
            <option value="weighted">Weighted categories (% of final)</option>
            <option value="points">Total points</option>
          </select>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-x-2 gap-y-1">
          <span className="text-muted-foreground">Category</span>
          <span className="text-muted-foreground">{weighted ? "Weight %" : "Weight (unused)"}</span>
          <span className="text-muted-foreground">Drop lowest</span>
          {categories.map((c) => (
            <Fragment key={c.id}>
              <span className="truncate" title={c.name}>
                {c.name}
              </span>
              <Input
                name={`weight:${c.id}`}
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step={0.5}
                value={weights[c.id]}
                onChange={(e) => setWeights((w) => ({ ...w, [c.id]: e.target.value }))}
                disabled={!weighted}
                aria-label={`${c.name} weight (percent) for ${code}`}
                className={field}
              />
              <Input
                name={`drop:${c.id}`}
                type="number"
                min={0}
                max={50}
                step={1}
                defaultValue={c.dropLowest}
                aria-label={`${c.name} drop lowest for ${code}`}
                className={field}
              />
            </Fragment>
          ))}
          <Input
            name="newName"
            placeholder="Add a category…"
            aria-label={`New category name for ${code}`}
            className={field}
          />
          <Input
            name="newWeight"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step={0.5}
            value={newWeight}
            onChange={(e) => setNewWeight(e.target.value)}
            disabled={!weighted}
            aria-label={`New category weight (percent) for ${code}`}
            className={field}
          />
          <Input
            name="newDrop"
            type="number"
            min={0}
            max={50}
            step={1}
            defaultValue={0}
            aria-label={`New category drop lowest for ${code}`}
            className={field}
          />
        </div>
        <div className="mt-1.5 flex items-center gap-3">
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Save breakdown"}
          </Button>
          {weighted && (
            <span
              className={cn(
                "tabular-nums",
                Math.abs(total - 100) > 0.05 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground",
              )}
            >
              Weights total {Math.round(total * 100) / 100}%
            </span>
          )}
          <Result state={state} />
        </div>
      </details>
    </form>
  );
}

export function PlanSettingsForm({ dailyHoursCap }: { dailyHoursCap: number }) {
  const [state, action, pending] = useActionState(updatePlanSettings, null);
  return (
    <form action={action} onSubmit={submitWithoutReset(action)} className="flex flex-wrap items-center gap-2">
      <Label htmlFor="dailyHoursCap">Daily study cap (hours)</Label>
      <Input
        id="dailyHoursCap"
        name="dailyHoursCap"
        type="number"
        min={0.5}
        max={16}
        step={0.5}
        defaultValue={dailyHoursCap}
        className="w-20"
      />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
      <Result state={state} />
    </form>
  );
}

const noSubscribe = () => () => {};
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const noDeviceZone = () => null;

/** Time zone picker. `zones` is the full list; the device's own zone is offered as a one-click choice. */
export function TimeZoneForm({
  timezone,
  zones,
  confirmed,
}: {
  timezone: string;
  zones: string[];
  confirmed: boolean;
}) {
  const [state, action, pending] = useActionState(updateTimeZone, null);
  const [value, setValue] = useState(timezone);
  const device = useSyncExternalStore(noSubscribe, deviceZone, noDeviceZone);
  const deviceListed = device !== null && zones.includes(device);

  return (
    <form onSubmit={submitWithoutReset(action)} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="timezone">Time zone</Label>
        <select
          id="timezone"
          name="timezone"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className={cn(selectClass, "w-auto max-w-full")}
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {zoneLabel(z)}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : confirmed && value === timezone ? "Save" : "Confirm"}
        </Button>
        <Result state={state} />
      </div>
      {deviceListed && value !== device && (
        <button
          type="button"
          onClick={() => setValue(device)}
          className="text-xs underline underline-offset-4 hover:text-foreground"
        >
          Use this device&apos;s time zone ({zoneLabel(device)})
        </button>
      )}
      {!confirmed && (
        <p className="text-xs text-muted-foreground">
          New accounts start on {zoneLabel(timezone)}. Press Confirm so due dates and &ldquo;today&rdquo; match where
          you are.
        </p>
      )}
    </form>
  );
}

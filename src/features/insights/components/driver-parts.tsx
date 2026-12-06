import Link from "next/link";
import { CourseDot } from "@/shared/components/course-chip";
import { cn } from "@/shared/lib/utils";

/** "+4.2" or "−7.6", with a real minus sign. */
export function signed(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  if (rounded === 0) return "0.0";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(1)}`;
}

export const pct = (n: number) => `${Math.round(n)}%`;

/** A course's dot and name, linking to its page. */
export function CourseLink({ courseId, code, color }: { courseId: string; code: string; color: string }) {
  return (
    <Link
      href={`/courses/${courseId}`}
      className="inline-flex items-center gap-2 font-bold hover:text-primary hover:underline"
    >
      <CourseDot color={color} />
      {code}
    </Link>
  );
}

/**
 * A bar that grows left from the middle for a negative number (amber) and right for a positive one
 * (green). `max` is the size that fills one side, so bars in the same list share a scale.
 */
export function GapBar({ value, max, label }: { value: number; max: number; label: string }) {
  const share = Math.min(Math.abs(value) / max, 1) * 50;
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-2 w-28 shrink-0 rounded-full bg-muted" role="img" aria-label={label}>
        <div className="absolute inset-y-0 left-1/2 w-px bg-border" />
        <div
          className={cn("absolute inset-y-0 rounded-full", value < 0 ? "bg-amber-500" : "bg-emerald-500")}
          style={value < 0 ? { right: "50%", width: `${share}%` } : { left: "50%", width: `${share}%` }}
        />
      </div>
      <span className="w-12 text-right tabular-nums">{signed(value)}</span>
    </div>
  );
}

/** A small label above a number, in the app's number style. */
export function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <p className="label-caps">{label}</p>
      <p className="figure text-2xl">{value}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

/** A long assignment title cut down for a table cell: "Exam #1 - Requires LockDown Browser" becomes "Exam #1". */
export function shortTitle(title: string, max = 34): string {
  const head = title.split(/\s[-–—]\s/)[0].trim() || title;
  return head.length <= max ? head : `${head.slice(0, max - 1).trimEnd()}…`;
}

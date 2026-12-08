import { cn } from "@/shared/lib/utils";

/**
 * A letter grade, drawn as a grade: semibold in a small rounded chip, so it can never be mistaken for the word "a".
 * Use this wherever a letter appears in the interface; plain text is only for words.
 */
export function GradeLetter({ grade, className }: { grade: string | null | undefined; className?: string }) {
  if (!grade) return <span className={className}>—</span>;
  return (
    <span
      className={cn(
        "inline-block rounded-md bg-muted px-1.5 py-px text-[0.9em] leading-snug font-semibold tracking-tight text-foreground tabular-nums",
        className,
      )}
    >
      {grade}
    </span>
  );
}

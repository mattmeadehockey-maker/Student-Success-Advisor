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

// Letters with a sign (B+, A-) are always grades. A bare letter counts when "in" or "grade" follows it, or when it
// sits in brackets or after "with", "of", "reach" or "best is".
const GRADE_IN_TEXT =
  /\b[A-DF][+-]|\b[A-D](?=\s+(?:in|grade)\b)|(?<=\(|\bwith |\bof |\breach |\bbest is )[A-DF](?=\)|[ .,;]|$)/g;

/** Plain text with every letter grade in it drawn as a GradeLetter. For sentences built as strings. */
export function withGradeLetters(text: string): React.ReactNode {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(GRADE_IN_TEXT)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    out.push(<GradeLetter key={at} grade={m[0]} />);
    last = at + m[0].length;
  }
  if (last === 0) return text;
  if (last < text.length) out.push(text.slice(last));
  return out;
}

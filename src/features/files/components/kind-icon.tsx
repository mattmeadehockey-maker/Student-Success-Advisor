import { BookOpen, FileText, GraduationCap, ListChecks, Milestone, ScrollText, BookMarked } from "lucide-react";
import type { GuessedKind } from "@/features/files/classify";

const ICONS: Record<GuessedKind, typeof FileText> = {
  syllabus: BookOpen,
  transcript: GraduationCap,
  progress: Milestone,
  policy: ScrollText,
  handbook: BookMarked,
  requirements: ListChecks,
  other: FileText,
};

/** The small tinted tile that tells the kinds of file apart at a glance. */
export function KindIcon({ kind, className = "size-9" }: { kind: GuessedKind; className?: string }) {
  const Icon = ICONS[kind];
  return (
    <span className={`grid shrink-0 place-items-center rounded-lg bg-primary/10 text-primary ${className}`} aria-hidden>
      <Icon className="size-[50%]" />
    </span>
  );
}

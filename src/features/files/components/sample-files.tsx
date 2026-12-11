import Link from "next/link";
import type { GuessedKind } from "@/features/files/classify";
import { FILE_KIND_LABELS } from "@/features/files/classify";
import { buttonVariants } from "@/shared/ui/button";
import { KindIcon } from "./kind-icon";

const SAMPLE: { name: string; kind: GuessedKind; note: string }[] = [
  { name: "Student Handbook.pdf", kind: "handbook", note: "Your Advisor can answer from it" },
  { name: "Academic Integrity Policy.pdf", kind: "policy", note: "Your Advisor can answer from it" },
  { name: "Finance Concentration Requirements.pdf", kind: "requirements", note: "Your Advisor can answer from it" },
  { name: "CHEM 201 syllabus.pdf", kind: "syllabus", note: "Weights and dates read, matched to CHEM 201" },
  { name: "Unofficial transcript.pdf", kind: "transcript", note: "Past semesters and GPA filled in" },
];

/** The demo's Files page: a fixed sample list, so a visitor sees what it looks like once it has your documents in it. */
export function SampleFiles() {
  return (
    <div className="max-w-3xl space-y-5">
      <div className="rounded-xl border border-dashed bg-card p-5 text-sm">
        <p className="font-medium">Drop your syllabi, transcript, school handbook and policies here</p>
        <p className="mt-1 text-muted-foreground">
          We tell them apart, read the ones that need checking, and your Advisor answers from all of them. This is a
          sample list; nothing here can be added in the demo.
        </p>
        <Link href="/signup" className={buttonVariants({ size: "sm", className: "mt-3" })}>
          Create an account to add yours
        </Link>
      </div>
      <ul className="divide-y rounded-xl border bg-card" aria-label="Sample files">
        {SAMPLE.map((f) => (
          <li key={f.name} className="flex items-center gap-3 px-4 py-3 text-sm">
            <KindIcon kind={f.kind} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{f.name}</span>
              <span className="block text-xs text-muted-foreground">
                {FILE_KIND_LABELS[f.kind]} · {f.note}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

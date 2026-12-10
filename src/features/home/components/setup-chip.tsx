"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { hideSetupChecklist } from "@/features/courses/actions";

/** One quiet suggestion on Home: the next setup step. It can be closed for good. */
export function SetupChip({ text, href }: { text: string; href: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="mx-auto mb-4 flex w-full max-w-3xl items-center gap-1 rounded-full border bg-card pr-1.5 pl-4 text-sm shadow-[var(--shadow-box)]">
      <Link href={href} className="flex min-w-0 flex-1 items-center gap-2 py-2 font-medium hover:underline">
        <span className="truncate">{text}</span>
        <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
      </Link>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => void (await hideSetupChecklist()))}
        className="shrink-0 rounded-full p-2 text-muted-foreground hover:text-foreground"
        aria-label="Hide this suggestion"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

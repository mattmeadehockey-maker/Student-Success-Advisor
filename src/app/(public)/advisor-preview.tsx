import { ArrowUp, Sparkles } from "lucide-react";

/** CHEM 201's colour in the demo, so the picture matches what the demo shows. */
const CHEM = "#a7463c";

/**
 * The welcome page's picture: a phone showing the Advisor answering a worried student. Drawn with the site's own styles
 * rather than a screenshot, so it stays sharp and readable on every screen. The numbers are the demo student's
 * (CHEM 201 at 79%, 88% needed on what's left for a B, the final worth 25%); a caption under it says it's a sample.
 * Decorative to screen readers apart from its label: the conversation itself is read out once, as text.
 */
export function AdvisorPreview() {
  return (
    <div
      role="img"
      aria-label="A phone showing the Advisor. A student asks: Can I still get a B in CHEM 201? The Advisor answers: Yes, but it's tight. You need about 88% on the three things left. The final is 25% of your grade, so that's where the B is won."
      className="mx-auto w-full max-w-[320px] rounded-[2.75rem] bg-neutral-900 p-2.5 shadow-[var(--shadow-float)] ring-1 ring-black/10"
    >
      <div aria-hidden className="overflow-hidden rounded-[2.25rem] bg-background">
        {/* Status bar and the Advisor's title */}
        <div className="flex items-center justify-between px-6 pt-3 text-[10px] font-semibold">
          <span>9:41</span>
          <span className="h-4 w-16 rounded-full bg-neutral-900" />
          <span className="flex gap-0.5">
            <span className="h-2 w-0.5 rounded-sm bg-foreground" />
            <span className="h-2.5 w-0.5 rounded-sm bg-foreground" />
            <span className="h-3 w-0.5 rounded-sm bg-foreground" />
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2 border-b px-4 pb-2.5">
          <Sparkles className="size-4 text-primary" />
          <span className="text-sm font-semibold">Advisor</span>
        </div>

        <div className="space-y-3 px-3.5 py-4 text-[13px] leading-snug">
          <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-muted px-3.5 py-2">
            Can I still get a B in CHEM 201?
          </p>

          <div className="flex gap-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="size-3.5" />
            </span>
            <div className="min-w-0 space-y-2.5">
              <p>
                <span className="font-semibold">Yes, but it&apos;s tight.</span> You need about{" "}
                <span className="font-semibold">88%</span> on the three things left.
              </p>

              {/* The course, as its card shows it in the Gradebook */}
              <div className="rounded-xl border border-l-4 bg-card p-3" style={{ borderLeftColor: CHEM }}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">CHEM 201</div>
                    <div className="text-[11px] text-muted-foreground">Organic Chemistry I</div>
                  </div>
                  <svg viewBox="0 0 60 20" className="h-5 w-14" fill="none">
                    <polyline
                      points="0,16 8,6 16,6 24,7 32,6 40,7 48,11 56,9 60,10"
                      stroke={CHEM}
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                    <circle cx="60" cy="10" r="1.8" fill={CHEM} />
                  </svg>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="font-heading text-2xl font-semibold">C+</span>
                  <span className="text-sm text-muted-foreground tabular-nums">79.0%</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] whitespace-nowrap">
                  <span className="text-muted-foreground">Goal B</span>
                  <span className="rounded-full bg-red-500/10 px-1.5 py-px font-medium text-red-700 dark:text-red-400">
                    At risk
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">Needs 88% on what&apos;s left</div>
              </div>

              <p>
                The final is <span className="font-semibold">25%</span> of your grade, so that&apos;s where the B is
                won. Start reviewing this week.
              </p>

              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {["What if I get 90% on the final?", "Make me a study plan"].map((chip) => (
                  <span key={chip} className="rounded-full border bg-card px-2.5 py-1 text-[11px]">
                    {chip}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* The question box at the foot */}
        <div className="px-3.5 pb-5">
          <div className="flex items-center justify-between rounded-full border bg-card py-1.5 pr-1.5 pl-4 text-[12px] text-muted-foreground">
            Ask about your grades…
            <span className="flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <ArrowUp className="size-3.5" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

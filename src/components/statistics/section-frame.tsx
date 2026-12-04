import { Suspense } from "react";
import { getStatisticsContext } from "@/lib/data/statistics";
import { StatBox, StatBoxSkeleton } from "./stat-box";
import type { StatsSection } from "./sections";

/**
 * One section of the page: an anchor for the menu, a heading, and a grid of stat boxes. Each section
 * loads inside its own <Suspense>, so the page appears in pieces.
 */
export function SectionFrame({
  section,
  semesterId,
  children,
}: {
  section: StatsSection;
  semesterId: string | undefined;
  /** The section's content; defaults to a placeholder until its build phase. */
  children?: React.ReactNode;
}) {
  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-2">
      <h2 id={`${section.id}-title`} className="text-lg font-bold">
        {section.number}. {section.title}
      </h2>
      <p className="mb-3 text-sm text-muted-foreground">{section.blurb}</p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Suspense fallback={<StatBoxSkeleton wide />}>
          {children ?? <PlaceholderBox section={section} semesterId={semesterId} />}
        </Suspense>
      </div>
    </section>
  );
}

/** Stands in for a section until the phase that builds it, and shows the stat box working on real data. */
async function PlaceholderBox({ section, semesterId }: { section: StatsSection; semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  return (
    <StatBox
      wide
      title={section.title}
      subtitle={`Built in Phase ${section.phase}`}
      sampleSize={ctx.scoredCount}
      emptyMessage="Not enough data yet"
    >
      <p className="text-muted-foreground">
        This section is built in a later step. It will use the {ctx.scoredCount} graded scores in{" "}
        {ctx.selected?.name ?? "your semester"}.
      </p>
    </StatBox>
  );
}

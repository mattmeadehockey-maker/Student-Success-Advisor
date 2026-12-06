import { Target } from "lucide-react";
import { getPlanView } from "@/features/planner/data/plan";

/** One sentence under the page header: what to put first this week. */
export async function FocusOfWeek() {
  const view = await getPlanView();
  const { focus } = view.plan;
  const { earlyNote } = view;
  return (
    <section aria-labelledby="focus-title" className="mb-4 flex items-start gap-3 rounded-md border bg-card p-4">
      <Target className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0">
        <h2 id="focus-title" className="label-caps">
          Focus of the week
        </h2>
        <p className="mt-0.5 text-sm font-bold">
          {focus ?? "Nothing stands out yet. Keep to your normal routine, and check back as grades and dates come in."}
        </p>
        {earlyNote && <p className="mt-1 text-xs text-muted-foreground">{earlyNote}</p>}
      </div>
    </section>
  );
}

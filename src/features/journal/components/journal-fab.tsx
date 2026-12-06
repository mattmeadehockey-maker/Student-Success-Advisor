import { JournalLauncher } from "@/features/journal/components/journal-launcher";
import { getJournalPanel } from "@/features/journal/data/journal-panel";

/** The floating journal button on every page. Reads the student's data, so render it inside <Suspense>. */
export async function JournalFab() {
  const data = await getJournalPanel();
  return <JournalLauncher {...data} />;
}

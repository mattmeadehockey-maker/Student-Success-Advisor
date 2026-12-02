import { ComingSoon, PageHeader } from "@/components/app-shell/page-header";

export default function TodayPage() {
  return (
    <>
      <PageHeader title="Today" description="What to work on now, and what's due in the next 48 hours." />
      <ComingSoon section="section 3">
        Ranked tasks for today, items due within 48 hours with the reason for each ranking, and a this-week strip.
      </ComingSoon>
    </>
  );
}

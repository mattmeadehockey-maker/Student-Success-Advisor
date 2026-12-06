import type { Metadata } from "next";
import { ComingSoon } from "@/shared/app-shell/page-header";

export const metadata: Metadata = { title: "Lost points" };

export default function Page() {
  return (
    <ComingSoon
      what="Lost points (the waterfall, the points-lost leaderboard and performance by kind of work) is being built."
      links={[{ href: "/insights/statistics?tab=costs", label: "Statistics → Where you lose points" }]}
    />
  );
}

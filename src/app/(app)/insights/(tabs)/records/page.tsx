import type { Metadata } from "next";
import { ComingSoon } from "@/shared/app-shell/page-header";

export const metadata: Metadata = { title: "Records" };

export default function Page() {
  return (
    <ComingSoon
      what="Records (best score, longest 90%+ streak, most improved course) is being built."
      links={[{ href: "/insights/statistics", label: "Statistics → Overview" }]}
    />
  );
}

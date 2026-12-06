import type { Metadata } from "next";
import { ComingSoon } from "@/shared/app-shell/page-header";

export const metadata: Metadata = { title: "Drivers" };

export default function Page() {
  return (
    <ComingSoon
      what="Drivers (the six diagnostic boxes) is being built."
      links={[{ href: "/insights/statistics?tab=habits", label: "Statistics → What affects your scores" }]}
    />
  );
}

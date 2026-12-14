import type { Metadata } from "next";
import { OrgLanding } from "../org-landing";

export const metadata: Metadata = {
  title: "Advising that scales",
  description:
    "Give every student a personal advisor, and every advising office a view of who needs a human. Request a pilot for your school.",
};

export default function WelcomePage() {
  return <OrgLanding />;
}

import { Award, SlidersHorizontal } from "lucide-react";
import { AdvisorIcon } from "@/shared/brand/advisor-icon";
import type { Metadata } from "next";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa/scale";
import { Landing } from "../landing";

export const metadata: Metadata = {
  title: "For Babson students",
  description: "Grades, GPA and honors lines for Babson students, worked out from your Canvas courses and syllabi.",
};

/**
 * The Babson GPA scale as the app uses it by default (docs/decisions.md lists A to D and F, with no D-). Read from the
 * code so it can't drift.
 */
const SCALE = DEFAULT_SCALE_ROWS.filter((row) => row.letter !== "D-");

export default function BabsonPage() {
  return (
    <Landing
      headline="Built for"
      highlight="Babson students."
      lede="An AI advisor that knows your Canvas grades, your syllabi, your handbook and Babson's scale."
      points={[
        { icon: AdvisorIcon, title: "Ask your Advisor", body: "Plain answers, worked out from your own grades." },
        { icon: Award, title: "Babson's GPA scale", body: "A B+ counts what Babson says, with honors lines." },
        {
          icon: SlidersHorizontal,
          title: "Try a score first",
          body: "See what the next exam does to your grade and GPA.",
        },
      ]}
      schoolNote={
        <p className="rounded-md border bg-card p-4 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">The scale it starts with:</span>{" "}
          {SCALE.map((row) => `${row.letter} ${row.points.toFixed(2)}`).join(", ")}. You can change any of it in
          Settings. Not affiliated with Babson College.
        </p>
      }
    />
  );
}

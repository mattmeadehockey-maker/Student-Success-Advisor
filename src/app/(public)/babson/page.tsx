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
      headline="Built for Babson students."
      points={[
        "Link Canvas and add your syllabi. Every course shows its grade now and what it takes to reach the letter you want.",
        "Your GPA uses Babson's plus/minus scale, so a B+ is worth what Babson says it is.",
        "Set the GPA lines you care about, such as honors, and watch how this semester moves you toward them.",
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

import type { Metadata } from "next";
import { Landing } from "../landing";

export const metadata: Metadata = {
  title: "Know where every grade stands",
  description:
    "Link Canvas, add your syllabi, and see every grade, what is due, and what it takes to reach your target.",
};

export default function WelcomePage() {
  return (
    <Landing
      headline="Know where every grade stands."
      points={[
        "Connect your school site (Canvas, Moodle, Blackboard, Brightspace or any calendar) and add your syllabi. Every course shows its grade now, its letter and the work still to come.",
        "Slide a score to see what it does to your course, your semester and your GPA, before the exam.",
        "Ask the Advisor in plain words, and get answers worked out from your own numbers.",
      ]}
    />
  );
}

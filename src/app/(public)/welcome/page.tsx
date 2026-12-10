import { Plug, SlidersHorizontal, Sparkles } from "lucide-react";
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
      headline="Know where every grade"
      highlight="stands."
      lede="An AI advisor that knows your grades, your syllabi and what's due."
      points={[
        { icon: Sparkles, title: "Ask your Advisor", body: "Plain answers, worked out from your own grades." },
        {
          icon: SlidersHorizontal,
          title: "Try a score first",
          body: "See what the next exam does to your grade and GPA.",
        },
        { icon: Plug, title: "Set up in 3 minutes", body: "Canvas, Moodle, Blackboard, Brightspace or any calendar." },
      ]}
    />
  );
}

/** The first-run checklist: what a new account does to get going, and how far along it is. */

export interface SetupFacts {
  timezoneSet: boolean;
  canvasConnected: boolean;
  geminiKeySet: boolean;
  syllabusCount: number;
}

export interface SetupStep {
  key: "timezone" | "canvas" | "syllabus";
  title: string;
  detail: string;
  href: string;
  done: boolean;
}

export function setupSteps(f: SetupFacts): SetupStep[] {
  return [
    {
      key: "timezone",
      title: "Confirm your time zone",
      detail: "So due dates and “today” match where you are.",
      href: "/settings/account",
      done: f.timezoneSet,
    },
    {
      key: "canvas",
      title: "Connect your course site",
      detail:
        "Canvas, Moodle, Blackboard, Brightspace or any calendar: paste its feed link to bring in every due date.",
      href: "/settings/canvas",
      done: f.canvasConnected,
    },
    {
      key: "syllabus",
      title: "Upload your first syllabus",
      detail: f.geminiKeySet
        ? "Gemini reads the grading breakdown and dates; you check them before they’re saved."
        : "First add your free Gemini key (a minute, no card, we walk you through it), then upload: Gemini reads the grading breakdown and dates and you check them before they’re saved.",
      href: f.geminiKeySet ? "/settings/uploads" : "/settings/ai",
      done: f.syllabusCount > 0,
    },
  ];
}

/** The step to do next: the first one not done. */
export function nextStep(steps: SetupStep[]): SetupStep | null {
  return steps.find((s) => !s.done) ?? null;
}

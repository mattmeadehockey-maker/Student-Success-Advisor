/** The first-run checklist: what a new account does to get going, and how far along it is. */

export interface SetupFacts {
  timezoneSet: boolean;
  canvasConnected: boolean;
  geminiKeySet: boolean;
  syllabusCount: number;
}

export interface SetupStep {
  key: "timezone" | "canvas" | "gemini" | "syllabus";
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
      href: "/settings/connections#links",
      done: f.canvasConnected,
    },
    {
      key: "gemini",
      title: "Add your free Gemini API key",
      detail: "Lets Google’s Gemini read your syllabi and transcript. Free, no card needed.",
      href: "/settings/connections#api",
      done: f.geminiKeySet,
    },
    {
      key: "syllabus",
      title: "Upload your first syllabus",
      detail: "Gemini reads the grading breakdown and dates; you check them before they’re saved.",
      href: "/settings/connections#upload",
      done: f.syllabusCount > 0,
    },
  ];
}

/** The step to do next: the first one not done. */
export function nextStep(steps: SetupStep[]): SetupStep | null {
  return steps.find((s) => !s.done) ?? null;
}

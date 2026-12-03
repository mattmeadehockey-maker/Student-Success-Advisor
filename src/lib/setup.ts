/** The first-run checklist: what a new account does to get going, and how far along it is. */

export interface SetupFacts {
  timezoneSet: boolean;
  canvasConnected: boolean;
  claudeKeySet: boolean;
  syllabusCount: number;
}

export interface SetupStep {
  key: "timezone" | "canvas" | "claude" | "syllabus";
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
      title: "Connect Canvas",
      detail: "Paste your calendar feed link to bring in every due date.",
      href: "/settings/canvas",
      done: f.canvasConnected,
    },
    {
      key: "claude",
      title: "Add your Claude API key",
      detail: "Lets Claude read your syllabi. You pay Anthropic directly, a few cents per syllabus.",
      href: "/settings/syllabi",
      done: f.claudeKeySet,
    },
    {
      key: "syllabus",
      title: "Upload your first syllabus",
      detail: "Claude reads the grading breakdown and dates; you check them before they’re saved.",
      href: "/settings/syllabi",
      done: f.syllabusCount > 0,
    },
  ];
}

/** The step to do next: the first one not done. */
export function nextStep(steps: SetupStep[]): SetupStep | null {
  return steps.find((s) => !s.done) ?? null;
}

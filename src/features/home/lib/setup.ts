/** The first-run checklist: what a new account does to get going, and how far along it is. */

export interface SetupFacts {
  timezoneSet: boolean;
  canvasConnected: boolean;
  geminiKeySet: boolean;
  syllabusCount: number;
  /** Courses the school site offered that are not added or left out yet. */
  foundCount?: number;
}

export interface SetupStep {
  key: "timezone" | "canvas" | "found" | "syllabus";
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
      title: "Connect your school site",
      detail:
        "Canvas, Moodle, Blackboard, Brightspace or any calendar: paste its calendar link to bring in your courses and due dates.",
      href: "/settings/canvas",
      done: f.canvasConnected,
    },
    {
      key: "found",
      title: `Add the ${f.foundCount ?? 0} course${f.foundCount === 1 ? "" : "s"} we found`,
      detail: "Your school site lists them. Tick the classes you’re taking and they come in with their due dates.",
      href: "/settings/canvas#found",
      done: (f.foundCount ?? 0) === 0,
    },
    {
      key: "syllabus",
      title: "Add your first syllabus",
      detail: f.geminiKeySet
        ? "We read the grading breakdown and dates; you check them before they’re saved."
        : "Reading PDFs isn’t switched on for your account yet. Add a free Google key in Settings → Advanced, then upload.",
      href: f.geminiKeySet ? "/settings/uploads" : "/settings/ai",
      done: f.syllabusCount > 0,
    },
  ];
}

/**
 * The step that fills an empty page with courses: connect the course site, else upload a syllabus (the same order as
 * the checklist). Falls back to the syllabus step when both are done, since that is where a new course comes from.
 */
export function courseStep(steps: SetupStep[]): SetupStep | null {
  const pick = steps.filter((s) => s.key === "canvas" || s.key === "found" || s.key === "syllabus");
  return pick.find((s) => !s.done) ?? pick.find((s) => s.key === "syllabus") ?? null;
}

/**
 * The one suggestion shown on Home as a chip: the first step not done, leaving out the time zone (it is read from the
 * browser). Connecting the course site comes first, then the Gemini key, then the first syllabus.
 */
export function chipStep(
  steps: SetupStep[],
  opts: { transcriptAdded?: boolean } = {},
): { key: SetupStep["key"] | "transcript"; text: string; href: string } | null {
  const canvas = steps.find((s) => s.key === "canvas");
  const found = steps.find((s) => s.key === "found");
  const syllabus = steps.find((s) => s.key === "syllabus");
  if (canvas && !canvas.done)
    return { key: "canvas", text: "Finish setup: connect your school site", href: canvas.href };
  if (found && !found.done) return { key: "found", text: found.title, href: found.href };
  if (syllabus && !syllabus.done) {
    const needsKey = syllabus.href === "/settings/ai";
    return needsKey
      ? { key: "syllabus", text: "Add a free Google key to switch on chat and syllabus reading", href: syllabus.href }
      : { key: "syllabus", text: "Add a syllabus for exact weights and dropped scores", href: syllabus.href };
  }
  // Last: earlier semesters and their final grades come from the transcript.
  if (opts.transcriptAdded === false)
    return {
      key: "transcript",
      text: "Add your transcript to fill in earlier semesters",
      href: "/settings/uploads#upload",
    };
  return null;
}

/** The step to do next: the first one not done. */
export function nextStep(steps: SetupStep[]): SetupStep | null {
  return steps.find((s) => !s.done) ?? null;
}

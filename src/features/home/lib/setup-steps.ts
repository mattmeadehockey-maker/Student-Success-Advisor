/** The quick setup's screens and the "Finish setup" bar. Pure, so the browser can use it too. */

/** The setup's screens, in order. The saved step is the one to come back to; DONE means it was finished. */
export const SETUP_STEPS = ["About you", "School site", "Courses", "Your grades", "Your files"] as const;
export const SETUP_DONE = SETUP_STEPS.length + 1;

export const clampStep = (n: unknown): number => {
  const v = typeof n === "number" && Number.isInteger(n) ? n : 1;
  return Math.min(Math.max(v, 1), SETUP_DONE);
};

/** The "Finish setup" bar on Home: shown while the setup was started, skipped and not finished or closed. */
export function setupProgress(student: {
  onboardingDoneAt: Date | null;
  onboardingStep: number;
  setupHidden: boolean;
}): { done: number; next: string; total: number } | null {
  const step = student.onboardingStep;
  if (!student.onboardingDoneAt || student.setupHidden || step < 1 || step >= SETUP_DONE) return null;
  return { done: step - 1, next: SETUP_STEPS[step - 1], total: SETUP_STEPS.length };
}

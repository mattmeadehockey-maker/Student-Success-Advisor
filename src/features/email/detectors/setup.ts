/** Getting started: a one-time welcome, and up to two reminders about the next setup step. */

import { SETUP_DONE, SETUP_STEPS, clampStep } from "@/features/home/lib/setup-steps";
import { renderSetupNudge, renderWelcome } from "../emails";
import type { Detector } from "../types";

const DAY = 24 * 60 * 60_000;

/** Only people who joined in the last three days are welcomed (so turning the engine on never welcomes old accounts). */
export const welcomeDetector: Detector = (ctx) => {
  if (ctx.now.getTime() - ctx.signedUpAt.getTime() > 3 * DAY) return [];
  return [
    {
      kind: "welcome",
      dedupeKey: `welcome:${ctx.studentId}`,
      facts: ["Account confirmed"],
      build: (b) => renderWelcome(b),
    },
  ];
};

export const setupNudgeDetector: Detector = (ctx) => {
  const age = (ctx.now.getTime() - ctx.signedUpAt.getTime()) / DAY;
  if (age < 2 || age > 30) return [];
  const { setup } = ctx.data();
  if (setup.hidden) return [];
  // Never started or skipped partway: the step to come back to. Finished or closed: nothing to say.
  let step: number;
  if (!setup.doneAt) step = clampStep(Math.max(setup.step, 1));
  else if (setup.step >= 1 && setup.step < SETUP_DONE) step = setup.step;
  else return [];
  const name = SETUP_STEPS[step - 1];
  const nth = age >= 6 ? 2 : 1;
  return [
    {
      kind: "setup_nudge",
      dedupeKey: `setup_nudge:${ctx.studentId}:${nth}`,
      facts: [`Next setup step: ${name}`],
      build: (b) => renderSetupNudge(b, { step: name, done: step - 1, total: SETUP_STEPS.length }),
    },
  ];
};

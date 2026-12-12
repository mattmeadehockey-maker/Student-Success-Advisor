"use client";

import { ArrowRight, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { Markdown } from "@/features/chat/lib/markdown";
import { compareScenario } from "@/features/courses/lib/what-if";
import { whatIfGpa } from "@/features/progress/lib/gpa-insight";
import { formatPercent } from "@/shared/lib/format";
import type { IntroData } from "../data/intro";

/** Where every sign-up button in the demo goes; `ref=demo` is how the admin page counts sign-ups that came from here. */
export const DEMO_SIGNUP = "/signup?ref=demo";

/** A new key, so people who finished the old seven-stop tour still see the first minute once. */
const DONE_KEY = "ssa_demo_intro_done";
const NUDGE_KEY = "ssa_demo_nudged";
export const TOUR_EVENT = "ssa-start-tour";
const STEPS = 4;

const primary =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground";
const quiet = "inline-flex min-h-11 items-center px-2 text-sm text-muted-foreground underline-offset-4 hover:underline";

/**
 * The demo's first minute: a short card in the page (not a pop-up over it) with three steps and a sign-up. It starts by
 * itself once per browser, the demo bar's Guide button plays it again, and once someone has changed something the
 * page offers a gentle "want this with your real grades?".
 */
export function DemoGuide({
  intro,
  signedIn,
  autoStart,
}: {
  intro: IntroData | null;
  signedIn: boolean;
  autoStart: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<number | null>(null);
  const [nudge, setNudge] = useState(false);

  useEffect(() => {
    // Browser-only storage can only be read after the page has mounted. Marked done as soon as it starts, so a reload
    // never brings it back.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (intro && autoStart && !localStorage.getItem(DONE_KEY)) {
      localStorage.setItem(DONE_KEY, "1");
      setStep(0);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [intro, autoStart]);

  useEffect(() => {
    const replay = () => {
      if (intro) setStep(0);
    };
    window.addEventListener(TOUR_EVENT, replay);
    return () => window.removeEventListener(TOUR_EVENT, replay);
  }, [intro]);

  // After a change (the server sets a cookie), say once what a real account adds.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.cookie.includes("ssa_demo_edited=1") && !sessionStorage.getItem(NUDGE_KEY)) setNudge(true);
    }, 1500);
    return () => clearInterval(t);
  }, []);

  const close = () => {
    localStorage.setItem(DONE_KEY, "1");
    setStep(null);
  };
  const lookAround = () => {
    close();
    router.push("/");
  };

  const cta = (
    <a href={signedIn ? "/demo/exit" : DEMO_SIGNUP} className={`${primary} shrink-0`}>
      {signedIn ? "Back to my account" : "Create an account"}
      <ArrowRight className="size-3.5" />
    </a>
  );

  if (step !== null && intro) {
    return (
      <section
        aria-label="Demo intro"
        className="shrink-0 border-b bg-muted/40 px-3 py-3 md:px-6 md:py-5"
        data-testid="demo-intro"
      >
        <div className="mx-auto w-full max-w-[560px] rounded-xl border bg-card p-4 shadow-[var(--shadow-box)] md:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              Step {step + 1} of {STEPS}
            </p>
            <button
              type="button"
              onClick={close}
              aria-label="Close the intro"
              className="-m-2 grid size-11 place-items-center text-muted-foreground"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="mt-1">
            {step === 0 && <Hook intro={intro} />}
            {step === 1 && <TryIt intro={intro} />}
            {step === 2 && <AskIt intro={intro} />}
            {step === 3 && <SignUp signedIn={signedIn} cta={cta} onLookAround={lookAround} />}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            {step > 0 ? (
              <button type="button" onClick={() => setStep(step - 1)} className={quiet}>
                Back
              </button>
            ) : (
              <span />
            )}
            {step < STEPS - 1 && (
              <button type="button" onClick={() => setStep(step + 1)} className={primary}>
                Next
                <ArrowRight className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }
  if (!nudge) return null;
  const keepExploring = () => {
    sessionStorage.setItem(NUDGE_KEY, "1");
    setNudge(false);
  };
  return (
    <Strip label="Like how that works?" status>
      <p className="min-w-0 flex-1 basis-64 text-sm">
        <span className="font-semibold">Like how that works?</span>{" "}
        <span className="text-muted-foreground">
          With your own account it uses your real grades, syllabi and due dates.
        </span>
      </p>
      <div className="flex shrink-0 items-center gap-3">
        <button type="button" onClick={keepExploring} className="text-sm text-muted-foreground">
          Keep exploring
        </button>
        {cta}
      </div>
    </Strip>
  );
}

/** Step 1: one big sentence about the course that is close to slipping. */
function Hook({ intro }: { intro: IntroData }) {
  return (
    <div>
      <h2 className="font-heading text-2xl leading-snug font-semibold tracking-tight md:text-[28px]">
        {intro.hook.sentence}
      </h2>
      <p className="mt-3 text-xs text-muted-foreground">Sample student · made-up grades</p>
    </div>
  );
}

/** Step 2: one slider on the open score. The grade and the GPA above it come from the course page's own what-if. */
function TryIt({ intro }: { intro: IntroData }) {
  const { slider, gpa, unmodeledRules } = intro;
  const id = useId();
  const [score, setScore] = useState(slider.start);
  const result = useMemo(() => compareScenario(slider.live, { [slider.itemId]: score }).after, [slider, score]);
  const semester = useMemo(
    () =>
      gpa.credits
        ? whatIfGpa([...gpa.others, { credits: gpa.credits, letter: result.letter }], gpa.rows, gpa.before).semester
        : null,
    [gpa, result.letter],
  );

  return (
    <div>
      {/* The changing numbers sit above the slider, so a thumb never hides them. */}
      <div className="grid grid-cols-2 gap-3" aria-live="polite" aria-atomic="true">
        <div>
          <p className="label-caps">{intro.hook.code} grade</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="figure text-3xl tabular-nums">{formatPercent(result.percent)}</span>
            <span className="text-lg font-semibold">{result.letter ?? "—"}</span>
          </p>
        </div>
        <div>
          <p className="label-caps">Semester GPA</p>
          <p className="mt-1">
            <span className="figure text-3xl tabular-nums">{semester === null ? "—" : semester.toFixed(2)}</span>
          </p>
        </div>
      </div>

      <div className="mt-2">
        <label htmlFor={id} className="flex items-baseline justify-between gap-2 text-sm">
          <span className="font-medium">{slider.itemTitle} score</span>
          <span className="figure text-lg tabular-nums">{score}%</span>
        </label>
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={1}
          value={score}
          aria-valuetext={`${score}%`}
          onChange={(e) => setScore(Number(e.target.value))}
          className="h-11 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:size-11 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary [&::-moz-range-track]:h-2 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-muted [&::-webkit-slider-runnable-track]:h-2 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-muted [&::-webkit-slider-thumb]:-mt-[18px] [&::-webkit-slider-thumb]:size-11 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow-md"
        />
      </div>

      <p className="text-xs text-muted-foreground">Estimates from made-up grades. Nothing here is saved.</p>
      {unmodeledRules.length > 0 && (
        <p className="mt-1.5 text-xs text-amber-800 dark:text-amber-300" role="note">
          {unmodeledRules.length} grading rule{unmodeledRules.length === 1 ? "" : "s"} not modeled: {unmodeledRules[0]}{" "}
          The grades here ignore {unmodeledRules.length === 1 ? "this rule" : "these rules"}.
        </p>
      )}
    </div>
  );
}

/** Step 3: one tap-to-ask question. The sample answer was worked out on the server; no Gemini, no limit. */
function AskIt({ intro }: { intro: IntroData }) {
  const [asked, setAsked] = useState(false);
  return (
    <div>
      <h2 className="font-heading text-xl leading-snug font-semibold">Ask the Advisor</h2>
      <button
        type="button"
        onClick={() => setAsked(true)}
        aria-pressed={asked}
        className="mt-3 min-h-11 w-full rounded-lg border border-primary/40 bg-primary/5 px-4 text-left text-sm font-medium"
      >
        {intro.question}
      </button>
      {asked && (
        <div
          className="mt-3 max-h-[38dvh] overflow-y-auto rounded-lg bg-muted/50 p-3 text-sm [&_p]:mb-2 [&_ul]:mb-2"
          role="status"
        >
          <Markdown source={intro.answer} />
        </div>
      )}
    </div>
  );
}

/** Step 4: the offer, and a quiet way back to the sample account. */
function SignUp({
  signedIn,
  cta,
  onLookAround,
}: {
  signedIn: boolean;
  cta: React.ReactNode;
  onLookAround: () => void;
}) {
  return (
    <div>
      <h2 className="font-heading text-2xl leading-snug font-semibold tracking-tight">
        {signedIn ? "This is a sample." : "Get this for your courses."}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {signedIn
          ? "Your own account is untouched. Go back to it any time."
          : "About 3 minutes. One calendar link, no passwords."}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
        {cta}
        <button type="button" onClick={onLookAround} className={quiet}>
          Look around the sample account
        </button>
      </div>
    </div>
  );
}

/**
 * A slim strip under the top bar, in the page's flow: it pushes the page down instead of covering it (a floating card
 * hid the screen it was describing, above all on a phone).
 */
function Strip({ label, status = false, children }: { label: string; status?: boolean; children: React.ReactNode }) {
  return (
    <div
      role={status ? "status" : "region"}
      aria-label={label}
      className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b bg-card px-4 py-2.5 md:px-6"
    >
      {children}
    </div>
  );
}

/** The demo bar's button that plays the intro again. */
export function TourButton({ className }: { className: string }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))}>
      Guide
    </button>
  );
}

"use client";

import { ArrowRight, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export interface TourStop {
  href: string;
  title: string;
  body: string;
}

const STEP_KEY = "ssa_tour_step";
const DONE_KEY = "ssa_tour_done";
const NUDGE_KEY = "ssa_demo_nudged";
export const TOUR_EVENT = "ssa-start-tour";

/**
 * The demo's guide: a short strip under the top bar that walks a visitor through the best screens (Advisor, the at-risk course, GPA,
 * Calendar) and ends on "make it yours". It starts by itself the first time, can be replayed from the demo bar, and
 * once they have changed something it offers a gentle "want this with your real grades?".
 */
export function DemoGuide({
  stops,
  signedIn,
  autoStart,
}: {
  stops: readonly TourStop[];
  signedIn: boolean;
  autoStart: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState<number | null>(null);
  const [nudge, setNudge] = useState(false);
  const first = stops[0]?.href ?? "/";

  useEffect(() => {
    // Browser-only storage can only be read after the page has mounted.
    /* eslint-disable react-hooks/set-state-in-effect */
    const saved = sessionStorage.getItem(STEP_KEY);
    if (saved !== null) setStep(Number(saved));
    else if (autoStart && !localStorage.getItem(DONE_KEY)) setStep(0);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [autoStart]);

  useEffect(() => {
    const replay = () => {
      sessionStorage.setItem(STEP_KEY, "0");
      setStep(0);
      router.push(first);
    };
    window.addEventListener(TOUR_EVENT, replay);
    return () => window.removeEventListener(TOUR_EVENT, replay);
  }, [router, first]);

  const go = (i: number) => {
    if (i >= stops.length) {
      sessionStorage.removeItem(STEP_KEY);
      localStorage.setItem(DONE_KEY, "1");
      setStep(null);
      return;
    }
    sessionStorage.setItem(STEP_KEY, String(i));
    setStep(i);
    router.push(stops[i].href);
  };

  const close = () => {
    sessionStorage.removeItem(STEP_KEY);
    localStorage.setItem(DONE_KEY, "1");
    setStep(null);
  };

  // After a change (the server sets a cookie), say once what a real account adds.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.cookie.includes("ssa_demo_edited=1") && !sessionStorage.getItem(NUDGE_KEY)) setNudge(true);
    }, 1500);
    return () => clearInterval(t);
  }, []);

  const last = step !== null && step === stops.length - 1;
  const cta = (
    <a
      href={signedIn ? "/demo/exit" : "/signup"}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
    >
      {signedIn ? "Back to my account" : "Create an account"}
      <ArrowRight className="size-3.5" />
    </a>
  );
  if (step !== null) {
    const stop = stops[step];
    return (
      <Strip label="Demo guide">
        <p className="min-w-0 flex-1 basis-64 text-sm">
          <span className="mr-2 text-xs font-medium text-muted-foreground">
            Guide {step + 1} of {stops.length}
          </span>
          <span className="font-semibold">{stop.title}.</span>{" "}
          <span className="text-muted-foreground">{stop.body}</span>
        </p>
        <div className="flex shrink-0 items-center gap-3">
          {step > 0 && (
            <button type="button" onClick={() => go(step - 1)} className="text-sm text-muted-foreground">
              Back
            </button>
          )}
          {last ? (
            cta
          ) : (
            <button
              type="button"
              onClick={() => go(step + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
            >
              Next
              <ArrowRight className="size-3.5" />
            </button>
          )}
          <button type="button" onClick={close} aria-label="Close the guide" className="text-muted-foreground">
            <X className="size-4" />
          </button>
        </div>
      </Strip>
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

/**
 * The guide sits in a slim strip under the top bar, in the page's flow: it pushes the page down instead of covering
 * it (a floating card hid the screen it was describing, above all on a phone).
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

/** The demo bar's button that plays the guide again. */
export function TourButton({ className }: { className: string }) {
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))}>
      Guide
    </button>
  );
}

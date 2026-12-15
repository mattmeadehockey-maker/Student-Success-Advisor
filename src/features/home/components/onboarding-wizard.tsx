"use client";

import { Check, FileText, Loader2 } from "lucide-react";
import { startTransition, useActionState, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { saveCanvasConnection, syncNow, type SaveConnectionResult } from "@/features/data/canvas/actions";
import { CanvasKeySteps } from "@/features/data/canvas/components/canvas-key-steps";
import { FoundCourses } from "@/features/data/canvas/components/found-courses";
import { PLATFORMS, platformGuide, type PlatformId } from "@/features/data/canvas/platforms";
import { confirmSetupSyllabus, fileSetupSyllabus, type SetupSyllabusCard } from "@/features/courses/syllabus/actions";
import { addFile } from "@/features/files/actions";
import {
  addCourseByHand,
  finishOnboarding,
  getSetupCourses,
  saveOnboardingStep,
  saveWelcomeAnswers,
  skipOnboarding,
  takeClassmateSetup,
  type SetupCourses,
} from "@/features/home/onboarding-actions";
import { SETUP_STEPS } from "@/features/home/lib/setup-steps";
import { ScoresByCourse, type ScoreCourse } from "@/features/courses/components/scores-by-course";
import { cn } from "@/shared/lib/utils";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { SecretInput } from "@/shared/ui/secret-input";
import { nativeSelectClass } from "@/shared/ui/native-select";

/** 1–5: About you, School site, Courses, Your grades, Your files. */
type Step = 1 | 2 | 3 | 4 | 5;

/** The quick setup for a new account: five short screens over the app. Every screen after the first can be skipped. */
const demoPill =
  "rounded-md border border-amber-950/40 bg-white/70 px-2.5 py-0.5 text-xs font-semibold hover:bg-white dark:border-amber-50/40 dark:bg-black/30 dark:hover:bg-black/50";

export function OnboardingWizard({
  firstName,
  lastName,
  school,
  guessedSchool = "",
  demo = false,
  startAt = 1,
  platform: savedPlatform = "canvas",
  siteConnected = false,
  scoresConnected = false,
  aiReady = true,
  coveredBy = null,
  schoolUsesCanvas = false,
  demoWayOut,
}: {
  firstName: string;
  lastName: string;
  school: string;
  /** What the email address suggests, used when no school is saved yet. */
  guessedSchool?: string;
  /** In a demo, pasting a link is switched off (it would reach a real course site). */
  demo?: boolean;
  /** The screen to open on: where the student stopped last time. */
  startAt?: number;
  platform?: PlatformId;
  /**
   * In a demo the setup covers the demo bar, so it carries its own way out: a visitor can sign in or leave, a signed-in
   * student looking around goes back to their account.
   */
  demoWayOut?: "visitor" | "peek";
  siteConnected?: boolean;
  scoresConnected?: boolean;
  /** Whether PDFs can be read for this account (the site's AI or the student's own key). */
  aiReady?: boolean;
  /** The school covering this student, if any: its answers replace questions the student would otherwise be asked. */
  coveredBy?: string | null;
  /** The school has told us it uses Canvas, so the student is not asked which site it uses. */
  schoolUsesCanvas?: boolean;
}) {
  const [step, setStep] = useState<Step>(() => Math.min(Math.max(startAt, 1), 5) as Step);
  const [closing, setClosing] = useState(false);
  const [platform, setPlatform] = useState<PlatformId>(schoolUsesCanvas ? "canvas" : savedPlatform);
  const [connected, setConnected] = useState(siteConnected);

  const go = useCallback((next: Step) => {
    setStep(next);
    void saveOnboardingStep(next);
    window.scrollTo({ top: 0 });
  }, []);
  const skip = () => {
    setClosing(true);
    startTransition(async () => {
      await skipOnboarding(step);
    });
  };
  const finish = () => {
    setClosing(true);
    startTransition(async () => {
      await finishOnboarding();
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background" role="dialog" aria-label="Quick setup">
      {demoWayOut && (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 bg-amber-100 px-3 py-2 text-sm text-amber-950 dark:bg-amber-900 dark:text-amber-50">
          <span>Demo · what a new student sees</span>
          <span className="flex items-center gap-2">
            {demoWayOut === "visitor" ? (
              <>
                <a href="/login" className={demoPill}>
                  Sign in
                </a>
                <a href="/demo/exit" className={demoPill}>
                  Leave the demo
                </a>
              </>
            ) : (
              <a href="/demo/exit" className={demoPill}>
                Back to my account
              </a>
            )}
          </span>
        </div>
      )}
      <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-5 py-6">
        <div className="flex items-center justify-between gap-3">
          <ol className="flex flex-1 gap-1.5" aria-label="Progress">
            {SETUP_STEPS.map((n, i) => (
              <li key={n} className="flex-1" aria-current={i + 1 === step ? "step" : undefined}>
                <div className={cn("h-1.5 rounded-full", i + 1 <= step ? "bg-primary" : "bg-primary/15")} />
                <span className="sr-only">{n}</span>
              </li>
            ))}
          </ol>
          {/* In the demo the first screen can be skipped too: the demo banner is hidden behind the setup. */}
          {(step > 1 || demo) && (
            <button
              type="button"
              disabled={closing}
              onClick={skip}
              className="shrink-0 text-sm text-muted-foreground hover:text-foreground"
            >
              Skip for now
            </button>
          )}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Step {step} of {SETUP_STEPS.length} · {SETUP_STEPS[step - 1]}
        </p>

        <div className="flex flex-1 flex-col justify-center py-8">
          {step === 1 && (
            <Welcome
              firstName={firstName}
              lastName={lastName}
              school={school || guessedSchool}
              guessed={!school && !!guessedSchool}
              onNext={() => go(2)}
            />
          )}
          {step === 2 && (
            <Connect
              demo={demo}
              platform={platform}
              setPlatform={setPlatform}
              connected={connected}
              institutionKnown={coveredBy && schoolUsesCanvas ? coveredBy : null}
              onDone={() => {
                setConnected(true);
                go(3);
              }}
              onByHand={() => go(3)}
            />
          )}
          {step === 3 && <Courses onNext={() => go(4)} onBack={() => go(2)} />}
          {step === 4 && (
            <YourGrades
              aiReady={aiReady}
              canvas={platform === "canvas" && connected && !demo}
              scoresConnected={scoresConnected}
              onNext={() => go(5)}
              onBack={() => go(3)}
            />
          )}
          {step === 5 && <YourFiles aiReady={aiReady} busy={closing} onFinish={finish} />}
        </div>
      </div>
    </div>
  );
}

function Heading({ title, sub, optional = false }: { title: string; sub: string; optional?: boolean }) {
  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">
        {title}
        {optional && <span className="ml-2 align-middle text-base font-medium text-muted-foreground">optional</span>}
      </h1>
      <p className="mt-2 text-muted-foreground">{sub}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. About you

function Welcome({
  firstName,
  lastName,
  school,
  guessed,
  onNext,
}: {
  firstName: string;
  lastName: string;
  school: string;
  /** The school box holds a guess from the email address. */
  guessed: boolean;
  onNext: () => void;
}) {
  const [state, action, pending] = useActionState(saveWelcomeAnswers, null);
  const tz = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (tz.current) tz.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  }, []);
  useEffect(() => {
    if (state?.ok) onNext();
  }, [state, onNext]);
  return (
    <form action={action} className="space-y-5">
      <Heading
        title="Welcome. Let's set you up."
        sub="About three minutes. You can skip anything after this screen and come back to it."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ob-first">First name</Label>
          <Input id="ob-first" name="firstName" defaultValue={firstName} autoComplete="given-name" required autoFocus />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ob-last">
            Last name <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id="ob-last" name="lastName" defaultValue={lastName} autoComplete="family-name" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ob-school">School</Label>
        <Input id="ob-school" name="school" defaultValue={school} placeholder="Where you study" />
        <p className="text-xs text-muted-foreground">
          {guessed ? "Guessed from your email. Change it if it's wrong. " : ""}
          It lets us use your school&apos;s grading rules and classmates&apos; course setups.
        </p>
      </div>
      <input ref={tz} type="hidden" name="timezone" />
      {state && !state.ok && <p className="text-sm text-destructive">{state.message}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : "Continue"}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 2. School site

function Connect({
  demo,
  platform,
  setPlatform,
  connected,
  institutionKnown,
  onDone,
  onByHand,
}: {
  demo: boolean;
  platform: PlatformId;
  setPlatform: (p: PlatformId) => void;
  connected: boolean;
  /** The school that already told us it uses Canvas, so the question is skipped. */
  institutionKnown: string | null;
  onDone: () => void;
  onByHand: () => void;
}) {
  const [demoNote, setDemoNote] = useState(false);
  const [state, action, pending] = useActionState(saveCanvasConnection, null as SaveConnectionResult | null);
  const [retrying, startRetry] = useAsyncPending();
  const [retryError, setRetryError] = useState<string | null>(null);
  const guide = platformGuide(platform);

  const fired = useRef(false);
  useEffect(() => {
    if (state?.ok && !fired.current) {
      fired.current = true;
      onDone();
    }
  }, [state, onDone]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (demo) {
      setDemoNote(true);
      return;
    }
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  const retry = () =>
    startRetry(async () => {
      setRetryError(null);
      const r = await syncNow();
      if (r.ok) onDone();
      else setRetryError(r.message);
    });

  // Saved, but the first look at the link failed: the link is kept, so offer a second try or the way around it.
  const savedButFailed = state && !state.ok && state.saved;

  return (
    <div className="space-y-5">
      <Heading title="Connect your school site" sub="One link brings in every course and due date for this term." />
      {connected && !state && (
        <p className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
          <Check className="size-4 text-primary" aria-hidden /> Your school site is already connected.
          <button
            type="button"
            onClick={onDone}
            className="ml-auto font-medium text-primary underline-offset-4 hover:underline"
          >
            Continue
          </button>
        </p>
      )}
      {institutionKnown ? (
        <p className="text-sm font-medium">{institutionKnown} uses Canvas.</p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm font-medium">Which site does your school use?</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Your school site">
            {PLATFORMS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={p.id === platform}
                onClick={() => setPlatform(p.id)}
                className={cn(
                  "min-h-9 rounded-full border px-3.5 py-1.5 text-sm",
                  p.id === platform ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <ol className="list-decimal space-y-1.5 pl-5 text-sm">
        {guide.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <form onSubmit={submit} className="space-y-3">
        <input type="hidden" name="platform" value={platform} />
        <div className="space-y-1.5">
          <Label htmlFor="ob-feed">Your calendar link</Label>
          <Input
            id="ob-feed"
            name="feedUrl"
            inputMode="url"
            autoComplete="off"
            placeholder={guide.example}
            className="font-mono text-xs"
          />
        </div>
        {state && !state.ok && !state.saved && <p className="text-sm text-destructive">{state.message}</p>}
        {savedButFailed && (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-amber-600/40 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
          >
            <p className="font-medium">We saved your link but couldn&apos;t read it just now.</p>
            <p>
              Your school&apos;s site may be slow. Try again, or add your courses by hand and we&apos;ll keep checking
              the link.
            </p>
            {retryError && <p className="text-destructive">{retryError}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={retry} disabled={retrying}>
                {retrying && <Loader2 className="size-4 animate-spin" aria-hidden />} Try again
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={onByHand}>
                Add courses by hand
              </Button>
            </div>
          </div>
        )}
        {demoNote && (
          <p role="status" className="text-sm text-muted-foreground">
            This is the demo, so connecting a school site is switched off. In your own account this brings in your
            courses and due dates. Try &ldquo;Add courses by hand&rdquo; below.
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Connecting
            </>
          ) : (
            "Connect"
          )}
        </Button>
      </form>
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm">
        <button type="button" onClick={onByHand} className="text-primary underline-offset-4 hover:underline">
          No school site? Add courses by hand
        </button>
        {/* A plain link: it starts a demo, so it must not be prefetched. Not shown inside the demo itself. */}
        {!demo && (
          <a href="/demo?peek=1" className="text-muted-foreground underline-offset-4 hover:underline">
            See a demo first
          </a>
        )}
      </div>
    </div>
  );
}

/** A pending flag around one async call (the Connect screen's Try again). */
function useAsyncPending() {
  const [pending, setPending] = useState(false);
  const start = (fn: () => Promise<void>) => {
    setPending(true);
    void fn().finally(() => setPending(false));
  };
  return [pending, start] as const;
}

// ---------------------------------------------------------------------------
// 3. Courses

function Courses({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [data, setData] = useState<SetupCourses | null>(null);
  const [handled, setHandled] = useState<Record<string, "used" | "no">>({});
  const [byHand, setByHand] = useState(false);
  const load = useCallback(() => {
    void getSetupCourses().then(setData);
  }, []);
  useEffect(load, [load]);

  if (!data)
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Looking for your courses…
      </p>
    );

  if (data.found.length > 0)
    return (
      <div className="space-y-5">
        <Heading
          title={`We found ${data.found.length} course${data.found.length === 1 ? "" : "s"}`}
          sub="Untick anything that isn't a class you're taking this term."
        />
        <FoundCourses found={data.found} onAdded={load} />
      </div>
    );

  if (data.courses.length === 0 || byHand)
    return (
      <ByHand
        onDone={() => {
          setByHand(false);
          load();
        }}
        onBack={data.courses.length === 0 ? onBack : () => setByHand(false)}
      />
    );

  const offers = data.offers.filter((o) => !handled[o.courseId]);
  return (
    <div className="space-y-5">
      <Heading
        title="Your courses are in"
        sub={`${data.courses.length} course${data.courses.length === 1 ? "" : "s"}${
          data.dueDates > 0 ? ` and ${data.dueDates} due date${data.dueDates === 1 ? "" : "s"}` : ""
        }. Change names, credits and goals any time in Gradebook.`}
      />
      <ul className="divide-y rounded-xl border bg-card text-sm">
        {data.courses.map((c) => (
          <li key={c.id} className="flex items-baseline gap-2 px-4 py-2.5">
            <span className="font-medium">{c.code}</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{c.name}</span>
            {handled[c.id] === "used" && (
              <span className="text-xs font-medium text-primary">Classmate&apos;s setup</span>
            )}
          </li>
        ))}
      </ul>
      {offers.map((o) => (
        <ClassmateOffer
          key={o.courseId}
          code={o.code}
          summary={o.summary}
          confirmed={o.confirmed}
          onUse={async () => {
            const r = await takeClassmateSetup(o.courseId);
            setHandled((h) => ({ ...h, [o.courseId]: r.ok ? "used" : "no" }));
          }}
          onSkip={() => setHandled((h) => ({ ...h, [o.courseId]: "no" }))}
        />
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setByHand(true)}
          className="text-sm text-primary underline-offset-4 hover:underline"
        >
          Add another course by hand
        </button>
        <Button type="button" size="lg" onClick={onNext}>
          Continue
        </Button>
      </div>
    </div>
  );
}

function ClassmateOffer({
  code,
  summary,
  confirmed,
  onUse,
  onSkip,
}: {
  code: string;
  summary: string;
  confirmed: number;
  onUse: () => Promise<void>;
  onSkip: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-3 rounded-xl border border-primary/25 bg-accent p-4">
      <div>
        <p className="font-medium">
          {confirmed > 1 ? `${confirmed} classmates` : "A classmate"} already set up {code} for this term.
        </p>
        <p className="text-sm text-muted-foreground">
          Use their grading breakdown so you don&apos;t need that syllabus: {summary}.
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onUse().finally(() => setBusy(false));
          }}
        >
          Use it
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onSkip} disabled={busy}>
          No thanks
        </Button>
      </div>
    </div>
  );
}

function ByHand({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [state, action, pending] = useActionState(addCourseByHand, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [added, setAdded] = useState<string[]>([]);
  const lastName = useRef("");
  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      setAdded((a) => [...a, lastName.current]);
    }
  }, [state]);
  return (
    <div className="space-y-5">
      <Heading
        title="Add your courses"
        sub="One at a time. On the next screens you can bring in your current grades and add your syllabi."
      />
      <form
        ref={formRef}
        action={action}
        onSubmit={(e) => {
          const n = new FormData(e.currentTarget).get("name");
          lastName.current = typeof n === "string" ? n.trim() : "";
        }}
        className="space-y-3"
      >
        <div className="space-y-1.5">
          <Label htmlFor="ob-name">Course name</Label>
          <Input id="ob-name" name="name" placeholder="Organic Chemistry I" required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ob-code">Code (optional)</Label>
            <Input id="ob-code" name="code" placeholder="CHEM 201" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ob-credits">Credits (optional)</Label>
            <Input id="ob-credits" name="credits" inputMode="numeric" placeholder="3" />
          </div>
        </div>
        {state && !state.ok && <p className="text-sm text-destructive">{state.message}</p>}
        <Button type="submit" variant="outline" className="w-full" disabled={pending}>
          Add course
        </Button>
      </form>
      {added.length > 0 && (
        <ul className="space-y-1 text-sm">
          {added.map((n, i) => (
            <li key={i} className="flex items-center gap-2">
              <Check className="size-4 text-primary" aria-hidden /> {n}
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="text-sm text-muted-foreground hover:text-foreground">
          Back
        </button>
        <Button type="button" size="lg" onClick={onDone} disabled={added.length === 0}>
          Continue
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Your files: syllabi, transcript, school documents; then (Canvas) scores

function YourFiles({ aiReady, busy, onFinish }: { aiReady: boolean; busy: boolean; onFinish: () => void }) {
  return (
    <div className="space-y-5">
      <Heading
        title="Teach your Advisor"
        optional
        sub="Drop your syllabi, your transcript and your school's handbook or policies. We read each one, tell them apart, and your Advisor answers from them. You check anything before it counts."
      />
      {aiReady ? (
        <SetupDrop />
      ) : (
        <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
          Reading files isn&apos;t switched on for this site yet. You can type each course&apos;s breakdown in Gradebook
          instead.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" size="lg" onClick={onFinish} disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : "Open my Advisor"}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Your grades: a screenshot of the Grades page, one course at a time

function YourGrades({
  aiReady,
  canvas,
  scoresConnected,
  onNext,
  onBack,
}: {
  aiReady: boolean;
  canvas: boolean;
  scoresConnected: boolean;
  onNext: () => void;
  onBack: () => void;
}) {
  const [courses, setCourses] = useState<ScoreCourse[] | null>(null);
  useEffect(() => {
    void getSetupCourses().then((d) => setCourses(d.courses));
  }, []);
  return (
    <div className="space-y-5">
      <Heading
        title="Your current grades"
        optional
        sub="Open Canvas, go to Grades, and take a screenshot. About a minute per course. No Canvas key needed, and you check every score before it counts."
      />
      {courses === null ? (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading your courses…
        </p>
      ) : (
        <ScoresByCourse courses={courses} pictures={aiReady} inSetup />
      )}
      {canvas && <ScoresBlock connected={scoresConnected} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="text-sm text-muted-foreground hover:text-foreground">
          Back
        </button>
        <Button type="button" size="lg" onClick={onNext}>
          Continue
        </Button>
      </div>
    </div>
  );
}

type Row = { key: string; file: string } & (
  | { kind: "reading" }
  | { kind: "error"; message: string }
  | { kind: "card"; card: SetupSyllabusCard; busy?: boolean; review?: string; note?: string }
  | { kind: "transcript"; importId: string }
  | { kind: "added"; text: string }
);

function SetupDrop() {
  const [rows, setRows] = useState<Row[]>([]);
  const [courses, setCourses] = useState<{ id: string; code: string; name: string }[]>([]);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void getSetupCourses().then((d) => setCourses(d.courses));
  }, []);

  const update = (key: string, row: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? ({ ...r, ...row } as Row) : r)));

  const take = async (files: File[]) => {
    const pdfs = files.filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    const added = pdfs.map((f, i) => ({ key: `${Date.now()}-${i}`, file: f.name, kind: "reading" as const }));
    setRows((rs) => [...rs, ...added]);
    // One at a time: each reading is a call to the AI, and the site counts them.
    for (const [i, f] of pdfs.entries()) {
      const fd = new FormData();
      fd.set("file", f);
      fd.set("quiet", "1");
      let r: Awaited<ReturnType<typeof addFile>>;
      try {
        r = await addFile(fd);
      } catch {
        update(added[i].key, { kind: "error", message: "That didn't go through. Try again." });
        continue;
      }
      if (!r.ok) update(added[i].key, { kind: "error", message: r.message });
      else if (r.kind === "syllabus") update(added[i].key, { kind: "card", card: r.card });
      else if (r.kind === "transcript") update(added[i].key, { kind: "transcript", importId: r.importId });
      else if (r.kind === "progress")
        update(added[i].key, { kind: "added", text: "Added. See your requirements in Gradebook → Degree." });
      else
        update(added[i].key, {
          kind: "added",
          text:
            r.status === "ready"
              ? "Added. Your Advisor can use it now."
              : "Added, but it's a scan with no text yet. Open Files later to read it.",
        });
    }
  };

  const confirm = async (row: Extract<Row, { kind: "card" }>) => {
    update(row.key, { busy: true });
    const r = await confirmSetupSyllabus(row.card.docId);
    if ("error" in r) update(row.key, { busy: false, note: r.error, review: r.review });
    else update(row.key, { busy: false, card: r });
  };
  const file = async (row: Extract<Row, { kind: "card" }>, courseId: string) => {
    if (!courseId) return;
    update(row.key, { busy: true });
    const r = await fileSetupSyllabus(row.card.docId, courseId);
    if ("error" in r) update(row.key, { busy: false, note: r.error });
    else update(row.key, { busy: false, card: r });
  };

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void take([...e.dataTransfer.files]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-center text-sm",
          dragging ? "border-primary bg-primary/5" : "border-primary/30 bg-accent/50 hover:bg-accent",
        )}
      >
        <FileText className="size-6 text-primary" aria-hidden />
        <span className="font-medium">Drop your PDFs here, or click to choose</span>
        <span className="text-xs text-muted-foreground">
          Syllabi, your transcript, school handbook or policies. Several at once is fine.
        </span>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            void take([...(e.currentTarget.files ?? [])]);
            e.currentTarget.value = "";
          }}
        />
      </label>
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.key} className="rounded-xl border bg-card p-3 text-sm">
              {r.kind === "reading" && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Reading {r.file}…
                </p>
              )}
              {r.kind === "error" && (
                <p className="text-destructive">
                  {r.file}: {r.message}
                </p>
              )}
              {r.kind === "card" && <SyllabusCardRow row={r} courses={courses} onConfirm={confirm} onFile={file} />}
              {r.kind === "transcript" && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="font-medium">Transcript read.</span>{" "}
                    <span className="text-muted-foreground">{r.file}. Check it to fill in your past semesters.</span>
                  </span>
                  {/* The check is its own page, so the setup is finished first. */}
                  <a
                    href={`/transcript/${r.importId}`}
                    onClick={() => void finishOnboarding()}
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    Open the check
                  </a>
                </p>
              )}
              {r.kind === "added" && (
                <p>
                  <span className="font-medium">{r.file}</span> <span className="text-muted-foreground">{r.text}</span>
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SyllabusCardRow({
  row,
  courses,
  onConfirm,
  onFile,
}: {
  row: Extract<Row, { kind: "card" }>;
  courses: { id: string; code: string; name: string }[];
  onConfirm: (row: Extract<Row, { kind: "card" }>) => void;
  onFile: (row: Extract<Row, { kind: "card" }>, courseId: string) => void;
}) {
  const c = row.card;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1 basis-64 space-y-0.5">
        <p className="font-medium">
          {c.state === "pick"
            ? "Which course is this?"
            : c.state === "failed"
              ? "Couldn't read this one"
              : c.courseCode}
          {c.state === "read" && <span className="ml-2 text-xs font-normal text-muted-foreground">matched</span>}
        </p>
        <p className="text-muted-foreground">{c.summary}</p>
        <p className="truncate text-xs text-muted-foreground">{c.file}</p>
        {row.note && <p className="text-xs text-amber-700 dark:text-amber-300">{row.note}</p>}
      </div>
      {c.state === "read" && !row.review && (
        <div className="flex gap-2">
          <Button type="button" size="sm" disabled={row.busy} onClick={() => onConfirm(row)}>
            {row.busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Looks right
          </Button>
          <a href={`/syllabus/${c.docId}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
            Fix
          </a>
        </div>
      )}
      {row.review && (
        <a href={row.review} className={buttonVariants({ size: "sm", variant: "outline" })}>
          Open the full check
        </a>
      )}
      {c.state === "pick" && (
        <select
          aria-label={`Course for ${c.file}`}
          className={cn(nativeSelectClass, "w-48")}
          defaultValue=""
          disabled={row.busy}
          onChange={(e) => onFile(row, e.currentTarget.value)}
        >
          <option value="" disabled>
            Pick a course
          </option>
          {courses.map((o) => (
            <option key={o.id} value={o.id}>
              {o.code}
            </option>
          ))}
        </select>
      )}
      {c.state === "failed" && (
        <a href={`/syllabus/${c.docId}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
          Try again
        </a>
      )}
      {c.state === "saved" && (
        <span className="flex items-center gap-1 text-sm font-medium text-primary">
          <Check className="size-4" aria-hidden /> Saved
        </span>
      )}
    </div>
  );
}

function ScoresBlock({ connected }: { connected: boolean }) {
  const [state, action, pending] = useActionState(saveCanvasConnection, null as SaveConnectionResult | null);
  // Saving refreshes the page, so `connected` turns true even when the key didn't work: this try decides.
  const done = state ? state.ok : connected;
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  if (done)
    return (
      <p className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm">
        <Check className="size-4 text-primary" aria-hidden /> Your Canvas scores come in by themselves.
      </p>
    );
  return (
    <details className="group rounded-xl border bg-card p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
        <span>
          <span className="block font-medium">Or have scores come in by themselves</span>
          <span className="block text-xs text-muted-foreground">
            Canvas only · optional · about 2 minutes. With a Canvas key you don&apos;t paste again when new scores post.
          </span>
        </span>
        <span className="text-xl text-primary group-open:hidden" aria-hidden>
          +
        </span>
        <span className="hidden text-xl text-primary group-open:inline" aria-hidden>
          −
        </span>
      </summary>
      <form onSubmit={submit} className="mt-4 space-y-3" autoComplete="off">
        <CanvasKeySteps />
        <input type="hidden" name="platform" value="canvas" />
        <div className="space-y-1.5">
          <Label htmlFor="ob-key">Canvas key</Label>
          <SecretInput id="ob-key" name="token" placeholder="Paste the code from Canvas" />
          <p className="text-xs text-muted-foreground">
            We only use it to read your scores and how each course is graded. It&apos;s stored encrypted, and you can
            remove it any time. Some schools switch this off; if you can&apos;t find the button, skip it.
          </p>
        </div>
        {state && !state.ok && <p className="text-sm text-destructive">{state.message}</p>}
        <Button type="submit" variant="outline" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} Connect scores
        </Button>
      </form>
    </details>
  );
}

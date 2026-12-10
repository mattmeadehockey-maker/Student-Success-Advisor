"use client";

import { Check, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { saveCanvasConnection, type SaveConnectionResult } from "@/features/data/canvas/actions";
import { PLATFORMS, platformGuide, type PlatformId } from "@/features/data/canvas/platforms";
import {
  addCourseByHand,
  finishOnboarding,
  getOnboardingSummary,
  saveWelcomeAnswers,
} from "@/features/home/onboarding-actions";
import type { OnboardingSummary } from "@/features/home/lib/onboarding";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

type Step = 0 | 1 | 2;
const STEP_NAMES = ["About you", "Connect", "Done"] as const;

/** The quick setup for a new account: three screens over the app, each with Skip. */
export function OnboardingWizard({
  firstName,
  lastName,
  school,
  guessedSchool = "",
  demo = false,
}: {
  firstName: string;
  lastName: string;
  school: string;
  /** What the email address suggests, used when no school is saved yet. */
  guessedSchool?: string;
  /** In a demo, pasting a link is switched off (it would reach a real course site). */
  demo?: boolean;
}) {
  const [step, setStep] = useState<Step>(0);
  const [summary, setSummary] = useState<OnboardingSummary | null>(null);
  const [closing, setClosing] = useState(false);
  const router = useRouter();

  const leave = () => {
    setClosing(true);
    startTransition(async () => {
      await finishOnboarding();
    });
  };
  /** Finishes the setup, then opens a page (the syllabus or transcript upload). */
  const leaveTo = (href: string) => {
    setClosing(true);
    startTransition(async () => {
      await finishOnboarding();
      router.push(href);
    });
  };
  const toDone = async () => {
    setSummary(await getOnboardingSummary());
    setStep(2);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background" role="dialog" aria-label="Quick setup">
      <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-5 py-6">
        <div className="flex items-center justify-between gap-3">
          <ol className="flex flex-1 gap-1.5" aria-label="Progress">
            {STEP_NAMES.map((n, i) => (
              <li key={n} className="flex-1" aria-current={i === step ? "step" : undefined}>
                <div className={cn("h-1.5 rounded-full", i <= step ? "bg-primary" : "bg-muted")} />
                <span className="sr-only">{n}</span>
              </li>
            ))}
          </ol>
          {step < 2 && (
            <button
              type="button"
              disabled={closing}
              onClick={leave}
              className="shrink-0 text-sm text-muted-foreground hover:text-foreground"
            >
              Skip for now
            </button>
          )}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Step {step + 1} of 3 · {STEP_NAMES[step]}
        </p>

        <div className="flex flex-1 flex-col justify-center py-8">
          {step === 0 && (
            <Welcome
              firstName={firstName}
              lastName={lastName}
              school={school || guessedSchool}
              guessed={!school && !!guessedSchool}
              onNext={() => setStep(1)}
            />
          )}
          {step === 1 && <Connect onDone={toDone} demo={demo} />}
          {step === 2 && <Finished summary={summary} busy={closing} onOpen={leave} onGo={leaveTo} />}
        </div>
      </div>
    </div>
  );
}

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
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Welcome. Let&apos;s get you set up.</h1>
        <p className="mt-2 text-muted-foreground">Two minutes, and your grades and due dates are in one place.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ob-first">First name</Label>
          <Input id="ob-first" name="firstName" defaultValue={firstName} autoComplete="given-name" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ob-last">Last name</Label>
          <Input id="ob-last" name="lastName" defaultValue={lastName} autoComplete="family-name" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ob-school">School</Label>
        <Input id="ob-school" name="school" defaultValue={school} placeholder="Where you study (optional)" />
        {guessed && (
          <p className="text-xs text-muted-foreground">Guessed from your email. Change it if it&apos;s wrong.</p>
        )}
      </div>
      <input ref={tz} type="hidden" name="timezone" />
      {state && !state.ok && <p className="text-sm text-destructive">{state.message}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : "Continue"}
      </Button>
    </form>
  );
}

function Connect({ onDone, demo }: { onDone: () => void; demo: boolean }) {
  const [demoNote, setDemoNote] = useState(false);
  const [platform, setPlatform] = useState<PlatformId>("canvas");
  const [manual, setManual] = useState(false);
  const [state, action, pending] = useActionState(saveCanvasConnection, null as SaveConnectionResult | null);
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

  if (manual) return <ByHand onBack={() => setManual(false)} onDone={onDone} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Connect your course site</h1>
        <p className="mt-2 text-muted-foreground">
          Paste the calendar link from your course site and every course and due date comes in.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          The link covers this term only. Earlier terms and their final grades come from your transcript, which you can
          add later.
        </p>
      </div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Your course site">
        {PLATFORMS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={p.id === platform}
            onClick={() => setPlatform(p.id)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm",
              p.id === platform ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm">
        {guide.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <form onSubmit={submit} className="space-y-3">
        <input type="hidden" name="platform" value={platform} />
        <div className="space-y-1.5">
          <Label htmlFor="ob-feed">Calendar link</Label>
          <Input
            id="ob-feed"
            name="feedUrl"
            inputMode="url"
            autoComplete="off"
            placeholder={guide.example}
            className="font-mono text-xs"
          />
        </div>
        {state && !state.ok && <p className="text-sm text-destructive">{state.message}</p>}
        {demoNote && (
          <p role="status" className="text-sm text-muted-foreground">
            This is the demo, so linking a course site is switched off. In your own account this brings in your courses
            and due dates. Try &ldquo;I&apos;ll add my courses by hand&rdquo; below.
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
        <button
          type="button"
          onClick={() => setManual(true)}
          className="text-primary underline-offset-4 hover:underline"
        >
          I&apos;ll add my courses by hand
        </button>
        {/* A plain link: it starts a demo, so it must not be prefetched. */}
        <a href="/demo?peek=1" className="text-muted-foreground underline-offset-4 hover:underline">
          Look around a demo first
        </a>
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
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Add your courses</h1>
        <p className="mt-2 text-muted-foreground">
          One at a time. You can type in grades as you get them, or add a syllabus later.
        </p>
      </div>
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

function Finished({
  summary,
  busy,
  onOpen,
  onGo,
}: {
  summary: OnboardingSummary | null;
  busy: boolean;
  onOpen: () => void;
  onGo: (href: string) => void;
}) {
  const n = summary?.courses.length ?? 0;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          {summary === null ? "One moment…" : n > 0 ? "You're all set." : "You're connected."}
        </h1>
        {summary && (
          <p className="mt-2 text-muted-foreground">
            {n > 0
              ? `We found ${n} course${n === 1 ? "" : "s"}${summary.dueDates > 0 ? ` and ${summary.dueDates} due date${summary.dueDates === 1 ? "" : "s"}` : ""}.`
              : "Your courses show up after the first sync, usually within a minute."}
          </p>
        )}
      </div>
      {summary && n > 0 && (
        <ul className="divide-y rounded-lg border bg-card text-sm">
          {summary.courses.slice(0, 8).map((c) => (
            <li key={c.code + c.name} className="flex items-baseline gap-2 px-4 py-2.5">
              <span className="font-medium">{c.code}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{c.name}</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => onGo(`/settings/uploads?course=${c.id}#upload`)}
                className="shrink-0 text-xs text-primary underline-offset-4 hover:underline"
              >
                Add syllabus
              </button>
            </li>
          ))}
        </ul>
      )}
      {summary && (
        <p className="text-sm text-muted-foreground">
          A syllabus makes every grade exact (weights, dropped scores, exam dates). Optional, and you can do it any
          time.{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => onGo("/settings/uploads#upload")}
            className="text-primary underline-offset-4 hover:underline"
          >
            Add your transcript
          </button>{" "}
          to bring in earlier semesters.
        </p>
      )}
      <Button type="button" size="lg" className="w-full" onClick={onOpen} disabled={busy || summary === null}>
        Open my Advisor
      </Button>
    </div>
  );
}

"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { SecretInput } from "@/shared/ui/secret-input";
import { Label } from "@/shared/ui/label";
import type { ActionResult } from "@/features/courses/actions";
import {
  removeCanvasConnection,
  saveCanvasConnection,
  type SaveConnectionResult,
} from "@/features/data/canvas/actions";
import { CanvasKeySteps } from "@/features/data/canvas/components/canvas-key-steps";
import { cn } from "@/shared/lib/utils";
import { PLATFORMS, platformGuide, type PlatformId } from "@/features/data/canvas/platforms";

export interface CanvasConnectionView {
  source: "settings" | "env" | "none";
  platform: PlatformId;
  siteHost: string | null;
  tokenSet: boolean;
  feedSet: boolean;
  feedHost: string | null;
}

/**
 * Pick your course site, follow its steps to find the calendar feed link, and paste it. Canvas can also take an
 * address and an access token (for scores). What is saved is never sent back to the page (only whether each
 * piece is set), so a field is empty until you replace it.
 */
export function CanvasConnectionForm({ view }: { view: CanvasConnectionView }) {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(saveCanvasConnection, null as SaveConnectionResult | null);
  const [removing, startRemove] = useTransition();
  const [removed, setRemoved] = useState<ActionResult | null>(null);
  const [platform, setPlatform] = useState<PlatformId>(view.platform);
  const guide = platformGuide(platform);
  const isCanvas = platform === "canvas";

  // Submit without React's form reset, so a link with a typo stays in the box to be fixed.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setRemoved(null);
    startTransition(() => action(fd));
  };

  // Clear the boxes once a save went through, so a pasted link doesn't linger on screen.
  useEffect(() => {
    if (state?.saved) formRef.current?.reset();
  }, [state]);

  const remove = (part: "baseUrl" | "token" | "icsUrl" | "all") =>
    startRemove(async () => {
      setRemoved(await removeCanvasConnection(part));
    });

  const any = view.feedSet || view.tokenSet || !!view.siteHost;
  const busy = pending || removing;

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4" aria-busy={busy} autoComplete="off">
      {view.source === "env" && (
        <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          These are using the values in <code>.env.local</code>. Paste anything below and save to move your connection
          into the app; you can then delete the Canvas lines from <code>.env.local</code>.
        </p>
      )}

      <fieldset className="space-y-2" disabled={busy}>
        <legend className="mb-1 text-sm font-medium">1. Which site does your school use?</legend>
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((p) => (
            <label
              key={p.id}
              className={cn(
                "cursor-pointer rounded-md border px-3 py-1.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                platform === p.id ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted",
              )}
            >
              <input
                type="radio"
                name="platform"
                value={p.id}
                checked={platform === p.id}
                onChange={() => setPlatform(p.id)}
                className="sr-only"
              />
              {p.label}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{guide.tagline}</p>
      </fieldset>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">2. Find your calendar link</h3>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          {guide.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground">
          It looks like <code className="break-all">{guide.example}</code>. {guide.gets}
        </p>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer underline-offset-4 hover:underline">
            Can&apos;t find it or it fails?
          </summary>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {guide.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </details>
      </div>

      <Field
        id={`${uid}-feed`}
        name="feedUrl"
        label="3. Paste the link here"
        set={view.feedSet}
        setLabel={view.feedHost ? `Saved (${view.feedHost})` : "Saved"}
        onRemove={() => remove("icsUrl")}
        busy={busy}
        placeholder={view.feedSet ? "Paste a new link to replace it" : guide.example}
        help="We read your courses and due dates from this link. It is stored encrypted and never shown again."
      />

      {isCanvas && (
        <details className="rounded-md border px-3 py-2" open={view.tokenSet || !!view.siteHost}>
          <summary className="cursor-pointer text-sm font-medium">Bring in your scores too (optional)</summary>
          <div className="mt-3 space-y-4">
            <p className="text-xs text-muted-foreground">
              About two minutes. Without it, paste your Grades page or upload a screenshot of it on a course&apos;s
              Assignments tab. Some schools switch this off; if you can&apos;t find the button, skip it.
            </p>
            <CanvasKeySteps />
            <Field
              id={`${uid}-token`}
              name="token"
              label="Canvas key"
              secret
              set={view.tokenSet}
              setLabel="Saved"
              onRemove={() => remove("token")}
              busy={busy}
              placeholder={view.tokenSet ? "Paste a new code to replace it" : "Paste the code from Canvas"}
              help="We only use it to read your scores and how each course is graded. It's stored encrypted; remove it here any time."
            />
            {(!view.feedSet || !!view.siteHost) && (
              <Field
                id={`${uid}-site`}
                name="siteUrl"
                label="Your Canvas web address"
                set={!!view.siteHost}
                setLabel={view.siteHost ? `Saved (${view.siteHost})` : "Saved"}
                onRemove={() => remove("baseUrl")}
                busy={busy}
                placeholder={view.siteHost ? "Paste a new address to replace it" : "https://yourschool.instructure.com"}
                help="Only needed if you didn't paste a calendar link above. Copy it from your browser's address bar while you're in Canvas."
              />
            )}
          </div>
        </details>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={busy}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {pending ? "Saving and checking…" : "Save"}
        </Button>
        {any && (
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => remove("all")}>
            Disconnect
          </Button>
        )}
        <Message result={pending ? null : (removed ?? state)} />
      </div>
      <p className="text-xs text-muted-foreground">
        Saved links and keys are encrypted and never shown here again. Leave a box empty to keep what is saved.
      </p>
    </form>
  );
}

function Message({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  return (
    <span
      role={result.ok ? "status" : "alert"}
      className={cn("text-xs", result.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}
    >
      {result.message}
    </span>
  );
}

function Field({
  id,
  name,
  label,
  help,
  placeholder,
  secret,
  set,
  setLabel,
  onRemove,
  busy,
}: {
  id: string;
  name: string;
  label: string;
  help: React.ReactNode;
  placeholder: string;
  secret?: boolean;
  set: boolean;
  setLabel: string;
  onRemove: () => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <Label htmlFor={id}>{label}</Label>
        {set && (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-3.5" aria-hidden /> {setLabel}
          </span>
        )}
        {set && (
          <button
            type="button"
            onClick={onRemove}
            disabled={busy}
            className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground disabled:opacity-50"
          >
            Remove
          </button>
        )}
      </div>
      {secret ? (
        <SecretInput id={id} name={name} placeholder={placeholder} disabled={busy} maxLength={2000} />
      ) : (
        <Input
          id={id}
          name={name}
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          disabled={busy}
          maxLength={2000}
        />
      )}
      <p className="text-xs text-muted-foreground">{help}</p>
    </div>
  );
}

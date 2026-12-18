"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { beginMfaSetup, confirmMfaSetup, turnOffMfa, verifySecondStep, type MfaState } from "./mfa-actions";

function submitKeepingValues(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}

const Problem = ({ text }: { text?: string }) =>
  text ? (
    <p role="alert" className="text-sm text-destructive">
      {text}
    </p>
  ) : null;

/** The second step on the sign-in page. */
export function SecondStepForm() {
  const [state, action, pending] = useActionState<MfaState, FormData>(verifySecondStep, null);
  return (
    <form action={action} onSubmit={submitKeepingValues(action)} className="space-y-4" aria-busy={pending}>
      <div className="space-y-1.5">
        <Label htmlFor="code">Code from your authenticator app</Label>
        <Input
          id="code"
          name="code"
          required
          autoFocus
          autoComplete="one-time-code"
          inputMode="text"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="123456"
        />
        <p className="text-xs text-muted-foreground">Lost your phone? Type one of your recovery codes instead.</p>
      </div>
      <Problem text={state?.message} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Checking…" : "Sign in"}
      </Button>
    </form>
  );
}

/** Settings → You, for the site owner: set up, confirm, or turn off. */
export function MfaPanel({
  status,
  secret,
  uri,
  codesLeft,
}: {
  status: "off" | "pending" | "on";
  secret: string | null;
  uri: string | null;
  codesLeft: number;
}) {
  const [confirmed, confirm, confirming] = useActionState<MfaState, FormData>(confirmMfaSetup, null);
  const [off, turnOff, turningOff] = useActionState<MfaState, FormData>(turnOffMfa, null);

  // Recovery codes are shown once, right after the first code is accepted, and stay on screen until the page is left.
  if (confirmed?.codes)
    return (
      <div className="space-y-3 text-sm">
        <p role="status" className="font-medium text-emerald-700 dark:text-emerald-400">
          Two-step sign-in is on.
        </p>
        <p>
          Save these recovery codes somewhere safe, such as your password manager. Each works once if you lose your
          phone. They are not shown again.
        </p>
        <ul className="grid grid-cols-2 gap-1 rounded-md border bg-muted/40 p-3 font-mono text-sm">
          {confirmed.codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
    );

  if (status === "on")
    return (
      <form action={turnOff} onSubmit={submitKeepingValues(turnOff)} className="space-y-3" aria-busy={turningOff}>
        <p className="text-sm">
          Two-step sign-in is <strong>on</strong>. {codesLeft} recovery code{codesLeft === 1 ? "" : "s"} left.
        </p>
        <p className="text-xs text-muted-foreground">To turn it off, enter your password and a current code.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="mfa-off-password">Password</Label>
            <Input
              id="mfa-off-password"
              name="currentPassword"
              type="password"
              required
              autoComplete="current-password"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mfa-off-code">Code</Label>
            <Input id="mfa-off-code" name="code" required autoComplete="one-time-code" spellCheck={false} />
          </div>
        </div>
        <Problem text={off?.message && off.message !== "Two-step sign-in is off." ? off.message : undefined} />
        <Button type="submit" variant="outline" disabled={turningOff}>
          Turn off two-step sign-in
        </Button>
      </form>
    );

  if (status === "pending" && secret)
    return (
      <form action={confirm} onSubmit={submitKeepingValues(confirm)} className="space-y-3" aria-busy={confirming}>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>
            In an authenticator app (Microsoft Authenticator, Google Authenticator, 1Password and others), add an
            account by <strong>entering a setup key</strong>.
          </li>
          <li>
            Key:{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm break-all">
              {secret.match(/.{1,4}/g)?.join(" ")}
            </code>{" "}
            (time based). On a phone with the app installed you can also{" "}
            <a href={uri ?? "#"} className="underline underline-offset-4">
              open the setup link
            </a>
            .
          </li>
          <li>Type the 6-digit code the app shows.</li>
        </ol>
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="mfa-code">6-digit code</Label>
          <Input
            id="mfa-code"
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
          />
        </div>
        <Problem text={confirmed?.message} />
        <Button type="submit" disabled={confirming}>
          Confirm and turn on
        </Button>
      </form>
    );

  return (
    <form action={() => startTransition(() => void beginMfaSetup())} className="space-y-3">
      <p className="text-sm">
        Two-step sign-in is <strong>off</strong>. Turn it on so a stolen password alone can&apos;t open the owner pages.
      </p>
      <Button type="submit">Set up two-step sign-in</Button>
    </form>
  );
}

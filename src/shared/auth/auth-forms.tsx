"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { signIn, signUp, type AuthState } from "@/shared/auth/actions";
import { PASSWORD_MIN } from "@/shared/auth/validate";

/** Submits without React's automatic form reset, so a mistake doesn't wipe what was typed. */
function submitWithoutReset(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}

function Field({
  id,
  label,
  error,
  hint,
  ...input
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
} & Omit<React.ComponentProps<"input">, "id">) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        {...input}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A password box with a Show / Hide button, so nobody needs to type it twice. */
function PasswordField({
  id,
  error,
  hint,
  autoComplete,
}: {
  id: string;
  error?: string;
  hint?: string;
  autoComplete: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Password</Label>
      <div className="relative">
        <Input
          id={id}
          name={id}
          type={shown ? "text" : "password"}
          required
          autoComplete={autoComplete}
          className="pr-16"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SignInForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signIn, null);
  return (
    // `action` is the fallback for a submit before the page's script has loaded: it posts the form instead of putting the
    // email and password in the address bar. Once loaded, onSubmit takes over (and keeps what was typed after an error).
    <form action={action} onSubmit={submitWithoutReset(action)} className="space-y-4" aria-busy={pending}>
      <Field
        id="username"
        label="Email"
        type="email"
        autoComplete="email"
        autoFocus
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={state?.values?.username}
      />
      <PasswordField id="password" autoComplete="current-password" />
      <p className="-mt-2 text-right text-xs">
        <Link
          href="/forgot-password"
          className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Forgot your password?
        </Link>
      </p>
      {state?.message && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/signup" className="font-medium text-foreground underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm({ needsInvite = false, inviteCode }: { needsInvite?: boolean; inviteCode?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signUp, null);
  const f = state?.fields ?? {};
  return (
    // `action` is the fallback for a submit before the page's script has loaded: it posts the form instead of putting the
    // email and password in the address bar. Once loaded, onSubmit takes over (and keeps what was typed after an error).
    <form action={action} onSubmit={submitWithoutReset(action)} className="space-y-4" aria-busy={pending}>
      {needsInvite && (
        <Field
          id="invite"
          label="Invite code"
          error={f.invite}
          hint="The invite link from your school or advising office fills this in. A code works once."
          autoComplete="off"
          defaultValue={inviteCode}
          autoFocus={!inviteCode}
          autoCapitalize="characters"
          spellCheck={false}
        />
      )}
      {!needsInvite && inviteCode && <input type="hidden" name="invite" value={inviteCode} />}
      <Field
        id="email"
        label="Email"
        type="email"
        error={f.email}
        hint="Your school email works best. We'll send a link to confirm it; it can take a minute to arrive."
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus={!needsInvite || Boolean(inviteCode)}
        defaultValue={state?.values?.email}
      />
      <PasswordField
        id="password"
        error={f.password}
        hint={`At least ${PASSWORD_MIN} characters.`}
        autoComplete="new-password"
      />
      {state?.message && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        By creating an account you agree to the{" "}
        <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
          Terms
        </Link>{" "}
        and the{" "}
        <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
          Privacy notice
        </Link>
        .
      </p>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </form>
  );
}

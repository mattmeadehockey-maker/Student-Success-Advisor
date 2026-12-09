"use client";

import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { signIn, signUp, type AuthState } from "@/shared/auth/actions";
import { NAME_MAX, PASSWORD_MIN } from "@/shared/auth/validate";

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

export function SignInForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signIn, null);
  return (
    <form onSubmit={submitWithoutReset(action)} className="space-y-4" aria-busy={pending}>
      <Field
        id="username"
        label="Username"
        autoComplete="username"
        autoFocus
        autoCapitalize="none"
        spellCheck={false}
      />
      <Field id="password" label="Password" type="password" autoComplete="current-password" />
      <p className="-mt-2 text-right text-xs">
        <Link
          href="/forgot-password"
          className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Forgot password or username?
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
    <form onSubmit={submitWithoutReset(action)} className="space-y-4" aria-busy={pending}>
      {needsInvite && (
        <Field
          id="invite"
          label="Invite code"
          error={f.invite}
          hint="A classmate's invite link fills this in, or whoever runs this app can give you one. It works once."
          autoComplete="off"
          defaultValue={inviteCode}
          autoFocus={!inviteCode}
          autoCapitalize="characters"
          spellCheck={false}
        />
      )}
      {!needsInvite && inviteCode && <input type="hidden" name="invite" value={inviteCode} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="firstName"
          label="First name"
          error={f.firstName}
          autoComplete="given-name"
          maxLength={NAME_MAX}
          autoFocus={!needsInvite || Boolean(inviteCode)}
        />
        <Field id="lastName" label="Last name" error={f.lastName} autoComplete="family-name" maxLength={NAME_MAX} />
      </div>
      <Field
        id="username"
        label="Username"
        error={f.username}
        hint="3 to 32 letters, numbers, dots, dashes or underscores. You sign in with this."
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
      />
      <Field
        id="email"
        label="Email"
        type="email"
        error={f.email}
        hint="We'll send a link to confirm it before you can start."
        autoComplete="email"
      />
      <Field
        id="password"
        label="Password"
        type="password"
        error={f.password}
        hint={`At least ${PASSWORD_MIN} characters.`}
        autoComplete="new-password"
      />
      <Field id="confirm" label="Confirm password" type="password" error={f.confirm} autoComplete="new-password" />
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

"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  changeSignupEmail,
  confirmEmail,
  requestPasswordReset,
  resendVerification,
  resetPasswordWithToken,
  type FlowState,
} from "@/shared/auth/email-actions";
import { PASSWORD_MIN } from "@/shared/auth/validate";

function Note({ state }: { state: FlowState }) {
  if (!state) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={state.ok ? "text-sm text-foreground" : "text-sm text-destructive"}
    >
      {state.message}
    </p>
  );
}

const linkClass = "font-medium text-foreground underline underline-offset-4";

/**
 * On /verify-email: send the link again, or fix the address. Sending again waits a minute at first, since the email
 * often just takes a moment and a second one only adds to the wait.
 */
export function VerifyEmailActions({ waitSeconds = 60 }: { waitSeconds?: number }) {
  const [resent, resend, resending] = useActionState<FlowState>(resendVerification, null);
  const [changed, change, changing] = useActionState<FlowState, FormData>(changeSignupEmail, null);
  const [editing, setEditing] = useState(false);
  const [left, setLeft] = useState(waitSeconds);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <div className="space-y-4">
      <form action={resend} className="space-y-2">
        <Button type="submit" variant="outline" className="w-full" disabled={resending || left > 0}>
          {resending ? "Sending…" : left > 0 ? `Didn't get it? Send again in ${left}s` : "Send the link again"}
        </Button>
        <Note state={resent} />
      </form>
      {editing ? (
        <form action={change} className="space-y-2">
          <Label htmlFor="email">Correct email</Label>
          <Input id="email" name="email" type="email" required autoComplete="email" autoFocus />
          <Button type="submit" className="w-full" disabled={changing}>
            {changing ? "Saving…" : "Use this address"}
          </Button>
          <Note state={changed} />
        </form>
      ) : (
        <p className="text-center text-sm text-muted-foreground">
          Wrong address?{" "}
          <button type="button" className={linkClass} onClick={() => setEditing(true)}>
            Change it
          </button>
        </p>
      )}
    </div>
  );
}

/** On /verify: the click that spends the token. */
export function ConfirmEmailForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FlowState, FormData>(confirmEmail, null);
  if (state?.ok)
    return (
      <div className="space-y-4 text-sm">
        <Note state={state} />
        <Link href="/login" className={linkClass}>
          Sign in
        </Link>
      </div>
    );
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Confirming…" : "Confirm my email"}
      </Button>
      <Note state={state} />
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<FlowState, FormData>(requestPasswordReset, null);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" autoFocus />
      </div>
      <Note state={state} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Sending…" : "Email me a reset link"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href="/login" className={linkClass}>
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FlowState, FormData>(resetPasswordWithToken, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div className="space-y-1.5">
        <Label htmlFor="password">New password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="new-password"
          autoFocus
          aria-describedby="password-hint"
        />
        <p id="password-hint" className="text-xs text-muted-foreground">
          At least {PASSWORD_MIN} characters.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm">Confirm new password</Label>
        <Input id="confirm" name="confirm" type="password" required autoComplete="new-password" />
      </div>
      <Note state={state} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Set new password"}
      </Button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { requestPersonalSignin, type PersonalState } from "@/shared/auth/personal-actions";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

export function PersonalSigninForm() {
  const [state, run, pending] = useActionState<PersonalState, FormData>(requestPersonalSignin, null);
  return (
    <form action={run} className="space-y-3">
      <label className="grid gap-1 text-sm">
        Your personal email
        <Input name="email" type="email" required autoComplete="email" />
      </label>
      {state && (
        <p role="status" className={state.ok ? "text-sm" : "text-sm text-destructive"}>
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        Send me a sign-in link
      </Button>
    </form>
  );
}

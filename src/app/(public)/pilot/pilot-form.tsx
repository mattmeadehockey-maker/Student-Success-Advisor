"use client";

import { useActionState } from "react";
import { requestPilot, type PilotState } from "@/shared/pilot/actions";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

function Field({
  id,
  label,
  error,
  required,
  type = "text",
  autoComplete,
}: {
  id: string;
  label: string;
  error?: boolean;
  required?: boolean;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {!required && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </Label>
      <Input
        id={id}
        name={id}
        type={type}
        required={required}
        autoComplete={autoComplete}
        aria-invalid={error || undefined}
      />
    </div>
  );
}

export function PilotForm() {
  const [state, action, pending] = useActionState<PilotState, FormData>(requestPilot, null);
  if (state?.ok)
    return (
      <p role="status" className="rounded-md border bg-card p-4 text-sm">
        {state.message} We read every request and reply within a few days.
      </p>
    );
  return (
    <form action={action} className="space-y-4" aria-busy={pending}>
      <Field id="name" label="Your name" required autoComplete="name" error={state?.field === "name"} />
      <Field
        id="organization"
        label="School or advising office"
        required
        autoComplete="organization"
        error={state?.field === "organization"}
      />
      <Field id="role" label="Your role" autoComplete="organization-title" />
      <Field id="students" label="About how many students" type="number" />
      <Field id="domain" label="Student email domain, e.g. babson.edu" />
      <Field
        id="email"
        label="Work email"
        type="email"
        required
        autoComplete="email"
        error={state?.field === "email"}
      />
      <div className="space-y-1.5">
        <Label htmlFor="message">
          Anything we should know <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <textarea
          id="message"
          name="message"
          rows={4}
          maxLength={2000}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      {/* Hidden from people; a bot that fills it in is ignored. */}
      <div aria-hidden className="absolute -left-[9999px]">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state && !state.ok && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Sending…" : "Request a pilot"}
      </Button>
      <p className="text-xs text-muted-foreground">
        We use this only to reply about a pilot. Nothing is added to a list.
      </p>
    </form>
  );
}

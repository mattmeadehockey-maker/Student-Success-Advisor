import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/shared/db/client";
import { chooseFromEmailLink } from "@/features/email/actions";
import { getEmailView, studentForToken } from "@/features/email/preferences";
import { Button } from "@/shared/ui/button";

export const metadata: Metadata = { title: "Email settings", robots: { index: false } };

/**
 * Opened from the footer of any email. Nothing changes until a button is pressed, so an email scanner that follows
 * links can't unsubscribe someone by accident. No sign-in needed: the token in the link is the key.
 */
type Search = Promise<Record<string, string | string[] | undefined>>;

const DONE: Record<string, string> = {
  recap_only: "Done. You'll only get the weekly recap.",
  pause_month: "Done. No email for 30 days.",
  turn_off_news: "Done. No more product news.",
  unsubscribe_all: "You're unsubscribed. Only account emails (like password resets) will reach you.",
  resubscribe: "Welcome back. Your email choices are on again.",
};

export default function UnsubscribePage({ searchParams }: { searchParams: Search }) {
  return (
    <>
      <h1 className="mb-4 font-heading text-xl font-semibold">Your email</h1>
      <Suspense>
        <Body searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function Choice({ token, choice, label, detail }: { token: string; choice: string; label: string; detail: string }) {
  return (
    <form action={chooseFromEmailLink} className="flex items-center justify-between gap-3 rounded-lg border p-3">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="choice" value={choice} />
      <span className="text-sm">
        <span className="block font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
      <Button type="submit" variant="outline" size="sm">
        Choose
      </Button>
    </form>
  );
}

async function Body({ searchParams }: { searchParams: Search }) {
  const { t: token, done } = await searchParams;
  const signIn = (
    <>
      You can also change this in Settings, under{" "}
      <Link href="/settings/alerts" className="font-medium underline underline-offset-4">
        Alerts and sharing
      </Link>
      .
    </>
  );
  const studentId = typeof token === "string" && token ? studentForToken(db, token) : null;
  if (!studentId || typeof token !== "string")
    return <p className="text-sm">This link is missing its code or has expired. {signIn}</p>;

  const view = getEmailView(db, studentId);
  const doneChoice = typeof done === "string" ? done : null;
  return (
    <div className="space-y-4">
      {doneChoice && DONE[doneChoice] && <p className="rounded-lg bg-muted px-3 py-2 text-sm">{DONE[doneChoice]}</p>}
      {view.unsubscribedAt ? (
        <Choice token={token} choice="resubscribe" label="Turn email back on" detail="Go back to your usual choices." />
      ) : (
        <>
          <p className="text-sm">Pick what suits you. Nothing changes until you press a button.</p>
          <Choice
            token={token}
            choice="recap_only"
            label="Just send the weekly recap"
            detail="One email a week. No heads-ups or check-ins."
          />
          <Choice token={token} choice="pause_month" label="Pause for a month" detail="Nothing until it's over." />
          <Choice token={token} choice="turn_off_news" label="No product news" detail="Keep the rest." />
          <Choice
            token={token}
            choice="unsubscribe_all"
            label="Unsubscribe from everything"
            detail="Only account emails, like password resets, still reach you."
          />
        </>
      )}
      <p className="text-xs text-muted-foreground">{signIn}</p>
    </div>
  );
}

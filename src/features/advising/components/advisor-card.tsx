"use client";

import { Check, Copy, ExternalLink, Loader2, UserRound } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import type { BookingLink } from "@/shared/institution/booking";
import { draftAdvisorBrief } from "../actions";

/**
 * Shown under an Advisor answer that suggests a human advisor (the `[[do:advisor|topic]]` marker). The AI drafts a
 * brief, the student edits it, copies it and opens their school's booking page. Nothing is sent from the app.
 */
export function AdvisorCard({ messageId, topic }: { messageId: string; topic: string }) {
  const [pending, start] = useTransition();
  const [brief, setBrief] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const draft = () =>
    start(async () => {
      setError(null);
      const r = await draftAdvisorBrief({ messageId, topic });
      setBooking(r.booking);
      if (r.ok) setBrief(r.brief);
      else setError(r.message);
    });

  const copy = async () => {
    if (!brief) return;
    try {
      await navigator.clipboard.writeText(brief);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy. Select the text and copy it yourself.");
    }
  };

  return (
    <section
      aria-label="Talk to your advisor"
      className="w-full max-w-xl rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm"
    >
      <p className="flex items-center gap-2 font-medium">
        <UserRound className="size-4 text-primary" aria-hidden />
        Talk to your advisor about {topic}
      </p>
      {brief === null ? (
        <>
          <p className="mt-1 text-xs text-muted-foreground">
            A decision like this is worth a quick talk with a person. I can draft a short brief for you to paste into
            the booking form, so your advisor is ready when you meet. You review it first.
          </p>
          <Button type="button" size="sm" className="mt-2" onClick={draft} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {pending ? "Drafting your brief…" : "Draft a brief for my advisor"}
          </Button>
        </>
      ) : (
        <>
          <label className="mt-2 block text-xs text-muted-foreground" htmlFor={`brief-${messageId}`}>
            Your brief: edit anything before you copy it
          </label>
          <textarea
            id={`brief-${messageId}`}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            rows={12}
            maxLength={3000}
            className="mt-1 w-full rounded-lg border bg-background p-2 text-[13px] leading-relaxed outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={copy}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy brief"}
            </Button>
            {booking ? (
              <a
                href={booking.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Open {booking.label} <ExternalLink className="size-3.5" aria-hidden />
              </a>
            ) : null}
            <Button type="button" size="sm" variant="ghost" onClick={draft} disabled={pending}>
              {pending ? "Redrafting…" : "Redraft"}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {booking
              ? `Book a time on ${booking.label}, then paste the brief into the notes. Nothing is sent until you do.`
              : "Your school's booking page isn't set up here yet. Email the brief to your advisor, or paste it when you book."}
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

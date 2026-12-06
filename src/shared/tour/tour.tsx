"use client";

import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { cn } from "@/shared/lib/utils";
import { TOUR_OPEN_EVENT, TOUR_STEPS, TOUR_STORAGE_KEY } from "./steps";

function markSeen() {
  try {
    localStorage.setItem(TOUR_STORAGE_KEY, "1");
  } catch {
    // Storage blocked: the welcome may show again next visit.
  }
}

/**
 * The Tour button in the top bar and the walkthrough it opens: a welcome, what to set up in Settings, then one card
 * per page. It opens by itself on a first visit; Skip, closing it, or reaching the end remembers that in this browser.
 */
export function Tour() {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let seen = true;
    try {
      seen = localStorage.getItem(TOUR_STORAGE_KEY) === "1";
    } catch {
      // Storage blocked: do not nag.
    }
    // Opening on a first visit is a reaction to browser-only storage, which the server can't see.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!seen) setOpen(true);
    const onOpen = () => {
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener(TOUR_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(TOUR_OPEN_EVENT, onOpen);
  }, []);

  const step = TOUR_STEPS[index];
  const last = index === TOUR_STEPS.length - 1;
  const close = () => {
    markSeen();
    setOpen(false);
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setIndex(0);
          setOpen(true);
        }}
        title="A short tour of the site"
      >
        <CircleHelp aria-hidden /> <span className="max-sm:sr-only">Tour</span>
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) setOpen(true);
          else close();
        }}
      >
        <DialogContent className="space-y-3">
          <p className="label-caps">{index === 0 ? "Welcome" : `Step ${index} of ${TOUR_STEPS.length - 1}`}</p>
          <DialogTitle>{step.title}</DialogTitle>
          <DialogDescription className="text-foreground">{step.body}</DialogDescription>
          {step.points && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {step.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {step.links && (
            <div className="flex flex-wrap gap-2">
              {step.links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={close}
                  className="rounded-md border px-2.5 py-1 text-sm text-primary hover:bg-muted"
                >
                  {l.label}
                </Link>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-3 border-t pt-3">
            <div className="flex gap-1" aria-hidden>
              {TOUR_STEPS.map((s, i) => (
                <span
                  key={s.title}
                  className={cn("size-1.5 rounded-full", i === index ? "bg-primary" : "bg-muted-foreground/30")}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              {!last && (
                <Button type="button" variant="ghost" size="sm" onClick={close}>
                  Skip tour
                </Button>
              )}
              {index > 0 && (
                <Button type="button" variant="outline" size="sm" onClick={() => setIndex(index - 1)}>
                  Back
                </Button>
              )}
              <Button type="button" size="sm" onClick={() => (last ? close() : setIndex(index + 1))}>
                {last ? "Done" : index === 0 ? "Start tour" : "Next"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

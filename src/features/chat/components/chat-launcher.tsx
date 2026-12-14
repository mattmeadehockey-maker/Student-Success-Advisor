"use client";

import { Maximize2, PenSquare, X } from "lucide-react";
import { AdvisorIcon } from "@/shared/brand/advisor-icon";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CHAT_OPEN_EVENT } from "../lib/open-event";
import { nextVisitCookie } from "../lib/visit";
import { Composer } from "./composer";
import { KeyNote, Suggestions } from "./chat-view";
import { AssistantMessage, ChatMark, UserMessage } from "./message";
import { useChat } from "./use-chat";
import { PHONE_QUERY, useSheetViewport } from "./use-sheet-viewport";

interface Opening {
  /** One suggested question for this visit. */
  suggestion: string | null;
  visit: number;
  firstName: string | null;
  keySet: boolean;
  staleNote: string | null;
  semesterId: string | null;
  courseId: string | null;
  courseCode: string | null;
}

const MAX_LENGTH = 2000;

/** The course a course page is about, from its address. */
const courseIdOf = (pathname: string | null) => /^\/courses\/([^/?#]+)/.exec(pathname ?? "")?.[1];

/**
 * The floating sparkle button on every page but Advisor itself. Each time it opens it starts a fresh chat, saved (and
 * listed under Recent on the Advisor page) once the first question is sent. On a course page the pop-up knows the
 * course, suggests a question about it and files the chat under it.
 */
export function ChatLauncher() {
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  // On a phone the pop-up is a sheet with its own history entry, so the back button closes it. The entry is removed
  // again when the sheet is closed another way (unless the student is leaving for the full page).
  const sheetEntry = useRef(false);
  const skipBack = useRef(false);
  useEffect(() => {
    if (!open || !window.matchMedia(PHONE_QUERY).matches) return;
    const opener = document.activeElement as HTMLElement | null;
    history.pushState({ ssaChatSheet: true }, "");
    sheetEntry.current = true;
    const onPop = () => {
      sheetEntry.current = false;
      setOpen(false);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (sheetEntry.current && !skipBack.current && history.state?.ssaChatSheet) history.back();
      sheetEntry.current = false;
      skipBack.current = false;
      // Focus goes back to the button that opened it (the phone's single button, or the sparkle).
      (document.querySelector<HTMLElement>("[data-chat-return]") ?? opener)?.focus();
    };
  }, [open]);
  // The phone's single floating button asks for the pop-up this way.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(CHAT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CHAT_OPEN_EVENT, onOpen);
  }, []);
  if (pathname === "/") return null;
  const courseId = courseIdOf(pathname);
  const semester = params?.get("semester") ?? undefined;

  return (
    <>
      {open && (
        <ChatPopup
          // A new course or semester starts a fresh chat for it.
          key={`${courseId ?? ""}|${semester ?? ""}`}
          courseId={courseId}
          semester={semester}
          onClose={() => setOpen(false)}
          onLeave={() => {
            skipBack.current = true;
            setOpen(false);
          }}
        />
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close Advisor" : "Ask Advisor"}
        aria-expanded={open}
        title="Ask Advisor"
        className="fixed right-4 bottom-20 z-40 inline-flex size-12 items-center justify-center rounded-full border border-primary/25 bg-card text-primary shadow-md transition-transform hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-md:hidden"
      >
        {open ? <X className="size-5" /> : <AdvisorIcon className="size-6" />}
      </button>
    </>
  );
}

function ChatPopup({
  courseId,
  semester,
  onClose,
  onLeave,
}: {
  courseId?: string;
  semester?: string;
  onClose(): void;
  onLeave(): void;
}) {
  const sheet = useRef<HTMLElement>(null);
  useSheetViewport(sheet);
  const [opening, setOpening] = useState<Opening | null>(null);
  const [loadError, setLoadError] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const scrollToEnd = (behavior: ScrollBehavior = "auto") =>
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior });

  const chat = useChat({
    semesterId: opening?.semesterId ?? undefined,
    courseId: opening?.courseId ?? undefined,
    keySet: opening?.keySet ?? false,
    onSent: () => scrollToEnd("smooth"),
  });
  const { messages, draft, setDraft, streamingId, streaming, composerRef, ask, stop, newChat } = chat;

  // Load this page's suggested question when the pop-up opens (it always starts on a fresh chat).
  useEffect(() => {
    const q = new URLSearchParams();
    if (courseId) q.set("courseId", courseId);
    if (semester) q.set("semester", semester);
    let live = true;
    fetch(`/api/chat?${q}`)
      .then((r) => (r.ok ? (r.json() as Promise<Opening>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => {
        if (!live) return;
        setOpening(data);
        document.cookie = nextVisitCookie(data.visit);
        requestAnimationFrame(() => composerRef.current?.focus());
      })
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
    // Runs once per pop-up (the launcher remounts it for a new course or semester).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Esc closes (and stops an answer in progress).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stop();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stop, onClose]);

  // Follow the answer as it streams in.
  const last = messages.at(-1);
  useEffect(() => {
    if (streaming) scrollToEnd();
  }, [last?.content, streaming]);

  const courseCode = opening?.courseCode ?? undefined;
  const label = courseCode ?? "your grades";

  return (
    <>
      {/* Behind the phone's sheet: tap it to close. */}
      <div className="fixed inset-0 z-50 bg-black/40 md:hidden" aria-hidden onClick={onClose} />
      <section
        ref={sheet}
        role="dialog"
        aria-label="Advisor chat"
        className="fixed right-4 bottom-36 z-50 flex h-[min(36rem,calc(100dvh-11rem))] w-[25rem] flex-col overflow-hidden rounded-[var(--radius-panel)] border bg-background shadow-[var(--shadow-float)] max-md:inset-x-0 max-md:right-0 max-md:bottom-0 max-md:h-[90dvh] max-md:w-auto max-md:rounded-t-2xl max-md:rounded-b-none"
      >
        <header className="flex shrink-0 items-center gap-2.5 border-b bg-card px-4 py-3">
          <ChatMark className="size-7" />
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-tight font-medium">Advisor</p>
            <p className="truncate text-xs text-muted-foreground">
              {courseCode ? `Looking at ${courseCode}` : "Ask about your degree or classes"}
            </p>
          </div>
          {messages.length > 0 && (
            <IconButton label="New chat" onClick={newChat}>
              <PenSquare className="size-4" />
            </IconButton>
          )}
          <Link
            href="/"
            onClick={onLeave}
            aria-label="Open Advisor full page"
            title="Open full page"
            className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Maximize2 className="size-4" />
          </Link>
          <IconButton
            label="Close"
            onClick={() => {
              stop();
              onClose();
            }}
          >
            <X className="size-4" />
          </IconButton>
        </header>

        <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-5" aria-live="polite">
          {!opening && !loadError && (
            <div className="flex flex-col gap-3" role="status" aria-label="Loading">
              <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
            </div>
          )}
          {loadError && (
            <p className="text-sm text-destructive">Couldn&apos;t load the chat. Close it and try again.</p>
          )}
          {opening && messages.length === 0 && (
            <div className="flex flex-1 flex-col justify-end gap-4">
              <div className="flex flex-col items-center gap-2 text-center">
                <ChatMark className="size-9" />
                <p className="text-lg font-light tracking-tight">
                  {opening.firstName ? `Hi ${opening.firstName}, what` : "What"} do you want to know about {label}?
                </p>
              </div>
              {opening.keySet && opening.suggestion && (
                <Suggestions items={[opening.suggestion]} onPick={ask} compact />
              )}
            </div>
          )}
          {messages.length > 0 && (
            <div className="flex flex-col gap-6">
              {messages.map((m, i) =>
                m.role === "user" ? (
                  <UserMessage key={m.id} content={m.content} />
                ) : (
                  <AssistantMessage
                    id={m.id}
                    rating={m.rating}
                    key={m.id}
                    content={m.content}
                    streaming={m.id === streamingId}
                    error={m.error}
                    onAsk={i === messages.length - 1 && !streaming ? ask : undefined}
                    retryQuestion={messages[i - 1]?.role === "user" ? messages[i - 1].content : undefined}
                  />
                ),
              )}
            </div>
          )}
        </div>

        <footer className="flex shrink-0 flex-col gap-1.5 px-3 pt-1 pb-3">
          <Composer
            ref={composerRef}
            value={draft}
            onChange={setDraft}
            onSend={() => ask(draft)}
            onStop={stop}
            streaming={streaming}
            disabled={!opening?.keySet}
            maxLength={MAX_LENGTH}
            placeholder={
              opening && !opening.keySet
                ? "Add a Gemini key to start chatting"
                : courseCode
                  ? `Ask about ${courseCode}…`
                  : "Ask about your degree, classes or grades…"
            }
          />
          {opening && !opening.keySet && <KeyNote className="text-xs" />}
          {opening?.staleNote && <p className="text-center text-xs text-muted-foreground">{opening.staleNote}</p>}
        </footer>
      </section>
    </>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick(): void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
    >
      {children}
    </button>
  );
}

"use client";

import { ArrowDown, ArrowUpRight, PenSquare } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "../data/messages";
import { Composer } from "./composer";
import { AssistantMessage, ChatMark, UserMessage } from "./message";
import { useChat } from "./use-chat";

export interface ChatViewProps {
  firstName: string | null;
  initial: ChatMessage[];
  suggestions: string[];
  semesterId?: string;
  keySet: boolean;
  staleNote: string | null;
  maxLength: number;
}

/** The note under the input when there is no Gemini key. */
export function KeyNote({ className = "text-sm" }: { className?: string }) {
  return (
    <p className={`text-center text-muted-foreground ${className}`}>
      Chat runs on your free Gemini API key.{" "}
      <Link href="/settings/connections#api" className="font-medium text-primary underline underline-offset-4">
        Add one in Settings
      </Link>
      .
    </p>
  );
}

/** The suggested questions on an empty chat. */
export function Suggestions({
  items,
  onPick,
  compact = false,
}: {
  items: string[];
  onPick(question: string): void;
  compact?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <ul className={compact ? "flex w-full flex-col gap-2" : "grid w-full gap-2.5 sm:grid-cols-2"}>
      {items.map((s) => (
        <li key={s}>
          <button
            type="button"
            onClick={() => onPick(s)}
            className={`group flex h-full w-full items-start justify-between gap-3 rounded-2xl border bg-card text-left text-sm leading-5 text-foreground/85 transition-colors hover:border-ring/30 hover:bg-accent/50 ${
              compact ? "px-3.5 py-2.5" : "px-4 py-3.5"
            }`}
          >
            <span>{s}</span>
            <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Advisor: one conversation about the student's grades, ChatGPT-style. */
export function ChatView({ firstName, initial, suggestions, semesterId, keySet, staleNote, maxLength }: ChatViewProps) {
  const [atBottom, setAtBottom] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  // The page itself scrolls (the app shell's <main>), and the pinned input bar sits over its bottom edge.
  const scrollToEnd = (behavior: ScrollBehavior = "auto") => {
    const scroller = endRef.current?.closest("main");
    if (scroller) scroller.scrollTo({ top: scroller.scrollHeight, behavior });
    else endRef.current?.scrollIntoView({ block: "end", behavior });
  };
  const chat = useChat({ initial, semesterId, keySet, onSent: () => scrollToEnd("smooth") });
  const { messages, draft, setDraft, streamingId, streaming, clearing, composerRef, ask, stop, newChat } = chat;
  const empty = messages.length === 0;

  // Whether the end of the thread is on screen (the page itself scrolls).
  useEffect(() => {
    const end = endRef.current;
    if (!end) return;
    const io = new IntersectionObserver(([e]) => setAtBottom(e.isIntersecting), { rootMargin: "0px 0px 120px 0px" });
    io.observe(end);
    return () => io.disconnect();
  }, [empty]);

  // Open at the newest message, after layout settles (the page streams in), or the scroll lands short.
  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollToEnd());
    return () => cancelAnimationFrame(frame);
  }, []);

  // Follow the answer as it streams in, unless the student scrolled up to read.
  const last = messages.at(-1);
  useEffect(() => {
    if (streaming && atBottom) scrollToEnd();
  }, [last?.content, streaming, atBottom]);

  const composer = (large: boolean) => (
    <Composer
      ref={composerRef}
      value={draft}
      onChange={setDraft}
      onSend={() => ask(draft)}
      onStop={stop}
      streaming={streaming}
      disabled={!keySet}
      maxLength={maxLength}
      large={large}
      placeholder={
        keySet ? (large ? "Ask anything about your grades…" : "Ask a follow-up…") : "Add a Gemini key to start chatting"
      }
    />
  );

  const keyNote = !keySet && <KeyNote />;

  if (empty) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center pb-[8vh]">
        <div className="flex w-full max-w-2xl flex-col items-center gap-8">
          <div className="flex flex-col items-center gap-4 text-center">
            <ChatMark className="size-11" />
            <h2 className="text-3xl font-light tracking-tight text-balance sm:text-[2.125rem]">
              {firstName ? `Hi ${firstName}, what do you want to know?` : "What do you want to know?"}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              Ask about your grades, deadlines, GPA or what you need on the next exam.
            </p>
          </div>
          <div className="flex w-full flex-col gap-3">
            {composer(true)}
            {keyNote}
            {staleNote && <p className="text-center text-xs text-muted-foreground">{staleNote}</p>}
          </div>
          {keySet && <Suggestions items={suggestions} onPick={ask} />}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-3xl justify-end">
        <button
          type="button"
          onClick={newChat}
          disabled={clearing}
          className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
        >
          <PenSquare className="size-3.5" />
          New chat
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 pt-6 pb-10" aria-live="polite">
        {messages.map((m, i) =>
          m.role === "user" ? (
            <UserMessage key={m.id} content={m.content} />
          ) : (
            <AssistantMessage
              key={m.id}
              content={m.content}
              streaming={m.id === streamingId}
              error={m.error}
              onAsk={i === messages.length - 1 && !streaming ? ask : undefined}
              retryQuestion={messages[i - 1]?.role === "user" ? messages[i - 1].content : undefined}
            />
          ),
        )}
        <div ref={endRef} className="h-px" />
      </div>

      <div className="sticky bottom-0 -mb-16 bg-gradient-to-t from-background from-70% to-transparent pt-6 pb-4">
        <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-2">
          {!atBottom && (
            <button
              type="button"
              onClick={() => scrollToEnd("smooth")}
              aria-label="Jump to latest"
              className="absolute -top-12 left-1/2 grid size-8 -translate-x-1/2 place-items-center rounded-full border bg-card text-muted-foreground shadow-[var(--shadow-box)] hover:text-foreground"
            >
              <ArrowDown className="size-4" />
            </button>
          )}
          {composer(false)}
          {keyNote}
          <p className="text-center text-[11px] text-muted-foreground">
            {staleNote ??
              "Answers use your synced grades and syllabus weights. Double-check big decisions on the course page."}
          </p>
        </div>
      </div>
    </div>
  );
}

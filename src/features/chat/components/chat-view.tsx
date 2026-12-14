"use client";

import { ArrowDown, ArrowLeft, ArrowUpRight, Pin, PinOff, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { InfoTip } from "@/shared/components/info-button";
import { deleteChat, getConversationLists, openConversation, renameChat, setChatPinned } from "../actions";
import type { ConversationLists } from "../data/messages";
import { titleFromQuestion } from "../lib/title";
import { AnimatedGreeting } from "./animated-greeting";
import { nextVisitCookie } from "../lib/visit";
import { ChatList, type RowActions } from "./chat-lists";
import { Composer } from "./composer";
import { AssistantMessage, UserMessage } from "./message";
import { useChat } from "./use-chat";

export interface ChatViewProps {
  greeting: { hello: string | null; line: string };
  /** This visit's suggested question, or null. */
  suggestion: string | null;
  lists: ConversationLists;
  /** The visit counter the server read; the page moves it on once shown. */
  visit: number;
  semesterId?: string;
  keySet: boolean;
  /** Nothing on the Files page yet: the home screen invites the student to add their documents. */
  filesEmpty?: boolean;
  staleNote: string | null;
  maxLength: number;
}

const RECENT_NOTE = "Your recent chats appear here. Chats are archived after 1 day; pin up to 3 to keep them here.";
const ABOUT = "Ask about graduation requirements, classes, add/drop, pass/fail, deadlines, or your grades.";
const MAX_PINS = 3;
const PANEL = "w-full rounded-[var(--radius-panel)] border bg-card p-3 shadow-[var(--shadow-box)]";

/** The one suggested question under the Advisor's input. */
function SuggestionChip({ question, onPick }: { question: string; onPick(q: string): void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(question)}
      className="group inline-flex max-w-full items-center gap-2 rounded-full border bg-card py-1.5 pr-3 pl-3.5 text-left text-sm text-foreground/85 transition-colors hover:border-primary/30 hover:bg-accent/50"
    >
      <span className="min-w-0">{question}</span>
      <ArrowUpRight
        className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
        aria-hidden
      />
    </button>
  );
}

/** The note under the input when no AI key reaches this student (not the site's, not their own). */
export function KeyNote({ className = "text-sm" }: { className?: string }) {
  return (
    <p className={`text-center text-muted-foreground ${className}`}>
      Chat isn&apos;t switched on for your account yet.{" "}
      <Link href="/settings/ai" className="font-medium text-primary underline underline-offset-4">
        Add a free Google key in Settings
      </Link>
      .
    </p>
  );
}

/** Suggested questions as tappable chips (the Advisor page shows one per visit). */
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
    <ul className="flex w-full flex-col gap-2">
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

const allChats = (l: ConversationLists) => [...l.pinned, ...l.recent, ...l.archived];

/**
 * Advisor. Every visit opens on the empty screen: a greeting, the input, one suggested question and
 * the Pinned and Recent chats (Archive one tap away). An open chat is screen state only, so leaving the page and
 * coming back starts on the empty screen again; the chat itself is saved and listed under Recent.
 */
export function ChatView({
  greeting,
  suggestion,
  lists: initialLists,
  visit,
  semesterId,
  keySet,
  filesEmpty = false,
  staleNote,
  maxLength,
}: ChatViewProps) {
  const [lists, setLists] = useState(initialLists);
  const [now, setNow] = useState(() => Date.now());
  const [shownLists, setShownLists] = useState(initialLists);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [opening, startOpening] = useTransition();
  const [atBottom, setAtBottom] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);

  // New lists from the server (a new visit) replace the ones on screen.
  if (initialLists !== shownLists) {
    setShownLists(initialLists);
    setLists(initialLists);
  }

  const reloadLists = async () => {
    setLists(await getConversationLists());
    setNow(Date.now());
  };

  // The page itself scrolls (the app shell's <main>), and the pinned input bar sits over its bottom edge.
  const scrollToEnd = (behavior: ScrollBehavior = "auto") => {
    const scroller = endRef.current?.closest("main");
    if (scroller) scroller.scrollTo({ top: scroller.scrollHeight, behavior });
    else endRef.current?.scrollIntoView({ block: "end", behavior });
  };
  const chat = useChat({
    semesterId,
    keySet,
    onSent: () => scrollToEnd("smooth"),
    onStarted: (_id, question) => setTitle(titleFromQuestion(question)),
    onDone: () => void reloadLists(),
  });
  const { messages, conversationId, draft, setDraft, streamingId, streaming, composerRef, ask, stop } = chat;
  const inChat = messages.length > 0 || conversationId !== null;
  const current = conversationId ? allChats(lists).find((c) => c.id === conversationId) : undefined;

  // Move the visit counter on, so the next visit shows another greeting and question.
  useEffect(() => {
    document.cookie = nextVisitCookie(visit);
  }, [visit]);

  // Leaving the page (the app keeps it mounted but hidden) returns it to the empty screen for the next visit.
  useLayoutEffect(
    () => () => {
      chat.newChat();
      setArchiveOpen(false);
      setTitle(null);
      setListError(null);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Whether the end of the thread is on screen (the page itself scrolls).
  useEffect(() => {
    const end = endRef.current;
    if (!end) return;
    const io = new IntersectionObserver(([e]) => setAtBottom(e.isIntersecting), { rootMargin: "0px 0px 120px 0px" });
    io.observe(end);
    return () => io.disconnect();
  }, [inChat]);

  // Follow the answer as it streams in, unless the student scrolled up to read.
  const last = messages.at(-1);
  useEffect(() => {
    if (streaming && atBottom) scrollToEnd();
  }, [last?.content, streaming, atBottom]);

  const toHome = () => {
    chat.newChat();
    setTitle(null);
    setListError(null);
    void reloadLists();
    endRef.current?.closest("main")?.scrollTo({ top: 0 });
  };

  const actions: RowActions = {
    onOpen: (c) =>
      startOpening(async () => {
        const found = await openConversation(c.id);
        if (!found) {
          setListError("That chat wasn't found.");
          await reloadLists();
          return;
        }
        setArchiveOpen(false);
        setListError(null);
        setTitle(found.chat.title);
        chat.open(found.chat.id, found.messages);
        requestAnimationFrame(() => scrollToEnd());
      }),
    onPin: async (c, pinned) => {
      const result = await setChatPinned(c.id, pinned);
      setListError(result.ok ? null : result.message);
      await reloadLists();
    },
    onRename: async (c, name) => {
      const result = await renameChat(c.id, name);
      setListError(result.ok ? null : result.message);
      await reloadLists();
    },
    onDelete: async (c) => {
      const result = await deleteChat(c.id);
      setListError(result.ok ? null : result.message);
      await reloadLists();
    },
  };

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
        keySet
          ? large
            ? "Ask about your degree, classes or grades…"
            : "Ask a follow-up…"
          : "Add a Gemini key to start chatting"
      }
    />
  );

  const keyNote = !keySet && <KeyNote />;
  const errorNote = listError && (
    <p role="alert" className="px-3 text-sm text-destructive">
      {listError}
    </p>
  );

  if (!inChat) {
    if (archiveOpen) {
      return (
        <div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-4 pt-2 pb-10">
          <BackButton onClick={() => setArchiveOpen(false)} />
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Archive</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Unpinned chats with no message for a day. Open one to carry on, or pin it to keep it on the Advisor page.
            </p>
          </div>
          <div className={PANEL}>
            {errorNote}
            <ChatList
              title="Archived chats"
              count={String(lists.archived.length)}
              chats={lists.archived}
              empty="Nothing archived yet."
              actions={actions}
              now={now}
            />
          </div>
        </div>
      );
    }
    const anyChats = lists.pinned.length + lists.recent.length + lists.archived.length > 0;
    return (
      <div className="flex flex-1 flex-col items-center pt-[6vh] pb-10" aria-busy={opening}>
        <div className="flex w-full max-w-2xl flex-col gap-8">
          {/* Greeting, the question box and one question to try: the page's one job. */}
          <div className="flex flex-col gap-4">
            <div className="text-center">
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-[2rem]">
                {greeting.hello ?? <AnimatedGreeting initial={greeting.line} capitalize />}
              </h2>
              {greeting.hello && (
                <p className="mt-1.5 text-lg text-muted-foreground">
                  <AnimatedGreeting initial={greeting.line} capitalize={false} />
                </p>
              )}
            </div>
            {composer(true)}
            {keyNote}
            {staleNote && <p className="text-center text-xs text-muted-foreground">{staleNote}</p>}
            {keySet && suggestion && (
              <div className="flex justify-center">
                <SuggestionChip question={suggestion} onPick={ask} />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              <InfoTip label="About the Advisor" text="What can I ask?" side="bottom">
                {ABOUT}
              </InfoTip>
              {filesEmpty && (
                <Link
                  href="/files"
                  className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Teach your Advisor: add your syllabi and school handbook
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              )}
            </div>
          </div>

          {/* The student's chats: Pinned and Recent side by side, the archive note and link once, underneath. */}
          {anyChats ? (
            <section aria-label="Your chats" className={PANEL}>
              {errorNote}
              <div className={`grid gap-4 sm:gap-6 ${lists.pinned.length > 0 ? "sm:grid-cols-2" : ""}`}>
                {/* The Pinned list only appears while something is pinned. */}
                {lists.pinned.length > 0 && (
                  <ChatList
                    title="Pinned"
                    count={`${lists.pinned.length} of ${MAX_PINS}`}
                    chats={lists.pinned}
                    empty=""
                    actions={actions}
                    now={now}
                  />
                )}
                <ChatList
                  title="Recent"
                  chats={lists.recent}
                  empty="No chats in the last day."
                  actions={actions}
                  now={now}
                />
              </div>
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t px-3 pt-3 text-xs text-muted-foreground">
                <p>{RECENT_NOTE}</p>
                {lists.archived.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setArchiveOpen(true)}
                    className="shrink-0 font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Archive ({lists.archived.length})
                  </button>
                )}
              </div>
            </section>
          ) : (
            <p className="text-center text-xs text-muted-foreground">{RECENT_NOTE}</p>
          )}
        </div>
      </div>
    );
  }

  const pinned = current?.pinned ?? false;
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky -top-4 z-10 -mx-6 border-b bg-background/95 px-6 py-2 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
          <BackButton onClick={toHome} />
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{title ?? current?.title ?? "New chat"}</p>
          {conversationId && (
            <button
              type="button"
              onClick={() => current && actions.onPin(current, !pinned)}
              disabled={!current}
              aria-pressed={pinned}
              aria-label={pinned ? "Unpin this chat" : "Pin this chat"}
              title={pinned ? "Unpin" : "Pin"}
              className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              chat.newChat();
              setTitle(null);
              void reloadLists();
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Plus className="size-3.5" aria-hidden />
            New chat
          </button>
        </div>
        {listError && (
          <p role="alert" className="mx-auto mt-1 w-full max-w-3xl text-xs text-destructive">
            {listError}
          </p>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 pt-6 pb-10" aria-live="polite">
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
          <p className="text-center text-xs text-muted-foreground">
            {staleNote ??
              "Answers use your synced grades and syllabus weights. Double-check big decisions on the course page."}
          </p>
        </div>
      </div>
    </div>
  );
}

function BackButton({ onClick }: { onClick(): void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      All chats
    </button>
  );
}

"use client";

import { Calculator, Check, Copy, Plus, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { AdvisorIcon } from "@/shared/brand/advisor-icon";
import Link from "next/link";
import { useState } from "react";
import { Markdown } from "../lib/markdown";
import { rateChatAnswer, runChatAction } from "../actions";
import { RATING_REASONS, type AnswerRating } from "../lib/rating";
import { actionLabel, type ChatAction } from "../lib/suggest";
import { parseReply } from "../lib/prompt";
import { AdvisorCard } from "@/features/advising/components/advisor-card";

/** One suggested action: a button that does it only when tapped, then shows what happened. */
function ActionButton({ action }: { action: ChatAction }) {
  const [state, setState] = useState<{ ok: boolean; message: string } | "busy" | null>(null);
  const busy = state === "busy";
  const result = state && state !== "busy" ? state : null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy || result?.ok === true}
        onClick={async () => {
          setState("busy");
          setState(await runChatAction(action));
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-left text-[13px] text-foreground transition-colors hover:bg-primary/10 disabled:opacity-60"
      >
        <Plus className="size-3.5 shrink-0 text-primary" aria-hidden />
        {actionLabel(action)}
      </button>
      {result && (
        <span role="status" className={`text-xs ${result.ok ? "text-muted-foreground" : "text-destructive"}`}>
          {result.message}
        </span>
      )}
    </div>
  );
}

/** Thumbs up and down under an answer; a thumbs-down offers a few quick reasons. Tapping the same thumb again takes it back. */
function Rate({ messageId, initial }: { messageId: string; initial: AnswerRating | null }) {
  const [rating, setRating] = useState<AnswerRating | null>(initial);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // The saved rating arrives after the answer finishes streaming.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setRating(initial);
  }
  async function save(next: AnswerRating | null, why: string | null = null) {
    const before = { rating, reason };
    setRating(next);
    setReason(why);
    setNote(null);
    const result = await rateChatAnswer({ messageId, rating: next, reason: why });
    if (!result.ok) {
      setRating(before.rating);
      setReason(before.reason);
      setNote(result.message);
    }
  }
  const btn = (kind: AnswerRating, label: string, Icon: typeof ThumbsUp) => (
    <button
      type="button"
      onClick={() => void save(rating === kind ? null : kind)}
      aria-pressed={rating === kind}
      aria-label={label}
      className={`inline-flex items-center rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground ${rating === kind ? "text-primary" : "text-muted-foreground"}`}
    >
      <Icon className="size-3.5" fill={rating === kind ? "currentColor" : "none"} />
    </button>
  );
  return (
    <>
      {btn("up", "Good answer", ThumbsUp)}
      {btn("down", "Bad answer", ThumbsDown)}
      {rating === "down" && (
        <span className="ml-1 flex flex-wrap items-center gap-1" role="group" aria-label="What was wrong?">
          {RATING_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => void save("down", reason === r ? null : r)}
              aria-pressed={reason === r}
              className={`rounded-full border px-2 py-0.5 text-xs ${reason === r ? "border-primary/40 bg-primary/10 text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {r}
            </button>
          ))}
        </span>
      )}
      {note && (
        <span role="status" className="ml-1 text-xs text-destructive">
          {note}
        </span>
      )}
    </>
  );
}

/** The small bronze mark beside each answer. */
export function ChatMark({ className = "size-7" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/15 ${className}`}
    >
      <AdvisorIcon className="size-[60%]" />
    </span>
  );
}

export function UserMessage({ content }: { content: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-3xl bg-secondary px-4 py-2.5 text-[15px] leading-6 break-words whitespace-pre-wrap text-secondary-foreground">
        {content}
      </p>
    </div>
  );
}

export function AssistantMessage({
  id,
  rating = null,
  content: raw,
  streaming = false,
  error = false,
  onAsk,
  retryQuestion,
}: {
  /** The saved message's id, which the thumbs rate. */
  id: string;
  rating?: AnswerRating | null;
  content: string;
  streaming?: boolean;
  error?: boolean;
  /** Given only on the newest answer: sends a follow-up question. */
  onAsk?: (question: string) => void;
  /** The question this answer replied to, so the newest answer can be asked again. */
  retryQuestion?: string;
}) {
  const [copied, setCopied] = useState(false);
  // Errors are plain text; answers carry hidden markers for the math button and follow-up questions.
  const {
    text: content,
    hasMath,
    followUps,
    sources,
    actions,
    unchecked,
  } = error ? { text: raw, hasMath: false, followUps: [], sources: [], actions: [], unchecked: [] } : parseReply(raw);
  const thinking = streaming && !content;
  const chips = onAsk && !streaming && !error && content ? [...(hasMath ? ["Show the math"] : []), ...followUps] : [];
  return (
    <div className="group flex gap-3.5">
      <ChatMark className="mt-0.5 size-7" />
      <div className="min-w-0 flex-1">
        {thinking ? (
          <div className="flex h-7 items-center gap-1.5" role="status" aria-label="Thinking">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="size-1.5 animate-pulse rounded-full bg-muted-foreground/60"
                style={{ animationDelay: `${i * 160}ms` }}
              />
            ))}
          </div>
        ) : (
          <div
            className={`flex flex-col gap-3 text-[15px] leading-7 break-words ${error ? "text-destructive" : "text-foreground/90"}`}
          >
            <Markdown source={content} citations={sources} />
            {streaming && (
              <span aria-hidden className="-mt-2 inline-block h-4 w-[3px] animate-pulse rounded-full bg-primary/70" />
            )}
          </div>
        )}
        {!streaming && sources.length > 0 && (
          <ul className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" aria-label="Sources">
            <li>Sources:</li>
            {sources.map((s) => (
              <li key={s.n}>
                {s.href ? (
                  <Link
                    href={s.href}
                    className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 hover:border-primary/40 hover:text-foreground"
                  >
                    <span className="tabular-nums">[{s.n}]</span> {s.title}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-0.5">
                    <span className="tabular-nums">[{s.n}]</span> {s.title}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {!streaming && unchecked.length > 0 && (
          <p className="mt-2 text-xs text-muted-foreground" role="note">
            <span aria-hidden>⚠ </span>
            Double-check {unchecked.length === 1 ? "this number" : "these numbers"}: {unchecked.join(", ")}. Not found
            in your data.
          </p>
        )}
        {!streaming && actions.length > 0 && (
          <div className="mt-2 flex flex-col items-start gap-2">
            {actions.map((a, i) =>
              a.type === "advisor" ? (
                <AdvisorCard key={i} messageId={id} topic={a.topic} />
              ) : (
                <ActionButton key={i} action={a} />
              ),
            )}
          </div>
        )}
        {chips.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {chips.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onAsk?.(q)}
                className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-[13px] text-foreground/80 shadow-[var(--shadow-box)] transition-colors hover:border-primary/40 hover:text-foreground"
              >
                {q === "Show the math" && <Calculator className="size-3.5 text-primary" aria-hidden />}
                {q}
              </button>
            ))}
          </div>
        )}
        {!streaming && !error && content && (
          <div
            className={`mt-1.5 flex h-7 items-center gap-1 transition-opacity ${onAsk ? "" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"}`}
          >
            {onAsk && retryQuestion && (
              <button
                type="button"
                onClick={() => onAsk(retryQuestion)}
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Ask again"
              >
                <RotateCcw className="size-3.5" /> Retry
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(content);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Copy answer"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
            <Rate key={id} messageId={id} initial={rating} />
          </div>
        )}
      </div>
    </div>
  );
}

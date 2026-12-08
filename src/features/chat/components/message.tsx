"use client";

import { Check, Copy, Sparkles } from "lucide-react";
import { useState } from "react";
import { Markdown } from "../lib/markdown";

/** The small bronze mark beside each answer. */
export function ChatMark({ className = "size-7" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/15 ${className}`}
    >
      <Sparkles className="size-[55%]" strokeWidth={1.75} />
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
  content,
  streaming = false,
  error = false,
}: {
  content: string;
  streaming?: boolean;
  error?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const thinking = streaming && !content;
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
            <Markdown source={content} />
            {streaming && (
              <span aria-hidden className="-mt-2 inline-block h-4 w-[3px] animate-pulse rounded-full bg-primary/70" />
            )}
          </div>
        )}
        {!streaming && !error && content && (
          <div className="mt-1.5 flex h-7 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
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
          </div>
        )}
      </div>
    </div>
  );
}

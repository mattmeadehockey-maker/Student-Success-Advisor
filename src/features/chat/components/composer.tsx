"use client";

import { ArrowUp, Square } from "lucide-react";
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";

const MAX_HEIGHT = 200;

export interface ComposerHandle {
  focus(): void;
}

/** The rounded input bar: grows with the text, Enter sends, Shift+Enter adds a line, Stop while an answer streams. */
export const Composer = forwardRef<
  ComposerHandle,
  {
    value: string;
    onChange(value: string): void;
    onSend(): void;
    onStop(): void;
    streaming: boolean;
    disabled?: boolean;
    placeholder?: string;
    maxLength: number;
    large?: boolean;
    /** Something small inside the bar, before the send button (the Advisor's info button). */
    accessory?: React.ReactNode;
  }
>(function Composer(
  { value, onChange, onSend, onStop, streaming, disabled, placeholder, maxLength, large, accessory },
  ref,
) {
  const area = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => ({ focus: () => area.current?.focus() }));

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [value]);

  const canSend = !disabled && !streaming && value.trim().length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSend();
      }}
      className={`group/composer flex items-end gap-2 rounded-[28px] border bg-card p-2 pl-5 shadow-[var(--shadow-box)] transition-[box-shadow,border-color] focus-within:border-ring/40 focus-within:shadow-[0_8px_30px_rgb(0_0_0/0.08)] ${
        disabled ? "opacity-60" : ""
      }`}
    >
      <label htmlFor="chat-input" className="sr-only">
        Ask about your degree, classes or grades
      </label>
      <textarea
        id="chat-input"
        ref={area}
        rows={1}
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        placeholder={placeholder ?? "Ask about your degree, classes or grades…"}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (canSend) onSend();
          }
        }}
        className={`max-h-[200px] min-w-0 flex-1 resize-none self-center bg-transparent py-2 leading-6 outline-none placeholder:text-muted-foreground/80 disabled:cursor-not-allowed ${
          large ? "min-h-[3.5rem] text-base" : "text-[15px]"
        }`}
      />
      {accessory && <div className="flex shrink-0 items-center self-center">{accessory}</div>}
      {streaming ? (
        <button
          type="button"
          onClick={onStop}
          aria-label="Stop answering"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-background transition-transform hover:scale-105"
        >
          <Square className="size-3.5 fill-current" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-[transform,background-color,color] hover:scale-105 disabled:scale-100 disabled:bg-muted disabled:text-muted-foreground"
        >
          <ArrowUp className="size-[18px]" strokeWidth={2.25} />
        </button>
      )}
    </form>
  );
});

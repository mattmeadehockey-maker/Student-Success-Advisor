"use client";

import { MoreHorizontal, Pin, PinOff, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Conversation } from "../data/messages";
import { timeAgo } from "../lib/time-ago";

export interface RowActions {
  onOpen(chat: Conversation): void;
  onPin(chat: Conversation, pinned: boolean): void;
  onRename(chat: Conversation, title: string): void;
  onDelete(chat: Conversation): void;
}

/** A titled list of chats (Pinned, Recent, Archive). Nothing is drawn for an empty list unless `empty` is given. */
export function ChatList({
  title,
  note,
  chats,
  empty,
  actions,
  now,
}: {
  title: string;
  note?: string;
  chats: Conversation[];
  empty?: string;
  actions: RowActions;
  /** The time "5 min ago" is counted from (ms). */
  now: number;
}) {
  if (chats.length === 0 && !empty) return null;
  return (
    <section aria-label={title} className="flex w-full flex-col gap-2">
      <h3 className="label-caps text-muted-foreground">{title}</h3>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      {chats.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-2xl border bg-card">
          {chats.map((c) => (
            <ChatRow key={c.id} chat={c} actions={actions} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

function ChatRow({ chat, actions, now }: { chat: Conversation; actions: RowActions; now: number }) {
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [title, setTitle] = useState(chat.title);
  const box = useRef<HTMLLIElement>(null);

  // The menu closes on a click elsewhere or Escape, and when the page is hidden (so it isn't open on the next visit).
  useEffect(() => {
    if (!menu) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
      setMenu(false);
      setConfirming(false);
    };
  }, [menu]);

  if (renaming) {
    return (
      <li ref={box} className="px-4 py-2.5">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setRenaming(false);
            if (title.trim() && title.trim() !== chat.title) actions.onRename(chat, title);
          }}
        >
          <label htmlFor={`rename-${chat.id}`} className="sr-only">
            Chat name
          </label>
          <input
            id={`rename-${chat.id}`}
            autoFocus
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setTitle(chat.title);
                setRenaming(false);
              }
            }}
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          />
          <button type="submit" className="text-sm font-medium text-primary">
            Save
          </button>
        </form>
      </li>
    );
  }

  return (
    <li ref={box} className="relative flex items-center gap-2 pr-2">
      <button
        type="button"
        onClick={() => actions.onOpen(chat)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl px-4 py-3 text-left hover:bg-accent/40"
      >
        {chat.pinned && <Pin className="size-3.5 shrink-0 text-primary" aria-label="Pinned" />}
        <span className="min-w-0 flex-1 truncate text-sm">{chat.title}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums" suppressHydrationWarning>
          {timeAgo(chat.lastMessageAt, now)}
        </span>
      </button>
      <button
        type="button"
        aria-label={`More for ${chat.title}`}
        aria-expanded={menu}
        aria-haspopup="menu"
        onClick={() => setMenu((m) => !m)}
        className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <MoreHorizontal className="size-4" />
      </button>
      {menu && (
        <div
          role="menu"
          className="absolute top-full right-2 z-20 mt-1 flex w-48 flex-col rounded-xl border bg-popover p-1 text-sm shadow-[var(--shadow-float)]"
        >
          {confirming ? (
            <>
              <p className="px-3 py-2 text-muted-foreground">Delete this chat for good?</p>
              <MenuItem
                danger
                onClick={() => {
                  setMenu(false);
                  actions.onDelete(chat);
                }}
              >
                <Trash2 className="size-4" /> Delete
              </MenuItem>
              <MenuItem onClick={() => setConfirming(false)}>Cancel</MenuItem>
            </>
          ) : (
            <>
              <MenuItem
                onClick={() => {
                  setMenu(false);
                  actions.onPin(chat, !chat.pinned);
                }}
              >
                {chat.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
                {chat.pinned ? "Unpin" : "Pin"}
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setMenu(false);
                  setTitle(chat.title);
                  setRenaming(true);
                }}
              >
                <Pencil className="size-4" /> Rename
              </MenuItem>
              <MenuItem danger onClick={() => setConfirming(true)}>
                <Trash2 className="size-4" /> Delete
              </MenuItem>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function MenuItem({ onClick, danger, children }: { onClick(): void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-muted ${danger ? "text-destructive" : ""}`}
    >
      {children}
    </button>
  );
}

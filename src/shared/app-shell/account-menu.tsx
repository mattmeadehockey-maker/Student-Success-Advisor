"use client";

import { Bell, UserCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/shared/auth/actions";

/** The top bar's right side: a bell with the unread count, and the account menu (You, Settings, Privacy, Sign out). */
export function TopBarActions({ unread, name, signedIn }: { unread: number; name: string | null; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const item = "block rounded-lg px-2.5 py-1.5 text-sm text-foreground hover:bg-muted focus-visible:outline-2";
  return (
    <div className="ml-auto flex items-center gap-1">
      <Link
        href="/notifications"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Bell className="size-5" weight="duotone" aria-hidden />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] leading-4 font-medium text-primary-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
      {signedIn && (
        <div ref={box} className="relative">
          <button
            type="button"
            aria-expanded={open}
            aria-haspopup="menu"
            aria-label="Account menu"
            onClick={() => setOpen((o) => !o)}
            className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <UserCircle className="size-6" weight="duotone" aria-hidden />
          </button>
          {open && (
            <div
              role="menu"
              className="absolute top-full right-0 z-50 mt-1 w-52 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-[var(--shadow-float)]"
            >
              {name && <p className="truncate px-2.5 pt-1 pb-1.5 text-xs font-semibold">{name}</p>}
              <Link role="menuitem" href="/settings/account" className={item} onClick={() => setOpen(false)}>
                You
              </Link>
              <Link role="menuitem" href="/settings" className={item} onClick={() => setOpen(false)}>
                Settings
              </Link>
              <Link role="menuitem" href="/settings/privacy" className={item} onClick={() => setOpen(false)}>
                Privacy
              </Link>
              <form action={signOut}>
                <button type="submit" role="menuitem" className={`${item} w-full text-left`}>
                  Sign out
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

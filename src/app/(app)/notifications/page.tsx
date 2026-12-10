import type { Metadata } from "next";
import { AlertTriangle, CalendarClock, FileUp, RefreshCw, TrendingDown, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { UseMark } from "@/shared/usage/use-mark";
import { PageHeader } from "@/shared/app-shell/page-header";
import { cn } from "@/shared/lib/utils";
import {
  deleteNotificationForGood,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/features/notifications/actions";
import { DeleteReadButton } from "@/features/notifications/delete-read-button";
import { getNotifications } from "@/features/notifications/server";
import type { NotificationKind } from "@/features/notifications/due";

export const metadata: Metadata = { title: "Notifications" };

const ICON: Record<NotificationKind, LucideIcon> = {
  transcript: FileUp,
  deadline: CalendarClock,
  grade: TrendingDown,
  canvas: RefreshCw,
};

export default function NotificationsPage() {
  return (
    <>
      <UseMark feature="notifications" />
      <PageHeader title="Notifications" description="Reminders about your transcript, deadlines, grades and Canvas." />
      <Suspense fallback={<Loading label="notifications" />}>
        <NotificationList />
      </Suspense>
    </>
  );
}

async function NotificationList() {
  const items = await getNotifications();
  const unread = items.filter((n) => !n.read).length;
  if (items.length === 0) {
    return (
      <p className="rounded-[var(--radius-panel)] border bg-card p-6 text-sm text-muted-foreground shadow-[var(--shadow-box)]">
        You&apos;re all caught up. Deadlines, new scores and sync problems show here.{" "}
        <Link href="/calendar" className="font-medium text-foreground underline underline-offset-4">
          See what&apos;s due
        </Link>
        .
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
        {unread > 0 && (
          <form action={markAllNotificationsRead}>
            <button type="submit" className="text-sm text-primary hover:underline">
              Mark all read
            </button>
          </form>
        )}
        {items.some((n) => n.read) && <DeleteReadButton />}
      </div>
      <ul className="divide-y overflow-hidden rounded-[var(--radius-panel)] border bg-card shadow-[var(--shadow-box)]">
        {items.map((n) => {
          const Icon = ICON[n.kind] ?? AlertTriangle;
          return (
            <li key={n.id} className="flex items-start gap-3 px-4 py-3">
              <Icon
                className={cn("mt-0.5 size-[18px] shrink-0", n.read ? "text-muted-foreground" : "text-primary")}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm", !n.read && "font-medium")}>{n.title}</p>
                {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                {n.href && (
                  <Link href={n.href} className="mt-1 inline-block text-xs text-primary hover:underline">
                    Open
                  </Link>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {!n.read && (
                  <form action={markNotificationRead.bind(null, n.id)}>
                    <button type="submit" className="text-xs text-muted-foreground hover:text-foreground">
                      Mark read
                    </button>
                  </form>
                )}
                <form action={deleteNotificationForGood.bind(null, n.id)}>
                  <button type="submit" className="text-xs text-muted-foreground hover:text-destructive">
                    Delete
                  </button>
                </form>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

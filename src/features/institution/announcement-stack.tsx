import Link from "next/link";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { announcementsFor } from "@/shared/institution/announcements";
import { DismissButton } from "./student-comm";

/** Unread announcements, newest first, above the Advisor chat. Nothing at all when there are none. */
export async function AnnouncementStack() {
  const student = await getCurrentStudent();
  const unread = announcementsFor(db, student.id).filter((a) => a.unread);
  if (unread.length === 0) return null;
  return (
    <section aria-label="Announcements" className="mx-auto mb-3 w-full max-w-3xl space-y-2">
      {unread.slice(0, 3).map((a) => (
        <div key={a.id} className="flex items-start gap-2 rounded-lg border bg-card p-3 text-sm">
          <div className="min-w-0 flex-1">
            {a.title && <p className="font-medium">{a.title}</p>}
            <p className="whitespace-pre-line">{a.body}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {a.from}, {a.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </p>
          </div>
          <DismissButton id={a.id} />
        </div>
      ))}
      <p className="text-xs">
        <Link href="/announcements" className="underline underline-offset-4">
          See all announcements
        </Link>
      </p>
    </section>
  );
}

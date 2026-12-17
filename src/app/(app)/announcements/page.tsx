import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { announcementsFor } from "@/shared/institution/announcements";

export const metadata: Metadata = { title: "Announcements" };

export default function AnnouncementsPage() {
  return (
    <Suspense fallback={<Loading label="announcements" />}>
      <All />
    </Suspense>
  );
}

async function All() {
  const student = await getCurrentStudent();
  const list = announcementsFor(db, student.id);
  return (
    <>
      <PageHeader title="Announcements" tip="Messages from your advising office." />
      {list.length === 0 && <p className="text-sm text-muted-foreground">Nothing yet.</p>}
      <ul className="max-w-2xl space-y-3">
        {list.map((a) => (
          <li key={a.id} className="rounded-lg border p-3 text-sm">
            {a.title && <p className="font-medium">{a.title}</p>}
            <p className="whitespace-pre-line">{a.body}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {a.from}, {a.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

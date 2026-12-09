import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { isAdminSession } from "@/shared/auth/admin";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { libraryDocFor } from "@/shared/knowledge/library";

export const metadata: Metadata = { title: "School library" };

export default function LibraryDocPage({ params }: PageProps<"/library/[id]">) {
  return (
    <Suspense fallback={<Loading label="the document" />}>
      <Doc params={params} />
    </Suspense>
  );
}

async function Doc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const student = await getCurrentStudent();
  const found = libraryDocFor(db, student.id, id, await isAdminSession());
  if (!found) notFound();
  const { doc, text } = found;
  return (
    <article className="mx-auto max-w-3xl space-y-3">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">{doc.title}</h1>
        <p className="text-sm text-muted-foreground">
          {doc.kind} · {doc.school ?? "every school"}
          {doc.sourceUrl && /^https?:\/\//.test(doc.sourceUrl) && (
            <>
              {" · "}
              <a
                href={doc.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
              >
                original source
              </a>
            </>
          )}
        </p>
      </header>
      <div className="space-y-3 text-sm leading-relaxed whitespace-pre-wrap">{text}</div>
    </article>
  );
}

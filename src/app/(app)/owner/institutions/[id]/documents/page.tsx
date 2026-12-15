import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireInstitutionAdmin } from "@/shared/auth/institution-admin";
import { db } from "@/shared/db/client";
import { DeleteLibraryDocButton, RefreshLibraryDocButton } from "@/features/admin/admin-forms";
import { listLibraryDocs } from "@/shared/knowledge/library";
import { schoolsMatch } from "@/shared/knowledge/store";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import Link from "next/link";

type Props = { params: Promise<{ id: string }> };

export default function DocumentsPage({ params }: Props) {
  return (
    <Suspense fallback={<Loading label="the documents" />}>
      <Documents params={params} />
    </Suspense>
  );
}

async function Documents({ params }: Props) {
  const { institution: s } = await requireInstitutionAdmin((await params).id);
  const docs = listLibraryDocs(db).filter((d) => d.school !== null && schoolsMatch(s.name, d.school));
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>
          Documents for {s.name} ({docs.length})
        </CardTitle>
        <CardDescription className="text-xs">
          Only this institution&apos;s students see these. To add one, use{" "}
          <Link href="/owner/library" className="underline underline-offset-2">
            Platform, Library
          </Link>{" "}
          and enter this institution&apos;s name.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {docs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ul className="divide-y">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <a href={`/library/${d.id}`} className="font-medium underline-offset-4 hover:underline">
                    {d.title}
                  </a>
                  <p className="text-xs text-muted-foreground">
                    {d.kind} · added {d.createdAt.toLocaleDateString()}
                    {d.fetchedAt ? ` · last read ${d.fetchedAt.toLocaleDateString()}` : ""}
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  {(d.sourceUrl || d.kind === "calendar") && <RefreshLibraryDocButton docId={d.id} />}
                  <DeleteLibraryDocButton docId={d.id} title={d.title} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

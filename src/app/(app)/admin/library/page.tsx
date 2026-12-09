import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { countBySource } from "@/shared/health/log";
import { knownSchools, listLibraryDocs } from "@/shared/knowledge/library";
import { AddLibraryDocForm, DeleteLibraryDocButton } from "@/features/admin/admin-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default function AdminLibraryPage() {
  return (
    <Suspense fallback={<Loading label="the library" />}>
      <Library />
    </Suspense>
  );
}

async function Library() {
  await requireAdmin();
  const docs = listLibraryDocs(db);
  const schools = knownSchools(db);
  const misses7 = countBySource(db, "advisor-miss", 7);
  const misses30 = countBySource(db, "advisor-miss", 30);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Add to the school library</CardTitle>
          <CardDescription>
            Handbooks, policies, catalogs and study guides the Advisor can quote. Students only see their own
            school&apos;s documents (matched to the school on their profile) plus the ones left for every school.
            Anything you add here is readable by those students, so don&apos;t add private documents.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AddLibraryDocForm schools={schools} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Questions the Advisor found nothing for</CardTitle>
          <CardDescription>
            {misses7} in the last 7 days, {misses30} in the last 30. Only the count is kept, never the question. A high
            number means the library or the search needs to cover more.
          </CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>In the library ({docs.length})</CardTitle>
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
                      {d.kind} · {d.school ?? "every school"}
                      {d.sourceUrl ? ` · from ${hostOf(d.sourceUrl)}` : ""} · added {d.createdAt.toLocaleDateString()}
                    </p>
                  </div>
                  <DeleteLibraryDocButton docId={d.id} title={d.title} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

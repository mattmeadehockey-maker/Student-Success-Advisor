import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { countBySource } from "@/shared/health/log";
import { knownSchools, listLibraryDocs } from "@/shared/knowledge/library";
import {
  AddLibraryDocForm,
  DeleteLibraryDocButton,
  PromoteFileButton,
  RefreshLibraryDocButton,
} from "@/features/admin/admin-forms";
import { promotableFiles } from "@/features/files/store";
import { accountProfiles } from "@/shared/db/schema";
import { inArray } from "drizzle-orm";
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
  const offered = promotableFiles(db, 50);
  const schoolOf = new Map(
    offered.length
      ? db
          .select({ id: accountProfiles.studentId, s: accountProfiles.school })
          .from(accountProfiles)
          .where(inArray(accountProfiles.studentId, [...new Set(offered.map((f) => f.studentId))]))
          .all()
          .map((r) => [r.id, r.s] as const)
      : [],
  );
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
          <CardTitle>Documents students dropped ({offered.length})</CardTitle>
          <CardDescription>
            Private to each student unless you add one here, and only files they left marked &ldquo;may help other
            students&rdquo;. Adding copies the text into the library for that student&apos;s school; nothing names the
            student. Skim the file first.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {offered.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing waiting.</p>
          ) : (
            <ul className="divide-y">
              {offered.map((f) => (
                <li key={f.id} className="space-y-1.5 py-2 text-sm">
                  <p className="text-xs text-muted-foreground">
                    {f.kind} · {schoolOf.get(f.studentId) ?? "no school on profile"} ·{" "}
                    {f.textChars.toLocaleString("en-US")} characters · {f.uploadedAt.toLocaleDateString()}
                  </p>
                  <PromoteFileButton fileId={f.id} title={f.originalName.replace(/.pdf$/i, "")} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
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
    </div>
  );
}

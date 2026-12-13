import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { countBySource } from "@/shared/health/log";
import { knownSchools, listLibraryDocs } from "@/shared/knowledge/library";
import {
  AddLibraryDocForm,
  BookingLinkForm,
  DeleteLibraryDocButton,
  PromoteFileButton,
  RefreshLibraryDocButton,
} from "@/features/admin/admin-forms";
import { upcomingSchoolDates } from "@/shared/knowledge/school-dates";
import { listSchoolSettings } from "@/shared/school/booking";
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
  const settings = listSchoolSettings(db);
  const today = new Date().toISOString().slice(0, 10);
  const dates = schools.map((school) => ({ school, dates: upcomingSchoolDates(db, school, today, 120, 8) }));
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
          <CardTitle>Advising booking pages</CardTitle>
          <CardDescription>
            When the Advisor suggests talking to a human advisor, the student&apos;s card opens their school&apos;s
            booking page (matched to the school on their profile) after they copy a brief to paste into it.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {settings.map((s) => (
            <BookingLinkForm key={s.id} school={s.school} url={s.bookingUrl} label={s.bookingLabel} />
          ))}
          <div>
            <p className="mb-1 text-xs text-muted-foreground">Add a school</p>
            <BookingLinkForm />
          </div>
        </CardContent>
      </Card>
      {dates.some((s) => s.dates.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>School dates the Advisor knows</CardTitle>
            <CardDescription>
              Read from academic calendars in the library; the next ones go on each student&apos;s fact sheet. Refresh a
              calendar if these look wrong.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {dates
              .filter((s) => s.dates.length > 0)
              .map((s) => (
                <div key={s.school}>
                  <h3 className="label-caps mb-1">{s.school}</h3>
                  <ul className="divide-y">
                    {s.dates.map((d) => (
                      <li key={`${d.date}-${d.title}`} className="flex justify-between gap-3 py-1">
                        <span>{d.title}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {d.date}
                          {d.endDate ? ` to ${d.endDate}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </CardContent>
        </Card>
      )}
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

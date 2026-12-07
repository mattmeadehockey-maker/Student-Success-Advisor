import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { TranscriptUploadForm } from "@/features/data/transcript/components/upload-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { getTranscriptSettings } from "@/features/data/data/transcript";

export const metadata: Metadata = { title: "Transcript" };

export default function TranscriptSettingsPage({ searchParams }: PageProps<"/settings/transcript">) {
  return (
    <SettingsScreen
      title="Transcript"
      description="Upload your Workday transcript so the app knows every past semester, your credits and your cumulative GPA."
    >
      <Suspense fallback={<Loading label="transcript" />}>
        <TranscriptContent searchParams={searchParams} />
      </Suspense>
    </SettingsScreen>
  );
}

async function TranscriptContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [data, sp] = await Promise.all([getTranscriptSettings(), searchParams]);
  const link = "font-medium underline underline-offset-4";
  return (
    <>
      {sp.applied && data.applied && (
        <p role="status" className="rounded-lg border border-emerald-600/30 bg-emerald-600/5 p-3 text-sm">
          Imported {data.applied.terms} semesters and {data.applied.courses} courses.{" "}
          <Link href="/transcript" className={link}>
            See your history
          </Link>
          .
        </p>
      )}

      {data.applied && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Your transcript</CardTitle>
            <CardDescription className="text-xs">
              {data.applied.terms} semesters, {data.applied.courses} courses
              {data.applied.program ? ` · ${data.applied.program}` : ""}
              {data.applied.appliedAt ? ` · imported ${data.applied.appliedAt.toLocaleDateString()}` : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm">
            <Link href="/transcript" className={link}>
              View past semesters and credits
            </Link>
          </CardContent>
        </Card>
      )}

      <Card size="sm">
        <CardHeader>
          <CardTitle>{data.applied ? "Import a newer transcript" : "Import your transcript"}</CardTitle>
          <CardDescription className="text-xs">
            The PDF goes to Google&apos;s Gemini API to be read, using your own free key. It is read in memory and is
            not saved here, so your student ID and birth date are never kept. You review every row before anything is
            imported.
            {data.applied && " Importing again replaces the old transcript but keeps the names and choices you set."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TranscriptUploadForm disabled={!data.claudeKeySet} />
          {!data.claudeKeySet && (
            <p className="mt-2 text-xs text-muted-foreground">
              Reading a PDF needs a free Gemini API key.{" "}
              <Link href="/settings/syllabi" className={link}>
                Add one in Settings → Syllabi
              </Link>
              , or enter the transcript by hand.
            </p>
          )}
        </CardContent>
      </Card>

      {data.drafts.length > 0 && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Unfinished imports</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {data.drafts.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">
                    {d.fileName} ·{" "}
                    {d.status === "ready" ? "ready to review" : d.status === "failed" ? "couldn't be read" : "reading"}
                  </span>
                  <Link href={`/transcript/${d.id}`} className={link}>
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}

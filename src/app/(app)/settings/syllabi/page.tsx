import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/app-shell/no-data";
import { SettingsScreen, StatusRow } from "@/components/settings/parts";
import { UploadForm } from "@/components/syllabus/upload-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUploadFormData } from "@/lib/data/syllabus";
import { integrationStatus } from "@/lib/env";

export const metadata: Metadata = { title: "Syllabi" };

export default function SyllabiSettingsPage({ searchParams }: PageProps<"/settings/syllabi">) {
  return (
    <SettingsScreen
      title="Syllabi"
      description="Claude reads the grading breakdown, assignments, dates and rules; you review everything before it's saved."
    >
      <Suspense fallback={<Loading label="syllabi" />}>
        <SyllabiForm searchParams={searchParams} />
      </Suspense>
    </SettingsScreen>
  );
}

async function SyllabiForm({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const upload = await getUploadFormData();
  const sp = await searchParams;
  const status = integrationStatus();
  if (!upload) return null;
  const requested = typeof sp.course === "string" ? sp.course : "";
  const courseId = upload.courses.some((c) => c.id === requested) ? requested : "";

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Upload a syllabus</CardTitle>
          <CardDescription className="text-xs">
            The PDF goes to Anthropic&apos;s API to be read and is stored only on this computer.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UploadForm
            key={courseId}
            courses={upload.courses}
            defaultCourseId={courseId}
            disabled={!upload.anthropicConfigured}
          />
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Reading</CardTitle>
          <CardDescription className="text-xs">
            Set in <code className="rounded bg-muted px-1 py-0.5">.env.local</code>, then restart the app. The key stays
            on the server; this page only shows whether it&apos;s set.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          <StatusRow label="API key (ANTHROPIC_API_KEY)" state={status.anthropicKey} />
          <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
            <span>Model (ANTHROPIC_MODEL)</span>
            <code className="text-muted-foreground">{status.anthropicModel}</code>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

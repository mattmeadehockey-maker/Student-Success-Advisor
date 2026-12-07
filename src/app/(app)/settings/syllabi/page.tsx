import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { ClaudeKeyForm } from "@/shared/claude/claude-key-form";
import { GeminiKeyForm } from "@/shared/gemini/gemini-key-form";
import { UploadForm } from "@/features/courses/syllabus/components/upload-form";
import { SyllabusList } from "@/features/courses/syllabus/components/syllabus-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { getUploadFormData } from "@/features/courses/data/syllabus";
import { claudeStatus } from "@/shared/claude/config";
import { geminiStatus } from "@/shared/gemini/config";

export const metadata: Metadata = { title: "Syllabi" };

export default function SyllabiSettingsPage({ searchParams }: PageProps<"/settings/syllabi">) {
  return (
    <SettingsScreen
      title="Syllabi"
      description="Gemini reads the grading breakdown, assignments, dates and rules; you review everything before it's saved."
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
  if (!upload) return null;
  const claude = claudeStatus(upload.studentId);
  const gemini = geminiStatus(upload.studentId);
  const requested = typeof sp.course === "string" ? sp.course : "";
  const courseId = upload.courses.some((c) => c.id === requested) ? requested : "";

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Upload a syllabus</CardTitle>
          <CardDescription className="text-xs">
            The PDF goes to Google&apos;s Gemini API to be read, using your free key below, and is stored on the server
            this app runs on.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UploadForm
            key={courseId}
            courses={upload.courses}
            semesters={upload.semesters}
            defaultCourseId={courseId}
            disabled={!upload.anthropicConfigured}
          />
        </CardContent>
      </Card>

      <Card size="sm" id="uploaded">
        <CardHeader>
          <CardTitle>Uploaded syllabi</CardTitle>
          <CardDescription className="text-xs">
            Open one to see what Gemini read from it. A course&apos;s own page also links to its syllabus.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SyllabusList />
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Gemini API key (free)</CardTitle>
          <CardDescription className="text-xs">Your own key, used to read your syllabi and transcript.</CardDescription>
        </CardHeader>
        <CardContent>
          <GeminiKeyForm source={gemini.source} model={gemini.model} />
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Claude API key (optional)</CardTitle>
          <CardDescription className="text-xs">
            Only for rewording your plan and suggesting study steps.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClaudeKeyForm source={claude.source} model={claude.model} />
        </CardContent>
      </Card>
    </>
  );
}

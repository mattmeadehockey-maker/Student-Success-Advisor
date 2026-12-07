import { UploadForm } from "@/features/courses/syllabus/components/upload-form";
import { SyllabusList } from "@/features/courses/syllabus/components/syllabus-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { getUploadFormData } from "@/features/courses/data/syllabus";

/** Settings → Links & API connectors: upload a syllabus, and the syllabi already uploaded. */
export async function SyllabusSection({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const upload = await getUploadFormData();
  const sp = await searchParams;
  if (!upload) return null;
  const requested = typeof sp.course === "string" ? sp.course : "";
  const courseId = upload.courses.some((c) => c.id === requested) ? requested : "";

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Upload a syllabus</CardTitle>
          <CardDescription className="text-xs">
            The PDF goes to Google&apos;s Gemini API to be read, using your free key above, and is stored on the server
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
          {!upload.anthropicConfigured && (
            <p className="mt-2 text-xs text-muted-foreground">
              Reading a PDF needs a free Gemini API key.{" "}
              <a href="#api" className="font-medium underline underline-offset-4">
                Add one under API connectors above
              </a>
              .
            </p>
          )}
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
    </>
  );
}

import { NeedsKeyNote } from "@/shared/gemini/needs-key-note";
import { UploadForm } from "@/features/courses/syllabus/components/upload-form";
import { SyllabusList } from "@/features/courses/syllabus/components/syllabus-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { getUploadFormData } from "@/features/courses/data/syllabus";

/** Settings → Uploads: upload a syllabus, and the syllabi already uploaded. */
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
            Google&apos;s Gemini AI reads the PDF, and the file is kept on this site&apos;s server so you can open it
            later.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UploadForm
            key={courseId}
            courses={upload.courses}
            semesters={upload.semesters}
            defaultCourseId={courseId}
            disabled={!upload.geminiConfigured}
          />
          {!upload.geminiConfigured && <NeedsKeyNote />}
        </CardContent>
      </Card>

      <Card size="sm" id="uploaded">
        <CardHeader>
          <CardTitle>Uploaded syllabi</CardTitle>
          <CardDescription className="text-xs">
            Open one to see what Gemini read from it. Each course page also links to its syllabus.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SyllabusList />
        </CardContent>
      </Card>
    </>
  );
}

import { and, eq } from "drizzle-orm";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { syllabusDocs } from "@/shared/db/schema";
import { readUpload } from "@/features/courses/syllabus/service";

/** Serves an uploaded syllabus PDF to its owner, for checking the review against. */
export async function GET(_req: Request, ctx: RouteContext<"/syllabus/[id]/pdf">) {
  const { id } = await ctx.params;
  const student = await getCurrentStudent();
  const doc = student
    ? db
        .select({ filePath: syllabusDocs.filePath, originalName: syllabusDocs.originalName })
        .from(syllabusDocs)
        .where(and(eq(syllabusDocs.id, id), eq(syllabusDocs.studentId, student.id)))
        .get()
    : undefined;
  if (!doc) return new Response("Not found", { status: 404 });

  let bytes: Uint8Array;
  try {
    bytes = await readUpload(student!.id, doc.filePath);
  } catch {
    return new Response("The PDF is no longer on disk.", { status: 404 });
  }
  const name = doc.originalName.replace(/["\r\n]/g, "");
  return new Response(new Blob([bytes as BlobPart], { type: "application/pdf" }), {
    headers: {
      "Content-Disposition": `inline; filename="${name}"`,
      "X-Content-Type-Options": "nosniff",
      // next.config.ts leaves this route out of the site-wide headers (see there), so the ones that matter are here.
      "X-Frame-Options": "DENY",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "private, no-store",
    },
  });
}

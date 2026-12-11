import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { readUpload } from "@/features/courses/syllabus/service";
import { ownedFile } from "@/features/files/store";

/** Serves a file the student dropped on the Files page back to them (and only them). */
export async function GET(_req: Request, ctx: RouteContext<"/files/[id]/pdf">) {
  const { id } = await ctx.params;
  const student = await getCurrentStudent();
  const file = student ? ownedFile(db, student.id, id) : undefined;
  if (!file) return new Response("Not found", { status: 404 });

  let bytes: Uint8Array;
  try {
    bytes = await readUpload(student!.id, file.filePath);
  } catch {
    return new Response("The PDF is no longer on disk.", { status: 404 });
  }
  const name = file.originalName.replace(/["\r\n]/g, "");
  return new Response(new Blob([bytes as BlobPart], { type: "application/pdf" }), {
    headers: {
      "Content-Disposition": `inline; filename="${name}"`,
      "X-Content-Type-Options": "nosniff",
      // next.config.ts leaves PDF routes out of the site-wide headers (see there), so the ones that matter are here.
      "X-Frame-Options": "DENY",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "private, no-store",
    },
  });
}

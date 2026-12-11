import { db } from "@/shared/db/client";
import { recordClick, safeTarget } from "@/features/email/tracking";

/**
 * A link inside one of our emails. Notes that the email was clicked, then sends the person on to the page. Only
 * same-site paths are followed, so this can never bounce anyone to another website.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  try {
    recordClick(db, id);
  } catch {
    // A failed note must not stop the person from reaching the page.
  }
  // A relative Location, so it works behind the proxy whatever host the request seems to come from.
  return new Response(null, { status: 302, headers: { Location: safeTarget(url.searchParams.get("to")) } });
}

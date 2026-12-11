import { requireAdmin } from "@/shared/auth/admin";
import { emailConfig } from "@/shared/email/config";
import { PREVIEWS } from "@/features/email/preview-fixtures";

/**
 * Shows a sample of one email, for the admin: the HTML as a mail app would draw it, or the plain-text version with
 * ?format=text. Fixed sample data only; nothing here reads a student's data or sends anything.
 */
export async function GET(req: Request, ctx: RouteContext<"/admin/email/preview/[kind]">) {
  await requireAdmin();
  const { kind } = await ctx.params;
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" };

  if (kind === "index") {
    const items = Object.entries(PREVIEWS)
      .map(
        ([k, p]) =>
          `<li><a href="/admin/email/preview/${k}">${p.label}</a> (<a href="/admin/email/preview/${k}?format=text">plain text</a>)</li>`,
      )
      .join("");
    return new Response(
      `<!doctype html><meta charset="utf-8"><title>Email previews</title><body style="font-family:sans-serif;padding:24px"><h1>Email previews</h1><ul>${items}</ul>`,
      { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  const preview = PREVIEWS[kind];
  if (!preview) return new Response("No such email.", { status: 404, headers });
  const msg = preview.build(emailConfig().appUrl);
  if (new URL(req.url).searchParams.get("format") === "text")
    return new Response(`Subject: ${msg.subject}\n\n${msg.text}`, {
      headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
    });
  return new Response(msg.html, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
}

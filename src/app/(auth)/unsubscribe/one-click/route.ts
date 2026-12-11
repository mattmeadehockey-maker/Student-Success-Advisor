import { db } from "@/shared/db/client";
import { applyTokenChoice } from "@/features/email/preferences";

/**
 * One-click unsubscribe (RFC 8058): a mail app POSTs here when someone presses its own "Unsubscribe" button, so
 * Gmail and Yahoo accept our bulk email. The token in the address is the key. A plain GET does nothing, so a link
 * scanner can't unsubscribe anyone.
 */
export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  return applyTokenChoice(db, token, "unsubscribe_all")
    ? new Response("Unsubscribed", { status: 200 })
    : new Response("Unknown link", { status: 404 });
}

export function GET() {
  return new Response("Use the Unsubscribe button in your mail app, or open the link from the email.", { status: 405 });
}

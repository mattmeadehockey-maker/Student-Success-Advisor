import { db } from "@/shared/db/client";
import { handleResendEvent, verifySvix, type ResendEvent } from "@/features/email/webhook";
import { logHealth } from "@/shared/health/log";

/**
 * Resend calls this when a message bounces or is marked as spam (set it up under Resend → Webhooks, with
 * RESEND_WEBHOOK_SECRET from there). Open to the internet by design; the signature is the key. Without the secret
 * it answers 503 and changes nothing.
 */
export async function POST(req: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) return new Response("Not configured", { status: 503 });
  const body = await req.text();
  const ok = verifySvix(
    secret,
    {
      id: req.headers.get("svix-id"),
      timestamp: req.headers.get("svix-timestamp"),
      signature: req.headers.get("svix-signature"),
    },
    body,
  );
  if (!ok) return new Response("Bad signature", { status: 401 });
  let event: ResendEvent;
  try {
    event = JSON.parse(body) as ResendEvent;
  } catch {
    return new Response("Bad body", { status: 400 });
  }
  const result = handleResendEvent(db, event);
  if (result !== "ignored") logHealth(db, { kind: "email", ok: false, source: `webhook ${result}`, detail: result });
  return new Response("ok");
}

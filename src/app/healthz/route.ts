import { connection } from "next/server";
import { db } from "@/shared/db/client";

/**
 * For the host's health check and an uptime monitor: 200 when the app can read its database, 503 when it
 * can't. Says nothing else, so it is safe to leave open to anyone (see PUBLIC_PATHS in src/proxy.ts).
 */
export async function GET() {
  await connection(); // checked on every request, never at build time
  try {
    db.$client.prepare("select 1").get();
    return new Response("ok", { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response("database unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

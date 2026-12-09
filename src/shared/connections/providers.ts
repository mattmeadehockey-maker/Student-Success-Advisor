/**
 * Looks at the services the site runs on (Fly for the server, Resend for email) using keys the admin pasted into
 * Admin. Each call gives a plain-words result and never contains the key. `fetch` is passed in so tests can fake it.
 * Fly's key should be limited to this one app; the only thing the site ever does with it besides looking is restart.
 */

type Fetch = typeof fetch;

const FLY_API = "https://api.machines.dev/v1";
const RESEND_API = "https://api.resend.com";
const TIMEOUT_MS = 8000;

export interface Machine {
  id: string;
  state: string;
  region: string;
  updatedAt: string | null;
}

export type FlyResult = { ok: true; machines: Machine[] } | { ok: false; message: string };

function refusal(status: number, who: string): string {
  if (status === 401 || status === 403)
    return `${who} refused the key. Paste a new one, or check what it is allowed to do.`;
  if (status === 404) return `${who} couldn't find that. Check the app name.`;
  if (status === 429) return `${who} says too many requests. Try again in a minute.`;
  return `${who} had a problem (code ${status}). Try again shortly.`;
}

async function call(f: Fetch, url: string, token: string, init: RequestInit = {}): Promise<Response> {
  return f(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
}

const safeApp = (app: string) => /^[a-z0-9-]{1,60}$/i.test(app);

export async function flyMachines(token: string, app: string, f: Fetch = fetch): Promise<FlyResult> {
  if (!safeApp(app)) return { ok: false, message: "That doesn't look like a Fly app name." };
  try {
    const res = await call(f, `${FLY_API}/apps/${app}/machines`, token);
    if (!res.ok) return { ok: false, message: refusal(res.status, "Fly") };
    const rows = (await res.json()) as { id?: string; state?: string; region?: string; updated_at?: string }[];
    return {
      ok: true,
      machines: rows.map((m) => ({
        id: String(m.id ?? ""),
        state: String(m.state ?? "unknown"),
        region: String(m.region ?? ""),
        updatedAt: m.updated_at ?? null,
      })),
    };
  } catch {
    return { ok: false, message: "Couldn't reach Fly. Try again in a moment." };
  }
}

/** Restarts every machine of the app (one, today). */
export async function flyRestart(
  token: string,
  app: string,
  f: Fetch = fetch,
): Promise<{ ok: boolean; message: string }> {
  const list = await flyMachines(token, app, f);
  if (!list.ok) return list;
  if (list.machines.length === 0) return { ok: false, message: "Fly shows no machines for this app." };
  try {
    for (const m of list.machines) {
      if (!/^[a-z0-9]+$/i.test(m.id)) continue;
      const res = await call(f, `${FLY_API}/apps/${app}/machines/${m.id}/restart`, token, { method: "POST" });
      if (!res.ok) return { ok: false, message: refusal(res.status, "Fly") };
    }
    return { ok: true, message: "Restart started. The site is unavailable for about half a minute." };
  } catch {
    return { ok: false, message: "Couldn't reach Fly. Try again in a moment." };
  }
}

export interface Domain {
  name: string;
  status: string;
}

export type ResendResult =
  | { ok: true; domains: Domain[]; recent: { total: number; bounced: number; complained: number } | null }
  | { ok: false; message: string };

export async function resendStatus(key: string, f: Fetch = fetch): Promise<ResendResult> {
  try {
    const res = await call(f, `${RESEND_API}/domains`, key);
    if (!res.ok)
      return {
        ok: false,
        message:
          res.status === 401 || res.status === 403
            ? "Resend refused the key. Looking at domains needs a full-access key, not a sending-only one."
            : refusal(res.status, "Resend"),
      };
    const body = (await res.json()) as { data?: { name?: string; status?: string }[] };
    const domains = (body.data ?? []).map((d) => ({
      name: String(d.name ?? ""),
      status: String(d.status ?? "unknown"),
    }));
    let recent: { total: number; bounced: number; complained: number } | null = null;
    try {
      const mail = await call(f, `${RESEND_API}/emails?limit=50`, key);
      if (mail.ok) {
        const m = (await mail.json()) as { data?: { last_event?: string }[] };
        const rows = m.data ?? [];
        recent = {
          total: rows.length,
          bounced: rows.filter((r) => r.last_event === "bounced").length,
          complained: rows.filter((r) => r.last_event === "complained").length,
        };
      }
    } catch {
      recent = null;
    }
    return { ok: true, domains, recent };
  } catch {
    return { ok: false, message: "Couldn't reach Resend. Try again in a moment." };
  }
}

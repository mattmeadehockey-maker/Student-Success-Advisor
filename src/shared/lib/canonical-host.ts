/**
 * Sends visitors on an old or alternate address (ssadvisor.fly.dev, www.) to the site's one public address, so
 * everyone signs in on the same host (browsers keep sign-ins per address) and emailed links match.
 *
 *   APP_URL              the public address, e.g. https://studentsuccessadvisor.com
 *   REDIRECT_FROM_HOSTS  comma-separated hosts to send there, e.g. "ssadvisor.fly.dev,www.studentsuccessadvisor.com"
 *
 * Only hosts named in REDIRECT_FROM_HOSTS are redirected, so Fly's health check (which calls the machine by its
 * internal address) and local development are never affected. Pure, so it is tested on its own.
 */

type Env = Record<string, string | undefined>;

export function canonicalRedirect(
  host: string | null,
  pathname: string,
  search: string,
  env: Env = process.env,
): string | null {
  if (!host || pathname === "/healthz") return null;
  const from = (env.REDIRECT_FROM_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  if (from.length === 0 || !from.includes(host.trim().toLowerCase())) return null;

  let target: URL;
  try {
    target = new URL(env.APP_URL ?? "");
  } catch {
    return null; // no usable APP_URL: leave the request alone rather than guess
  }
  if (target.protocol !== "https:" || from.includes(target.host.toLowerCase())) return null; // never loop
  return `${target.origin}${pathname}${search}`;
}

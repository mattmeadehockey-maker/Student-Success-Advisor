/**
 * Microsoft Entra ID (Azure AD) sign-in by OpenID Connect, authorization-code flow with PKCE. Pure: no cookies,
 * no Next imports, and the network is passed in, so tests run against a stand-in identity provider.
 * The id_token is checked here (RS256 signature against the tenant's published keys, issuer, audience, nonce, expiry,
 * tenant) so no other code trusts a claim that was not verified.
 */

import { createHash, createPublicKey, randomBytes, verify as cryptoVerify, type JsonWebKey } from "node:crypto";

export interface EntraConfig {
  /** The institution's directory (tenant) id, a GUID. */
  tenantId: string;
  /** The application (client) id the institution registered for this app. */
  clientId: string;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isGuid = (s: string) => GUID.test(s.trim());

const b64u = (b: Buffer) => b.toString("base64url");
export const authority = (tenantId: string) => `https://login.microsoftonline.com/${tenantId}/v2.0`;
export const jwksUrl = (tenantId: string) => `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`;
export const tokenUrl = (tenantId: string) => `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;

export function newPkce(): { verifier: string; challenge: string } {
  const verifier = b64u(randomBytes(32));
  return { verifier, challenge: b64u(createHash("sha256").update(verifier).digest()) };
}

export const newToken = () => b64u(randomBytes(24));

export function authorizationUrl(
  cfg: EntraConfig,
  p: { redirectUri: string; state: string; nonce: string; challenge: string; loginHint?: string },
): string {
  const q = new URLSearchParams({
    client_id: cfg.clientId,
    response_type: "code",
    redirect_uri: p.redirectUri,
    response_mode: "query",
    scope: "openid profile email",
    state: p.state,
    nonce: p.nonce,
    code_challenge: p.challenge,
    code_challenge_method: "S256",
  });
  if (p.loginHint) q.set("login_hint", p.loginHint);
  return `https://login.microsoftonline.com/${cfg.tenantId}/oauth2/v2.0/authorize?${q}`;
}

export interface IdClaims {
  /** Stable per-person id inside the tenant. */
  subject: string;
  tenantId: string;
  email: string;
  name: string;
  groups: string[];
}

export type VerifyResult = { ok: true; claims: IdClaims } | { ok: false; reason: string };

type Jwks = { keys: (JsonWebKey & { kid?: string })[] };

const decode = (part: string) => {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
};

/** Checks an id_token. Returns only claims that passed every check. */
export function verifyIdToken(
  token: string,
  expect: { cfg: EntraConfig; nonce: string; jwks: Jwks; now: Date },
): VerifyResult {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "The sign-in response was malformed." };
  const header = decode(parts[0]);
  const body = decode(parts[1]);
  if (!header || !body) return { ok: false, reason: "The sign-in response was malformed." };
  if (header.alg !== "RS256") return { ok: false, reason: "Unsupported signature type." };
  const jwk = expect.jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) return { ok: false, reason: "The signing key was not recognized." };
  let valid = false;
  try {
    valid = cryptoVerify(
      "RSA-SHA256",
      Buffer.from(`${parts[0]}.${parts[1]}`),
      createPublicKey({ key: jwk, format: "jwk" }),
      Buffer.from(parts[2], "base64url"),
    );
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "The sign-in signature did not check out." };
  const { tenantId, clientId } = expect.cfg;
  if (body.iss !== authority(tenantId)) return { ok: false, reason: "The sign-in came from a different directory." };
  if (body.tid !== tenantId) return { ok: false, reason: "The sign-in came from a different directory." };
  if (body.aud !== clientId) return { ok: false, reason: "The sign-in was meant for a different app." };
  if (body.nonce !== expect.nonce) return { ok: false, reason: "The sign-in did not match this browser. Try again." };
  const nowS = Math.floor(expect.now.getTime() / 1000);
  if (typeof body.exp !== "number" || body.exp + 60 < nowS) return { ok: false, reason: "The sign-in expired." };
  if (typeof body.nbf === "number" && body.nbf - 60 > nowS)
    return { ok: false, reason: "The sign-in is not valid yet." };
  const subject = typeof body.oid === "string" ? body.oid : typeof body.sub === "string" ? body.sub : "";
  const email = String(body.email ?? body.preferred_username ?? "")
    .trim()
    .toLowerCase();
  if (!subject || !email.includes("@")) return { ok: false, reason: "Microsoft did not share an email address." };
  const groups = Array.isArray(body.groups) ? body.groups.filter((g): g is string => typeof g === "string") : [];
  return { ok: true, claims: { subject, tenantId, email, name: String(body.name ?? ""), groups } };
}

/** Swaps the one-time code for an id_token at Microsoft. `fetcher` is global fetch in production. */
export async function exchangeCode(
  cfg: EntraConfig,
  p: { code: string; redirectUri: string; verifier: string; clientSecret: string },
  fetcher: typeof fetch = fetch,
): Promise<{ ok: true; idToken: string } | { ok: false; reason: string }> {
  try {
    const res = await fetcher(tokenUrl(cfg.tenantId), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: p.clientSecret,
        grant_type: "authorization_code",
        code: p.code,
        redirect_uri: p.redirectUri,
        code_verifier: p.verifier,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as { id_token?: string };
    if (!res.ok || !json.id_token) return { ok: false, reason: "Microsoft did not accept the sign-in." };
    return { ok: true, idToken: json.id_token };
  } catch {
    return { ok: false, reason: "Could not reach Microsoft. Try again." };
  }
}

export async function fetchJwks(tenantId: string, fetcher: typeof fetch = fetch): Promise<Jwks | null> {
  try {
    const res = await fetcher(jwksUrl(tenantId), { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const json = (await res.json()) as Jwks;
    return Array.isArray(json.keys) ? json : null;
  } catch {
    return null;
  }
}

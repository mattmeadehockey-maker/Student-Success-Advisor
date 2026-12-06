/**
 * Response headers that tell browsers what the app may do. Pure, so a test can read them and next.config.ts
 * can use them. The Content-Security-Policy is the "without nonces" form from the Next.js guide: a nonce
 * needs every page rendered per request, which would give up the static shell these pages are built on.
 * So scripts may be inline (what Next's own page scripts need), and the rest is locked down: no plugins,
 * no framing, forms and fetches only to this site, nothing loaded from other sites.
 */

export interface Header {
  key: string;
  value: string;
}

export function contentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** `production` is a real deployment behind https: the policy and HSTS would only get in the way of local development. */
export function securityHeaders(production: boolean): Header[] {
  const always: Header[] = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
  if (!production) return always;
  return [
    ...always,
    { key: "Content-Security-Policy", value: contentSecurityPolicy() },
    // Browsers only honour this over https; 180 days, this host only.
    { key: "Strict-Transport-Security", value: "max-age=15552000" },
  ];
}

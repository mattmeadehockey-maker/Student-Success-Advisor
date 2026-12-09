/**
 * Reads the text of a web page (and, if asked, the pages it links to on the same site) so an admin can add it to the
 * school library. No Next imports, so tests run it with a fake `fetch` and a fake name lookup.
 *
 * The server holds secrets and may sit next to other services, so every address is checked before it is fetched: https
 * only in production, nothing that resolves to a private address, redirects followed by hand and re-checked at each hop,
 * and a time and size limit on every page.
 */

import dns from "node:dns/promises";
import net from "node:net";
import { allowLocalHttp, isLocalDevHost, isPrivateAddress } from "@/features/data/canvas/outbound";
import { pdfText } from "./pdf-text";

export class WebReadError extends Error {}

export const MAX_PAGES = 40;
export const MAX_PAGE_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 15_000;
const CONCURRENCY = 3;
const MIN_PAGE_CHARS = 40;

export type Lookup = (hostname: string) => Promise<string[]>;
const realLookup: Lookup = async (hostname) => (await dns.lookup(hostname, { all: true })).map((a) => a.address);

export interface WebPage {
  url: string;
  title: string;
  chars: number;
}

export interface WebRead {
  /** The pages' text, each starting with its title, one after another. */
  text: string;
  pages: WebPage[];
  /** Pages that were not used, and why, in words an admin can read. */
  skipped: { url: string; reason: string }[];
  /** True when the size limit cut some pages off. */
  truncated: boolean;
}

export interface ReadOptions {
  followLinks?: boolean;
  maxPages?: number;
  maxChars?: number;
  fetchImpl?: typeof fetch;
  lookup?: Lookup;
}

// --- HTML to text ----------------------------------------------------------------------------------------------

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  hellip: "…",
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const dropBlocks = (html: string, tags: string[]) =>
  tags.reduce((h, t) => h.replace(new RegExp(`<${t}\\b[\\s\\S]*?</${t}\\s*>`, "gi"), " "), html);

/** The page without scripts, styles and the site's menus, headers and footers; just the `<main>` part when there is one. */
function withoutChrome(html: string): string {
  let h = html.replace(/<!--[\s\S]*?-->/g, " ");
  h = dropBlocks(h, ["script", "style", "noscript", "svg", "nav", "header", "footer", "aside", "form"]);
  const main = h.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i);
  return main ? main[1] : h;
}

const stripTags = (s: string) =>
  decodeEntities(s.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

export function pageTitle(html: string): string {
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i);
  const fromH1 = h1 ? stripTags(h1[1]) : "";
  if (fromH1) return fromH1.slice(0, 160);
  const t = html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  return (t ? stripTags(t[1]).split(/\s[|–—-]\s/)[0] : "").slice(0, 160);
}

/** Readable text: headings, paragraphs, list items and table cells on their own lines; everything else removed. */
export function htmlToText(html: string): string {
  const h = withoutChrome(html)
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article|ul|ol|table|dd|dt|blockquote|pre)\s*>/gi, "\n")
    .replace(/<(br|hr)\b[^>]*>/gi, "\n")
    .replace(/<(li|h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<\/(td|th)\s*>/gi, " | ");
  const lines = decodeEntities(h.replace(/<[^>]+>/g, " "))
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").replace(/^[ |]+|[ |]+$/g, ""))
    .filter((l) => l.length > 0);
  // The same label can repeat back to back (mobile labels beside table cells); keep one.
  return lines.filter((l, i) => l !== lines[i - 1]).join("\n");
}

const SKIP_EXT = /\.(jpe?g|png|gif|svg|webp|ico|css|js|json|xml|zip|gz|docx?|xlsx?|pptx?|mp[34]|mov|avi|woff2?)$/i;
const SKIP_PATH = /(login|logout|saml|signin|sign-in|\/user\/|\/search|\/print\/)/i;

const bareHost = (h: string) => h.toLowerCase().replace(/^www\./, "");

/** Links in the page's main content that stay on the same site, once each, without addresses that are a search or a login. */
export function extractLinks(html: string, baseUrl: string): string[] {
  const base = new URL(baseUrl);
  const found = new Set<string>();
  const body = withoutChrome(html);
  for (const m of body.matchAll(/<a\b[^>]*?\shref\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
    const raw = decodeEntities((m[2] ?? m[3] ?? "").trim());
    if (!raw || raw.startsWith("#") || /^(mailto|tel|javascript):/i.test(raw)) continue;
    let u: URL;
    try {
      u = new URL(raw, base);
    } catch {
      continue;
    }
    if (u.protocol !== "https:" && u.protocol !== "http:") continue;
    if (bareHost(u.hostname) !== bareHost(base.hostname)) continue;
    u.hash = "";
    if (u.search || SKIP_EXT.test(u.pathname) || SKIP_PATH.test(u.pathname)) continue;
    if (u.href === base.href || u.pathname.replace(/\/$/, "") === base.pathname.replace(/\/$/, "")) continue;
    found.add(u.href);
  }
  return [...found];
}

// --- Fetching --------------------------------------------------------------------------------------------------

async function assertPublic(url: URL, lookup: Lookup): Promise<void> {
  // Local development may read a test server on localhost over http; nothing else is exempt, and production never is.
  const localDev = allowLocalHttp() && isLocalDevHost(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && localDev))
    throw new WebReadError("Only https web addresses can be read.");
  if (localDev) return;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = net.isIP(host) ? [host] : await lookup(host);
  } catch {
    throw new WebReadError("That web address couldn't be found. Check it and try again.");
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress))
    throw new WebReadError("That web address isn't a public website, so it can't be read.");
}

async function readBody(res: Response): Promise<Uint8Array | null> {
  const declared = Number(res.headers.get("content-length"));
  if (declared > MAX_PAGE_BYTES) return null;
  if (!res.body) {
    const all = new Uint8Array(await res.arrayBuffer());
    return all.byteLength > MAX_PAGE_BYTES ? null : all;
  }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_PAGE_BYTES) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

type Fetched = { kind: "html"; url: string; html: string } | { kind: "pdf"; url: string; bytes: Uint8Array };

async function fetchPage(startUrl: string, fetchImpl: typeof fetch, lookup: Lookup): Promise<Fetched> {
  let url = new URL(startUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url, lookup);
    let res: Response;
    try {
      res = await fetchImpl(url.href, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "user-agent": "StudentSuccessAdvisor-Library/1.0",
          accept: "text/html,application/xhtml+xml,text/plain,application/pdf;q=0.8",
        },
      });
    } catch {
      throw new WebReadError("The page didn't respond in time or couldn't be reached.");
    }
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      if (!next) throw new WebReadError("The page redirected without saying where.");
      try {
        url = new URL(next, url);
      } catch {
        throw new WebReadError("The page redirected to an address that isn't valid.");
      }
      continue;
    }
    if (res.status === 401 || res.status === 403)
      throw new WebReadError("The site wouldn't let the page be read (it may need a sign-in).");
    if (!res.ok) throw new WebReadError(`The page couldn't be loaded (it answered ${res.status}).`);
    const type = (res.headers.get("content-type") ?? "").toLowerCase();
    const bytes = await readBody(res);
    if (!bytes) throw new WebReadError("The page is too large to read (over 2 MB).");
    if (type.includes("application/pdf")) return { kind: "pdf", url: url.href, bytes };
    if (type && !type.includes("html") && !type.includes("text/plain"))
      throw new WebReadError("That address isn't a web page or a PDF.");
    return { kind: "html", url: url.href, html: new TextDecoder("utf-8").decode(bytes) };
  }
  throw new WebReadError("The page redirected too many times.");
}

interface Extracted {
  page: WebPage;
  body: string;
  links: string[];
}

async function extract(url: string, fetchImpl: typeof fetch, lookup: Lookup): Promise<Extracted> {
  const f = await fetchPage(url, fetchImpl, lookup);
  if (f.kind === "pdf") {
    const body = await pdfText(f.bytes);
    const title = decodeURIComponent(new URL(f.url).pathname.split("/").pop() ?? "").replace(/\.pdf$/i, "") || f.url;
    return { page: { url: f.url, title, chars: body.length }, body, links: [] };
  }
  const body = htmlToText(f.html);
  return {
    page: { url: f.url, title: pageTitle(f.html) || f.url, chars: body.length },
    body,
    links: extractLinks(f.html, f.url),
  };
}

/**
 * Reads one web address, and with `followLinks` also the pages its main content links to on the same site (one level,
 * up to `maxPages` in all). Throws a WebReadError, in plain words, when nothing readable comes back.
 */
export async function readWebAddress(address: string, opts: ReadOptions = {}): Promise<WebRead> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const lookup = opts.lookup ?? realLookup;
  const maxPages = Math.max(1, Math.min(opts.maxPages ?? MAX_PAGES, MAX_PAGES));
  const maxChars = opts.maxChars ?? 200_000;

  let start: URL;
  try {
    start = new URL(address.trim());
  } catch {
    throw new WebReadError("That doesn't look like a web address. It should start with https://");
  }

  const first = await extract(start.href, fetchImpl, lookup);
  const results: Extracted[] = [first];
  const skipped: WebRead["skipped"] = [];

  if (opts.followLinks) {
    const queue = first.links.filter((l) => l !== first.page.url).slice(0, maxPages - 1);
    const overflow = first.links.length - queue.length;
    if (overflow > 0)
      skipped.push({ url: start.href, reason: `${overflow} more linked pages were over the ${maxPages}-page limit` });
    const done: (Extracted | null)[] = new Array(queue.length).fill(null);
    let next = 0;
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
        while (next < queue.length) {
          const i = next++;
          try {
            done[i] = await extract(queue[i], fetchImpl, lookup);
          } catch (e) {
            skipped.push({ url: queue[i], reason: e instanceof WebReadError ? e.message : "It couldn't be read." });
          }
        }
      }),
    );
    results.push(...done.filter((d): d is Extracted => d !== null));
  }

  const pages: WebPage[] = [];
  const parts: string[] = [];
  let total = 0;
  let truncated = false;
  for (const r of results) {
    if (r.body.length < MIN_PAGE_CHARS) {
      if (r !== first || results.length > 1) skipped.push({ url: r.page.url, reason: "It had no readable text." });
      continue;
    }
    const piece = `${r.page.title}\n${r.body}`;
    if (total + piece.length > maxChars) {
      truncated = true;
      skipped.push({ url: r.page.url, reason: "The size limit was reached." });
      continue;
    }
    total += piece.length + 2;
    parts.push(piece);
    pages.push({ ...r.page, chars: r.body.length });
  }
  if (parts.length === 0)
    throw new WebReadError(
      "No readable text came back. The page may be built by scripts or hidden behind a sign-in. Paste its text instead.",
    );
  return { text: parts.join("\n\n"), pages, skipped, truncated };
}

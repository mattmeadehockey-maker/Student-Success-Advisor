/**
 * Checks what the student pastes into Settings → Links & API connectors: the calendar feed link, the Canvas address and
 * the access token. Pure. Links are accepted loosely (a page address from inside Canvas, `webcal://`,
 * stray quotes) and normalised; the checks also keep the server from being pointed at itself or at
 * a private network, since it fetches these addresses.
 */

export type CanvasLinkKind = "feed" | "site";

export type ParsedLink = { ok: true; kind: CanvasLinkKind; url: string } | { ok: false; message: string };

const MAX_LINK = 2000;

function looksLikeInternalHost(host: string): boolean {
  if (host.includes(":") || host.startsWith("[")) return true; // IPv6 literal
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || /^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return true; // IP literal
  if (!host.includes(".")) return true; // "localhost", intranet names
  return /(^|\.)(localhost|local|internal|lan|home|corp|intranet)$/.test(host);
}

/** A feed is the calendar link from Canvas (…/feeds/calendars/user_….ics); anything else is the site. */
export function parseCanvasLink(raw: string): ParsedLink {
  const text = raw.trim().replace(/^["'<]+|["'>]+$/g, "");
  if (!text) return { ok: false, message: "Paste a link." };
  if (text.length > MAX_LINK) return { ok: false, message: "That link is too long." };
  let url: URL;
  try {
    url = new URL(text.replace(/^webcal:/i, "https:"));
  } catch {
    return { ok: false, message: "That doesn't look like a link. Copy the whole address, starting with https://." };
  }
  if (url.protocol !== "https:") return { ok: false, message: "The link must start with https://." };
  if (url.username || url.password) return { ok: false, message: "The link can't contain a username or password." };
  if (url.port && url.port !== "443") return { ok: false, message: "Canvas links don't use a custom port." };
  if (looksLikeInternalHost(url.hostname.toLowerCase()))
    return { ok: false, message: "That address isn't a Canvas site. Use the address from your school's Canvas." };

  const isFeed = /\.ics$/i.test(url.pathname) || /\/feeds\/calendars\//i.test(url.pathname);
  if (isFeed) {
    url.hash = "";
    return { ok: true, kind: "feed", url: url.toString() };
  }
  return { ok: true, kind: "site", url: url.origin };
}

/** Paths that mean "this is a calendar feed" on the supported course sites (Canvas, Moodle, Blackboard, Brightspace, Google…). */
const FEED_PATH =
  /\.ics$|\/feeds\/calendars\/|export_execute\.php|\/calendarFeed\/|\/calendar\/feed|\/calendar\/ical\//i;

/**
 * A calendar feed link for any course site: whatever the student pastes into the feed box is a feed, so it only
 * has to be an ordinary public https link (webcal:// is converted). Same address checks as parseCanvasLink.
 */
export function parseFeedLink(raw: string): { ok: true; url: string } | { ok: false; message: string } {
  const text = raw.trim().replace(/^["'<]+|["'>]+$/g, "");
  if (!text) return { ok: false, message: "Paste a link." };
  if (text.length > MAX_LINK) return { ok: false, message: "That link is too long." };
  let url: URL;
  try {
    url = new URL(text.replace(/^webcal:/i, "https:"));
  } catch {
    return { ok: false, message: "That doesn't look like a link. Copy the whole address, starting with https://." };
  }
  if (url.protocol !== "https:") return { ok: false, message: "The link must start with https:// (or webcal://)." };
  if (url.username || url.password) return { ok: false, message: "The link can't contain a username or password." };
  if (url.port && url.port !== "443") return { ok: false, message: "Calendar links don't use a custom port." };
  if (looksLikeInternalHost(url.hostname.toLowerCase()))
    return {
      ok: false,
      message: "That address isn't a calendar link from a public site. Copy it from your course site.",
    };
  if (!FEED_PATH.test(url.pathname) && !url.search)
    return {
      ok: false,
      message:
        "That looks like a normal web page, not a calendar link. Look for “Calendar feed”, “Export” or “Subscribe”.",
    };
  url.hash = "";
  return { ok: true, url: url.toString() };
}

export function checkCanvasToken(raw: string): { ok: true; token: string } | { ok: false; message: string } {
  const token = raw.trim().replace(/^["']+|["']+$/g, "");
  if (!token) return { ok: false, message: "Paste the token." };
  if (/\s/.test(token)) return { ok: false, message: "A token has no spaces. Copy it again from Canvas." };
  if (token.length < 10 || token.length > 400) return { ok: false, message: "That doesn't look like a Canvas token." };
  return { ok: true, token };
}

/** The pieces of a connection for a site other than Canvas: just the feed link. */
export function checkFeedPaste(raw: string): { ok: true; feedUrl: string } | { ok: false; message: string } {
  const parsed = parseFeedLink(raw);
  return parsed.ok ? { ok: true, feedUrl: parsed.url } : parsed;
}

export interface CanvasPaste {
  /** Each is undefined when the box was left empty (keep what's saved). */
  links: string[];
  token: string | undefined;
}

export type CanvasPasteCheck =
  { ok: true; siteUrl?: string; feedUrl?: string; token?: string } | { ok: false; message: string };

/**
 * Sorts whatever links were pasted (into either box) into the feed and the site, so a feed pasted in the
 * Canvas address box still works. At most one of each.
 */
export function checkCanvasPaste(paste: CanvasPaste): CanvasPasteCheck {
  let siteUrl: string | undefined;
  let feedUrl: string | undefined;
  for (const raw of paste.links) {
    if (!raw.trim()) continue;
    const parsed = parseCanvasLink(raw);
    if (!parsed.ok) return parsed;
    if (parsed.kind === "feed") {
      if (feedUrl && feedUrl !== parsed.url) return { ok: false, message: "Paste only one calendar feed link." };
      feedUrl = parsed.url;
    } else {
      if (siteUrl && siteUrl !== parsed.url) return { ok: false, message: "Paste only one Canvas address." };
      siteUrl = parsed.url;
    }
  }
  let token: string | undefined;
  if (paste.token?.trim()) {
    const t = checkCanvasToken(paste.token);
    if (!t.ok) return t;
    token = t.token;
  }
  return { ok: true, siteUrl, feedUrl, token };
}

/** The Canvas site a feed link comes from, so pasting only the feed is enough to name the site. */
export function siteOfFeed(feedUrl: string): string {
  return new URL(feedUrl).origin;
}

/** The host to show on screen in place of a link (links can carry private tokens). */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

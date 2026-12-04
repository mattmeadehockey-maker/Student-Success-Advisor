/**
 * Minimal read-only Canvas REST client.
 *
 * - Sends the token only to the configured Canvas origin; pagination links
 *   pointing anywhere else are refused.
 * - Errors are CanvasError with messages safe to show and store: they never
 *   include the token or request URLs.
 * - `fetch` is injectable for tests.
 */

import { z } from "zod";
import {
  CanvasAssignmentGroupSchema,
  CanvasCourseSchema,
  type CanvasAssignmentGroup,
  type CanvasCourse,
  type CanvasCourseData,
} from "./types";
import { allowLocalHttp, assertPublicHost, isLocalDevHost } from "./outbound";

export class CanvasError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = "CanvasError";
  }
}

export interface CanvasClientOptions {
  baseUrl: string;
  token: string;
  fetch?: typeof fetch;
  /** Safety cap on pages per list request. */
  maxPages?: number;
}

const PER_PAGE = 100;

/** Plain http is allowed only for a local test server, and never in a production build. */
export function canvasOrigin(baseUrl: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new CanvasError("The Canvas address isn't a valid link.");
  }
  const local = allowLocalHttp() && isLocalDevHost(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw new CanvasError("The Canvas address must start with https://.");
  }
  return url.origin;
}

/** The `rel="next"` URL from a Link header, if any. */
export function nextLink(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(",")) {
    const m = part.match(/<([^>]+)>\s*;\s*rel="?next"?/);
    if (m) return m[1];
  }
  return null;
}

function describeStatus(status: number, body: string): string {
  if (status === 401)
    return "Canvas rejected the access token. Paste a new one in Settings → Canvas (it may have expired).";
  if (status === 403 && /rate limit/i.test(body)) return "Canvas's rate limit was hit. Wait a minute and sync again.";
  if (status === 403) return "Canvas refused access to part of your data.";
  if (status === 404) return "Canvas couldn't find that course or page.";
  if (status === 429) return "Canvas's rate limit was hit. Wait a minute and sync again.";
  if (status >= 500) return "Canvas had a temporary problem. Try again later.";
  return `Canvas returned an error (${status}).`;
}

export function createCanvasClient(opts: CanvasClientOptions) {
  const origin = canvasOrigin(opts.baseUrl);
  const doFetch = opts.fetch ?? fetch;
  const maxPages = opts.maxPages ?? 50;
  // A test passes its own fetch and never touches DNS; the real one checks where the name leads, once.
  const hostChecked = opts.fetch ? Promise.resolve() : assertPublicHost(new URL(origin).hostname);
  hostChecked.catch(() => {}); // reported by the first request below, not as an unhandled rejection

  async function getPage(url: string): Promise<{ data: unknown; next: string | null }> {
    if (new URL(url).origin !== origin) throw new CanvasError("Canvas returned a link to another site; stopped.");
    await hostChecked;
    let res: Response;
    try {
      res = await doFetch(url, {
        headers: { Authorization: `Bearer ${opts.token}`, Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new CanvasError(
        "Couldn't reach Canvas. Check the Canvas address in Settings → Canvas and your connection.",
      );
    }
    if (!res.ok) throw new CanvasError(describeStatus(res.status, await res.text().catch(() => "")), res.status);
    let data: unknown;
    try {
      data = await res.json();
    } catch {
      throw new CanvasError("Canvas sent a response that wasn't JSON. Check the Canvas address in Settings → Canvas.");
    }
    return { data, next: nextLink(res.headers.get("link")) };
  }

  async function getAll<T>(path: string, schema: z.ZodType<T>): Promise<T[]> {
    let url: string | null = `${origin}${path}${path.includes("?") ? "&" : "?"}per_page=${PER_PAGE}`;
    const out: T[] = [];
    for (let page = 0; url && page < maxPages; page++) {
      const { data, next } = await getPage(url);
      const parsed = z.array(schema).safeParse(data);
      if (!parsed.success) throw new CanvasError("Canvas sent data in an unexpected format.");
      out.push(...parsed.data);
      url = next;
    }
    return out;
  }

  /**
   * Assignment groups with their assignments and the student's submission on each.
   * Descriptions (often long HTML) are left out: real assignments run ~6 KB each without them.
   */
  async function listAssignmentGroups(courseId: string): Promise<CanvasAssignmentGroup[]> {
    if (!/^\d+$/.test(courseId)) throw new CanvasError("Invalid Canvas course id.");
    return getAll(
      `/api/v1/courses/${courseId}/assignment_groups?include[]=assignments&include[]=submission&include[]=score_statistics&exclude_response_fields[]=description`,
      CanvasAssignmentGroupSchema,
    );
  }

  return {
    /** Active courses the student is enrolled in, with their current scores. */
    async listCourses(): Promise<CanvasCourse[]> {
      const courses = await getAll(
        "/api/v1/courses?enrollment_type=student&enrollment_state=active&include[]=total_scores&include[]=term",
        CanvasCourseSchema,
      );
      return courses.filter((c) => !c.access_restricted_by_date && c.name);
    },

    listAssignmentGroups,

    async courseData(course: CanvasCourse): Promise<CanvasCourseData> {
      return { course, groups: await listAssignmentGroups(course.id) };
    },
  };
}

export type CanvasClient = ReturnType<typeof createCanvasClient>;
